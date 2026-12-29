import { G_M_PER_S2 } from './constants'
import { clamp } from './engine'
import type { GroundKind } from './vehicle'

// What the tyres do with the forces: cornering from slip angle, a shared grip budget, locked wheels, the
// steering lock and the spring damping. Pure; the 3D world measures each wheel's speed and load and applies
// the forces it gets back. Lateral values are positive to the car's right, steering is positive to the right.

export type LateralCurve = {
  /** How sharply cornering force builds with slip angle. Tarmac bites early, loose ground late. */
  readonly stiffnessPerRad: number
  /** Shape factor of the curve: the higher it is, the more grip falls away past the peak. */
  readonly shape: number
}

export type HandlingModel = {
  readonly lateralCurves: Readonly<Record<GroundKind, LateralCurve>>
  /** Arcade allowance: cornering grip over the surface's plain grip. */
  readonly lateralGripMultiplier: number
  /** The rear tyres are wider, as on a real buggy: the car runs wide before it spins. */
  readonly rearLateralGripMultiplier: number
  /** Arcade allowance: share of cornering grip kept while the same tyre brakes or pulls at its limit. */
  readonly minLateralShare: number
  /** A locked, sliding wheel grips this share of a rolling one. */
  readonly lockedGripShare: number
  /** Below the first speed a tyre holds like static friction, above the second it works by slip angle. */
  readonly staticBelowMs: number
  readonly slipAboveMs: number
  /** Share of a wheel's speed one step may cancel; under 1 so four wheels never overshoot together. */
  readonly stopSharePerStep: number
  readonly maxSteerRad: number
  /** Share of the front tyres' peak slip angle the steering itself gives; the car's attitude adds the rest. */
  readonly lockSlipShare: number
  /** Share of the car's slide angle the front wheels follow by themselves (caster), countersteering a slide. */
  readonly casterShare: number
  /** Arcade allowance: a driver holding the turn eases the wheel as the slide grows, down to none here. */
  readonly easeOffSlideRad: number
  /** The tail counts as sliding from this share of its peak slip angle, fully after this much more. */
  readonly slideFromPeakShare: number
  readonly slideFadeShare: number
  readonly casterFromMs: number
  readonly casterFullMs: number
  /** Spring damping as a share of critical, when the wheel is pushed in and when it drops back. */
  readonly compressionDamping: number
  readonly reboundDamping: number
  /** Arcade allowance: turning, pitching and rolling die down this fast by themselves, so a held turn is steady. */
  readonly angularDampingPerS: number
  /** How far the mass sits from the centre when the car rolls, pitches and turns: I = m·k². */
  readonly gyrationRadiusM: { readonly pitch: number; readonly yaw: number; readonly roll: number }
}

/** Cornering force as a share of the grip at a slip angle: sin(C · atan(B · α)), Pacejka's curve. */
export function lateralShare(slipAngleRad: number, curve: LateralCurve): number {
  return Math.sin(curve.shape * Math.atan(curve.stiffnessPerRad * slipAngleRad))
}

/** Slip angle of the most cornering force, where C · atan(B · α) = π/2. */
export function peakSlipAngleRad(curve: LateralCurve): number {
  return Math.tan(Math.PI / (2 * curve.shape)) / curve.stiffnessPerRad
}

/**
 * Steering lock at a speed: the angle of the tightest turn the tyres can hold, atan(L·μ·g / v²), plus a share
 * of the slip angle of peak grip. In a corner the tail runs at a slip angle of its own, which turns the whole
 * car and gives the front tyres the rest, so full lock on a keyboard asks for the most they can give.
 */
export function steerLockRad(
  speedMs: number,
  wheelbaseM: number,
  grip: number,
  ground: GroundKind,
  model: HandlingModel,
): number {
  const accelerationMs2 = grip * model.lateralGripMultiplier * G_M_PER_S2
  const turnRad = Math.atan2(wheelbaseM * accelerationMs2, speedMs * speedMs)
  return Math.min(
    model.maxSteerRad,
    turnRad + model.lockSlipShare * peakSlipAngleRad(model.lateralCurves[ground]),
  )
}

/**
 * Front wheel angle: the driver's share of the lock, plus caster turning the wheels into a slide. Steering
 * deeper into a slide counts less the wider the car already slides, so holding a key drifts instead of spinning.
 */
export function steerAngleRad(
  steer: number,
  lockRad: number,
  forwardMs: number,
  rearSideMs: number,
  ground: GroundKind,
  model: HandlingModel,
): number {
  const fade = clamp((forwardMs - model.casterFromMs) / (model.casterFullMs - model.casterFromMs), 0, 1)
  const tailRad = Math.atan2(rearSideMs, Math.max(forwardMs, model.casterFromMs))
  // Up to about the slip angle of peak grip the rear tyres are just cornering; past it the car slides.
  const peakRad = peakSlipAngleRad(model.lateralCurves[ground])
  const sliding = clamp((Math.abs(tailRad) / peakRad - model.slideFromPeakShare) / model.slideFadeShare, 0, 1)
  const slideRad = tailRad * sliding * fade
  // Turning right swings the tail to the left, so steering against the sign of the slide deepens it.
  const isDeepening = steer * slideRad < 0
  const eased = isDeepening ? Math.max(0, 1 - Math.abs(slideRad) / model.easeOffSlideRad) : 1
  const driverRad = clamp(steer, -1, 1) * lockRad * eased
  return clamp(driverRad + slideRad * model.casterShare, -model.maxSteerRad, model.maxSteerRad)
}

export type WheelMotion = {
  /** Speed of the contact point along the wheel and to its right. */
  readonly alongMs: number
  readonly sideMs: number
  readonly loadN: number
  /** Mass this wheel carries, for stopping it dead without overshooting. */
  readonly massShareKg: number
  /** Gravity's pull on that mass along the ground, along the wheel and to its right. */
  readonly slopeAlongN: number
  readonly slopeSideN: number
}

export type WheelDemand = {
  readonly driveForceN: number
  readonly brakeForceN: number
  /** Handbrake: the wheel is locked and only slides. */
  readonly isLocked: boolean
  readonly isRear: boolean
}

export type TyreForce = {
  readonly alongN: number
  readonly sideN: number
  /** Slip angle over the one of peak grip: past 1 the tyre slides. */
  readonly slipShare: number
}

export function tyreForce(
  motion: WheelMotion,
  demand: WheelDemand,
  grip: number,
  ground: GroundKind,
  dtS: number,
  model: HandlingModel,
): TyreForce {
  const limitN = grip * motion.loadN
  // The force that stops the wheel within a few steps and holds it on a slope: friction never exceeds it.
  const stopPerMs = (model.stopSharePerStep * motion.massShareKg) / dtS
  const holdAlongN = -motion.alongMs * stopPerMs - motion.slopeAlongN
  const holdSideN = -motion.sideMs * stopPerMs - motion.slopeSideN
  const curve = model.lateralCurves[ground]

  if (demand.isLocked) {
    // Sliding friction points against the slide, whatever way the wheel faces.
    const holdN = Math.hypot(holdAlongN, holdSideN)
    const share = holdN > 0 ? Math.min(1, (limitN * model.lockedGripShare) / holdN) : 0
    const slideMs = Math.hypot(motion.alongMs, motion.sideMs)
    return { alongN: holdAlongN * share, sideN: holdSideN * share, slipShare: slideMs > 1 ? 2 : 0 }
  }

  const brakingN = clamp(holdAlongN, -demand.brakeForceN, demand.brakeForceN)
  const alongN = clamp(demand.driveForceN + brakingN, -limitN, limitN)

  // Friction ellipse: what the tyre spends on pulling or braking is missing in the corner.
  const used = limitN > 0 ? alongN / limitN : 0
  const leftShare = Math.max(model.minLateralShare, Math.sqrt(Math.max(0, 1 - used * used)))
  const rearMultiplier = demand.isRear ? model.rearLateralGripMultiplier : 1
  const sideLimitN = limitN * model.lateralGripMultiplier * rearMultiplier * leftShare

  const slipRad = Math.atan2(motion.sideMs, Math.max(Math.abs(motion.alongMs), model.staticBelowMs))
  const cornerN = -Math.sign(slipRad) * sideLimitN * lateralShare(Math.abs(slipRad), curve)
  const cornerCappedN = clamp(cornerN, -Math.abs(holdSideN), Math.abs(holdSideN))
  const staticN = clamp(holdSideN, -sideLimitN, sideLimitN)
  const speedMs = Math.hypot(motion.alongMs, motion.sideMs)
  const rolling = clamp((speedMs - model.staticBelowMs) / (model.slipAboveMs - model.staticBelowMs), 0, 1)
  return {
    alongN,
    sideN: staticN + (cornerCappedN - staticN) * rolling,
    slipShare: (rolling * Math.abs(slipRad)) / peakSlipAngleRad(curve),
  }
}

/**
 * Damping for a spring of stiffness k per kilogram of car on each of four wheels: critical damping of the
 * whole car is 2·√(4k), a quarter of it per wheel is √k.
 */
export function springDamping(stiffness: number, dampingRatio: number): number {
  return dampingRatio * Math.sqrt(stiffness)
}

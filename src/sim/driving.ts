import { brakeFriction } from './brakes'
import { G_M_PER_S2, msToKmh } from './constants'
import { clamp, torqueAt } from './engine'
import type { EngineStats } from './types'
import {
  type BrakesId,
  type Chassis,
  type DrivingConditions,
  resistanceN,
  tyreGrip,
  type VehicleData,
  vehicleMassKg,
} from './vehicle'

// The vehicle side of driving, pure and stepped by the caller: the engine's own rpm (free in neutral or
// mid-shift, locked to the wheels with the clutch in, slipping at a launch), a manual or automatic gearbox,
// force at the wheels, engine braking, braking and brake heat. The 3D world (Rapier) only applies forces.

export type DrivingModel = {
  /** Automatic: shift up once rpm passes this share of the rpm of peak power... */
  readonly upshiftShareOfPeakPowerRpm: number
  /** ...but always before the rev limiter, even when peak power sits right at the redline. */
  readonly upshiftMaxShareOfRedline: number
  /** Automatic: shift down once rpm falls below this share of the rpm of peak torque. */
  readonly downshiftShareOfPeakTorqueRpm: number
  readonly shiftCooldownS: number
  /** The clutch is out this long on every shift: no drive, the engine revs freely. */
  readonly shiftTimeS: number
  readonly reverseShareOfFirstGear: number
  readonly maxReverseKmh: number
  /** Reverse only goes in below this speed; above it the box stays where it is. */
  readonly maxReverseEngageMs: number
  /** Pulling away, the clutch slips with the engine held at this share of the torque-peak rpm (full throttle). */
  readonly launchRpmShareOfPeakTorque: number
  /** Engine braking only above this share of idle, so a car rolling at idle doesn't jerk. */
  readonly engineBrakeMinShareOfIdle: number
  readonly maxSteerRad: number
  /** Steering lock halves at this speed: arcade-friendly, so high speed doesn't flip the car. */
  readonly steerHalvesAtKmh: number
}

export type Transmission = 'manual' | 'automatic'

export type Car = {
  readonly engine: EngineStats
  readonly chassis: Chassis
  readonly brakes: BrakesId
  readonly cargoKg: number
}

/** What the engine and the air are like, from the stand model and the environment. */
export type DriveEnvironment = {
  readonly idleRpm: number
  readonly airTempC: number
  /** Pumping and compression drag with the throttle shut, per litre of displacement. */
  readonly engineBrakeNmPerLitre: number
  readonly frictionNmPerLitrePerKrpm: number
  readonly transmission: Transmission
}

export type DriveInput = {
  /** 0–1. */
  readonly throttle: number
  /** 0–1. */
  readonly brake: number
  /** −1 (left) to 1 (right). */
  readonly steer: number
  /** A gear change asked for this step: +1 up, −1 down (manual box). */
  readonly shift: -1 | 0 | 1
}

export type DrivetrainState = {
  /** −1 reverse, 0 neutral, 1…n forward. */
  readonly gear: number
  readonly engineRpm: number
  /** Time left with the clutch out for a shift. */
  readonly shiftingS: number
  readonly sinceShiftS: number
  readonly brakeTempC: number
  /** Engine torque right now (negative while engine braking), for telemetry and sound. */
  readonly engineTorqueNm: number
  readonly isAtLimiter: boolean
}

export type DriveOutput = {
  /** Total force at the driven wheels along the car, N (negative backwards). */
  readonly driveForceN: number
  /** Total braking force, N. */
  readonly brakeForceN: number
  /** Rolling resistance plus drag, N, always against the motion. */
  readonly resistanceN: number
  readonly steerRad: number
}

const RAD_PER_S_PER_RPM = (2 * Math.PI) / 60
const RAD_PER_S_TO_RPM = 1 / RAD_PER_S_PER_RPM
const KJ_PER_J = 1 / 1000
/** Below this speed the car counts as stopped. */
const STANDSTILL_MS = 0.5
const NO_HUNT_SHARE = 0.9

export function startDrivetrain(airTempC: number, idleRpm: number): DrivetrainState {
  return {
    gear: 1,
    engineRpm: idleRpm,
    shiftingS: 0,
    sinceShiftS: 0,
    brakeTempC: airTempC,
    engineTorqueNm: 0,
    isAtLimiter: false,
  }
}

export function wheelRadiusM(chassis: Chassis, data: VehicleData): number {
  return data.bodies[chassis.body].wheelRadiusM * data.wheels[chassis.wheels].radiusMultiplier
}

/** Total ratio from crank to wheel in a gear (reverse uses first gear's ratio, neutral none). */
export function gearRatio(gear: number, chassis: Chassis, data: VehicleData, model: DrivingModel): number {
  if (gear === 0) return 0
  const { ratios, finalDrive } = data.gearboxes[chassis.gearbox]
  const first = ratios[0] ?? 1
  const ratio = gear < 0 ? first * model.reverseShareOfFirstGear : (ratios[gear - 1] ?? first)
  return ratio * finalDrive
}

/** Engine rpm if the clutch were fully in: straight from the wheels through the gears. */
export function lockedRpm(
  speedMs: number,
  gear: number,
  chassis: Chassis,
  data: VehicleData,
  model: DrivingModel,
) {
  return (
    (Math.abs(speedMs) / wheelRadiusM(chassis, data)) *
    RAD_PER_S_TO_RPM *
    gearRatio(gear, chassis, data, model)
  )
}

/** Manual box: one step up or down through R, N, 1…n. Reverse only goes in at a standstill. */
function manualGear(
  gear: number,
  shift: -1 | 0 | 1,
  speedMs: number,
  gears: number,
  model: DrivingModel,
): number {
  if (shift === 0) return gear
  const next = clamp(gear + shift, -1, gears)
  if (next === -1 && Math.abs(speedMs) > model.maxReverseEngageMs) return gear
  return next
}

/**
 * Automatic box: up near peak power (always before the limiter), down below the torque peak. At a standstill
 * the brake key held means reverse and the throttle means first, so the car never gets stuck in R.
 */
function automaticGear(
  state: DrivetrainState,
  speedMs: number,
  input: DriveInput,
  car: Car,
  data: VehicleData,
  model: DrivingModel,
) {
  const isStopped = Math.abs(speedMs) < STANDSTILL_MS
  if (isStopped && state.gear < 0 && input.throttle > 0) return 1
  if (isStopped && state.gear >= 0 && input.brake > 0 && input.throttle === 0) return -1
  if (state.gear < 1) return state.gear < 0 ? -1 : 1
  if (state.sinceShiftS < model.shiftCooldownS) return state.gear

  const gears = data.gearboxes[car.chassis.gearbox].ratios.length
  const rpm = lockedRpm(speedMs, state.gear, car.chassis, data, model)
  const upshiftRpm = Math.min(
    car.engine.peakPowerRpm * model.upshiftShareOfPeakPowerRpm,
    car.engine.redlineRpm * model.upshiftMaxShareOfRedline,
  )
  if (rpm > upshiftRpm && state.gear < gears) return state.gear + 1
  // Down only when the lower gear would still sit clearly under the upshift point, or the box would hunt.
  const rpmInLowerGear =
    (rpm * gearRatio(state.gear - 1, car.chassis, data, model)) /
    gearRatio(state.gear, car.chassis, data, model)
  const isLugging = rpm < car.engine.peakRpm * model.downshiftShareOfPeakTorqueRpm
  if (isLugging && state.gear > 1 && rpmInLowerGear < upshiftRpm * NO_HUNT_SHARE) return state.gear - 1
  return state.gear
}

/** Torque the engine makes at an rpm, cut by the rev limiter at the redline. */
function combustionTorqueNm(rpm: number, throttle: number, engine: EngineStats): number {
  if (rpm >= engine.redlineRpm) return 0
  return throttle * torqueAt(engine.curve, rpm)
}

/**
 * Engine rpm and torque this step. Clutch out (neutral or mid-shift): the engine spins on its own inertia,
 * I·dω/dt = T − T_friction − T_pumping, bouncing off the limiter. Clutch in: locked to the wheels, or
 * slipping at launch rpm while pulling away; off the throttle it brakes the car.
 */
function engineAtClutch(
  rpm: number,
  isClutchIn: boolean,
  throttle: number,
  speedMs: number,
  gear: number,
  dtS: number,
  car: Car,
  env: DriveEnvironment,
  data: VehicleData,
  model: DrivingModel,
): { readonly engineRpm: number; readonly engineTorqueNm: number } {
  const { engine } = car
  const engineBrakeNm = env.engineBrakeNmPerLitre * engine.displacementL
  const frictionNm = (env.frictionNmPerLitrePerKrpm * engine.displacementL * rpm) / 1000

  if (!isClutchIn) {
    const torque = combustionTorqueNm(rpm, throttle, engine)
    const dragNm = frictionNm + (throttle > 0 ? 0 : engineBrakeNm)
    const omega = rpm * RAD_PER_S_PER_RPM + ((torque - dragNm) / engine.inertiaKgM2) * dtS
    return {
      engineRpm: clamp(omega * RAD_PER_S_TO_RPM, env.idleRpm, engine.redlineRpm),
      engineTorqueNm: torque,
    }
  }
  const wheelRpm = lockedRpm(speedMs, gear, car.chassis, data, model)
  const launchRpm = Math.max(
    env.idleRpm,
    env.idleRpm + throttle * (engine.peakRpm * model.launchRpmShareOfPeakTorque - env.idleRpm),
  )
  // The driver slips the clutch only pulling away in first or reverse. In a higher gear a slow car lugs at
  // the bottom of the rev range (held at idle, never stalling), with the little torque the engine has there.
  const isPullingAway = Math.abs(gear) === 1 && wheelRpm < launchRpm
  if (isPullingAway)
    return { engineRpm: launchRpm, engineTorqueNm: combustionTorqueNm(launchRpm, throttle, engine) }
  if (wheelRpm < env.idleRpm)
    return { engineRpm: env.idleRpm, engineTorqueNm: combustionTorqueNm(env.idleRpm, throttle, engine) }
  const isEngineBraking = throttle === 0 && wheelRpm > env.idleRpm * model.engineBrakeMinShareOfIdle
  return {
    engineRpm: wheelRpm,
    engineTorqueNm: isEngineBraking
      ? -(engineBrakeNm + frictionNm)
      : combustionTorqueNm(wheelRpm, throttle, engine),
  }
}

/**
 * One step of the drivetrain. `speedMs` is the car's speed along its own forward axis. Returns the next
 * state and the forces for the physics to apply.
 */
export function stepDrivetrain(
  state: DrivetrainState,
  input: DriveInput,
  speedMs: number,
  dtS: number,
  car: Car,
  conditions: DrivingConditions,
  env: DriveEnvironment,
  data: VehicleData,
  model: DrivingModel,
): { readonly state: DrivetrainState; readonly output: DriveOutput } {
  const { chassis, engine } = car
  const gears = data.gearboxes[chassis.gearbox].ratios.length
  const isAutomatic = env.transmission === 'automatic'

  const gear = isAutomatic
    ? automaticGear(state, speedMs, input, car, data, model)
    : manualGear(state.gear, input.shift, speedMs, gears, model)
  const hasShifted = gear !== state.gear
  const shiftingS = hasShifted ? model.shiftTimeS : Math.max(0, state.shiftingS - dtS)
  const sinceShiftS = hasShifted ? 0 : state.sinceShiftS + dtS
  const isClutchIn = gear !== 0 && shiftingS === 0

  // Automatic in reverse: the brake key is the throttle backwards, and the throttle key brakes.
  // An automatic also lifts the throttle for its own shifts; with the manual box the driver may rev.
  const isAutoReverse = isAutomatic && gear < 0
  const isAutoShifting = isAutomatic && shiftingS > 0
  const throttle = isAutoShifting ? 0 : clamp(isAutoReverse ? input.brake : input.throttle, 0, 1)
  const brakeInput = clamp(isAutoReverse ? input.throttle : input.brake, 0, 1)

  const drive = data.drives[chassis.drive]
  const massKg = vehicleMassKg(engine, chassis, car.cargoKg, data)
  const grip = tyreGrip(chassis, conditions, data)

  const engineNow = engineAtClutch(
    state.engineRpm,
    isClutchIn,
    throttle,
    speedMs,
    gear,
    dtS,
    car,
    env,
    data,
    model,
  )
  const { engineRpm, engineTorqueNm } = engineNow
  const wheelTorqueNm = isClutchIn ? engineTorqueNm : 0

  // F = T · i · η / r, capped by what the driven tyres hold. Reverse is held to a crawl.
  const isOverReverseLimit = gear < 0 && msToKmh(Math.abs(speedMs)) > model.maxReverseKmh && wheelTorqueNm > 0
  const ratio = gearRatio(gear, chassis, data, model)
  const rawForceN = isOverReverseLimit
    ? 0
    : (wheelTorqueNm * ratio * drive.drivetrainEfficiency) / wheelRadiusM(chassis, data)
  const tractionN = grip * massKg * G_M_PER_S2 * drive.drivenWeightShare
  const driveForceN = Math.sign(gear) * clamp(rawForceN, -tractionN, tractionN)

  // Braking: a = g · min(grip, hot brake friction); its power heats the brakes, which cool to the air.
  const brakes = data.brakes[car.brakes]
  const brakeForceN =
    brakeInput * massKg * G_M_PER_S2 * Math.min(grip, brakeFriction(brakes, state.brakeTempC, data.model))
  const heatingKw = brakeForceN * Math.abs(speedMs) * KJ_PER_J
  const coolingKw = brakes.coolingKwPerK * (state.brakeTempC - env.airTempC)
  const brakeTempC = state.brakeTempC + ((heatingKw - coolingKw) / brakes.thermalMassKjPerK) * dtS

  const { dragAreaM2 } = data.bodies[chassis.body]
  const resistance = resistanceN(
    speedMs,
    massKg,
    dragAreaM2,
    conditions.rollingResistance,
    data.model.halfAirDensityKgPerM3,
  )
  const steerLock = model.maxSteerRad / (1 + msToKmh(Math.abs(speedMs)) / model.steerHalvesAtKmh)

  return {
    state: {
      gear,
      engineRpm,
      shiftingS,
      sinceShiftS,
      brakeTempC,
      engineTorqueNm,
      isAtLimiter: engineRpm >= engine.redlineRpm,
    },
    output: {
      driveForceN,
      brakeForceN,
      resistanceN: resistance,
      steerRad: clamp(input.steer, -1, 1) * steerLock,
    },
  }
}

import { TORQUE_RPM_PER_KW } from './constants'
import { clamp } from './engine'
import type { EngineSlot, EngineStats, Environment, StandModel } from './types'

// What running does to an engine: coolant temperature, stress per cause of failure, and the part that gives
// out. The same on the test stand and on the road.

export type FailureCause = 'overheat' | 'overpressure' | 'overrev' | 'misfire'

/** How far a cause has escalated: smoke and a blinking gauge, then lost power, then a broken part. */
export type Escalation = 'ok' | 'warning' | 'powerLoss' | 'failed'

export type EngineFailure = {
  readonly cause: FailureCause
  /** Only the part that gave out breaks. */
  readonly brokenSlot: EngineSlot
}

const BROKEN_SLOT: Readonly<Record<FailureCause, EngineSlot>> = {
  overheat: 'cooling',
  overpressure: 'pistons',
  overrev: 'pistons',
  misfire: 'plugs',
}

export const FAILURE_CAUSES: readonly FailureCause[] = ['overheat', 'overpressure', 'overrev', 'misfire']
// A four-stroke cylinder fires once every two revolutions.
export const REVOLUTIONS_PER_CYCLE = 2
export const SECONDS_PER_MINUTE = 60
/** The limiter itself overshoots a little; only revs past this share of the redline do extra harm. */
const OVERREV_FROM_SHARE = 1.03
export const NO_STRESS: Readonly<Record<FailureCause, number>> = {
  overheat: 0,
  overpressure: 0,
  overrev: 0,
  misfire: 0,
}
export function escalationOf(stress: number, model: StandModel): Escalation {
  if (stress >= 1) return 'failed'
  if (stress >= model.powerLossStress) return 'powerLoss'
  if (stress >= model.warningStress) return 'warning'
  return 'ok'
}

type Conditions = {
  readonly coolantTempC: number
  readonly cylinderLoad: number
  /** Stress per second from too many revs. */
  readonly overrevPerS: number
  readonly throttle: number
}

export function nextStress(
  stress: Readonly<Record<FailureCause, number>>,
  now: Conditions,
  dtS: number,
  stats: EngineStats,
  model: StandModel,
): Readonly<Record<FailureCause, number>> {
  const recovery = model.stressRecoveryPerS * dtS
  const build = (current: number, growthPerS: number) =>
    clamp(growthPerS > 0 ? current + growthPerS * dtS : current - recovery, 0, 1)

  const isMisfiring = stats.hasWornPlugs && now.throttle > model.misfireThrottleShare

  return {
    overheat: overheatStress(now.coolantTempC, model),
    overpressure: build(
      stress.overpressure,
      Math.max(0, now.cylinderLoad - 1) * model.overpressureStressPerS,
    ),
    overrev: build(stress.overrev, now.overrevPerS),
    misfire: build(stress.misfire, isMisfiring ? model.misfireStressPerS * now.throttle : 0),
  }
}

/** Temperature is its own meter: 0 at the warning temperature, 1 when the coolant boils. */
export function overheatStress(coolantTempC: number, model: StandModel): number {
  return clamp((coolantTempC - model.warningTempC) / (model.boilTempC - model.warningTempC), 0, 1)
}

export function firstFailure(stress: Readonly<Record<FailureCause, number>>): EngineFailure | null {
  const cause = FAILURE_CAUSES.find((c) => stress[c] >= 1)
  return cause ? { cause, brokenSlot: BROKEN_SLOT[cause] } : null
}

export function recover(
  stress: Readonly<Record<FailureCause, number>>,
  dtS: number,
  model: StandModel,
): Readonly<Record<FailureCause, number>> {
  const recovery = model.stressRecoveryPerS * dtS
  return {
    overheat: stress.overheat,
    overpressure: Math.max(0, stress.overpressure - recovery),
    overrev: Math.max(0, stress.overrev - recovery),
    misfire: Math.max(0, stress.misfire - recovery),
  }
}

export function hasPowerLoss(stress: Readonly<Record<FailureCause, number>>, model: StandModel): boolean {
  return FAILURE_CAUSES.some((c) => stress[c] >= model.powerLossStress)
}

/** Newton cooling: the radiator sheds its rated power at the rated coolant temperature. */
export function radiatorKw(
  coolantTempC: number,
  stats: EngineStats,
  model: StandModel,
  environment: Environment,
) {
  const ratedRiseK = model.radiatorRatedTempC - environment.airTempC
  return (stats.coolingCapacityKw * (coolantTempC - environment.airTempC)) / ratedRiseK
}

/** Worn plugs misfire more often the wider the throttle: every N cycles, N falling with throttle. */
export function misfireInterval(throttle: number, model: StandModel): number {
  const span = model.misfireEveryCyclesAtIdle - model.misfireEveryCyclesAtFullThrottle
  return model.misfireEveryCyclesAtIdle - span * throttle
}

/** The engine's condition between steps while it drives a car. */
export type EngineHealth = {
  readonly coolantTempC: number
  readonly stress: Readonly<Record<FailureCause, number>>
  /** Misfires so far, fractional between misfires. */
  readonly misfires: number
  readonly failure: EngineFailure | null
}

export type RoadEngineModel = {
  /** Share of the radiator's rating that its fan alone moves at a standstill. */
  readonly fanShare: number
  /** Air speed at which the radiator sheds its full rating, and how cooling grows up to it. */
  readonly ratedAirSpeedMs: number
  readonly airSpeedExponent: number
  /** Stress from bouncing off the limiter, and from every share of rpm past the redline. */
  readonly limiterStressPerS: number
  readonly overrevStressPerShareS: number
}

export type EngineLoad = {
  readonly isRunning: boolean
  readonly isAtLimiter: boolean
  readonly rpm: number
  readonly throttle: number
  /** Torque the fuel would make in a healthy engine: lost power turns into heat. */
  readonly combustionNm: number
  readonly airSpeedMs: number
}

export function freshEngine(airTempC: number): EngineHealth {
  return { coolantTempC: airTempC, stress: NO_STRESS, misfires: 0, failure: null }
}

/** Forced convection: heat shed grows with air speed to a power below one, from the fan up to the rating. */
export function airflowShare(airSpeedMs: number, road: RoadEngineModel): number {
  const ramShare = (Math.abs(airSpeedMs) / road.ratedAirSpeedMs) ** road.airSpeedExponent
  return clamp(ramShare, road.fanShare, 1)
}

/** One step of the engine's temperature and wear on the road. */
export function stepEngineHealth(
  health: EngineHealth,
  load: EngineLoad,
  dtS: number,
  stats: EngineStats,
  model: StandModel,
  road: RoadEngineModel,
  environment: Environment,
): EngineHealth {
  const { rpm, throttle } = load
  const heatKw = (load.combustionNm * Math.max(0, rpm)) / TORQUE_RPM_PER_KW
  const coolingKw =
    radiatorKw(health.coolantTempC, stats, model, environment) * airflowShare(load.airSpeedMs, road)
  const warmingKPerS = (heatKw - coolingKw) / stats.thermalMassKjPerK
  const coolantTempC = health.coolantTempC + warmingKPerS * dtS * model.thermalTimeScale
  if (health.failure) return { ...health, coolantTempC }

  const cylinderLoad = load.isRunning ? throttle * stats.load : 0
  // The wheels can drag the crank past the redline after a missed downshift, even with the engine off.
  const overShare = Math.max(0, rpm / stats.redlineRpm - OVERREV_FROM_SHARE)
  const overrevPerS = load.isAtLimiter ? road.limiterStressPerS + overShare * road.overrevStressPerShareS : 0
  const conditions = { coolantTempC, cylinderLoad, overrevPerS, throttle: load.isRunning ? throttle : 0 }
  const stress = nextStress(health.stress, conditions, dtS, stats, model)
  const cycles = (Math.max(0, rpm) / SECONDS_PER_MINUTE / REVOLUTIONS_PER_CYCLE) * dtS
  const isMisfiring = stats.hasWornPlugs && load.isRunning
  const misfires = health.misfires + (isMisfiring ? cycles / misfireInterval(throttle, model) : 0)
  return { coolantTempC, stress, misfires, failure: firstFailure(stress) }
}

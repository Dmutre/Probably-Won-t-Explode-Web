import { TORQUE_RPM_PER_KW } from './constants'
import { clamp, torqueAt } from './engine'
import {
  type EngineFailure,
  type FailureCause,
  firstFailure,
  hasPowerLoss,
  misfireInterval,
  NO_STRESS,
  nextStress,
  overheatStress,
  REVOLUTIONS_PER_CYCLE,
  radiatorKw,
  recover,
  SECONDS_PER_MINUTE,
} from './engineHealth'
import type { EngineStats, Environment, FuelSpec, StandModel } from './types'

export type StandInput = {
  /** 0–1. */
  readonly throttle: number
  /** 0–1 share of the dyno brake; 0 lets the engine rev freely. */
  readonly dynoLoad: number
}

export type StandState = {
  readonly isRunning: boolean
  readonly timeS: number
  readonly rpm: number
  readonly coolantTempC: number
  readonly torqueNm: number
  readonly powerKw: number
  /** Cylinder pressure right now as a share of what the pistons hold. */
  readonly cylinderLoad: number
  /** 0–1 per cause; 1 means the part gave out. */
  readonly stress: Readonly<Record<FailureCause, number>>
  /** Misfires so far, fractional between misfires. Worn plugs misfire every Nth combustion cycle. */
  readonly misfires: number
  /** Seconds of cranking left before the engine catches; 0 once it runs. */
  readonly crankingS: number
  /** Stand time when the engine caught; null before. Drives the fast idle after a start. */
  readonly caughtAtS: number | null
  readonly fuelLph: number
  readonly noiseDb: number
  readonly failure: EngineFailure | null
}

const RAD_PER_S_PER_RPM = (2 * Math.PI) / 60
const GRAMS_PER_KG = 1000
const MIN_NOISE_KW = 0.1

/** Fuel flow from the work done: kW × g/kWh gives g/h, then grams to litres. */
export function fuelLitresPerHour(
  indicatedKw: number,
  fuel: FuelSpec,
  consumptionMultiplier: number,
): number {
  const gramsPerHour = Math.max(0, indicatedKw) * fuel.bsfcGPerKwh * consumptionMultiplier
  return gramsPerHour / GRAMS_PER_KG / fuel.densityKgPerL
}

export function stoppedStand(environment: Environment): StandState {
  return {
    isRunning: false,
    timeS: 0,
    rpm: 0,
    coolantTempC: environment.airTempC,
    torqueNm: 0,
    powerKw: 0,
    cylinderLoad: 0,
    stress: NO_STRESS,
    misfires: 0,
    crankingS: 0,
    caughtAtS: null,
    fuelLph: 0,
    noiseDb: 0,
    failure: null,
  }
}

/** Worn plugs and cold diesels crank longer before they catch. */
export function crankTimeS(stats: EngineStats, model: StandModel): number {
  const plugsShare = stats.hasWornPlugs ? model.wornPlugsCrankMultiplier : 1
  const fuelShare = stats.fuel === 'diesel' ? model.dieselCrankMultiplier : 1
  return model.crankTimeS * plugsShare * fuelShare
}

/** Turns the starter. */
export function startEngine(state: StandState, model: StandModel, stats: EngineStats): StandState {
  if (state.failure || state.isRunning) return state
  return {
    ...state,
    isRunning: true,
    rpm: model.starterRpm,
    crankingS: crankTimeS(stats, model),
  }
}

/** Ignition off. The crank keeps turning and coasts down (see `integrate`); it does not stop dead. */
export function stopEngine(state: StandState): StandState {
  return {
    ...state,
    isRunning: false,
    torqueNm: 0,
    powerKw: 0,
    cylinderLoad: 0,
    crankingS: 0,
    caughtAtS: null,
    fuelLph: 0,
    noiseDb: 0,
  }
}

export function isCranking(state: StandState): boolean {
  return state.isRunning && state.crankingS > 0
}

/** Advances the stand by `dtS` seconds; long steps are split so the integration stays stable. */
export function stepStand(
  state: StandState,
  input: StandInput,
  dtS: number,
  stats: EngineStats,
  model: StandModel,
  environment: Environment,
): StandState {
  let next = state
  let remainingS = dtS
  while (remainingS > 0) {
    const stepS = Math.min(remainingS, model.maxStepS)
    next = integrate(next, input, stepS, stats, model, environment)
    remainingS -= stepS
  }
  return next
}

function integrate(
  state: StandState,
  input: StandInput,
  dtS: number,
  stats: EngineStats,
  model: StandModel,
  environment: Environment,
): StandState {
  const coolingKw = radiatorKw(state.coolantTempC, stats, model, environment)
  if (!state.isRunning) {
    const coolantTempC =
      state.coolantTempC - (coolingKw / stats.thermalMassKjPerK) * dtS * model.thermalTimeScale
    const stress = { ...recover(state.stress, dtS, model), overheat: overheatStress(coolantTempC, model) }
    const rpm = coastDownRpm(state.rpm, input.dynoLoad, dtS, stats, model)
    return { ...state, timeS: state.timeS + dtS, coolantTempC, stress, rpm }
  }
  if (state.crankingS > 0) {
    // It catches at starter speed; from there its own torque, opened up by the governor, revs it up.
    const crankingS = Math.max(0, state.crankingS - dtS)
    const timeS = state.timeS + dtS
    return { ...state, timeS, rpm: model.starterRpm, crankingS, caughtAtS: crankingS > 0 ? null : timeS }
  }

  const throttle = Math.max(clamp(input.throttle, 0, 1), idleThrottle(state, model))
  const combustionTorqueNm = throttle * torqueAt(stats.curve, state.rpm)
  const powerShare = hasPowerLoss(state.stress, model) ? model.powerLossTorqueShare : 1
  const torqueNm = combustionTorqueNm * powerShare

  // I·dω/dt = T_engine − T_dyno − T_friction
  const omega = state.rpm * RAD_PER_S_PER_RPM
  const netTorqueNm =
    torqueNm - dynoTorqueNm(omega, input.dynoLoad, stats) - frictionTorqueNm(state.rpm, stats, model)
  const rpm = Math.max(0, (omega + (netTorqueNm / stats.inertiaKgM2) * dtS) / RAD_PER_S_PER_RPM)

  // The coolant takes about as much heat as a healthy engine delivers at the shaft (see SIMPLIFICATIONS).
  // A struggling engine burns the same fuel, so lost power turns into heat instead of disappearing.
  const powerKw = (torqueNm * state.rpm) / TORQUE_RPM_PER_KW
  const heatKw = (combustionTorqueNm * state.rpm) / TORQUE_RPM_PER_KW
  const heatingKPerS = (heatKw - coolingKw) / stats.thermalMassKjPerK
  const coolantTempC = state.coolantTempC + heatingKPerS * dtS * model.thermalTimeScale

  // BMEP, and so peak cylinder pressure, scales with throttle opening (see SIMPLIFICATIONS).
  const cylinderLoad = throttle * stats.load
  const cycles = (state.rpm / SECONDS_PER_MINUTE / REVOLUTIONS_PER_CYCLE) * dtS
  const misfires = stats.hasWornPlugs
    ? state.misfires + cycles / misfireInterval(throttle, model)
    : state.misfires

  // Fuel and noise follow the work the cylinders do, including what friction eats.
  const indicatedKw =
    ((combustionTorqueNm + frictionTorqueNm(state.rpm, stats, model)) * state.rpm) / TORQUE_RPM_PER_KW
  const fuelLph = fuelLitresPerHour(indicatedKw, stats.fuelSpec, stats.fuelConsumptionMultiplier)
  const noiseDb =
    model.noiseDbAt1Kw + 10 * Math.log10(Math.max(indicatedKw, MIN_NOISE_KW)) + stats.exhaustLoudnessDb

  const overrevPerS = rpm >= stats.redlineRpm * model.overrevShareOfRedline ? model.overrevStressPerS : 0
  const stress = nextStress(
    state.stress,
    { coolantTempC, cylinderLoad, overrevPerS, throttle },
    dtS,
    stats,
    model,
  )
  const failure = firstFailure(stress)
  const next = {
    ...state,
    timeS: state.timeS + dtS,
    rpm,
    coolantTempC,
    torqueNm,
    powerKw,
    cylinderLoad,
    misfires,
    fuelLph,
    noiseDb,
    stress,
  }
  return failure ? { ...stopEngine(next), failure } : next
}

/**
 * Coasting with the ignition off: I·dω/dt = −(T_engine-brake + T_friction + T_dyno). The last compression
 * stroke stops it once it is slow enough.
 */
function coastDownRpm(
  rpm: number,
  dynoLoad: number,
  dtS: number,
  stats: EngineStats,
  model: StandModel,
): number {
  if (rpm <= model.stopRpm) return 0
  const omega = rpm * RAD_PER_S_PER_RPM
  const dragNm =
    model.engineBrakeNmPerLitre * stats.displacementL +
    frictionTorqueNm(rpm, stats, model) +
    dynoTorqueNm(omega, dynoLoad, stats)
  const next = (omega - (dragNm / stats.inertiaKgM2) * dtS) / RAD_PER_S_PER_RPM
  return next <= model.stopRpm ? 0 : next
}

/** The idle governor opens the throttle a little when rpm drops below idle, so the engine doesn't stall. */
function idleThrottle(state: StandState, model: StandModel): number {
  const isFastIdle = state.caughtAtS !== null && state.timeS - state.caughtAtS < model.fastIdleS
  const targetRpm = model.idleRpm * (isFastIdle ? model.fastIdleShare : 1)
  const rpm = state.rpm
  const shortfallShare = (targetRpm - rpm) / targetRpm
  return clamp(shortfallShare * model.idleGovernorGain, 0, model.idleThrottleMax)
}

/**
 * A water brake absorbs torque in proportion to ω². Its full setting is sized so that full throttle
 * settles at the rpm of peak power, where the engine works hardest.
 */
function dynoTorqueNm(omega: number, dynoLoad: number, stats: EngineStats): number {
  const peakOmega = stats.peakPowerRpm * RAD_PER_S_PER_RPM
  const torqueAtPeakNm = torqueAt(stats.curve, stats.peakPowerRpm)
  const coefficient = torqueAtPeakNm / peakOmega ** 2
  return clamp(dynoLoad, 0, 1) * coefficient * omega ** 2
}

function frictionTorqueNm(rpm: number, stats: EngineStats, model: StandModel): number {
  return (model.frictionNmPerLitrePerKrpm * stats.displacementL * rpm) / 1000
}

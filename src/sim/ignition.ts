import type { DriveEvent, DrivetrainState, DrivingModel, StallCause } from './driving'
import { clamp, torqueAt } from './engine'
import type { EngineStats } from './types'

// Whether the engine in the car runs: combustion that fades below idle, stalling, the starter.

/** Combustion torque at an rpm: fades out below idle, where the engine labours and then stalls. */
export function combustionTorqueNm(
  rpm: number,
  throttle: number,
  engine: EngineStats,
  idleRpm: number,
  model: DrivingModel,
): number {
  if (rpm >= engine.redlineRpm) return 0
  const strength = clamp((rpm - engine.stallRpm) / (idleRpm - engine.stallRpm), 0, 1)
  const lugShare = model.torqueShareAtStall + (1 - model.torqueShareAtStall) * strength
  return throttle * lugShare * torqueAt(engine.curve, rpm)
}

function stallCause(gear: number, brake: number): StallCause {
  if (brake > 0) return 'stoppedInGear'
  return Math.abs(gear) <= 1 ? 'launch' : 'gearTooHigh'
}

type Ignition = Pick<DrivetrainState, 'isRunning' | 'stallCause' | 'crankingS' | 'sinceCatchS'> & {
  readonly event: DriveEvent | null
}

/** The starter: turns the engine for its cranking time, only with the drive to the wheels open. */
export function stepStarter(
  state: DrivetrainState,
  isStarting: boolean,
  isDriveOpen: boolean,
  dtS: number,
  crankTimeS: number,
): Ignition {
  const { isRunning, stallCause: cause, crankingS } = state
  const sinceCatchS = state.sinceCatchS + dtS
  const still: Ignition = { isRunning, stallCause: cause, crankingS: 0, sinceCatchS, event: null }
  if (isRunning || state.health.failure) return still
  const isAsked = isStarting || crankingS > 0
  if (!isAsked) return still
  if (!isDriveOpen) return { ...still, event: 'starterBlocked' }
  const leftS = (crankingS > 0 ? crankingS : crankTimeS) - dtS
  if (leftS > 0) return { ...still, crankingS: leftS }
  return { isRunning: true, stallCause: null, crankingS: 0, sinceCatchS: 0, event: 'caught' }
}

/** The starter motor sets the crank's speed, up to the moment the engine catches. */
export function isOnStarter(ignition: Ignition): boolean {
  return ignition.crankingS > 0 || ignition.event === 'caught'
}

/** After the crank has moved: did the engine die, or did the rolling wheels start a dead one? */
export function nextRunning(
  ignition: Ignition,
  engineRpm: number,
  isDriving: boolean,
  isBroken: boolean,
  isCatching: boolean,
  gear: number,
  brake: number,
  engine: EngineStats,
  model: DrivingModel,
): Pick<Ignition, 'isRunning' | 'stallCause' | 'event'> {
  if (ignition.isRunning) {
    if (isCatching || engineRpm >= engine.stallRpm) return ignition
    return { isRunning: false, stallCause: stallCause(gear, brake), event: 'stalled' }
  }
  const isPushStarted = !isBroken && isDriving && engineRpm > engine.stallRpm * model.pushStartShareOfStall
  return isPushStarted ? { isRunning: true, stallCause: null, event: 'caught' } : ignition
}

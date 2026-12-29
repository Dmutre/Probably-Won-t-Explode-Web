import { brakeFriction } from './brakes'
import { type ClutchModel, carInertiaAtCrankKgM2, clutchEngagement, stepCrank } from './clutch'
import { G_M_PER_S2, msToKmh } from './constants'
import { clamp } from './engine'
import {
  type EngineHealth,
  freshEngine,
  hasPowerLoss,
  type RoadEngineModel,
  stepEngineHealth,
} from './engineHealth'
import { automaticEngagement, automaticGear, gearRatio, manualGear, wheelRadiusM } from './gearbox'
import { combustionTorqueNm, isOnStarter, nextRunning, stepStarter } from './ignition'
import { crankTimeS } from './stand'
import type { EngineStats, Environment, GameData, StandModel } from './types'
import {
  type BrakesId,
  type Chassis,
  type DrivingConditions,
  resistanceN,
  tyreGrip,
  type VehicleData,
  vehicleMassKg,
} from './vehicle'

// The vehicle side of driving, pure and stepped by the caller: the engine's own rpm behind a real
// clutch (clutch.ts), stalling and starting, a manual or automatic gearbox, force at the wheels, engine
// braking, braking and brake heat. The 3D world (Rapier) only applies forces.

export type DrivingModel = {
  /** Automatic: shift up once rpm passes this share of the rpm of peak power... */
  readonly upshiftShareOfPeakPowerRpm: number
  /** ...but always before the rev limiter, even when peak power sits right at the redline. */
  readonly upshiftMaxShareOfRedline: number
  /** Automatic: shift down once rpm falls below this share of the rpm of peak torque. */
  readonly downshiftShareOfPeakTorqueRpm: number
  readonly shiftCooldownS: number
  /** Automatic: the clutch is open this long on every shift, then closes over `reengageTimeS`. */
  readonly shiftTimeS: number
  readonly reengageTimeS: number
  readonly reverseShareOfFirstGear: number
  readonly maxReverseKmh: number
  /** Reverse only goes in below this speed; above it the box stays where it is. */
  readonly maxReverseEngageMs: number
  /** Automatic: pulling away, the clutch closes on the way up to this share of the torque-peak rpm. */
  readonly launchRpmShareOfPeakTorque: number
  /** Automatic: the throttle eases off as the engine outruns the wheels by this share (traction control). */
  readonly wheelspinShare: number
  /** The rev limiter cuts the spark this long each time, so the engine bounces off it. */
  readonly limiterCutS: number
  /** Combustion left at the stalling rpm; it fades in up to idle. */
  readonly torqueShareAtStall: number
  /** After catching, the engine gets this much throttle and cannot stall for a moment. */
  readonly catchThrottle: number
  readonly catchTimeS: number
  /** The wheels start a dead engine once they turn it this much faster than its stalling rpm. */
  readonly pushStartShareOfStall: number
  /** The engine lugs, and the car shudders, below this share of idle. */
  readonly lugBelowShareOfIdle: number
  readonly clutch: ClutchModel
  readonly engine: RoadEngineModel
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
  /** The idle governor opens the throttle by gain × the share of idle rpm that is missing, up to a limit. */
  readonly idleGovernorGain: number
  readonly idleThrottleMax: number
  readonly starterRpm: number
  /** How long this engine cranks before it catches. */
  readonly crankTimeS: number
  readonly transmission: Transmission
  readonly standModel: StandModel
  readonly environment: Environment
}

export function driveEnvironment(
  engine: EngineStats,
  { standModel, environment }: GameData,
  transmission: Transmission,
): DriveEnvironment {
  return {
    ...standModel,
    airTempC: environment.airTempC,
    crankTimeS: crankTimeS(engine, standModel),
    transmission,
    standModel,
    environment,
  }
}

export type DriveInput = {
  /** 0–1. */
  readonly throttle: number
  /** 0–1. */
  readonly brake: number
  /** A gear change asked for this step: +1 up, −1 down (manual box). */
  readonly shift: -1 | 0 | 1
  /** Clutch pedal, 0 (up) to 1 (to the floor). The automatic works its own clutch. */
  readonly clutch: number
  /** The starter button. */
  readonly isStarting: boolean
}

/** Why the engine died: every failure tells the player its cause. */
export type StallCause = 'launch' | 'stoppedInGear' | 'gearTooHigh'

/** Something that happened in this step and is worth a sound or a hint. */
export type DriveEvent = 'failed' | 'stalled' | 'caught' | 'gearGrind' | 'starterBlocked'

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
  readonly isRunning: boolean
  readonly stallCause: StallCause | null
  /** Seconds the starter still has to turn; 0 when it is not turning. */
  readonly crankingS: number
  readonly sinceCatchS: number
  /** Time left with the spark cut by the rev limiter. */
  readonly limiterCutS: number
  readonly health: EngineHealth
}

export type DriveOutput = {
  /** Total force at the driven wheels along the car, N (negative backwards). */
  readonly driveForceN: number
  /** Total braking force, N. */
  readonly brakeForceN: number
  /** Rolling resistance plus drag, N, always against the motion. */
  readonly resistanceN: number
  /** Force the engine asks for over what the driven tyres hold: past 1 they spin. */
  readonly tractionUse: number
  /** 0–1: how badly the engine labours at too few revs. */
  readonly lugging: number
  readonly event: DriveEvent | null
}

const RAD_PER_S_PER_RPM = (2 * Math.PI) / 60
const RAD_PER_S_TO_RPM = 1 / RAD_PER_S_PER_RPM
const KJ_PER_J = 1 / 1000
/** The automatic's clutch starts to close a little above idle, so the car never creeps or stalls. */
const LAUNCH_ABOVE_IDLE_RPM = 150
const LIMITER_OVERSHOOT = 1.03
/** A clutch slipping more than this hides the engine's shudder from the car. */
const LUG_ENGAGEMENT = 0.5

/** On the start line: engine idling, gearbox in neutral. */
export function startDrivetrain(airTempC: number, idleRpm: number): DrivetrainState {
  return {
    gear: 0,
    engineRpm: idleRpm,
    shiftingS: 0,
    sinceShiftS: 0,
    brakeTempC: airTempC,
    engineTorqueNm: 0,
    isAtLimiter: false,
    isRunning: true,
    stallCause: null,
    crankingS: 0,
    sinceCatchS: Infinity,
    limiterCutS: 0,
    health: freshEngine(airTempC),
  }
}

function nextGear(
  state: DrivetrainState,
  input: DriveInput,
  speedMs: number,
  car: Car,
  isAutomatic: boolean,
  data: VehicleData,
  model: DrivingModel,
) {
  if (!isAutomatic) return manualGear(state, input, speedMs, car, data, model)
  return { gear: automaticGear(state, speedMs, input, car, data, model), hasGround: false }
}

/** Only the automatic needs time with its clutch open; the driver's foot takes its own. */
function shiftTimers(
  state: DrivetrainState,
  gear: number,
  isAutomatic: boolean,
  dtS: number,
  model: DrivingModel,
) {
  if (gear !== state.gear) return { shiftingS: isAutomatic ? model.shiftTimeS : 0, sinceShiftS: 0 }
  return { shiftingS: Math.max(0, state.shiftingS - dtS), sinceShiftS: state.sinceShiftS + dtS }
}

/** Automatic in reverse: the brake key is the throttle backwards, and the throttle key brakes. */
function pedalsFor(input: DriveInput, isSwapped: boolean) {
  const throttle = clamp(input.throttle, 0, 1)
  const brake = clamp(input.brake, 0, 1)
  return isSwapped ? { gas: brake, brake: throttle } : { gas: throttle, brake }
}

/** Reverse is held to a crawl. */
function isOverReverseLimit(gear: number, speedMs: number, model: DrivingModel): boolean {
  return gear < 0 && msToKmh(Math.abs(speedMs)) > model.maxReverseKmh
}

/** The spark is cut for a moment every time the engine reaches the redline. */
function nextLimiterCutS(state: DrivetrainState, isAtLimiter: boolean, dtS: number, model: DrivingModel) {
  if (isAtLimiter && state.limiterCutS === 0) return model.limiterCutS
  return Math.max(0, state.limiterCutS - dtS)
}

/** The automatic's traction control: less throttle the further the engine outruns the wheels. */
function tractionControlShare(
  isAutomatic: boolean,
  engineRpm: number,
  gripRpm: number,
  model: DrivingModel,
): number {
  if (!isAutomatic) return 1
  const outrunShare = engineRpm / gripRpm - 1
  return clamp(1 - outrunShare / model.wheelspinShare, 0, 1)
}

/** The idle governor opens the throttle as rpm falls below idle, more just after the engine catches. */
function idleThrottle(engineRpm: number, isCatching: boolean, env: DriveEnvironment, model: DrivingModel) {
  const missingShare = (env.idleRpm - engineRpm) / env.idleRpm
  return clamp(missingShare * env.idleGovernorGain, 0, isCatching ? model.catchThrottle : env.idleThrottleMax)
}

/** What turns the crank and what holds it back: combustion up to the limiter, friction and pumping. */
function crankTorques(
  rpm: number,
  throttle: number,
  hasSpark: boolean,
  isWeak: boolean,
  dtS: number,
  engine: EngineStats,
  env: DriveEnvironment,
  model: DrivingModel,
) {
  // Combustion only just reaches past the redline, where the limiter cuts it; the wheels can push further.
  const roomRpm = Math.max(0, engine.redlineRpm * LIMITER_OVERSHOOT - rpm)
  const toLimiterNm = (roomRpm * RAD_PER_S_PER_RPM * engine.inertiaKgM2) / dtS
  const firingNm = hasSpark ? combustionTorqueNm(rpm, throttle, engine, env.idleRpm, model) : 0
  const fuelNm = Math.min(firingNm, toLimiterNm)
  // Brake torque is already net of friction at full throttle; closing the throttle brings the drag in.
  const frictionNm = (env.frictionNmPerLitrePerKrpm * engine.displacementL * Math.abs(rpm)) / 1000
  const pumpingNm = env.engineBrakeNmPerLitre * engine.displacementL
  return {
    // A struggling engine burns the same fuel; what it no longer delivers turns into heat.
    fuelNm,
    combustionNm: fuelNm * (isWeak ? env.standModel.powerLossTorqueShare : 1),
    dragNm: (frictionNm + pumpingNm) * (1 - (hasSpark ? throttle : 0)),
  }
}

/** One event per step: the one the player most needs to know about. */
function worstEvent(hasJustFailed: boolean, engineEvent: DriveEvent | null, hasGround: boolean) {
  if (hasJustFailed) return 'failed'
  return engineEvent ?? (hasGround ? 'gearGrind' : null)
}

/** 0 at an easy pull, 1 on the edge of stalling. */
function luggingShare(
  engineRpm: number,
  engagement: number,
  idleRpm: number,
  engine: EngineStats,
  model: DrivingModel,
) {
  if (engagement < LUG_ENGAGEMENT) return 0
  const easyRpm = idleRpm * model.lugBelowShareOfIdle
  return clamp((easyRpm - engineRpm) / (easyRpm - engine.stallRpm), 0, 1)
}

/** Braking: a = g · min(grip, hot brake friction); its power heats the brakes, which cool to the air. */
function stepBrakes(
  tempC: number,
  pedal: number,
  speedMs: number,
  massKg: number,
  grip: number,
  car: Car,
  env: DriveEnvironment,
  data: VehicleData,
  dtS: number,
) {
  const brakes = data.brakes[car.brakes]
  const brakeForceN = pedal * massKg * G_M_PER_S2 * Math.min(grip, brakeFriction(brakes, tempC, data.model))
  const heatingKw = brakeForceN * Math.abs(speedMs) * KJ_PER_J
  const coolingKw = brakes.coolingKwPerK * (tempC - env.airTempC)
  return { brakeForceN, brakeTempC: tempC + ((heatingKw - coolingKw) / brakes.thermalMassKjPerK) * dtS }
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
  const isAutomatic = env.transmission === 'automatic'
  const { idleRpm } = env

  const { gear, hasGround } = nextGear(state, input, speedMs, car, isAutomatic, data, model)
  const { shiftingS, sinceShiftS } = shiftTimers(state, gear, isAutomatic, dtS, model)
  const { gas: pedal, brake: brakeInput } = pedalsFor(input, isAutomatic && gear < 0)

  const drive = data.drives[chassis.drive]
  const massKg = vehicleMassKg(engine, chassis, car.cargoKg, data)
  const grip = tyreGrip(chassis, conditions, data)
  const radiusM = wheelRadiusM(chassis, data)
  const ratio = gearRatio(gear, chassis, data, model)
  const wheelRadPerS = (speedMs / radiusM) * ratio * Math.sign(gear)
  const wheelRpm = wheelRadPerS * RAD_PER_S_TO_RPM

  const launchRpm =
    idleRpm + LAUNCH_ABOVE_IDLE_RPM + pedal * (engine.peakRpm * model.launchRpmShareOfPeakTorque - idleRpm)
  const pressed = isAutomatic
    ? automaticEngagement(state, shiftingS, pedal, wheelRpm, launchRpm, idleRpm, model)
    : clutchEngagement(input.clutch, model.clutch)
  const engagement = gear === 0 ? 0 : pressed

  const ignition = stepStarter(state, input.isStarting || isAutomatic, engagement === 0, dtS, env.crankTimeS)
  const isCatching = ignition.sinceCatchS < model.catchTimeS

  const gripRpm = Math.max(wheelRpm, launchRpm)
  const tractionControl = tractionControlShare(isAutomatic, state.engineRpm, gripRpm, model)
  const isLifted = shiftingS > 0 || isOverReverseLimit(gear, speedMs, model)
  const driverThrottle = isLifted ? 0 : pedal * tractionControl
  const throttle = Math.max(driverThrottle, idleThrottle(state.engineRpm, isCatching, env, model))

  const crankNow = isOnStarter(ignition) ? env.starterRpm : state.engineRpm
  const crankRadPerS = crankNow * RAD_PER_S_PER_RPM
  const hasSpark = ignition.isRunning && state.limiterCutS === 0
  const { combustionNm, fuelNm, dragNm } = crankTorques(
    crankNow,
    throttle,
    hasSpark,
    hasPowerLoss(state.health.stress, env.standModel),
    dtS,
    engine,
    env,
    model,
  )

  // F = T · i · η / r, and the tyres' limit the other way round: T = F · r / (i · η).
  const tractionN = grip * massKg * G_M_PER_S2 * drive.drivenWeightShare
  const newtonsPerNm = (ratio * drive.drivetrainEfficiency) / radiusM
  const isDriving = engagement > 0
  const crank = stepCrank({
    crankRadPerS,
    wheelRadPerS,
    combustionNm,
    dragNm,
    clutchCapacityNm: engagement * model.clutch.capacityShareOfPeakTorque * engine.peakTorqueNm,
    tyreCapacityNm: isDriving ? tractionN / newtonsPerNm : 0,
    crankInertiaKgM2: engine.inertiaKgM2,
    carInertiaKgM2: isDriving
      ? carInertiaAtCrankKgM2(massKg, radiusM, ratio, drive.drivetrainEfficiency)
      : engine.inertiaKgM2,
    dtS,
  })
  const driveForceN = Math.sign(gear) * crank.clutchNm * newtonsPerNm
  const engineRpm = crank.crankRadPerS * RAD_PER_S_TO_RPM

  const isAtLimiter = engineRpm >= engine.redlineRpm
  const running = nextRunning(
    ignition,
    engineRpm,
    isDriving,
    state.health.failure !== null,
    isCatching,
    gear,
    brakeInput,
    engine,
    model,
  )
  const health = stepEngineHealth(
    state.health,
    {
      isRunning: running.isRunning,
      isAtLimiter: isAtLimiter || state.limiterCutS > 0,
      rpm: engineRpm,
      throttle,
      combustionNm: fuelNm,
      airSpeedMs: speedMs,
    },
    dtS,
    engine,
    env.standModel,
    model.engine,
    env.environment,
  )
  const hasJustFailed = health.failure !== null && state.health.failure === null
  const isPulling = running.isRunning && driverThrottle > 0
  const { brakeForceN, brakeTempC } = stepBrakes(
    state.brakeTempC,
    brakeInput,
    speedMs,
    massKg,
    grip,
    car,
    env,
    data,
    dtS,
  )

  const resistance = resistanceN(
    speedMs,
    massKg,
    data.bodies[chassis.body].dragAreaM2,
    conditions.rollingResistance,
    data.model.halfAirDensityKgPerM3,
  )

  return {
    state: {
      gear,
      engineRpm,
      shiftingS,
      sinceShiftS,
      brakeTempC,
      engineTorqueNm: combustionNm - dragNm,
      isAtLimiter,
      isRunning: running.isRunning && !hasJustFailed,
      health,
      stallCause: running.stallCause,
      crankingS: ignition.crankingS,
      sinceCatchS: ignition.sinceCatchS,
      limiterCutS: nextLimiterCutS(state, isAtLimiter, dtS, model),
    },
    output: {
      driveForceN,
      brakeForceN,
      resistanceN: resistance,
      tractionUse: (Math.abs(crank.askedNm) * newtonsPerNm) / tractionN,
      lugging: luggingShare(engineRpm, isPulling ? engagement : 0, idleRpm, engine, model),
      event: worstEvent(hasJustFailed, running.event, hasGround),
    },
  }
}

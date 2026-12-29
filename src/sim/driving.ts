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

// The vehicle side of driving, pure and stepped by the caller: engine rpm from the wheels, the automatic
// gearbox, force at the wheels, braking and brake heat. The 3D world (Rapier) only applies these forces.

export type DrivingModel = {
  /** Shift up once rpm passes this share of the rpm of peak power. */
  readonly upshiftShareOfPeakPowerRpm: number
  /** ...but always before the rev limiter, even when peak power sits right at the redline. */
  readonly upshiftMaxShareOfRedline: number
  /** Shift down once rpm falls below this share of the rpm of peak torque. */
  readonly downshiftShareOfPeakTorqueRpm: number
  readonly shiftCooldownS: number
  readonly reverseShareOfFirstGear: number
  readonly maxReverseKmh: number
  readonly maxSteerRad: number
  /** Steering lock halves at this speed: arcade-friendly, so high speed doesn't flip the car. */
  readonly steerHalvesAtKmh: number
}

export type Car = {
  readonly engine: EngineStats
  readonly chassis: Chassis
  readonly brakes: BrakesId
  readonly cargoKg: number
}

export type DriveInput = {
  /** 0–1. */
  readonly throttle: number
  /** 0–1. Held at a standstill it engages reverse. */
  readonly brake: number
  /** −1 (left) to 1 (right). */
  readonly steer: number
}

export type DrivetrainState = {
  /** 1…n forward, −1 reverse. */
  readonly gear: number
  readonly engineRpm: number
  readonly sinceShiftS: number
  readonly brakeTempC: number
}

export type DriveOutput = {
  /** Total force at the driven wheels along the car, N (negative in reverse). */
  readonly driveForceN: number
  /** Total braking force, N. */
  readonly brakeForceN: number
  /** Rolling resistance plus drag, N, always against the motion. */
  readonly resistanceN: number
  readonly steerRad: number
}

const RAD_PER_S_TO_RPM = 60 / (2 * Math.PI)
const KJ_PER_J = 1 / 1000
/** Below this speed the car counts as stopped: holding the brake then means reverse. */
const STANDSTILL_MS = 0.5

export function startDrivetrain(airTempC: number, idleRpm: number): DrivetrainState {
  return { gear: 1, engineRpm: idleRpm, sinceShiftS: 0, brakeTempC: airTempC }
}

export function wheelRadiusM(chassis: Chassis, data: VehicleData): number {
  return data.bodies[chassis.body].wheelRadiusM * data.wheels[chassis.wheels].radiusMultiplier
}

/** Total ratio from crank to wheel in a gear (reverse uses first gear's ratio). */
export function gearRatio(gear: number, chassis: Chassis, data: VehicleData, model: DrivingModel): number {
  const { ratios, finalDrive } = data.gearboxes[chassis.gearbox]
  const first = ratios[0] ?? 1
  const ratio = gear < 0 ? first * model.reverseShareOfFirstGear : (ratios[gear - 1] ?? first)
  return ratio * finalDrive
}

/** Engine rpm with the clutch in: from the wheels, but never below idle (the clutch slips at a crawl). */
export function engineRpmAt(
  speedMs: number,
  gear: number,
  idleRpm: number,
  chassis: Chassis,
  data: VehicleData,
  model: DrivingModel,
) {
  const wheelRpm = (Math.abs(speedMs) / wheelRadiusM(chassis, data)) * RAD_PER_S_TO_RPM
  return Math.max(idleRpm, wheelRpm * gearRatio(gear, chassis, data, model))
}

/** The automatic gearbox: up near peak power, down when rpm sinks under the torque peak. */
function nextGear(
  state: DrivetrainState,
  speedMs: number,
  input: DriveInput,
  car: Car,
  idleRpm: number,
  data: VehicleData,
  model: DrivingModel,
) {
  const isStopped = Math.abs(speedMs) < STANDSTILL_MS
  if (isStopped && input.brake > 0 && input.throttle === 0) return -1
  if (state.gear < 0) return isStopped && input.throttle > 0 ? 1 : -1
  if (state.sinceShiftS < model.shiftCooldownS) return state.gear

  const gears = data.gearboxes[car.chassis.gearbox].ratios.length
  const rpm = engineRpmAt(speedMs, state.gear, idleRpm, car.chassis, data, model)
  const upshiftRpm = Math.min(
    car.engine.peakPowerRpm * model.upshiftShareOfPeakPowerRpm,
    car.engine.redlineRpm * model.upshiftMaxShareOfRedline,
  )
  if (rpm > upshiftRpm && state.gear < gears) return state.gear + 1
  const downshiftRpm = car.engine.peakRpm * model.downshiftShareOfPeakTorqueRpm
  if (rpm < downshiftRpm && state.gear > 1) return state.gear - 1
  return state.gear
}

/**
 * One step of the drivetrain: picks the gear, reads engine torque at the current rpm, and returns the
 * forces for the physics to apply. `speedMs` is the car's speed along its own forward axis.
 */
export function stepDrivetrain(
  state: DrivetrainState,
  input: DriveInput,
  speedMs: number,
  dtS: number,
  car: Car,
  conditions: DrivingConditions,
  idleRpm: number,
  airTempC: number,
  data: VehicleData,
  model: DrivingModel,
): { readonly state: DrivetrainState; readonly output: DriveOutput } {
  const { chassis } = car
  const gear = nextGear(state, speedMs, input, car, idleRpm, data, model)
  const sinceShiftS = gear === state.gear ? state.sinceShiftS + dtS : 0
  const engineRpm = engineRpmAt(speedMs, gear, idleRpm, chassis, data, model)
  const massKg = vehicleMassKg(car.engine, chassis, car.cargoKg, data)
  const grip = tyreGrip(chassis, conditions, data)

  // F = T · i · η / r, capped by what the driven tyres hold. Reverse is held to a crawl.
  const throttle = gear < 0 ? Math.max(input.throttle, input.brake) : input.throttle
  const isOverReverseLimit = gear < 0 && msToKmh(Math.abs(speedMs)) > model.maxReverseKmh
  const torqueNm = isOverReverseLimit ? 0 : clamp(throttle, 0, 1) * torqueAt(car.engine.curve, engineRpm)
  const drive = data.drives[chassis.drive]
  const rawForceN =
    (torqueNm * gearRatio(gear, chassis, data, model) * drive.drivetrainEfficiency) /
    wheelRadiusM(chassis, data)
  const tractionN = grip * massKg * G_M_PER_S2 * drive.drivenWeightShare
  const driveForceN = Math.sign(gear) * Math.min(rawForceN, tractionN)

  // Braking: a = g · min(grip, hot brake friction); its power heats the brakes, which cool to the air.
  const brakes = data.brakes[car.brakes]
  const braking = gear < 0 ? 0 : clamp(input.brake, 0, 1)
  const brakeForceN =
    braking * massKg * G_M_PER_S2 * Math.min(grip, brakeFriction(brakes, state.brakeTempC, data.model))
  const heatingKw = brakeForceN * Math.abs(speedMs) * KJ_PER_J
  const coolingKw = brakes.coolingKwPerK * (state.brakeTempC - airTempC)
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
    state: { gear, engineRpm, sinceShiftS, brakeTempC },
    output: {
      driveForceN,
      brakeForceN,
      resistanceN: resistance,
      steerRad: clamp(input.steer, -1, 1) * steerLock,
    },
  }
}

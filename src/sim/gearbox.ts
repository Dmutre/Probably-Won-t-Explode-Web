import { clutchEngagement } from './clutch'
import type { Car, DriveInput, DrivetrainState, DrivingModel } from './driving'
import { clamp } from './engine'
import type { Chassis, VehicleData } from './vehicle'

// Which gear is in, and who works the clutch: the driver's lever and pedal, or the automatic.

const RAD_PER_S_TO_RPM = 60 / (2 * Math.PI)
/** Below this speed the car counts as stopped. */
const STANDSTILL_MS = 0.5
const NO_HUNT_SHARE = 0.9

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

/** Engine rpm with the clutch fully closed: straight from the wheels through the gears. */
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

/**
 * Manual box: one step up or down through R, N, 1…n. A gear goes in with the clutch pressed, or without it
 * when the revs happen to match; otherwise the teeth grind and it stays out. Out to neutral always works.
 */
export function manualGear(
  state: DrivetrainState,
  input: DriveInput,
  speedMs: number,
  car: Car,
  data: VehicleData,
  model: DrivingModel,
): { readonly gear: number; readonly hasGround: boolean } {
  const { gear } = state
  if (input.shift === 0) return { gear, hasGround: false }
  const next = clamp(gear + input.shift, -1, data.gearboxes[car.chassis.gearbox].ratios.length)
  if (next === gear || next === 0) return { gear: next, hasGround: false }
  if (next === -1 && Math.abs(speedMs) > model.maxReverseEngageMs) return { gear, hasGround: true }
  const isClutchOpen = clutchEngagement(input.clutch, model.clutch) === 0
  const mismatchRpm = Math.abs(state.engineRpm - lockedRpm(speedMs, next, car.chassis, data, model))
  const goesIn = isClutchOpen || mismatchRpm < model.clutch.gearMatchRpm
  return { gear: goesIn ? next : gear, hasGround: !goesIn }
}

/**
 * Automatic box: up near peak power (always before the limiter), down below the torque peak. At a standstill
 * the brake key held means reverse and the throttle means first, so the car never gets stuck in R.
 */
export function automaticGear(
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

/** The automatic's clutch: open to stop and shift, slipping until the engine has the revs to pull away. */
export function automaticEngagement(
  state: DrivetrainState,
  shiftingS: number,
  throttle: number,
  wheelRpm: number,
  launchRpm: number,
  idleRpm: number,
  model: DrivingModel,
): number {
  if (shiftingS > 0 || !state.isRunning) return 0
  const sinceOpenS = state.sinceShiftS - model.shiftTimeS
  const reengaged = clamp(sinceOpenS / model.reengageTimeS, 0, 1)
  if (wheelRpm >= launchRpm) return reengaged
  if (throttle === 0) return 0
  return Math.min(reengaged, clamp((state.engineRpm - idleRpm) / (launchRpm - idleRpm), 0, 1))
}

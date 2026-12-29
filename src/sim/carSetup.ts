import { brakeHeat, stoppingDistanceM } from './brakes'
import { G_M_PER_S2 } from './constants'
import type { EngineStats } from './types'
import {
  type BrakesId,
  type Chassis,
  type DriveId,
  type GearboxId,
  type SurfaceId,
  type SuspensionId,
  type TyresId,
  tyreGrip,
  type VehicleData,
  type VehiclePerformance,
  vehiclePerformance,
  type WheelsId,
} from './vehicle'

// The car in the garage: what is bolted on, and what that means in numbers a player can compare.

export type VehicleSetup = {
  readonly chassis: Chassis
  readonly brakes: BrakesId
  readonly suspension: SuspensionId
  readonly cargoKg: number
}

export type CarParts = {
  readonly gearbox: GearboxId
  readonly drive: DriveId
  readonly suspension: SuspensionId
  readonly wheels: WheelsId
  readonly tyres: TyresId
  readonly brakes: BrakesId
}
export type CarSlot = keyof CarParts

export const CAR_SLOTS = ['gearbox', 'drive', 'suspension', 'wheels', 'tyres', 'brakes'] as const

export const CAR_PARTS: { readonly [S in CarSlot]: readonly CarParts[S][] } = {
  gearbox: ['road', 'short', 'low'],
  drive: ['twoWheel', 'fourByFour'],
  suspension: ['city', 'offRoad', 'heavyDuty'],
  wheels: ['small', 'std', 'large'],
  tyres: ['road', 'allTerrain', 'mud'],
  brakes: ['drum', 'disc', 'sport'],
}

export function carParts({ chassis, brakes, suspension }: VehicleSetup): CarParts {
  const { gearbox, drive, wheels, tyres } = chassis
  return { gearbox, drive, suspension, wheels, tyres, brakes }
}

export function withCarPart<S extends CarSlot>(
  setup: VehicleSetup,
  slot: S,
  part: CarParts[S],
): VehicleSetup {
  const { brakes, suspension, ...chassis } = { ...carParts(setup), [slot]: part }
  return { ...setup, chassis: { ...setup.chassis, ...chassis }, brakes, suspension }
}

/** How far the springs are squeezed by the standing car: 4·k·m·x = m·g for Rapier's stiffness per kilogram. */
export function restingSpringLengthM(suspension: SuspensionId, data: VehicleData): number {
  const { travelM, stiffness } = data.suspensions[suspension]
  return travelM - G_M_PER_S2 / (4 * stiffness)
}

export type BrakeCheck = {
  readonly toKmh: number
  readonly stops: number
  readonly intervalS: number
  readonly stopFromKmh: number
}

export type CarNumbers = VehiclePerformance & {
  /** Emergency stop from a set speed on this ground. */
  readonly stoppingM: number
  /** Brakes after a row of hard stops from the car's own top speed. */
  readonly brakePeakC: number
  readonly clearanceM: number
  /** The tyres' grip on this ground, 1 = holds the car's own weight. */
  readonly grip: number
}

/** Everything the garage shows about the car on one kind of ground. */
export function carNumbers(
  engine: EngineStats,
  setup: VehicleSetup,
  surface: SurfaceId,
  airTempC: number,
  data: VehicleData,
): CarNumbers {
  const { chassis, cargoKg } = setup
  const conditions = { cargoKg, ...data.surfaces[surface] }
  const performance = vehiclePerformance(engine, chassis, conditions, data)
  const brakes = data.brakes[setup.brakes]
  const grip = tyreGrip(chassis, conditions, data)
  const { toKmh, stops, intervalS, stopFromKmh } = data.brakeCheck
  // Brakes are judged by the fastest this car ever goes, whatever ground is being looked at.
  const topSpeedKmh = vehiclePerformance(
    engine,
    chassis,
    { cargoKg, ...data.surfaces.asphalt },
    data,
  ).topSpeedKmh
  const series = {
    massKg: performance.massKg,
    fromKmh: Math.max(toKmh, topSpeedKmh),
    toKmh,
    stops,
    intervalS,
  }
  return {
    ...performance,
    grip,
    stoppingM: stoppingDistanceM(stopFromKmh, brakes, grip, airTempC, data.model),
    brakePeakC: brakeHeat(series, brakes, airTempC).peakTempC,
    clearanceM:
      data.suspensions[setup.suspension].clearanceM * data.wheels[chassis.wheels].clearanceMultiplier,
  }
}

export type CarWarning = 'brakesFail' | 'brakesFade' | 'weakForFourByFour' | 'stuckHere'

/** What to tell the player before driving out. Warnings never block: finding out is half the fun. */
export function carWarnings(
  engine: EngineStats,
  setup: VehicleSetup,
  surface: SurfaceId,
  airTempC: number,
  data: VehicleData,
): readonly CarWarning[] {
  const numbers = carNumbers(engine, setup, surface, airTempC, data)
  const { fadeTempC, failTempC } = data.brakes[setup.brakes]
  const warnings: CarWarning[] = []
  if (numbers.brakePeakC > failTempC) warnings.push('brakesFail')
  else if (numbers.brakePeakC > fadeTempC) warnings.push('brakesFade')
  if (numbers.maxGradePercent <= 0) warnings.push('stuckHere')
  if (setup.chassis.drive === 'fourByFour') {
    const twoWheel = carNumbers(engine, withCarPart(setup, 'drive', 'twoWheel'), 'softSand', airTempC, data)
    const fourByFour = carNumbers(engine, setup, 'softSand', airTempC, data)
    if (fourByFour.maxGradePercent <= twoWheel.maxGradePercent) warnings.push('weakForFourByFour')
  }
  return warnings
}

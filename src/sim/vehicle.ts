import type { BrakeCheck } from './carSetup'
import { G_M_PER_S2, kmhToMs, msToKmh } from './constants'
import type { DrivingModel } from './driving'
import { clamp, torqueAt } from './engine'
import type { HandlingModel } from './handling'
import type { EngineStats } from './types'

export type BodyId = 'buggy' | 'pickup' | 'truck'
export type GearboxId = 'road' | 'short' | 'low'
export type DriveId = 'twoWheel' | 'fourByFour'
export type WheelsId = 'small' | 'std' | 'large'
export type BrakesId = 'drum' | 'disc' | 'sport'
export type SurfaceId = 'asphalt' | 'flatDirt' | 'brokenRoad' | 'steepDirt' | 'softSand' | 'mud'
export type TyresId = 'road' | 'allTerrain' | 'mud'
export type SuspensionId = 'city' | 'offRoad' | 'heavyDuty'
/** What a tyre is gripping: each tyre type has a grip share per kind of ground. */
export type GroundKind = 'asphalt' | 'dirt' | 'sand' | 'mud'

export type BodySpec = {
  readonly massKg: number
  readonly wheelRadiusM: number
  /** Drag coefficient × frontal area. */
  readonly dragAreaM2: number
  readonly cargoCapacityKg: number
}
export type GearboxSpec = { readonly ratios: readonly number[]; readonly finalDrive: number }
export type DriveSpec = {
  /** Share of engine power that reaches the wheels. */
  readonly drivetrainEfficiency: number
  /** Share of the vehicle's weight on driven wheels: it caps the force before they spin. */
  readonly drivenWeightShare: number
  readonly extraMassKg: number
}
export type WheelsSpec = {
  readonly radiusMultiplier: number
  readonly extraMassKg: number
  readonly clearanceMultiplier: number
}
export type BrakesSpec = {
  readonly thermalMassKjPerK: number
  readonly fadeTempC: number
  readonly failTempC: number
  /** Newton cooling: kW shed per kelvin above the air. */
  readonly coolingKwPerK: number
  readonly friction: number
}
export type SurfaceSpec = {
  readonly rollingResistance: number
  readonly grip: number
  readonly ground: GroundKind
}
export type TyresSpec = Readonly<Record<GroundKind, number>>
export type SuspensionSpec = {
  readonly clearanceM: number
  /** Cargo the springs carry before they bottom out. */
  readonly maxLoadKg: number
  /** Spring stiffness for the physics wheels (Rapier's suspension stiffness). */
  readonly stiffness: number
  readonly travelM: number
}

export type VehicleModel = {
  readonly halfAirDensityKgPerM3: number
  /** Below this the clutch slips: wheel force is computed at this engine rpm. */
  readonly minEngineRpm: number
  readonly stepS: number
  readonly maxTimeS: number
  /** Acceleration below which the vehicle counts as at top speed. */
  readonly settledAccelerationMPerS2: number
  /** Crawling speeds the steepest climb is checked at. */
  readonly gradeSampleSpeedsMs: readonly number[]
  readonly maxGradeSine: number
  /** Brake friction left at the failure temperature, as a share of cold friction. */
  readonly fadedFrictionShare: number
}

export type VehicleData = {
  readonly driving: DrivingModel
  readonly handling: HandlingModel
  readonly bodies: Readonly<Record<BodyId, BodySpec>>
  readonly gearboxes: Readonly<Record<GearboxId, GearboxSpec>>
  readonly drives: Readonly<Record<DriveId, DriveSpec>>
  readonly wheels: Readonly<Record<WheelsId, WheelsSpec>>
  readonly tyres: Readonly<Record<TyresId, TyresSpec>>
  readonly suspensions: Readonly<Record<SuspensionId, SuspensionSpec>>
  readonly brakes: Readonly<Record<BrakesId, BrakesSpec>>
  readonly surfaces: Readonly<Record<SurfaceId, SurfaceSpec>>
  readonly model: VehicleModel
  /** The row of hard stops the garage judges brakes by. */
  readonly brakeCheck: BrakeCheck
}

export type Chassis = {
  readonly body: BodyId
  readonly gearbox: GearboxId
  readonly drive: DriveId
  readonly wheels: WheelsId
  readonly tyres: TyresId
}

export type DrivingConditions = {
  readonly cargoKg: number
  readonly rollingResistance: number
  /** The surface's own grip; the tyres scale it for its kind of ground. */
  readonly grip: number
  readonly ground: GroundKind
}

/** Grip the tyres actually get: surface grip × the tyre's share for that ground. */
export function tyreGrip(chassis: Chassis, conditions: DrivingConditions, data: VehicleData): number {
  return conditions.grip * data.tyres[chassis.tyres][conditions.ground]
}

/** Does the cargo overload the suspension? It then sits on its bump stops. */
export function isSuspensionOverloaded(
  suspension: SuspensionId,
  cargoKg: number,
  data: VehicleData,
): boolean {
  return cargoKg > data.suspensions[suspension].maxLoadKg
}

export type VehiclePerformance = {
  readonly massKg: number
  readonly topSpeedKmh: number
  /** Null when the vehicle never reaches 60 km/h. */
  readonly zeroTo60S: number | null
  /** Steepest climb it can start up, percent (rise per 100 m). */
  readonly maxGradePercent: number
}

const RPM_PER_RAD_PER_S = 60 / (2 * Math.PI)
const TARGET_KMH = 60

export function vehicleMassKg(
  engine: EngineStats,
  chassis: Chassis,
  cargoKg: number,
  data: VehicleData,
): number {
  return (
    data.bodies[chassis.body].massKg +
    engine.massKg +
    cargoKg +
    data.drives[chassis.drive].extraMassKg +
    data.wheels[chassis.wheels].extraMassKg
  )
}

/**
 * Force at the wheels at a speed: the best gear's F = T · i · η / r, capped by what the tyres hold
 * (grip × weight on the driven wheels).
 */
export function wheelForceN(
  speedMs: number,
  engine: EngineStats,
  chassis: Chassis,
  conditions: DrivingConditions,
  data: VehicleData,
): number {
  const radiusM = data.bodies[chassis.body].wheelRadiusM * data.wheels[chassis.wheels].radiusMultiplier
  const { ratios, finalDrive } = data.gearboxes[chassis.gearbox]
  const drive = data.drives[chassis.drive]
  const massKg = vehicleMassKg(engine, chassis, conditions.cargoKg, data)

  let bestN = 0
  for (const gear of ratios) {
    const ratio = gear * finalDrive
    const engineRpm = Math.max(data.model.minEngineRpm, (speedMs / radiusM) * ratio * RPM_PER_RAD_PER_S)
    const forceN = (torqueAt(engine.curve, engineRpm) * ratio * drive.drivetrainEfficiency) / radiusM
    bestN = Math.max(bestN, forceN)
  }
  const tractionLimitN = tyreGrip(chassis, conditions, data) * massKg * G_M_PER_S2 * drive.drivenWeightShare
  return Math.min(bestN, tractionLimitN)
}

/** Rolling resistance plus air drag: F = c_rr · m · g + ½ρ · CdA · v². */
export function resistanceN(
  speedMs: number,
  massKg: number,
  dragAreaM2: number,
  rollingResistance: number,
  halfAirDensity: number,
) {
  return rollingResistance * massKg * G_M_PER_S2 + halfAirDensity * dragAreaM2 * speedMs * speedMs
}

/** The four numbers the garage shows, from a full-throttle run on level ground. */
export function vehiclePerformance(
  engine: EngineStats,
  chassis: Chassis,
  conditions: DrivingConditions,
  data: VehicleData,
): VehiclePerformance {
  const { model } = data
  const massKg = vehicleMassKg(engine, chassis, conditions.cargoKg, data)
  const { dragAreaM2 } = data.bodies[chassis.body]
  const resistance = (v: number) =>
    resistanceN(v, massKg, dragAreaM2, conditions.rollingResistance, model.halfAirDensityKgPerM3)

  let speedMs = 0
  let timeS = 0
  let zeroTo60S: number | null = null
  while (timeS < model.maxTimeS) {
    const accelerationMs2 =
      (wheelForceN(speedMs, engine, chassis, conditions, data) - resistance(speedMs)) / massKg
    if (accelerationMs2 <= model.settledAccelerationMPerS2) break
    speedMs += accelerationMs2 * model.stepS
    timeS += model.stepS
    if (zeroTo60S === null && speedMs >= kmhToMs(TARGET_KMH)) zeroTo60S = timeS
  }

  // On a slope of angle θ: F = m·g·(sin θ + c_rr), so sin θ = F / (m·g) − c_rr at a crawl.
  const crawlForceN = Math.max(
    ...model.gradeSampleSpeedsMs.map((v) => wheelForceN(v, engine, chassis, conditions, data)),
  )
  const sine = clamp(
    crawlForceN / (massKg * G_M_PER_S2) - conditions.rollingResistance,
    -1,
    model.maxGradeSine,
  )
  return {
    massKg,
    topSpeedKmh: msToKmh(speedMs),
    zeroTo60S,
    maxGradePercent: 100 * Math.tan(Math.asin(sine)),
  }
}

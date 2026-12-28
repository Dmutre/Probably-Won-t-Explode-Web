import { G_M_PER_S2, kmhToMs } from './constants'
import type { BrakesSpec, VehicleModel } from './vehicle'

export type BrakeHeat = {
  readonly peakTempC: number
  readonly isFading: boolean
  readonly hasFailed: boolean
}

export type StopSeries = {
  readonly massKg: number
  readonly fromKmh: number
  readonly toKmh: number
  readonly stops: number
  readonly intervalS: number
}

const KJ_PER_J = 1 / 1000

/** Friction of hot brakes: full below fade, falling linearly to a share of it at the failure temperature. */
export function brakeFriction(brakes: BrakesSpec, tempC: number, model: VehicleModel): number {
  if (tempC <= brakes.fadeTempC) return brakes.friction
  const fadeShare = Math.min(1, (tempC - brakes.fadeTempC) / (brakes.failTempC - brakes.fadeTempC))
  return brakes.friction * (1 - (1 - model.fadedFrictionShare) * fadeShare)
}

/** d = v² / (2a), with a = g · min(tyre grip, brake friction). */
export function stoppingDistanceM(
  fromKmh: number,
  brakes: BrakesSpec,
  grip: number,
  tempC: number,
  model: VehicleModel,
): number {
  const speedMs = kmhToMs(fromKmh)
  const decelerationMs2 = G_M_PER_S2 * Math.min(grip, brakeFriction(brakes, tempC, model))
  return (speedMs * speedMs) / (2 * decelerationMs2)
}

/**
 * Peak brake temperature over identical stops. Each stop adds ΔT = ½·m·(v₁² − v₂²) / C; between stops
 * the brakes cool towards the air as T = T_air + (T − T_air)·e^(−h·t/C).
 */
export function brakeHeat(series: StopSeries, brakes: BrakesSpec, airTempC: number): BrakeHeat {
  const from = kmhToMs(series.fromKmh)
  const to = kmhToMs(series.toKmh)
  const energyKj = 0.5 * series.massKg * (from * from - to * to) * KJ_PER_J
  const coolingShare = Math.exp((-brakes.coolingKwPerK * series.intervalS) / brakes.thermalMassKjPerK)

  let tempC = airTempC
  let peakTempC = airTempC
  for (let i = 0; i < series.stops; i++) {
    tempC += energyKj / brakes.thermalMassKjPerK
    peakTempC = Math.max(peakTempC, tempC)
    tempC = airTempC + (tempC - airTempC) * coolingShare
  }
  return { peakTempC, isFading: peakTempC > brakes.fadeTempC, hasFailed: peakTempC > brakes.failTempC }
}

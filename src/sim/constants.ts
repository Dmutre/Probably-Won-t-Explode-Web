// Physical constants and unit conversions used across the simulation.

/**
 * Torque of a four-stroke engine per bar of BMEP and litre of displacement, in N·m:
 * T = BMEP · V / (4π), with 1 bar · 1 L = 100 J, so 100 / (4π) ≈ 7.96.
 */
export const TORQUE_NM_PER_BAR_LITRE = 7.96

/** P[kW] = T[N·m] · n[rpm] / 9549, because 60 000 / (2π) ≈ 9549. */
export const TORQUE_RPM_PER_KW = 9549

/** Standard gravity. */
export const G_M_PER_S2 = 9.81

const MS_PER_KMH = 1 / 3.6

export function kmhToMs(speedKmh: number): number {
  return speedKmh * MS_PER_KMH
}

export function msToKmh(speedMs: number): number {
  return speedMs / MS_PER_KMH
}

// Physical constants and unit conversions used across the simulation.

/**
 * Torque of a four-stroke engine per bar of BMEP and litre of displacement, in N·m:
 * T = BMEP · V / (4π), with 1 bar · 1 L = 100 J, so 100 / (4π) ≈ 7.96.
 */
export const TORQUE_NM_PER_BAR_LITRE = 7.96

/** P[kW] = T[N·m] · n[rpm] / 9549, because 60 000 / (2π) ≈ 9549. */
export const TORQUE_RPM_PER_KW = 9549

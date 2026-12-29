import { clamp } from './engine'

// The dry clutch between the crank and the wheels. The car, seen from the crank through the gears, is one
// more flywheel: I_car = m·r² / (i²·η). The clutch passes whatever torque makes both spin together, up to
// what its friction holds; past that it slips. Everything a driver knows about a clutch follows from this:
// pulling away, stalling, the kick of a badly matched downshift, push-starting.

export type ClutchModel = {
  /** Pedal travel (1 = to the floor) where the plates start to touch, and where they are fully pressed. */
  readonly biteFromPedal: number
  readonly biteFullPedal: number
  /** What the pressed plates hold, as a multiple of the engine's peak torque. */
  readonly capacityShareOfPeakTorque: number
  /** Without the clutch a gear only goes in when both sides turn this close to each other. */
  readonly gearMatchRpm: number
}

/** 0 (open) to 1 (fully pressed): pressure builds slowly at first, so the bite point can be felt. */
export function clutchEngagement(pedal: number, model: ClutchModel): number {
  const travelled = (model.biteFromPedal - pedal) / (model.biteFromPedal - model.biteFullPedal)
  return clamp(travelled, 0, 1) ** 2
}

/** The car's mass as a flywheel on the crank; infinite in neutral never happens, the clutch is open then. */
export function carInertiaAtCrankKgM2(massKg: number, radiusM: number, ratio: number, efficiency: number) {
  return (massKg * radiusM ** 2) / (ratio ** 2 * efficiency)
}

export type CrankStep = {
  readonly crankRadPerS: number
  /** Where the crank would be if it turned with the wheels; negative when the car rolls against its gear. */
  readonly wheelRadPerS: number
  readonly combustionNm: number
  /** Friction and pumping: always against the rotation, never past a standstill. */
  readonly dragNm: number
  readonly clutchCapacityNm: number
  /** What the driven tyres hold, seen at the crank. Past it the wheels spin and the engine runs free. */
  readonly tyreCapacityNm: number
  readonly crankInertiaKgM2: number
  readonly carInertiaKgM2: number
  readonly dtS: number
}

export type CrankResult = {
  readonly crankRadPerS: number
  /** Torque that reaches the wheels through the clutch; negative when the wheels drive the engine. */
  readonly clutchNm: number
  /** What the clutch would have passed with endless tyre grip. */
  readonly askedNm: number
}

export function stepCrank(step: CrankStep): CrankResult {
  const { crankInertiaKgM2, carInertiaKgM2, dtS } = step
  const fired = step.crankRadPerS + (step.combustionNm / crankInertiaKgM2) * dtS
  const dragged = Math.sign(fired) * Math.max(0, Math.abs(fired) - (step.dragNm / crankInertiaKgM2) * dtS)

  // Torque that brings crank and wheels to one speed by the end of this step.
  const lockingNm = (dragged - step.wheelRadPerS) / (dtS * (1 / crankInertiaKgM2 + 1 / carInertiaKgM2))
  const askedNm = clamp(lockingNm, -step.clutchCapacityNm, step.clutchCapacityNm)
  const clutchNm = clamp(askedNm, -step.tyreCapacityNm, step.tyreCapacityNm)
  return { crankRadPerS: dragged - (clutchNm / crankInertiaKgM2) * dtS, clutchNm, askedNm }
}

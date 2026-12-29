import type { SurfaceId } from '../sim'

// What the car is doing right now, written by the physics and read by everything that only shows it: the
// camera, dust, skid marks, brake lights and road noise. Mutable on purpose: it changes every step.

export type WheelContact = {
  isInContact: boolean
  x: number
  y: number
  z: number
  /** Past 1 the tyre slides sideways or drags. */
  slipShare: number
  /** 0–1: how much faster the wheel spins than the car moves; negative when the engine drags it. */
  wheelspin: number
  isLocked: boolean
  surface: SurfaceId
}

const wheelAtRest = (): WheelContact => ({
  isInContact: false,
  x: 0,
  y: 0,
  z: 0,
  slipShare: 0,
  wheelspin: 0,
  isLocked: false,
  surface: 'asphalt',
})

export const carMotion = {
  brakeTempC: 20,
  speedMs: 0,
  /** Smoothed acceleration along the car and to its right, for the camera and the driver's head. */
  accelerationMs2: 0,
  sideAccelerationMs2: 0,
  steerRad: 0,
  isBraking: false,
  /** 0–1: the engine labours at too few revs and shakes the car. */
  lugging: 0,
  /** Hardest landing not yet heard, as a change of vertical speed; the sound takes it and resets it. */
  bumpMs: 0,
  /** Change of vertical speed in the last physics step: what the cargo feels. */
  joltMs: 0,
  /** Where the engine is in the world, and how badly it steams and smokes, 0–1. */
  engine: { x: 0, y: 0, z: 0, steam: 0, smoke: 0 },
  wheels: [wheelAtRest(), wheelAtRest(), wheelAtRest(), wheelAtRest()] as const,
}

/** Parked: called when the car leaves the road, so in the garage nothing spins, leans or steams. */
export function parkCar(): void {
  Object.assign(carMotion, {
    brakeTempC: 20,
    speedMs: 0,
    accelerationMs2: 0,
    sideAccelerationMs2: 0,
    steerRad: 0,
    isBraking: false,
    lugging: 0,
    bumpMs: 0,
    joltMs: 0,
  })
  Object.assign(carMotion.engine, { steam: 0, smoke: 0 })
  for (const wheel of carMotion.wheels) Object.assign(wheel, wheelAtRest())
}

import { describe, expect, it } from 'vitest'
import { vehicleData } from '../../src/data'
import { peakSlipAngleRad, steerAngleRad, steerLockRad, tyreForce, type WheelMotion } from '../../src/sim'
import { G_M_PER_S2, kmhToMs } from '../../src/sim/constants'

const model = vehicleData.handling
const STEP_S = 1 / 60
const WHEEL_MASS_KG = 150
const ROLLING: WheelMotion = {
  alongMs: 20,
  sideMs: 0,
  loadN: WHEEL_MASS_KG * G_M_PER_S2,
  massShareKg: WHEEL_MASS_KG,
  slopeAlongN: 0,
  slopeSideN: 0,
}
const COAST = { driveForceN: 0, brakeForceN: 0, isLocked: false, isRear: false }
const GRIP = vehicleData.surfaces.asphalt.grip

const force = (motion: Partial<WheelMotion>, demand = COAST, ground: 'asphalt' | 'dirt' = 'asphalt') =>
  tyreForce({ ...ROLLING, ...motion }, demand, GRIP, ground, STEP_S, model)

describe('tyres', () => {
  it('push back against a sideways slide, evenly to both sides', () => {
    expect(force({ sideMs: 1 }).sideN).toBeLessThan(0)
    expect(force({ sideMs: -1 }).sideN).toBeCloseTo(-force({ sideMs: 1 }).sideN)
  })

  it('grip most at the peak slip angle and let go a little past it', () => {
    const peakSideMs = 20 * Math.tan(peakSlipAngleRad(model.lateralCurves.asphalt))
    const peakN = Math.abs(force({ sideMs: peakSideMs }).sideN)
    expect(Math.abs(force({ sideMs: peakSideMs / 3 }).sideN)).toBeLessThan(peakN)
    expect(Math.abs(force({ sideMs: 20 }).sideN)).toBeLessThan(peakN)
    expect(Math.abs(force({ sideMs: 20 }).sideN)).toBeGreaterThan(peakN * 0.6)
  })

  it('slide at wider angles on dirt than on tarmac', () => {
    const { asphalt, dirt } = model.lateralCurves
    expect(peakSlipAngleRad(dirt)).toBeGreaterThan(peakSlipAngleRad(asphalt) * 1.3)
  })

  it('corner weaker while they brake', () => {
    const braking = { ...COAST, brakeForceN: 1e4 }
    expect(Math.abs(force({ sideMs: 3 }, braking).sideN)).toBeLessThan(Math.abs(force({ sideMs: 3 }).sideN))
  })

  it('never pull harder than grip times load', () => {
    const { alongN } = force({}, { ...COAST, driveForceN: 1e5 })
    expect(alongN).toBeCloseTo(GRIP * ROLLING.loadN)
  })

  it('a locked wheel drags against the slide, whichever way it points', () => {
    const { alongN, sideN } = force({ alongMs: 10, sideMs: 10 }, { ...COAST, isLocked: true })
    expect(alongN).toBeCloseTo(sideN)
    expect(Math.hypot(alongN, sideN)).toBeCloseTo(GRIP * ROLLING.loadN * model.lockedGripShare)
  })

  it('hold a braked car still on a slope', () => {
    const slopeAlongN = -200
    const held = force({ alongMs: 0, slopeAlongN }, { ...COAST, brakeForceN: 1e4 })
    expect(held.alongN).toBeCloseTo(-slopeAlongN)
  })

  it('an airborne wheel does nothing', () => {
    const { alongN, sideN } = force({ loadN: 0, sideMs: 5 }, { ...COAST, driveForceN: 1000 })
    expect(Math.abs(alongN) + Math.abs(sideN)).toBe(0)
  })
})

describe('steering', () => {
  const lockAt = (speedKmh: number) => steerLockRad(kmhToMs(speedKmh), 2.2, GRIP, 'asphalt', model)

  it('turns the wheels fully when parking and less the faster the car goes', () => {
    expect(lockAt(5)).toBe(model.maxSteerRad)
    expect(lockAt(60)).toBeLessThan(lockAt(30))
    expect(lockAt(140)).toBeLessThan(lockAt(60))
  })

  it('never shrinks to nothing: at top speed the front tyres still bite', () => {
    const peakRad = peakSlipAngleRad(model.lateralCurves.asphalt)
    expect(lockAt(160)).toBeGreaterThan(peakRad * model.lockSlipShare)
  })

  it('holding the turn in a deep slide asks for less lock than in a small one', () => {
    const driverPart = (sideMs: number) =>
      steerAngleRad(1, 0.3, 15, sideMs, 'asphalt', model) -
      steerAngleRad(0, 0.3, 15, sideMs, 'asphalt', model)
    expect(driverPart(-6)).toBeLessThan(driverPart(-2))
  })

  it('with hands off, the front wheels turn into a slide', () => {
    expect(steerAngleRad(0, 0.3, 15, 5, 'asphalt', model)).toBeGreaterThan(0)
    expect(steerAngleRad(0, 0.3, 15, -5, 'asphalt', model)).toBeLessThan(0)
    expect(steerAngleRad(0, 0.3, 15, 0, 'asphalt', model)).toBe(0)
  })
})

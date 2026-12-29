import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import {
  type Car,
  type DriveInput,
  type DrivetrainState,
  type DrivingConditions,
  engineStats,
  startDrivetrain,
  stepDrivetrain,
  vehicleMassKg,
  vehiclePerformance,
} from '../../src/sim'
import { msToKmh } from '../../src/sim/constants'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

const { idleRpm } = gameData.standModel
const air = gameData.environment.airTempC
const ASPHALT: DrivingConditions = { cargoKg: 0, ...vehicleData.surfaces.asphalt }
const STEP_S = 0.02

function car(engine: ReferenceEngineBuild, brakes: Car['brakes'] = 'disc'): Car {
  return {
    engine: engineStats(referenceBuild(engine), gameData, gameData.environment),
    chassis: { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
    brakes,
    cargoKg: 0,
  }
}

/** A straight-line run: integrates speed from the drivetrain's forces, like the world does in 3D. */
function run(
  c: Car,
  input: DriveInput,
  seconds: number,
  from = { speedMs: 0, state: startDrivetrain(air, idleRpm) },
) {
  const massKg = vehicleMassKg(c.engine, c.chassis, c.cargoKg, vehicleData)
  let { speedMs, state } = from
  let maxRpm = 0
  for (let t = 0; t < seconds; t += STEP_S) {
    const step = stepDrivetrain(
      state,
      input,
      speedMs,
      STEP_S,
      c,
      ASPHALT,
      idleRpm,
      air,
      vehicleData,
      vehicleData.driving,
    )
    state = step.state
    const { driveForceN, brakeForceN, resistanceN } = step.output
    const along = Math.sign(speedMs) || Math.sign(driveForceN)
    const decelerationN = (resistanceN + brakeForceN) * along
    speedMs += ((driveForceN - decelerationN) / massKg) * STEP_S
    if (brakeForceN > 0 && Math.abs(speedMs) < 0.05) speedMs = 0
    maxRpm = Math.max(maxRpm, state.engineRpm)
  }
  return { speedMs, state, maxRpm }
}

const FULL: DriveInput = { throttle: 1, brake: 0, steer: 0 }
const BRAKE: DriveInput = { throttle: 0, brake: 1, steer: 0 }

describe('driving', () => {
  it('top speed on the straight matches the garage number', () => {
    const inline4 = car({ block: 'inline4' })
    const garage = vehiclePerformance(inline4.engine, inline4.chassis, ASPHALT, vehicleData)
    const driven = msToKmh(run(inline4, FULL, 90).speedMs)
    expect(Math.abs(driven - garage.topSpeedKmh) / garage.topSpeedKmh).toBeLessThan(0.05)
  })

  it('the automatic gearbox works up through the gears and never runs past the redline', () => {
    // The road box's 5th is an overdrive: the inline four makes top speed in 4th, as it should.
    const inline4 = car({ block: 'inline4' })
    const { state, maxRpm } = run(inline4, FULL, 60)
    expect(state.gear).toBeGreaterThanOrEqual(4)
    expect(maxRpm).toBeLessThanOrEqual(inline4.engine.redlineRpm)
  })

  it('it shifts up before the rev limiter even when peak power sits at the redline (old pistons)', () => {
    const lowRedline = car({ block: 'inline4', pistons: 'old' })
    const { state, maxRpm } = run(lowRedline, FULL, 20)
    expect(state.gear).toBeGreaterThan(2)
    expect(maxRpm).toBeLessThan(lowRedline.engine.redlineRpm)
  })

  it('it shifts down again when the car slows', () => {
    const inline4 = car({ block: 'inline4' })
    const fast = run(inline4, FULL, 40)
    const slowed = run(inline4, { throttle: 0.2, brake: 0.6, steer: 0 }, 4, fast)
    expect(slowed.state.gear).toBeLessThan(fast.state.gear)
  })

  it('the Rattler is clearly slower than the inline four', () => {
    const rattler = msToKmh(run(car({ block: 'single', pistons: 'old', cooling: 'S' }), FULL, 60).speedMs)
    const inline4 = msToKmh(run(car({ block: 'inline4' }), FULL, 60).speedMs)
    expect(inline4).toBeGreaterThan(rattler * 1.4)
  })

  it('holding the brake at a standstill reverses, at a crawl', () => {
    const { speedMs, state } = run(car({ block: 'inline4' }), BRAKE, 6)
    expect(state.gear).toBe(-1)
    expect(speedMs).toBeLessThan(0)
    expect(msToKmh(-speedMs)).toBeLessThanOrEqual(vehicleData.driving.maxReverseKmh + 1)
  })

  it('hard braking from speed heats drum brakes more than discs', () => {
    const stopsFromSpeed = (brakes: Car['brakes']) => {
      const c = car({ block: 'inline4' }, brakes)
      let from: { speedMs: number; state: DrivetrainState } = {
        speedMs: 0,
        state: startDrivetrain(air, idleRpm),
      }
      for (let lap = 0; lap < 8; lap++) {
        from = run(c, FULL, 12, from)
        from = run(c, BRAKE, 3, { ...from, speedMs: Math.max(from.speedMs, 0) })
        from = { ...from, speedMs: 0, state: { ...from.state, gear: 1 } }
      }
      return from.state.brakeTempC
    }
    const drum = stopsFromSpeed('drum')
    const disc = stopsFromSpeed('disc')
    expect(drum).toBeGreaterThan(disc)
    expect(drum).toBeGreaterThan(air + 150)
  })

  it('hot brakes stop weaker than cold ones', () => {
    const c = car({ block: 'inline4' }, 'drum')
    const brakeAt = (brakeTempC: number) =>
      stepDrivetrain(
        { ...startDrivetrain(air, idleRpm), brakeTempC },
        BRAKE,
        20,
        STEP_S,
        c,
        ASPHALT,
        idleRpm,
        air,
        vehicleData,
        vehicleData.driving,
      ).output.brakeForceN
    expect(brakeAt(vehicleData.brakes.drum.failTempC)).toBeLessThan(brakeAt(air) * 0.6)
  })
})

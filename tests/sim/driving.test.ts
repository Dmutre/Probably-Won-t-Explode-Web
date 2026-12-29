import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import {
  type Car,
  type DriveEnvironment,
  type DriveInput,
  type DrivetrainState,
  type DrivingConditions,
  driveEnvironment,
  engineStats,
  startDrivetrain,
  stepDrivetrain,
  type Transmission,
  vehicleMassKg,
  vehiclePerformance,
} from '../../src/sim'
import { msToKmh } from '../../src/sim/constants'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

const { idleRpm } = gameData.standModel
const HANDS_OFF = { shift: 0, clutch: 0, isStarting: false } as const
const air = gameData.environment.airTempC
const ASPHALT: DrivingConditions = { cargoKg: 0, ...vehicleData.surfaces.asphalt }
const STEP_S = 0.02

function env(engine: Car['engine'], transmission: Transmission): DriveEnvironment {
  return driveEnvironment(engine, gameData, transmission)
}

function car(engine: ReferenceEngineBuild, brakes: Car['brakes'] = 'disc'): Car {
  return {
    engine: engineStats(referenceBuild(engine), gameData, gameData.environment),
    chassis: { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
    brakes,
    cargoKg: 0,
  }
}

type Run = { speedMs: number; state: DrivetrainState; maxRpm: number }

/** A straight-line run: integrates speed from the drivetrain's forces, like the world does in 3D. */
function run(
  c: Car,
  input: DriveInput,
  seconds: number,
  transmission: Transmission = 'automatic',
  from: Partial<Run> = {},
): Run {
  const massKg = vehicleMassKg(c.engine, c.chassis, c.cargoKg, vehicleData)
  let speedMs = from.speedMs ?? 0
  let state = from.state ?? startDrivetrain(air, idleRpm)
  let maxRpm = 0
  let shift = input.shift
  for (let t = 0; t < seconds; t += STEP_S) {
    const step = stepDrivetrain(
      state,
      { ...input, shift },
      speedMs,
      STEP_S,
      c,
      ASPHALT,
      env(c.engine, transmission),
      vehicleData,
      vehicleData.driving,
    )
    shift = 0
    state = step.state
    const { driveForceN, brakeForceN, resistanceN } = step.output
    const along = Math.sign(speedMs) || Math.sign(driveForceN)
    speedMs += ((driveForceN - (resistanceN + brakeForceN) * along) / massKg) * STEP_S
    if (brakeForceN > 0 && Math.abs(speedMs) < 0.05) speedMs = 0
    maxRpm = Math.max(maxRpm, state.engineRpm)
  }
  return { speedMs, state, maxRpm }
}

const FULL: DriveInput = { throttle: 1, brake: 0, ...HANDS_OFF }
const COAST: DriveInput = { throttle: 0, brake: 0, ...HANDS_OFF }
const BRAKE: DriveInput = { throttle: 0, brake: 1, ...HANDS_OFF }

describe('automatic gearbox', () => {
  it('top speed on the straight matches the garage number', () => {
    const inline4 = car({ block: 'inline4' })
    const garage = vehiclePerformance(inline4.engine, inline4.chassis, ASPHALT, vehicleData)
    const driven = msToKmh(run(inline4, FULL, 90).speedMs)
    expect(Math.abs(driven - garage.topSpeedKmh) / garage.topSpeedKmh).toBeLessThan(0.05)
  })

  it('works up through the gears and never runs past the redline', () => {
    // The road box's 5th is an overdrive: the inline four makes top speed in 4th, as it should.
    const inline4 = car({ block: 'inline4' })
    const { state, maxRpm } = run(inline4, FULL, 60)
    expect(state.gear).toBeGreaterThanOrEqual(4)
    expect(maxRpm).toBeLessThanOrEqual(inline4.engine.redlineRpm)
  })

  it('shifts up before the rev limiter even when peak power sits at the redline (old pistons)', () => {
    const lowRedline = car({ block: 'inline4', pistons: 'old' })
    const { state, maxRpm } = run(lowRedline, FULL, 20)
    expect(state.gear).toBeGreaterThan(2)
    expect(maxRpm).toBeLessThan(lowRedline.engine.redlineRpm)
  })

  it('shifts down again when the car slows', () => {
    const inline4 = car({ block: 'inline4' })
    const fast = run(inline4, FULL, 40)
    const slowed = run(inline4, { ...COAST, throttle: 0.2, brake: 0.6 }, 4, 'automatic', fast)
    expect(slowed.state.gear).toBeLessThan(fast.state.gear)
  })

  it('holding the brake at a standstill reverses, at a crawl', () => {
    const { speedMs, state } = run(car({ block: 'inline4' }), BRAKE, 6)
    expect(state.gear).toBe(-1)
    expect(speedMs).toBeLessThan(0)
    expect(msToKmh(-speedMs)).toBeLessThanOrEqual(vehicleData.driving.maxReverseKmh + 1)
  })

  it('never gets stuck in reverse: stopped, the throttle selects first and drives forward', () => {
    const inline4 = car({ block: 'inline4' })
    const reversing = run(inline4, BRAKE, 3)
    const stopped = run(inline4, { ...COAST, throttle: 1 }, 1.5, 'automatic', reversing)
    const forward = run(inline4, FULL, 3, 'automatic', stopped)
    expect(forward.state.gear).toBeGreaterThanOrEqual(1)
    expect(forward.speedMs).toBeGreaterThan(3)
  })
})

describe('brakes', () => {
  it('hard braking from speed heats drum brakes more than discs', () => {
    const stopsFromSpeed = (brakes: Car['brakes']) => {
      const c = car({ block: 'inline4' }, brakes)
      let from: Partial<Run> = {}
      for (let lap = 0; lap < 8; lap++) {
        const fast = run(c, FULL, 12, 'automatic', from)
        const stopped = run(c, { ...COAST, brake: 1 }, 3, 'automatic', {
          ...fast,
          speedMs: Math.max(fast.speedMs, 0),
        })
        from = { speedMs: 0, state: { ...stopped.state, gear: 1 } }
      }
      return from.state?.brakeTempC ?? air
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
        env(c.engine, 'manual'),
        vehicleData,
        vehicleData.driving,
      ).output.brakeForceN
    expect(brakeAt(vehicleData.brakes.drum.failTempC)).toBeLessThan(brakeAt(air) * 0.6)
  })

  it('the Rattler is clearly slower than the inline four', () => {
    const rattler = msToKmh(run(car({ block: 'single', pistons: 'old', cooling: 'S' }), FULL, 60).speedMs)
    const inline4 = msToKmh(run(car({ block: 'inline4' }), FULL, 60).speedMs)
    expect(inline4).toBeGreaterThan(rattler * 1.4)
  })
})

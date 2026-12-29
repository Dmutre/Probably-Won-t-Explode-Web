import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import {
  type Car,
  type DriveEnvironment,
  type DriveInput,
  type DrivetrainState,
  type DrivingConditions,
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
const air = gameData.environment.airTempC
const ASPHALT: DrivingConditions = { cargoKg: 0, ...vehicleData.surfaces.asphalt }
const STEP_S = 0.02

function env(transmission: Transmission): DriveEnvironment {
  const { engineBrakeNmPerLitre, frictionNmPerLitrePerKrpm } = gameData.standModel
  return { idleRpm, airTempC: air, engineBrakeNmPerLitre, frictionNmPerLitrePerKrpm, transmission }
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
      env(transmission),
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

const FULL: DriveInput = { throttle: 1, brake: 0, steer: 0, shift: 0 }
const COAST: DriveInput = { throttle: 0, brake: 0, steer: 0, shift: 0 }
const BRAKE: DriveInput = { throttle: 0, brake: 1, steer: 0, shift: 0 }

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

describe('manual gearbox', () => {
  it('stays in the gear it is in: first gear runs up to the rev limiter', () => {
    const inline4 = car({ block: 'inline4' })
    const { state, maxRpm } = run(inline4, FULL, 10, 'manual')
    expect(state.gear).toBe(1)
    expect(maxRpm).toBeGreaterThanOrEqual(inline4.engine.redlineRpm * 0.98)
  })

  it('shifting up drops the rpm and pulls on to a higher speed', () => {
    const inline4 = car({ block: 'inline4' })
    const first = run(inline4, FULL, 4, 'manual')
    const second = run(inline4, { ...FULL, shift: 1 }, 4, 'manual', first)
    expect(second.state.gear).toBe(2)
    expect(second.speedMs).toBeGreaterThan(first.speedMs)
  })

  it('in neutral the engine revs freely with the throttle and falls back to idle without it', () => {
    const inline4 = car({ block: 'inline4' })
    const neutral = run(inline4, { ...COAST, shift: -1 }, 0.1, 'manual')
    expect(neutral.state.gear).toBe(0)
    const revved = run(inline4, FULL, 0.6, 'manual', neutral)
    expect(revved.state.engineRpm).toBeGreaterThan(3000)
    expect(revved.speedMs).toBe(0)
    const settled = run(inline4, COAST, 3, 'manual', revved)
    expect(settled.state.engineRpm).toBeLessThan(idleRpm * 1.1)
  })

  it('off the throttle in gear, engine braking slows the car more than coasting in neutral', () => {
    const inline4 = car({ block: 'inline4' })
    const fast = run(inline4, FULL, 3, 'manual')
    const inGear = run(inline4, COAST, 3, 'manual', fast)
    const inNeutral = run(inline4, { ...COAST, shift: -1 }, 3, 'manual', fast)
    expect(inGear.speedMs).toBeLessThan(inNeutral.speedMs)
  })

  it('pulling away in top gear lugs: far slower off the line than in first', () => {
    const inline4 = car({ block: 'inline4' })
    let topGear: Partial<Run> = {}
    for (const _ of [1, 2, 3, 4]) topGear = run(inline4, { ...COAST, shift: 1 }, 0.3, 'manual', topGear)
    const lugging = run(inline4, FULL, 3, 'manual', topGear)
    const first = run(inline4, FULL, 3, 'manual')
    expect(lugging.state.gear).toBe(5)
    expect(lugging.speedMs).toBeLessThan(first.speedMs * 0.6)
  })

  it('reverse only goes in at a standstill', () => {
    const inline4 = car({ block: 'inline4' })
    const rolling = run(inline4, FULL, 2, 'manual')
    const neutral = run(inline4, { ...COAST, shift: -1 }, 0.1, 'manual', rolling)
    const refused = run(inline4, { ...COAST, shift: -1 }, 0.1, 'manual', neutral)
    expect(refused.state.gear).toBe(0)
    const stopped = run(inline4, BRAKE, 5, 'manual', refused)
    const reverse = run(inline4, { ...COAST, shift: -1 }, 0.1, 'manual', stopped)
    expect(reverse.state.gear).toBe(-1)
  })

  it('a downshift at speed screams the engine up to the limiter', () => {
    const inline4 = car({ block: 'inline4' })
    let state = run(inline4, FULL, 3, 'manual')
    for (const _ of [1, 2]) state = run(inline4, { ...FULL, shift: 1 }, 3, 'manual', state)
    const third = state
    const downshifted = run(
      inline4,
      { ...COAST, shift: -1 },
      0.5,
      'manual',
      run(inline4, { ...COAST, shift: -1 }, 0.3, 'manual', third),
    )
    expect(downshifted.state.gear).toBe(1)
    expect(downshifted.state.engineRpm).toBeGreaterThan(third.state.engineRpm)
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
        env('manual'),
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

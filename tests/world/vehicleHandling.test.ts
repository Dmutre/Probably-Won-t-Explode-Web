import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import { engineStats, type SurfaceId, stoppingDistanceM, vehiclePerformance } from '../../src/sim'
import { referenceBuild } from '../sim/referenceBuild'
import { createTestDrive, type Sample } from './testDrive'

// How the buggy with the inline four behaves in Rapier. These are the limits of "pleasant to drive": tune
// src/data/vehicle.json "handling" freely inside them.

const ground = vi.hoisted(() => ({ surface: 'asphalt' }))
vi.mock('../../src/world/testGround', () => ({ surfaceAt: () => ground.surface }))

const last = (samples: readonly Sample[]): Sample => {
  const sample = samples.at(-1)
  if (!sample) throw new Error('The drive produced no samples')
  return sample
}
const widestSlideDeg = (samples: readonly Sample[]) => Math.max(...samples.map((s) => Math.abs(s.slideDeg)))

async function on(surface: SurfaceId, slopePercent = 0) {
  ground.surface = surface
  return createTestDrive(surface, slopePercent)
}

beforeEach(() => {
  ground.surface = 'asphalt'
})

describe('springs', () => {
  it('settle within a second of being dropped, without bouncing on', async () => {
    const car = await on('asphalt')
    car.drive({}, 1)
    const heights = car.drive({}, 1).map((s) => s.heightM)
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.005)
  })

  it('lean the car out of the corner, a few degrees', async () => {
    const car = await on('asphalt')
    car.reach(60)
    const { rollDeg } = last(car.drive({ steer: 1, throttle: 0.4 }, 1))
    expect(rollDeg).toBeGreaterThan(1.5)
    expect(rollDeg).toBeLessThan(8)
  })
})

describe.each(['asphalt', 'flatDirt'] as const)('steering on %s', (surface) => {
  it.each([
    [60, 0],
    [60, 1],
    [120, 0],
    [120, 1],
  ])(
    'full lock at %i km/h with throttle %i turns the car and does not spin it',
    async (speedKmh, throttle) => {
      const car = await on(surface)
      car.reach(speedKmh)
      const turning = car.drive({ steer: 1, throttle }, 2)
      expect(last(turning).headingDeg).toBeGreaterThan(20)
      expect(widestSlideDeg(turning)).toBeLessThan(25)
      const straightened = last(car.drive({ throttle }, 1))
      expect(Math.abs(straightened.slideDeg)).toBeLessThan(2)
      expect(Math.abs(straightened.yawRateDegS)).toBeLessThan(3)
    },
  )

  it('the handbrake throws the tail out, and letting go catches it', async () => {
    const car = await on(surface)
    car.reach(60)
    expect(widestSlideDeg(car.drive({ steer: 1, isHandbrake: true }, 0.8))).toBeGreaterThan(20)
    expect(Math.abs(last(car.drive({ throttle: 0.5 }, 1.5)).slideDeg)).toBeLessThan(3)
  })
})

describe('the garage numbers hold on the road', () => {
  const engine = engineStats(referenceBuild({ block: 'inline4' }), gameData, gameData.environment)

  it('0–60 km/h', async () => {
    const garage = vehiclePerformance(
      engine,
      { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
      { cargoKg: 0, ...vehicleData.surfaces.asphalt },
      vehicleData,
    )
    const car = await on('asphalt')
    const driven = car.drive({ throttle: 1 }, 8).find((s) => s.speedKmh >= 60)
    expect(driven?.timeS).toBeGreaterThan((garage.zeroTo60S ?? 0) * 0.9)
    expect(driven?.timeS).toBeLessThan((garage.zeroTo60S ?? 0) * 1.2)
  })

  it('stopping distance, in a straight line', async () => {
    const car = await on('asphalt')
    car.reach(100)
    const from = car.sample()
    const stopped = car.drive({ brake: 1 }, 6).find((s) => s.speedKmh < 1)
    const expectedM = stoppingDistanceM(
      from.speedKmh,
      vehicleData.brakes.disc,
      vehicleData.surfaces.asphalt.grip,
      gameData.environment.airTempC,
      vehicleData.model,
    )
    const drivenM = (stopped?.z ?? 0) - from.z
    expect(Math.abs(drivenM - expectedM) / expectedM).toBeLessThan(0.12)
    expect(Math.abs(stopped?.x ?? 99)).toBeLessThan(0.5)
  })
})

it('the handbrake holds the car on the 15% ramp', async () => {
  const car = await on('asphalt', 15)
  car.drive({ isHandbrake: true }, 1)
  const from = car.sample()
  expect(Math.abs(last(car.drive({ isHandbrake: true }, 2)).z - from.z)).toBeLessThan(0.05)
})

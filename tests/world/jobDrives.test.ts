import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jobs } from '../../src/data'
import { cargoLoss, type JobId, type JobSpec } from '../../src/quests/job'
import { STARTER_CAR_PARTS } from '../../src/quests/shop'
import type { CarParts, SurfaceId, VehicleSetup } from '../../src/sim'
import { kmhToMs } from '../../src/sim/constants'
import type { ReferenceEngineBuild } from '../sim/referenceBuild'
import { createTestDrive, type Sample } from './testDrive'

// Every job, driven in Rapier with a car that manages it and one (or a driver) that does not.

const ground = vi.hoisted(() => ({ surface: 'asphalt' }))
vi.mock('../../src/world/testGround', () => ({ surfaceAt: () => ground.surface }))
beforeEach(() => {
  ground.surface = 'asphalt'
})

const RATTLER = { block: 'single', pistons: 'old', cooling: 'S' }
const TURBO_RATTLER = { block: 'single', pistons: 'std', cooling: 'M', boost: 'small' }
const INLINE_FOUR = { block: 'inline4' }
const START_Z_M = -20
const STEP_S = 1 / 60

function job(id: JobId): JobSpec {
  const found = jobs.find((spec) => spec.id === id)
  if (!found) throw new Error(`No job ${id}`)
  return found
}
function setup(spec: JobSpec, parts: Partial<CarParts> = {}): VehicleSetup {
  const { brakes, suspension, ...chassis } = { ...STARTER_CAR_PARTS, ...parts }
  return { chassis: { body: 'buggy', ...chassis }, brakes, suspension, cargoKg: spec.cargoKg }
}
async function start(
  spec: JobSpec,
  build: ReferenceEngineBuild,
  surface: SurfaceId,
  slopePercent = 0,
  parts: Partial<CarParts> = {},
) {
  ground.surface = surface
  return createTestDrive(surface, slopePercent, setup(spec, parts), build)
}
/** Flat out until this far down the road. */
async function secondsTo(spec: JobSpec, build: ReferenceEngineBuild) {
  const car = await start(spec, build, 'asphalt')
  const targetM = (spec.stops.at(-1)?.z ?? 0) - START_Z_M
  while (car.sample().z < targetM && car.sample().timeS < 90) car.drive({ throttle: 1 }, 0.1)
  return car.sample().timeS
}
/** How far up a 25% slope the car gets from a standstill in a while. */
async function climbM(build: ReferenceEngineBuild, parts: Partial<CarParts> = {}) {
  const car = await start(job('antenna'), build, 'asphalt', 25, parts)
  car.drive({ throttle: 1 }, 25)
  return car.sample().z
}
function lossOver(spec: JobSpec, samples: readonly Sample[]) {
  let loss = 0
  for (let i = 1; i < samples.length; i++) {
    const [before, now] = [samples[i - 1], samples[i]]
    if (!before || !now || !spec.fragility) continue
    const alongMs2 = kmhToMs(now.speedKmh - before.speedKmh) / STEP_S
    const acrossMs2 = kmhToMs(now.speedKmh) * ((now.yawRateDegS * Math.PI) / 180)
    const step = {
      x: 0,
      z: 0,
      speedKmh: now.speedKmh,
      accelerationMs2: Math.hypot(alongMs2, acrossMs2),
      joltMs: 0,
      isManual: false,
      hasStalled: false,
      hasBrokenDown: false,
    }
    loss += cargoLoss(spec.fragility, step, STEP_S)
  }
  return loss
}

describe('speed jobs', () => {
  it('medicine: the Rattler makes it flat out with time to stop, a dawdling driver does not', async () => {
    const medicine = job('medicine')
    const flatOutS = await secondsTo(medicine, RATTLER)
    expect(flatOutS).toBeLessThan((medicine.limitTimeS ?? 0) - 4)
    const metres = (medicine.stops[0]?.z ?? 0) - START_Z_M
    expect(metres / kmhToMs(45)).toBeGreaterThan(medicine.limitTimeS ?? 0)
  })

  it('race: the inline four beats Max, the Rattler does not', async () => {
    const race = job('race')
    expect(await secondsTo(race, INLINE_FOUR)).toBeLessThan((race.limitTimeS ?? 0) - 1)
    expect(await secondsTo(race, RATTLER)).toBeGreaterThan(race.limitTimeS ?? 0)
  })
})

describe('haul jobs', () => {
  it('planks: the Rattler pulls 100 kg through mud', async () => {
    const car = await start(job('planks'), RATTLER, 'mud')
    car.drive({ throttle: 1 }, 10)
    expect(car.sample().z).toBeGreaterThan(40)
  })

  it('antenna: low gears, a turbo or an inline four climb the hill; the stock Rattler does not', async () => {
    const hillM = 60
    expect(await climbM(RATTLER)).toBeLessThan(hillM / 2)
    expect(await climbM(RATTLER, { gearbox: 'low' })).toBeGreaterThan(hillM)
    expect(await climbM(TURBO_RATTLER)).toBeGreaterThan(hillM)
    expect(await climbM(INLINE_FOUR)).toBeGreaterThan(hillM)
  })

  it('pump: 4×4 with an inline four crosses the dunes, two driven wheels dig in', async () => {
    const reach = async (build: ReferenceEngineBuild, parts: Partial<CarParts>) => {
      const car = await start(job('pump'), build, 'softSand', 5, parts)
      car.drive({ throttle: 1 }, 10)
      return car.sample().z
    }
    expect(await reach(INLINE_FOUR, { drive: 'fourByFour' })).toBeGreaterThan(30)
    expect(await reach(INLINE_FOUR, {})).toBeLessThan(10)
    expect(await reach(RATTLER, {})).toBeLessThan(10)
  })
})

describe('careful jobs', () => {
  it.each(['milk', 'goat'] as const)('%s arrives after gentle driving, not after a wild one', async (id) => {
    const spec = job(id)
    const gentle = await start(spec, RATTLER, 'flatDirt')
    const calm = [
      ...gentle.drive({ throttle: 0.6 }, 10),
      ...gentle.drive({ throttle: 0.3, steer: 0.15 }, 4),
      ...gentle.drive({ brake: 0.25 }, 8),
    ]
    expect(lossOver(spec, calm)).toBeLessThan(0.1)

    const wild = await start(spec, INLINE_FOUR, 'flatDirt')
    const rough: Sample[] = []
    for (let i = 0; i < 4; i++) {
      rough.push(...wild.drive({ throttle: 1, steer: i % 2 ? 1 : -1 }, 3))
      rough.push(...wild.drive({ brake: 1 }, 1))
    }
    expect(lossOver(spec, rough)).toBeGreaterThan(1)
  })
})

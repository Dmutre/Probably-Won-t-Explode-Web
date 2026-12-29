import { beforeEach, describe, expect, it, vi } from 'vitest'
import { vehicleData } from '../../src/data'
import { CAR_PARTS, type CarSlot, restingSpringLengthM, wheelRadiusM, withCarPart } from '../../src/sim'
import { MOUNT_Y_M } from '../../src/world/chassisLayout'
import { CHASSIS_HALF_EXTENTS } from '../../src/world/vehiclePhysics'
import { createTestDrive, type Sample, STARTER_CAR } from './testDrive'

// Every part the garage offers, driven for real in Rapier with the inline four.

const ground = vi.hoisted(() => ({ surface: 'asphalt' }))
vi.mock('../../src/world/testGround', () => ({ surfaceAt: () => ground.surface }))
beforeEach(() => {
  ground.surface = 'asphalt'
})

const setups = (Object.keys(CAR_PARTS) as CarSlot[]).flatMap((slot) =>
  CAR_PARTS[slot].map((part) => [`${slot} ${part}`, withCarPart(STARTER_CAR, slot, part)] as const),
)
const widestSlideDeg = (samples: readonly Sample[]) => Math.max(...samples.map((s) => Math.abs(s.slideDeg)))

describe.each(setups)('the car with %s', (_, setup) => {
  it('stands as high as the garage draws it, with the clearance the garage shows', async () => {
    const car = await createTestDrive('asphalt', 0, setup)
    car.drive({}, 2)
    const drawnM =
      wheelRadiusM(setup.chassis, vehicleData) +
      restingSpringLengthM(setup.suspension, vehicleData) -
      MOUNT_Y_M
    expect(Math.abs(car.sample().heightM - drawnM)).toBeLessThan(0.02)
    const clearanceM =
      vehicleData.suspensions[setup.suspension].clearanceM *
      vehicleData.wheels[setup.chassis.wheels].clearanceMultiplier
    expect(Math.abs(car.sample().heightM - CHASSIS_HALF_EXTENTS[1] - clearanceM)).toBeLessThan(0.04)
  })

  it('takes a corner at 60 without spinning and brakes straight', async () => {
    const car = await createTestDrive('asphalt', 0, setup)
    car.reach(60)
    expect(widestSlideDeg(car.drive({ steer: 1, throttle: 0.5 }, 1.5))).toBeLessThan(30)
    car.drive({ throttle: 0.5 }, 1.5)
    const { headingDeg } = car.sample()
    // Held on, the automatic goes on into reverse, so only the way to the stop counts.
    const stopped = car.drive({ brake: 1 }, 4).find((s) => s.speedKmh < 1)
    expect(stopped).toBeDefined()
    expect(Math.abs((stopped?.headingDeg ?? 99) - headingDeg)).toBeLessThan(5)
  })
})

it('in soft sand 4×4 on mud tyres pulls away from two driven road tyres', async () => {
  ground.surface = 'softSand'
  const bogged = withCarPart(STARTER_CAR, 'tyres', 'road')
  const digger = withCarPart(withCarPart(STARTER_CAR, 'drive', 'fourByFour'), 'tyres', 'mud')
  const speeds = []
  for (const setup of [bogged, digger]) {
    const car = await createTestDrive('softSand', 0, setup)
    car.drive({ throttle: 1 }, 5)
    speeds.push(car.sample().speedKmh)
  }
  expect(speeds[0]).toBeLessThan(5)
  expect(speeds[1]).toBeGreaterThan(25)
})

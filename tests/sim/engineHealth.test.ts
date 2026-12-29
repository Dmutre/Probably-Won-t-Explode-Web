import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import { airflowShare } from '../../src/sim'
import { createManualDrive, ENGINES } from './manualDrive'
import type { ReferenceEngineBuild } from './referenceBuild'

const { warningTempC } = gameData.standModel
const SMALL_RADIATOR: ReferenceEngineBuild = { block: 'inline4', cooling: 'S' }

/** Pulls away and works up to fourth gear on full throttle. */
function flatOut(build: ReferenceEngineBuild) {
  const car = createManualDrive(build)
  car.hold({ isClutchDown: true, throttle: 1 }, 0.4)
  for (const seconds of [3, 4, 4, 4]) car.shift(1, 1, seconds)
  return car
}

describe('engine heat on the road', () => {
  it('a radiator that fits the engine holds at full speed for minutes', () => {
    const car = flatOut(ENGINES.inline4)
    car.hold({ throttle: 1 }, 120)
    expect(car.look().health.failure).toBeNull()
    expect(car.look().health.coolantTempC).toBeLessThan(warningTempC)
  })

  it('too small a radiator boils over flat out, after losing power as a warning', () => {
    const car = flatOut(SMALL_RADIATOR)
    car.hold({ throttle: 1 }, 40)
    expect(car.look()).toMatchObject({ isRunning: false, health: { failure: { cause: 'overheat' } } })
    expect(car.events.filter((event) => event === 'failed')).toHaveLength(1)
  })

  it('easing off in time saves the engine: the wind cools it', () => {
    const car = flatOut(SMALL_RADIATOR)
    while (car.look().health.coolantTempC < warningTempC) car.hold({ throttle: 1 }, 0.1)
    car.hold({ throttle: 0.2 }, 15)
    expect(car.look().health.failure).toBeNull()
    expect(car.look().health.coolantTempC).toBeLessThan(warningTempC)
  })

  it('spinning the wheels against the brakes boils even a healthy engine: no wind', () => {
    const car = createManualDrive(ENGINES.inline4)
    car.hold({ isClutchDown: true, throttle: 1 }, 0.4)
    car.shift(1, 1, 1)
    car.hold({ throttle: 1, brake: 0.6 }, 40)
    expect(car.look().speedKmh).toBe(0)
    expect(car.look().health.failure?.cause).toBe('overheat')
  })

  it('the fan is all a standing car has, and the radiator reaches its rating at speed', () => {
    const road = vehicleData.driving.engine
    expect(airflowShare(0, road)).toBe(road.fanShare)
    expect(airflowShare(road.ratedAirSpeedMs * 2, road)).toBe(1)
  })
})

describe('over-revving on the road', () => {
  it('a launch on the limiter does no harm, staying there for long does', () => {
    const car = createManualDrive(ENGINES.inline4)
    car.hold({ throttle: 1 }, 2.5)
    expect(car.look().health.failure).toBeNull()
    car.hold({ throttle: 1 }, 15)
    expect(car.look().health.failure?.cause).toBe('overrev')
  })

  it('a downshift two gears too low at speed breaks the pistons', () => {
    const car = flatOut(ENGINES.inline4)
    car.shift(-1, 0, 0)
    car.shift(-1, 0, 0)
    car.shift(-1, 0, 3)
    expect(car.look().health.failure).toEqual({ cause: 'overrev', brokenSlot: 'pistons' })
  })
})

it('a broken engine neither starts nor push-starts', () => {
  const car = createManualDrive(ENGINES.inline4, -15)
  car.hold({ throttle: 1 }, 20)
  car.hold({ isClutchDown: true, isStarting: true }, 3)
  expect(car.look().isRunning).toBe(false)
  car.shift(1, 0, 2)
  expect(car.look().isRunning).toBe(false)
})

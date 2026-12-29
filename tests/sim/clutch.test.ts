import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import { createManualDrive, ENGINES } from './manualDrive'

const { idleRpm } = gameData.standModel
const INLINE_FOUR = { block: 'inline4' } as const

/** Revs up with the clutch down, puts first in and lets the clutch up on full throttle. */
function launched(build: Parameters<typeof createManualDrive>[0], seconds: number) {
  const car = createManualDrive(build)
  car.hold({ isClutchDown: true, throttle: 1 }, 0.4)
  car.shift(1, 1, seconds)
  return car
}

describe('pulling away', () => {
  it.each(Object.entries(ENGINES))('%s stalls when the clutch is dropped at idle', (_, build) => {
    const car = createManualDrive(build)
    car.shift(1, 0, 2)
    expect(car.look()).toMatchObject({ isRunning: false, stallCause: 'launch' })
    expect(car.events).toEqual(['stalled'])
  })

  it.each(Object.entries(ENGINES))('%s drives off when it is revved first', (_, build) => {
    const { isRunning, speedKmh } = launched(build, 3).look()
    expect(isRunning).toBe(true)
    expect(speedKmh).toBeGreaterThan(20)
  })

  it('a clutch slipped with the foot saves a gentle start that stalls when it is just let go', () => {
    const gentle = { throttle: 0.3 }
    const dropped = createManualDrive(INLINE_FOUR)
    dropped.shift(1, gentle.throttle, 2)
    expect(dropped.look().isRunning).toBe(false)

    const slipped = createManualDrive(INLINE_FOUR)
    slipped.hold({ isClutchDown: true, ...gentle }, 0.3)
    slipped.shift(1, gentle.throttle, 0.25)
    for (let tap = 0; tap < 8; tap++) {
      slipped.hold({ isClutchDown: true, ...gentle }, 0.05)
      slipped.hold(gentle, 0.25)
    }
    slipped.hold(gentle, 1)
    expect(slipped.look().isRunning).toBe(true)
    expect(slipped.look().speedKmh).toBeGreaterThan(8)
  })
})

describe('gears', () => {
  it('first gear runs up to the rev limiter and bounces there', () => {
    const car = launched(INLINE_FOUR, 6)
    expect(car.look().gear).toBe(1)
    expect(car.look().maxRpm).toBeGreaterThanOrEqual(car.engine.redlineRpm)
    expect(car.look().maxRpm).toBeLessThan(car.engine.redlineRpm * 1.04)
  })

  it('shifting up drops the rpm and pulls on to a higher speed', () => {
    const car = launched(INLINE_FOUR, 4)
    const first = car.look()
    car.shift(1, 1, 1)
    expect(car.look().engineRpm).toBeLessThan(first.engineRpm)
    car.hold({ throttle: 1 }, 3)
    expect(car.look().gear).toBe(2)
    expect(car.look().speedKmh).toBeGreaterThan(first.speedKmh)
  })

  it('without the clutch the gears grind and stay where they are', () => {
    const car = launched(INLINE_FOUR, 3)
    car.lever(1)
    expect(car.look().gear).toBe(1)
    expect(car.events).toEqual(['gearGrind'])
  })

  it('reverse grinds on the move and goes in at a standstill', () => {
    const car = launched(INLINE_FOUR, 2)
    car.shift(-1, 0, 0.1)
    car.shift(-1, 0, 0.1)
    expect(car.look().gear).toBe(0)
    expect(car.events).toEqual(['gearGrind'])
    car.hold({ brake: 1 }, 4)
    car.shift(-1, 0, 0.1)
    expect(car.look().gear).toBe(-1)
  })

  it('off the throttle, engine braking slows the car more than coasting in neutral', () => {
    const inGear = launched(INLINE_FOUR, 3)
    inGear.hold({}, 2)
    const inNeutral = launched(INLINE_FOUR, 3)
    inNeutral.lever(-1)
    inNeutral.hold({}, 2)
    expect(inGear.look().speedKmh).toBeLessThan(inNeutral.look().speedKmh - 5)
  })

  it('in neutral the engine revs freely and falls back to idle', () => {
    const car = createManualDrive(INLINE_FOUR)
    car.hold({ throttle: 1 }, 0.6)
    expect(car.look().engineRpm).toBeGreaterThan(3000)
    expect(car.look().speedKmh).toBe(0)
    car.hold({}, 3)
    expect(Math.abs(car.look().engineRpm - idleRpm)).toBeLessThan(idleRpm * 0.1)
  })

  it('a downshift two gears too low throws the engine past the redline and drags the wheels', () => {
    const car = launched(INLINE_FOUR, 3)
    car.shift(1, 1, 3)
    car.shift(1, 1, 3)
    car.resetPeaks()
    const before = car.look().speedKmh
    car.shift(-1, 0, 0)
    car.shift(-1, 0, 2)
    expect(car.look().gear).toBe(1)
    expect(car.look().maxRpm).toBeGreaterThan(car.engine.redlineRpm)
    expect(car.look().maxTractionUse).toBeGreaterThan(1)
    expect(car.look().speedKmh).toBeLessThan(before)
  })
})

describe('stalling', () => {
  it('braking to a stop in gear kills the engine; holding the clutch saves it', () => {
    const careless = launched(INLINE_FOUR, 2)
    careless.hold({ brake: 1 }, 4)
    expect(careless.look()).toMatchObject({ isRunning: false, stallCause: 'stoppedInGear' })

    const careful = launched(INLINE_FOUR, 2)
    careful.hold({ brake: 1, isClutchDown: true }, 4)
    expect(careful.look().isRunning).toBe(true)
  })

  it('third gear at walking pace stalls the Rattler, while the diesel pulls out of it', () => {
    const crawlInThird = (build: Parameters<typeof createManualDrive>[0]) => {
      const car = launched(build, 2)
      car.shift(1, 0.5, 1)
      car.shift(1, 0.3, 0.5)
      while (car.look().speedKmh > 8) car.hold({ isClutchDown: true, brake: 0.5 }, 0.05)
      car.hold({ throttle: 1 }, 3)
      return car.look()
    }
    expect(crawlInThird(ENGINES.rattler)).toMatchObject({
      isRunning: false,
      stallCause: 'gearTooHigh',
    })
    expect(crawlInThird(ENGINES.diesel).isRunning).toBe(true)
  })
})

describe('starting again', () => {
  const stalled = (slopePercent = 0) => {
    const car = createManualDrive(INLINE_FOUR, slopePercent)
    car.shift(1, 0, 1)
    expect(car.look().isRunning).toBe(false)
    return car
  }

  it('the starter turns only with the clutch held or in neutral', () => {
    const car = stalled()
    car.hold({ isStarting: true }, 0.1)
    expect(car.events.at(-1)).toBe('starterBlocked')
    expect(car.look().crankingS).toBe(0)
    car.hold({ isStarting: true, isClutchDown: true }, 0.1)
    car.hold({ isClutchDown: true }, 3)
    expect(car.look().isRunning).toBe(true)
    expect(Math.abs(car.look().engineRpm - idleRpm)).toBeLessThan(idleRpm * 0.1)
  })

  it('rolling downhill and letting the clutch up push-starts it', () => {
    const car = stalled(-15)
    car.hold({ isClutchDown: true }, 3)
    expect(car.look().isRunning).toBe(false)
    car.hold({}, 1.5)
    expect(car.look().isRunning).toBe(true)
    expect(car.events.at(-1)).toBe('caught')
  })
})

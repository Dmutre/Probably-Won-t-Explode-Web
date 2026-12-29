import { beforeEach, describe, expect, it } from 'vitest'
import {
  costOf,
  engineItem,
  isReady,
  obtain,
  priceOf,
  STARTER_INVENTORY,
  STARTER_ITEMS,
  withBroken,
} from '../../src/quests/shop'
import { useCareerStore } from '../../src/store/careerStore'
import { useGameStore } from '../../src/store/gameStore'
import { NEW_GAME, parseSave } from '../../src/store/saveFormat'
import { useStandStore } from '../../src/store/standStore'

const RADIATOR = engineItem('cooling', 'M')
const rich = { ...STARTER_INVENTORY, washers: 1000 }

describe('buying and mending', () => {
  it('a part is paid for once and then stays on the shelf', () => {
    const bought = obtain(rich, RADIATOR)
    expect(bought?.washers).toBe(1000 - priceOf(RADIATOR))
    expect(bought && costOf(bought, RADIATOR)).toBe(0)
  })

  it('too few washers buy nothing', () => {
    expect(obtain({ ...STARTER_INVENTORY, washers: 1 }, RADIATOR)).toBeNull()
  })

  it('a broken part costs less to mend than to buy', () => {
    const owner = obtain(rich, RADIATOR)
    if (!owner) throw new Error('not bought')
    const broken = withBroken(owner, RADIATOR)
    expect(isReady(broken, RADIATOR)).toBe(false)
    expect(costOf(broken, RADIATOR)).toBeGreaterThan(0)
    expect(costOf(broken, RADIATOR)).toBeLessThan(priceOf(RADIATOR))
  })

  it('the starting car is always mended for free, so nobody gets stuck without one', () => {
    for (const item of STARTER_ITEMS)
      expect(obtain(withBroken({ ...STARTER_INVENTORY, washers: 0 }, item), item)).not.toBeNull()
  })
})

describe('the career', () => {
  beforeEach(() => useCareerStore.getState().restore(NEW_GAME))
  const career = () => useCareerStore.getState()

  it('a part the player cannot pay for does not go in', () => {
    career().fitCarPart('brakes', 'sport')
    expect(useGameStore.getState().vehicle.brakes).toBe('drum')
  })

  it('a diesel leaves its slots empty until diesel parts are bought, and the Rattler comes back whole', () => {
    useCareerStore.setState({ inventory: { ...STARTER_INVENTORY, washers: 430 } })
    career().fitBlock('diesel4')
    expect(useStandStore.getState().build).toMatchObject({ plugs: null, fuelSystem: null, pistons: 'old' })
    career().fitBlock('single')
    expect(useStandStore.getState().stats).not.toBeNull()
  })

  it('the free garage costs nothing and gives the own car back', () => {
    career().toggleFreeGarage()
    career().fitBlock('v8')
    career().fitCarPart('drive', 'fourByFour')
    expect(useStandStore.getState().build.block).toBe('v8')
    career().toggleFreeGarage()
    expect(useStandStore.getState().build).toEqual(NEW_GAME.build)
    expect(useGameStore.getState().vehicle.chassis.drive).toBe('twoWheel')
    expect(career().inventory).toEqual(NEW_GAME.inventory)
  })
})

describe('saves', () => {
  it('a save comes back as it was', () => {
    const save = {
      ...NEW_GAME,
      inventory: { washers: 77, owned: [...STARTER_ITEMS, RADIATOR], broken: [RADIATOR] },
      finishedJobs: ['milk'] as const,
      build: { ...NEW_GAME.build, cooling: null },
    }
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save)
  })

  it('unknown parts and nonsense are dropped, another version is refused', () => {
    const odd = {
      version: 1,
      inventory: { washers: -5, owned: ['engine.cam:laser'], broken: ['x'] },
      finishedJobs: ['moon'],
      build: { ...NEW_GAME.build, cam: 'laser' },
      carParts: { brakes: 'anchor' },
    }
    const read = parseSave(odd)
    expect(read?.inventory).toEqual({ washers: 0, owned: STARTER_ITEMS, broken: [] })
    expect(read?.build.cam).toBeNull()
    expect(read?.carParts).toEqual(NEW_GAME.carParts)
    expect(read?.finishedJobs).toEqual([])
    expect(parseSave({ version: 99 })).toBeNull()
    expect(parseSave(undefined)).toBeNull()
  })
})

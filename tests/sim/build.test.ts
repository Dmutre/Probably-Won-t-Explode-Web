import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import { completeBuild, moveToBlock, partOptions, type StandBuild, withPart } from '../../src/sim'

const RATTLER: StandBuild = {
  block: 'single',
  pistons: 'old',
  cam: 'uni',
  plugs: 'sparkNew',
  fuelSystem: 'carburettor',
  boost: 'none',
  exhaust: 'muffler',
  cooling: 'S',
}

describe('engine builds', () => {
  it('a diesel block only offers glow plugs', () => {
    expect(partOptions('plugs', 'diesel4', gameData)).toEqual(['glowNew', 'glowWorn'])
  })

  it('moving petrol parts onto the diesel swaps what does not fit and keeps the rest', () => {
    const diesel = moveToBlock(RATTLER, 'diesel4', gameData)
    expect(diesel.plugs).toBe('glowNew')
    expect(diesel.fuelSystem).toBe('injectionPump')
    expect(diesel.pistons).toBe('old')
    expect(diesel.cooling).toBe('S')
  })

  it('a build with an empty slot is not complete', () => {
    expect(completeBuild(withPart(RATTLER, 'plugs', null))).toBeNull()
    expect(completeBuild(RATTLER)).not.toBeNull()
  })
})

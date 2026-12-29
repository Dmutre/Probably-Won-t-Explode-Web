import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../src/data'
import en from '../src/i18n/en.json'
import uk from '../src/i18n/uk.json'
import { CAR_PARTS, CAR_SLOTS, FAILURE_CAUSES, fitsBlock } from '../src/sim'

const FUELS = ['petrol', 'diesel']
const allParts = Object.values(gameData.parts).flatMap((slot) => Object.values(slot))

describe('game data', () => {
  it('every block has a known fuel', () => {
    for (const block of Object.values(gameData.blocks)) expect(FUELS).toContain(block.fuel)
  })

  it('every part fuel restriction names a known fuel', () => {
    for (const part of allParts) for (const fuel of part.fuels ?? []) expect(FUELS).toContain(fuel)
  })

  it('every part name and description exists in English and Ukrainian', () => {
    for (const part of allParts) {
      for (const key of [part.nameKey, part.descKey]) {
        expect(en, key).toHaveProperty([key])
        expect(uk, key).toHaveProperty([key])
      }
    }
  })

  it('every failure cause has a hint in English and Ukrainian', () => {
    for (const cause of FAILURE_CAUSES) {
      expect(en).toHaveProperty([`failure.${cause}.hint`])
      expect(uk).toHaveProperty([`failure.${cause}.hint`])
    }
  })

  it('every block can fill every slot with at least one part', () => {
    for (const [blockId, block] of Object.entries(gameData.blocks)) {
      for (const [slot, options] of Object.entries(gameData.parts)) {
        const fitting = Object.values(options).filter((part) => fitsBlock(part, block))
        expect(fitting.length, `${blockId} ${slot}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('car parts', () => {
  it('every slot and part has its data and its text in English and Ukrainian', () => {
    const { gearboxes, drives, suspensions, wheels, tyres, brakes } = vehicleData
    const specs = { gearbox: gearboxes, drive: drives, suspension: suspensions, wheels, tyres, brakes }
    for (const slot of CAR_SLOTS) {
      expect(Object.keys(specs[slot]).sort()).toEqual([...CAR_PARTS[slot]].sort())
      for (const part of CAR_PARTS[slot]) {
        for (const key of [`car.${slot}.name`, `car.${slot}.${part}.name`, `car.${slot}.${part}.desc`]) {
          expect(en, key).toHaveProperty([key])
          expect(uk, key).toHaveProperty([key])
        }
      }
    }
  })
})

describe('sound data', () => {
  it('every block has a sound profile with a known starter recording', async () => {
    const { engineSoundProfiles, starterSamples } = await import('../src/audio/profiles')
    for (const block of Object.keys(gameData.blocks)) {
      const profile = engineSoundProfiles[block as keyof typeof engineSoundProfiles]
      expect(profile, block).toBeDefined()
      expect(Object.keys(starterSamples)).toContain(profile.starter.sample)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import {
  CAR_PARTS,
  type CarParts,
  type CarSlot,
  carNumbers,
  carParts,
  carWarnings,
  engineStats,
  type SurfaceId,
  withCarPart,
} from '../../src/sim'
import { STARTER_CAR } from '../world/testDrive'
import { ENGINES } from './manualDrive'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

const { airTempC } = gameData.environment
const engineOf = (build: ReferenceEngineBuild) =>
  engineStats(referenceBuild(build), gameData, gameData.environment)
const INLINE_FOUR = engineOf(ENGINES.inline4)
const RATTLER = engineOf(ENGINES.rattler)

function numbersWith<S extends CarSlot>(slot: S, part: CarParts[S], ground: SurfaceId = 'asphalt') {
  return carNumbers(INLINE_FOUR, withCarPart(STARTER_CAR, slot, part), ground, airTempC, vehicleData)
}
const warningsWith = (engine: typeof RATTLER, setup = STARTER_CAR, ground: SurfaceId = 'asphalt') =>
  carWarnings(engine, setup, ground, airTempC, vehicleData)

describe('fitting car parts', () => {
  it('changes only the chosen slot', () => {
    for (const slot of Object.keys(CAR_PARTS) as CarSlot[]) {
      for (const part of CAR_PARTS[slot]) {
        const changed = carParts(withCarPart(STARTER_CAR, slot, part))
        expect(changed).toEqual({ ...carParts(STARTER_CAR), [slot]: part })
      }
    }
  })
})

describe('the garage numbers', () => {
  it('road tyres win on asphalt and lose on sand', () => {
    expect(numbersWith('tyres', 'road').stoppingM).toBeLessThan(numbersWith('tyres', 'mud').stoppingM)
    expect(numbersWith('tyres', 'road', 'softSand').maxGradePercent).toBeLessThan(
      numbersWith('tyres', 'mud', 'softSand').maxGradePercent,
    )
  })

  it('4×4 climbs sand far better behind a strong engine', () => {
    expect(numbersWith('drive', 'fourByFour', 'softSand').maxGradePercent).toBeGreaterThan(
      numbersWith('drive', 'twoWheel', 'softSand').maxGradePercent + 10,
    )
  })

  it('bigger wheels and taller springs lift the car', () => {
    expect(numbersWith('wheels', 'large').clearanceM).toBeGreaterThan(numbersWith('wheels', 'std').clearanceM)
    expect(numbersWith('suspension', 'city').clearanceM).toBeLessThan(STARTER_CLEARANCE_M)
  })
})

const STARTER_CLEARANCE_M = vehicleData.suspensions.offRoad.clearanceM

describe('warnings before driving out', () => {
  it('drums behind the inline four burn, discs and the slow Rattler are fine', () => {
    expect(warningsWith(INLINE_FOUR, withCarPart(STARTER_CAR, 'brakes', 'drum'))).toContain('brakesFail')
    expect(warningsWith(INLINE_FOUR)).toEqual([])
    expect(warningsWith(RATTLER, withCarPart(STARTER_CAR, 'brakes', 'drum'))).toEqual([])
  })

  it('4×4 behind the Rattler is a mistake, behind the inline four it is not', () => {
    const fourByFour = withCarPart(STARTER_CAR, 'drive', 'fourByFour')
    expect(warningsWith(RATTLER, fourByFour)).toContain('weakForFourByFour')
    expect(warningsWith(INLINE_FOUR, fourByFour)).toEqual([])
  })

  it('says when the car will not even move', () => {
    const fourByFour = withCarPart(STARTER_CAR, 'drive', 'fourByFour')
    expect(warningsWith(RATTLER, fourByFour, 'softSand')).toContain('stuckHere')
  })
})

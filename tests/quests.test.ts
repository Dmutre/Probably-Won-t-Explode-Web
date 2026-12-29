import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../src/data'
import {
  brakeHeat,
  type Chassis,
  engineStats,
  type SurfaceId,
  vehicleMassKg,
  vehiclePerformance,
} from '../src/sim'
import { type ReferenceEngineBuild, referenceBuild } from './sim/referenceBuild'

// Quest thresholds from the GDD, each with a build that passes and one that doesn't.
// They become data-driven quests in stage 3; until then they guard the balance.

const RATTLER = { block: 'single', pistons: 'old', cooling: 'S' }
const INLINE_FOUR = { block: 'inline4' }
const DIESEL = { block: 'diesel4' }

function engine(build: ReferenceEngineBuild) {
  return engineStats(referenceBuild(build), gameData, gameData.environment)
}

function drive(
  build: ReferenceEngineBuild,
  chassis: Partial<Chassis> & Pick<Chassis, 'body' | 'gearbox'>,
  surface: SurfaceId,
  cargoKg = 0,
) {
  const full: Chassis = { drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain', ...chassis }
  return vehiclePerformance(engine(build), full, { cargoKg, ...vehicleData.surfaces[surface] }, vehicleData)
}

describe("quest 1: Granny Halya's milk, 60 kg to town", () => {
  it('the Rattler in a buggy gets there faster than 60 km/h', () => {
    expect(drive(RATTLER, { body: 'buggy', gearbox: 'road' }, 'flatDirt', 60).topSpeedKmh).toBeGreaterThan(60)
  })
})

describe('quest 2: water pump, at least 30 N·m and reliability 90', () => {
  it('the Rattler qualifies', () => {
    const rattler = engine(RATTLER)
    expect(rattler.peakTorqueNm).toBeGreaterThanOrEqual(30)
    expect(rattler.reliability).toBeGreaterThanOrEqual(90)
  })
})

describe('quest 3: antenna on the hill, 300 kg up 25%', () => {
  const pickup = { body: 'pickup', gearbox: 'low' } as const
  it('the inline four climbs it', () => {
    expect(drive(INLINE_FOUR, pickup, 'steepDirt', 300).maxGradePercent).toBeGreaterThanOrEqual(25)
  })
  it('the diesel climbs it', () => {
    expect(drive(DIESEL, pickup, 'steepDirt', 300).maxGradePercent).toBeGreaterThanOrEqual(25)
  })
  it('the Rattler does not', () => {
    expect(drive(RATTLER, pickup, 'steepDirt', 300).maxGradePercent).toBeLessThan(25)
  })
})

describe('quest 4: two tonnes of grain up 13% on a broken road', () => {
  const truck = { body: 'truck', gearbox: 'low' } as const
  it('the diesel in a truck makes it', () => {
    expect(drive(DIESEL, truck, 'brokenRoad', 2000).maxGradePercent).toBeGreaterThanOrEqual(13)
  })
  it('the same diesel with 4x4 does not: the extra mass and losses cost too much', () => {
    expect(drive(DIESEL, { ...truck, drive: 'fourByFour' }, 'brokenRoad', 2000).maxGradePercent).toBeLessThan(
      13,
    )
  })
  it('the inline four does not', () => {
    expect(drive(INLINE_FOUR, truck, 'brokenRoad', 2000).maxGradePercent).toBeLessThan(13)
  })
})

describe('quest 5: race against Max, over 140 km/h', () => {
  const buggy = { body: 'buggy', gearbox: 'road' } as const
  it('the inline four in a buggy is fast enough', () => {
    expect(drive(INLINE_FOUR, buggy, 'asphalt').topSpeedKmh).toBeGreaterThan(140)
  })
  it('the Rattler is not', () => {
    expect(drive(RATTLER, buggy, 'asphalt').topSpeedKmh).toBeLessThan(140)
  })

  const race = { fromKmh: 160, toKmh: 60, stops: 10, intervalS: 12 }
  const massKg = vehicleMassKg(
    engine(INLINE_FOUR),
    { ...buggy, drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
    0,
    vehicleData,
  )
  it('drum brakes burn out in the corners', () => {
    expect(
      brakeHeat({ massKg, ...race }, vehicleData.brakes.drum, gameData.environment.airTempC).hasFailed,
    ).toBe(true)
  })
  it('disc brakes hold', () => {
    expect(
      brakeHeat({ massKg, ...race }, vehicleData.brakes.disc, gameData.environment.airTempC).isFading,
    ).toBe(false)
  })
})

describe('quest 6: treasure in the dunes, 15% in soft sand', () => {
  const pickup = { body: 'pickup', gearbox: 'low' } as const
  it('a 4x4 pickup with the inline four climbs it', () => {
    expect(
      drive(INLINE_FOUR, { ...pickup, drive: 'fourByFour' }, 'softSand').maxGradePercent,
    ).toBeGreaterThanOrEqual(15)
  })
  it('two-wheel drive does not', () => {
    expect(drive(INLINE_FOUR, pickup, 'softSand').maxGradePercent).toBeLessThan(15)
  })
})

import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import { engineStats, torqueAt } from '../../src/sim'
import fixtures from '../fixtures/balance.json'
import { referenceBuild } from './referenceBuild'

const PRECISION = 3

function describeBuild(build: Readonly<Record<string, string | undefined>>): string {
  return Object.values(build).join(' ')
}

describe('engine stats match the reference model', () => {
  it.each(fixtures.engines.map((f) => [describeBuild(f.build), f] as const))('%s', (_name, fixture) => {
    const stats = engineStats(referenceBuild(fixture.build), gameData, gameData.environment)
    const expected = fixture.stats

    expect(stats.massKg).toBe(expected.mass)
    expect(stats.peakTorqueNm).toBeCloseTo(expected.nm, PRECISION)
    expect(stats.peakPowerKw).toBeCloseTo(expected.kw, PRECISION)
    expect(stats.bmepBar).toBeCloseTo(expected.bmep, PRECISION)
    expect(stats.peakRpm).toBeCloseTo(expected.peak_rpm, PRECISION)
    expect(stats.redlineRpm).toBeCloseTo(expected.redline, PRECISION)
    expect(stats.load).toBeCloseTo(expected.load, PRECISION)
    expect(stats.heat).toBeCloseTo(expected.heat, PRECISION)
    expect(stats.reliability).toBeCloseTo(expected.reliability, PRECISION)
    for (const [rpm, torqueNm] of fixture.curve) {
      expect(torqueAt(stats.curve, rpm ?? 0), `${rpm} rpm`).toBeCloseTo(torqueNm ?? 0, PRECISION)
    }
  })
})

describe('engine behaviour from the GDD', () => {
  const stats = (build: Parameters<typeof referenceBuild>[0]) =>
    engineStats(referenceBuild(build), gameData, gameData.environment)

  it('a big turbo with a sport cam on standard pistons is unreliable', () => {
    expect(stats({ block: 'inline4', boost: 'big', cam: 'sport' }).reliability).toBe(0)
  })

  it('forged pistons and radiator L make the same build reliable again', () => {
    const build = { block: 'inline4', boost: 'big', cam: 'sport', pistons: 'forged', cooling: 'L' }
    expect(stats(build).reliability).toBeGreaterThan(80)
  })

  it('worn spark plugs cost torque', () => {
    const worn = stats({ block: 'inline4', plugs: 'sparkWorn' })
    expect(worn.peakTorqueNm).toBeLessThan(stats({ block: 'inline4' }).peakTorqueNm)
  })

  it('injection and a straight pipe add torque', () => {
    const tuned = stats({ block: 'inline4', fuelSystem: 'injector', exhaust: 'straightPipe' })
    expect(tuned.peakTorqueNm).toBeGreaterThan(stats({ block: 'inline4' }).peakTorqueNm)
  })

  it('torque is zero past the redline', () => {
    const { curve } = stats({ block: 'single', pistons: 'old' })
    expect(torqueAt(curve, curve.redlineRpm + 1)).toBe(0)
  })
})

describe.todo('vehicle results match the reference model (stage 2)')

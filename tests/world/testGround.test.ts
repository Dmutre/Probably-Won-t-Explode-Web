import { describe, expect, it } from 'vitest'
import { vehicleData } from '../../src/data'
import { rampAngleRad, rampHeightM, surfaceAt, testGround } from '../../src/world/testGround'

describe('test ground', () => {
  it('the runway is asphalt, sand and mud patches are what they say, the rest is dirt', () => {
    expect(surfaceAt(0, 300)).toBe('asphalt')
    expect(surfaceAt(-50, 50)).toBe('softSand')
    expect(surfaceAt(-50, 130)).toBe('mud')
    expect(surfaceAt(120, 400)).toBe('flatDirt')
  })

  it('every surface on the map exists in the vehicle data', () => {
    const surfaces = [testGround.baseSurface, ...testGround.zones.map((z) => z.surface), 'asphalt']
    for (const surface of surfaces) expect(vehicleData.surfaces).toHaveProperty(surface)
  })

  it('ramps rise by their grade: a 25% ramp climbs 25 cm per metre', () => {
    const steep = testGround.ramps.find((r) => r.gradePercent === 25)
    expect(steep).toBeDefined()
    if (!steep) return
    expect(rampHeightM(steep) / steep.lengthM).toBeCloseTo(0.25)
    expect(Math.tan(rampAngleRad(steep))).toBeCloseTo(0.25)
  })

  it('the three quest grades and the long hill are on the map', () => {
    expect(testGround.ramps.map((r) => r.gradePercent)).toEqual([10, 15, 25, 25])
  })
})

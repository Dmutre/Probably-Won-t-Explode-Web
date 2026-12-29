import { describe, expect, it } from 'vitest'
import { buildTerrain, gridLines, groundBounds, groundHeightM } from '../../src/world/terrain'
import { rampEndZ, testGround } from '../../src/world/testGround'

describe('terrain', () => {
  it('the runway, the garage pad and every ramp foot stay flat, so the garage numbers hold there', () => {
    const { garagePad, ramps } = testGround
    for (let z = -40; z <= 820; z += 20) for (const x of [-7, 0, 7]) expect(groundHeightM(x, z)).toBe(0)
    expect(groundHeightM(garagePad.x, garagePad.z)).toBe(0)
    for (const ramp of ramps)
      for (const z of [ramp.z - 3, ramp.z, rampEndZ(ramp)]) expect(groundHeightM(ramp.x, z)).toBe(0)
  })

  it('off the road the ground is bumpy, and hills close the map in', () => {
    const middle = [...Array(20).keys()].map((i) => groundHeightM(85, 200 + i * 7))
    expect(Math.max(...middle) - Math.min(...middle)).toBeGreaterThan(0.2)
    expect(groundHeightM(groundBounds.maxX, 400)).toBeGreaterThan(8)
  })

  it('grid lines fall on every surface border', () => {
    expect(gridLines(0, 20, 5, [7])).toEqual([0, 7, 7 + 13 / 3, 7 + 26 / 3, 20])
  })

  it('every triangle faces up and the mesh stays well inside the scene budget', () => {
    const { vertices, indices } = buildTerrain()
    expect(indices.length / 3).toBeLessThan(40_000)
    const at = (i: number) => {
      const v = (indices[i] ?? 0) * 3
      return { x: vertices[v] ?? 0, z: vertices[v + 2] ?? 0 }
    }
    let facingDown = 0
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
      if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) <= 0) facingDown++
    }
    expect(facingDown).toBe(0)
  })
})

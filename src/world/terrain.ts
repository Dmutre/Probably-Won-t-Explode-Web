import { smoothstep, valueNoise } from './noise'
import { GROUND_MIN_Z_M, rampEndZ, testGround } from './testGround'

// The shape of the ground: gentle bumps on the dirt, dunes in the sand, ruts in the mud, hills round the
// edge. One grid of points is both what the player sees and what the wheels touch.

type Rect = { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }

export const groundBounds: Rect = {
  minX: -testGround.size.widthM / 2,
  maxX: testGround.size.widthM / 2,
  minZ: GROUND_MIN_Z_M,
  maxZ: GROUND_MIN_Z_M + testGround.size.lengthM,
}

function flatRects(): readonly Rect[] {
  const { zones, ramps, garagePad: pad } = testGround
  const paved = zones.filter((zone) => zone.surface === 'asphalt')
  const rampRects = ramps.map((ramp) => ({
    minX: ramp.x - ramp.widthM / 2,
    maxX: ramp.x + ramp.widthM / 2,
    minZ: ramp.z - ramp.lengthM / 2,
    maxZ: rampEndZ(ramp) + ramp.lengthM / 2,
  }))
  // The pad and the shed behind it.
  const garage = {
    minX: pad.x - pad.sizeM * 1.5,
    maxX: pad.x + pad.sizeM / 2,
    minZ: pad.z - pad.sizeM / 2,
    maxZ: pad.z + pad.sizeM / 2,
  }
  return [...paved, ...rampRects, garage]
}
const FLAT_RECTS = flatRects()

/** Distance from a point to a rectangle, 0 inside it. */
function distanceToRectM(rect: Rect, x: number, z: number): number {
  return Math.hypot(Math.max(rect.minX - x, 0, x - rect.maxX), Math.max(rect.minZ - z, 0, z - rect.maxZ))
}

/** Distance to the nearest paved or built-up place: scenery and bumps keep away from those. */
export function distanceToFlatM(x: number, z: number): number {
  return Math.min(...FLAT_RECTS.map((rect) => distanceToRectM(rect, x, z)))
}

/** How deep inside the rectangle a point is, 0 at its edge and outside. */
function depthInRectM(rect: Rect, x: number, z: number): number {
  return Math.max(0, Math.min(x - rect.minX, rect.maxX - x, z - rect.minZ, rect.maxZ - z))
}

/** Extra height of the sand and mud patches, fading in from their edges. */
function patchHeightM(x: number, z: number): number {
  const t = testGround.terrain
  let height = 0
  for (const zone of testGround.zones) {
    const share = smoothstep(0, t.zoneEdgeM, depthInRectM(zone, x, z))
    if (share === 0) continue
    if (zone.surface === 'softSand')
      height += share * t.duneHeightM * valueNoise(x / t.duneLengthM, z / t.duneLengthM)
    if (zone.surface === 'mud')
      height += share * t.rutHeightM * valueNoise(x / t.rutLengthM, z / t.rutLengthM)
  }
  return height
}

/** Height of the ground, never below 0, so the flat places are the lowest. */
export function groundHeightM(x: number, z: number): number {
  const t = testGround.terrain
  const rough = smoothstep(0, t.flatMarginM, distanceToFlatM(x, z))
  const bumps = t.bumpHeightM * valueNoise(x / t.bumpLengthM, z / t.bumpLengthM)
  const rim = 1 - smoothstep(0, t.rimWidthM, depthInRectM(groundBounds, x, z))
  const hills = t.rimHeightM * rim * (0.45 + 0.75 * valueNoise(x / t.rimLengthM, z / t.rimLengthM))
  return rough * (bumps + patchHeightM(x, z) + hills)
}

/** Grid lines about `cellM` apart that also fall exactly on every zone border, so surfaces have clean edges. */
export function gridLines(min: number, max: number, cellM: number, borders: readonly number[]): number[] {
  const stops = [...new Set([min, ...borders.filter((b) => b > min && b < max), max])].sort((a, b) => a - b)
  const lines = [min]
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1] ?? min
    const to = stops[i] ?? max
    const cells = Math.max(1, Math.round((to - from) / cellM))
    for (let c = 1; c <= cells; c++) lines.push(from + ((to - from) * c) / cells)
  }
  return lines
}

export type TerrainMesh = { readonly vertices: Float32Array; readonly indices: Uint32Array }

export function buildTerrain(): TerrainMesh {
  const { cellM } = testGround.terrain
  const { minX, maxX, minZ, maxZ } = groundBounds
  const xs = gridLines(
    minX,
    maxX,
    cellM,
    testGround.zones.flatMap((zone) => [zone.minX, zone.maxX]),
  )
  const zs = gridLines(
    minZ,
    maxZ,
    cellM,
    testGround.zones.flatMap((zone) => [zone.minZ, zone.maxZ]),
  )
  const vertices = new Float32Array(zs.flatMap((z) => xs.flatMap((x) => [x, groundHeightM(x, z), z])))
  const indices: number[] = []
  const columns = xs.length
  for (let row = 0; row < zs.length - 1; row++) {
    for (let col = 0; col < columns - 1; col++) {
      const a = row * columns + col
      const b = a + columns
      // Alternating diagonals: a plain grid would show stripes in the light.
      if ((row + col) % 2 === 0) indices.push(a, b, b + 1, a, b + 1, a + 1)
      else indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  return { vertices, indices: new Uint32Array(indices) }
}

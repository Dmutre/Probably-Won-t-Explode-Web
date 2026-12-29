// Repeatable randomness for the look of the world: the same map on every load.

/** A small seeded generator (mulberry32): each call gives the next number from 0 to 1. */
export function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

function latticeValue(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Smooth random hills between 0 and 1, about one hill per unit of distance. */
export function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const u = smoothstep(0, 1, x - ix)
  const v = smoothstep(0, 1, z - iz)
  const near = latticeValue(ix, iz) * (1 - u) + latticeValue(ix + 1, iz) * u
  const far = latticeValue(ix, iz + 1) * (1 - u) + latticeValue(ix + 1, iz + 1) * u
  return near * (1 - v) + far * v
}

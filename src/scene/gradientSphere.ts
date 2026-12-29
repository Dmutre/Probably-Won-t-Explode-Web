import { BufferAttribute, type BufferGeometry, Color, SphereGeometry } from 'three'

/** A colour at a height on the sphere, from −1 (straight down) to 1 (straight up). */
export type GradientStop = { readonly at: number; readonly color: string }

/** A unit sphere painted with a vertical gradient in its vertices: sky domes and reflections need no texture. */
export function gradientSphere(stops: readonly GradientStop[], segments = 24): BufferGeometry {
  const geometry = new SphereGeometry(1, segments, segments)
  const positions = geometry.getAttribute('position')
  const colors = new Float32Array(positions.count * 3)
  const mixed = new Color()
  const next = new Color()
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i)
    const upper = stops.findIndex((stop) => stop.at >= y)
    const to = stops[upper === -1 ? stops.length - 1 : upper]
    const from = stops[Math.max(0, (upper === -1 ? stops.length : upper) - 1)]
    if (!from || !to) continue
    const span = to.at - from.at
    mixed.set(from.color).lerp(next.set(to.color), span > 0 ? (y - from.at) / span : 0)
    mixed.toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three'
import { palette } from '../ui/palette'
import { carMotion, type WheelContact } from './carMotion'

// Dark strips where the tyres slide: a ring of quads in one mesh, the oldest overwritten first.

const MAX_QUADS = 900
const STRIP_HALF_WIDTH_M = 0.12
const MIN_STEP_M = 0.25
/** A longer step is a jump or a reset, not a skid. */
const MAX_STEP_M = 3
const LIFT_M = 0.02
const MIN_STRENGTH = 0.15
const OPACITY = { tarmac: 0.55, loose: 0.25 } as const
const FLOATS_PER_QUAD = { position: 12, color: 16 } as const

/** How dark this wheel's mark is, 0–1; loose ground shows a slide sooner than tarmac. */
export function skidStrength(wheel: WheelContact): number {
  if (!wheel.isInContact) return 0
  const isMoving = Math.abs(carMotion.speedMs) > 2
  const sliding = isMoving ? Math.max(0, wheel.slipShare - 0.9) : 0
  return Math.min(
    1,
    sliding +
      (Math.abs(wheel.wheelspin) > 0.25 ? Math.abs(wheel.wheelspin) : 0) +
      (carMotion.isBraking ? 0.1 : 0),
  )
}

type Trail = { x: number; y: number; z: number; isDrawing: boolean }

/** Writes one quad from the trail's last point to the wheel, as wide as the tyre. */
function paintStrip(
  geometry: BufferGeometry,
  quad: number,
  from: Trail,
  to: WheelContact,
  strength: number,
  color: Color,
) {
  const positions = geometry.getAttribute('position') as BufferAttribute
  const colors = geometry.getAttribute('color') as BufferAttribute
  const lengthM = Math.hypot(to.x - from.x, to.z - from.z)
  const sideX = (-(to.z - from.z) / lengthM) * STRIP_HALF_WIDTH_M
  const sideZ = ((to.x - from.x) / lengthM) * STRIP_HALF_WIDTH_M
  const opacity = strength * (to.surface === 'asphalt' ? OPACITY.tarmac : OPACITY.loose)
  const corners = [
    [from, 1],
    [from, -1],
    [to, 1],
    [to, -1],
  ] as const
  corners.forEach(([end, side], corner) => {
    const v = quad * 4 + corner
    positions.setXYZ(v, end.x + sideX * side, end.y + LIFT_M, end.z + sideZ * side)
    colors.setXYZW(v, color.r, color.g, color.b, opacity)
  })
  positions.needsUpdate = true
  colors.needsUpdate = true
}

export function SkidMarks() {
  const geometry = useMemo(() => {
    const result = new BufferGeometry()
    const positions = new BufferAttribute(new Float32Array(MAX_QUADS * FLOATS_PER_QUAD.position), 3)
    const colors = new BufferAttribute(new Float32Array(MAX_QUADS * FLOATS_PER_QUAD.color), 4)
    result.setAttribute('position', positions.setUsage(DynamicDrawUsage))
    result.setAttribute('color', colors.setUsage(DynamicDrawUsage))
    const index = Array.from({ length: MAX_QUADS }, (_, q) => {
      const v = q * 4
      return [v, v + 1, v + 2, v + 2, v + 1, v + 3]
    }).flat()
    result.setIndex(index)
    return result
  }, [])
  const color = useMemo(() => new Color(palette.skidMark), [])
  const next = useRef(0)
  const trails = useRef<Trail[]>(carMotion.wheels.map(() => ({ x: 0, y: 0, z: 0, isDrawing: false })))

  useFrame(() => {
    carMotion.wheels.forEach((wheel, i) => {
      const trail = trails.current[i]
      if (!trail) return
      const strength = skidStrength(wheel)
      if (strength < MIN_STRENGTH) {
        trail.isDrawing = false
        return
      }
      const stepM = Math.hypot(wheel.x - trail.x, wheel.z - trail.z)
      if (trail.isDrawing && stepM < MIN_STEP_M) return
      if (trail.isDrawing && stepM < MAX_STEP_M) {
        paintStrip(geometry, next.current, trail, wheel, strength, color)
        next.current = (next.current + 1) % MAX_QUADS
      }
      Object.assign(trail, { x: wheel.x, y: wheel.y, z: wheel.z, isDrawing: true })
    })
  })

  return (
    <mesh geometry={geometry} frustumCulled={false} receiveShadow>
      <meshBasicMaterial vertexColors transparent depthWrite={false} side={2} />
    </mesh>
  )
}

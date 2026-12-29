import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { BoxGeometry, type BufferGeometry, LatheGeometry, type MeshStandardMaterial, Vector2 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Metal } from '../garage/models/primitives'
import type { BrakesId, TyresId } from '../sim'
import { palette } from '../ui/palette'
import { carMotion } from './carMotion'

// One wheel with its tyre and brake. In every part the axle is the geometry's y axis, +y pointing outwards.

/** Tread as shares of the wheel's radius: many shallow blocks for tarmac, few tall ones for mud. */
const TREADS: Readonly<Record<TyresId, { blocks: number; depth: number; length: number; width: number }>> = {
  road: { blocks: 26, depth: 0.02, length: 0.17, width: 0.94 },
  allTerrain: { blocks: 13, depth: 0.1, length: 0.24, width: 0.85 },
  mud: { blocks: 9, depth: 0.2, length: 0.2, width: 1.05 },
}

/** A tyre with rounded shoulders and two rows of tread blocks; the blocks' tops are at the full radius. */
export function tyreGeometry(radiusM: number, tyres: TyresId): BufferGeometry {
  const { blocks, depth, length, width } = TREADS[tyres]
  const half = radiusM * 0.42
  const carcass = radiusM * (1 - depth / 2)
  const profile = [
    [radiusM * 0.6, -half * 0.8],
    [carcass * 0.9, -half],
    [carcass, -half * 0.65],
    [carcass, half * 0.65],
    [carcass * 0.9, half],
    [radiusM * 0.6, half * 0.8],
  ].map(([r, y]) => new Vector2(r, y))
  const parts: BufferGeometry[] = [new LatheGeometry(profile, 20).toNonIndexed()]
  for (const row of [-1, 1]) {
    for (let i = 0; i < blocks; i++) {
      const block = new BoxGeometry(radiusM * depth, half * width, radiusM * length).toNonIndexed()
      block.translate(carcass, row * half * 0.5, 0)
      block.rotateY(((i + (row > 0 ? 0.5 : 0)) / blocks) * Math.PI * 2)
      parts.push(block)
    }
  }
  return mergeGeometries(parts)
}

type SideProps = { readonly radiusM: number; readonly side: number }

function outwards(side: number): [number, number, number] {
  return [0, 0, (-side * Math.PI) / 2]
}

export function Wheel({ tyre, radiusM, side }: SideProps & { readonly tyre: BufferGeometry }) {
  const faceM = radiusM * 0.3
  return (
    <group rotation={outwards(side)}>
      <mesh geometry={tyre} castShadow>
        <meshStandardMaterial color={palette.rubber} flatShading roughness={0.95} />
      </mesh>
      <mesh position={[0, faceM * 0.45, 0]}>
        <cylinderGeometry args={[radiusM * 0.6, radiusM * 0.6, faceM * 0.3, 14]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
      {[0, 1, 2, 3, 4].map((spoke) => (
        <mesh key={spoke} position={[0, faceM * 1.25, 0]} rotation={[0, (spoke / 5) * Math.PI * 2, 0]}>
          <boxGeometry args={[radiusM * 0.11, 0.025, radiusM * 1.14]} />
          <Metal color={palette.aluminium} metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, faceM * 1.35, 0]}>
        <cylinderGeometry args={[radiusM * 0.12, radiusM * 0.16, 0.05, 8]} />
        <Metal color={palette.chrome} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

type BrakeProps = SideProps & { readonly kind: BrakesId }

const ROTORS: Readonly<Record<BrakesId, { radius: number; thicknessM: number; color: string }>> = {
  drum: { radius: 0.36, thicknessM: 0.05, color: palette.gasket },
  disc: { radius: 0.46, thicknessM: 0.016, color: palette.chrome },
  sport: { radius: 0.55, thicknessM: 0.03, color: palette.chrome },
}
const CALIPERS: Readonly<Record<Exclude<BrakesId, 'drum'>, { length: number; color: string }>> = {
  disc: { length: 0.3, color: palette.exhaust },
  sport: { length: 0.5, color: palette.coil },
}
/** Iron starts to glow a dull red here and is bright at the top. */
const GLOW_FROM_C = 350
const GLOW_FULL_C = 800
const GLOW_INTENSITY = 2.2

/** The part that turns with the wheel: a drum or a disc behind the spokes, glowing when it is hot. */
export function BrakeRotor({ kind, radiusM, side }: BrakeProps) {
  const material = useRef<MeshStandardMaterial>(null)
  const { radius, thicknessM, color } = ROTORS[kind]
  useFrame(() => {
    if (!material.current) return
    const hotShare = (carMotion.brakeTempC - GLOW_FROM_C) / (GLOW_FULL_C - GLOW_FROM_C)
    material.current.emissiveIntensity = Math.min(1, Math.max(0, hotShare)) * GLOW_INTENSITY
  })
  return (
    <group rotation={outwards(side)}>
      <mesh position={[0, radiusM * 0.26, 0]}>
        <cylinderGeometry args={[radiusM * radius, radiusM * radius, thicknessM, 18]} />
        <meshStandardMaterial
          ref={material}
          color={color}
          emissive={palette.exhaustHot}
          emissiveIntensity={0}
          metalness={0.6}
          roughness={0.4}
          flatShading
        />
      </mesh>
    </group>
  )
}

/** The caliper stays put while the disc turns under it; a drum has none. */
export function BrakeCaliper({ kind, radiusM, side }: BrakeProps) {
  if (kind === 'drum') return null
  const { length, color } = CALIPERS[kind]
  return (
    <group rotation={outwards(side)}>
      <mesh position={[0, radiusM * 0.27, radiusM * 0.44]}>
        <boxGeometry args={[radiusM * length, 0.055, radiusM * 0.2]} />
        <Metal color={color} metalness={0.3} />
      </mesh>
    </group>
  )
}

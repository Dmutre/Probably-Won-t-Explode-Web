import { useMemo } from 'react'
import { CatmullRomCurve3, Vector3 } from 'three'
import type { Vec3 } from '../layout'

type TubeProps = {
  readonly points: readonly Vec3[]
  readonly radiusM: number
  readonly color: string
  readonly metalness?: number
  readonly segments?: number
}

/** A pipe, hose or wire along a smooth path through the points. */
export function Tube({ points, radiusM, color, metalness = 0.3, segments = 20 }: TubeProps) {
  const curve = useMemo(() => new CatmullRomCurve3(points.map((p) => new Vector3(...p))), [points])
  return (
    <mesh castShadow>
      <tubeGeometry args={[curve, segments, radiusM, 6, false]} />
      <meshStandardMaterial color={color} flatShading metalness={metalness} roughness={0.55} />
    </mesh>
  )
}

type MetalProps = { readonly color: string; readonly metalness?: number; readonly roughness?: number }

/** The shared low-poly look: flat shading, a little metal. */
export function Metal({ color, metalness = 0.25, roughness = 0.6 }: MetalProps) {
  return <meshStandardMaterial color={color} flatShading metalness={metalness} roughness={roughness} />
}

export function add([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): Vec3 {
  return [ax + bx, ay + by, az + bz]
}

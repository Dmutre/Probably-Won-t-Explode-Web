import { type ReactNode, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, type InstancedMesh, Object3D } from 'three'

export type Placement = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly turnRad: number
  readonly size: readonly [number, number, number]
  /** 0–1: where between the two colours this copy lands. */
  readonly tone: number
}

type InstancesProps = {
  readonly placements: readonly Placement[]
  readonly colors: readonly [string, string]
  /** The geometry every copy shares. */
  readonly children: ReactNode
  readonly castShadow?: boolean
  readonly hasFog?: boolean
  /** Share of its own colour a copy gives off, for clouds lit from everywhere. */
  readonly glow?: number
}

/** Many copies of one shape in one draw call, each a little different in size, turn and colour. */
export function Instances({
  placements,
  colors,
  children,
  castShadow = false,
  hasFog = true,
  glow = 0,
}: InstancesProps) {
  const mesh = useRef<InstancedMesh>(null)
  const [from, to] = colors
  const emissive = useMemo(() => new Color(from).multiplyScalar(glow), [from, glow])
  useLayoutEffect(() => {
    const instanced = mesh.current
    if (!instanced) return
    const dummy = new Object3D()
    const color = new Color()
    const other = new Color(to)
    placements.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z)
      dummy.rotation.set(0, p.turnRad, 0)
      dummy.scale.set(...p.size)
      dummy.updateMatrix()
      instanced.setMatrixAt(i, dummy.matrix)
      instanced.setColorAt(i, color.set(from).lerp(other, p.tone))
    })
    instanced.instanceMatrix.needsUpdate = true
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true
    instanced.computeBoundingSphere()
  }, [placements, from, to])
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, placements.length]}
      castShadow={castShadow}
      receiveShadow={castShadow}
    >
      {children}
      <meshStandardMaterial flatShading roughness={0.95} fog={hasFog} emissive={emissive} />
    </instancedMesh>
  )
}

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { type InstancedMesh, Object3D } from 'three'
import type { Vec3 } from './layout'

export type ParticleInit = {
  readonly position: Vec3
  readonly velocity: Vec3
  readonly lifeS: number
  readonly sizeM: number
  /** Size gained per second; smoke and steam swell as they rise. */
  readonly growthMPerS: number
}

type Particle = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  ageS: number
  lifeS: number
  sizeM: number
  growthMPerS: number
}

export type Emit = (particle: ParticleInit) => void

type ParticleFieldProps = {
  readonly opacity?: number
  readonly color: string
  readonly shape: 'sphere' | 'box'
  readonly maxCount: number
  readonly gravityMPerS2: number
  /** Called every frame; pushes new particles through `emit`. */
  readonly source: (dtS: number, emit: Emit) => void
}

/** A pool of simple particles drawn as one instanced mesh. Visual only: randomness is fine here. */
export function ParticleField({
  color,
  shape,
  maxCount,
  gravityMPerS2,
  source,
  opacity = 0.85,
}: ParticleFieldProps) {
  const meshRef = useRef<InstancedMesh>(null)
  const particles = useRef<Particle[]>([])
  const dummy = useMemo(() => new Object3D(), [])

  useFrame((_, frameS) => {
    const mesh = meshRef.current
    if (!mesh) return
    const dtS = Math.min(frameS, 0.1)
    const alive = particles.current
    source(dtS, (p) => {
      if (alive.length >= maxCount) return
      const [x, y, z] = p.position
      const [vx, vy, vz] = p.velocity
      alive.push({ x, y, z, vx, vy, vz, ageS: 0, lifeS: p.lifeS, sizeM: p.sizeM, growthMPerS: p.growthMPerS })
    })

    let write = 0
    for (const p of alive) {
      p.ageS += dtS
      if (p.ageS >= p.lifeS) continue
      p.vy -= gravityMPerS2 * dtS
      p.x += p.vx * dtS
      p.y += p.vy * dtS
      p.z += p.vz * dtS
      if (p.y < 0) {
        p.y = 0
        p.vy *= -0.3
        p.vx *= 0.6
        p.vz *= 0.6
      }
      const fade = 1 - p.ageS / p.lifeS
      dummy.position.set(p.x, p.y, p.z)
      dummy.scale.setScalar((p.sizeM + p.growthMPerS * p.ageS) * Math.max(0.2, fade))
      dummy.rotation.set(p.ageS * 7, p.ageS * 5, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(write, dummy.matrix)
      alive[write] = p
      write += 1
    }
    alive.length = write
    mesh.count = write
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxCount]} frustumCulled={false}>
      {shape === 'sphere' ? <icosahedronGeometry args={[1, 0]} /> : <boxGeometry args={[1, 1, 1]} />}
      <meshStandardMaterial color={color} flatShading transparent opacity={opacity} depthWrite={false} />
    </instancedMesh>
  )
}

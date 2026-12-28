import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, type Mesh, Object3D } from 'three'
import { gameData } from '../data'
import { escalationOf, type FailureCause } from '../sim'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { engineLayout, type Vec3 } from './layout'

type ParticleInit = {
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

type Emit = (particle: ParticleInit) => void

type ParticleFieldProps = {
  readonly color: string
  readonly shape: 'sphere' | 'box'
  readonly maxCount: number
  readonly gravityMPerS2: number
  /** Called every frame; pushes new particles through `emit`. */
  readonly source: (dtS: number, emit: Emit) => void
}

const GRAVITY_M_PER_S2 = 9.81

/** A pool of simple particles drawn as one instanced mesh. Visual only: randomness is fine here. */
function ParticleField({ color, shape, maxCount, gravityMPerS2, source }: ParticleFieldProps) {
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
      <meshStandardMaterial color={color} flatShading transparent opacity={0.85} />
    </instancedMesh>
  )
}

function jitter(spread: number): number {
  return (Math.random() - 0.5) * spread
}

function useSockets() {
  const block = useStandStore((s) => s.build.block)
  return useMemo(() => engineLayout(gameData.blocks[block]).sockets, [block])
}

/** Steam, smoke and puffs while a part is under stress: the player's cue to ease off. */
export function WarningEffects() {
  const sockets = useSockets()
  const { standModel } = gameData
  const seenMisfires = useRef(0)

  const steam = (dtS: number, emit: Emit) => {
    const { stand } = useStandStore.getState()
    const level = escalationOf(stand.stress.overheat, standModel)
    if (level === 'ok' || !stand.isRunning) return
    const rate = level === 'warning' ? 12 : 30
    if (Math.random() > rate * dtS) return
    const [x, y, z] = sockets.cooling
    emit({
      position: [x + jitter(0.3), y + 0.3, z],
      velocity: [jitter(0.3), 0.8 + Math.random() * 0.5, jitter(0.3)],
      lifeS: 1.6,
      sizeM: 0.05,
      growthMPerS: 0.12,
    })
  }

  const smoke = (dtS: number, emit: Emit) => {
    const { stand } = useStandStore.getState()
    if (!stand.isRunning) return
    const stress = Math.max(stand.stress.overpressure, stand.stress.overrev, stand.stress.misfire)
    const level = escalationOf(stress, standModel)
    const misfired = Math.floor(stand.misfires) > seenMisfires.current
    seenMisfires.current = Math.floor(stand.misfires)
    if (level === 'ok' && !misfired) return
    if (level !== 'ok' && Math.random() > 20 * dtS) return
    const [x, y, z] = misfired || stand.stress.misfire >= stress ? sockets.exhaust : sockets.plugs
    emit({
      position: [x + jitter(0.1), y, z - 0.6],
      velocity: [jitter(0.4), 0.6 + Math.random() * 0.4, -0.3 + jitter(0.3)],
      lifeS: 1.4,
      sizeM: 0.06,
      growthMPerS: 0.1,
    })
  }

  return (
    <>
      <ParticleField color={palette.steam} shape="sphere" maxCount={80} gravityMPerS2={-0.3} source={steam} />
      <ParticleField color={palette.smoke} shape="sphere" maxCount={80} gravityMPerS2={-0.2} source={smoke} />
    </>
  )
}

/** A burst for each failure cause; the hint panel says in words what this shows. */
export function FailureEffects() {
  const failureCount = useStandStore((s) => s.failureCount)
  const cause = useStandStore((s) => s.stand.failure?.cause ?? null)
  if (cause === null || failureCount === 0) return null
  return <Burst key={failureCount} cause={cause} />
}

const BURST_COUNTS: Readonly<Record<FailureCause, number>> = {
  overheat: 120,
  overpressure: 40,
  overrev: 30,
  misfire: 50,
}

function Burst({ cause }: { readonly cause: FailureCause }) {
  const sockets = useSockets()
  const pending = useRef(BURST_COUNTS[cause])

  const burst = (_dtS: number, emit: Emit) => {
    if (pending.current <= 0) return
    // Steam keeps gushing for a while; everything else goes off at once.
    const batch = cause === 'overheat' ? 4 : pending.current
    pending.current -= batch
    for (let i = 0; i < batch; i++) emit(burstParticle(cause, sockets))
  }

  const debris = cause === 'overrev' ? palette.bolt : cause === 'misfire' ? palette.smoke : palette.spark
  return (
    <>
      <ParticleField
        color={cause === 'overheat' ? palette.steam : debris}
        shape={cause === 'overrev' ? 'box' : 'sphere'}
        maxCount={BURST_COUNTS[cause]}
        gravityMPerS2={cause === 'overheat' || cause === 'misfire' ? -0.5 : GRAVITY_M_PER_S2}
        source={burst}
      />
      {cause === 'overpressure' && <FlyingPiston from={sockets.pistons} />}
    </>
  )
}

function burstParticle(cause: FailureCause, sockets: Readonly<Record<string, Vec3>>): ParticleInit {
  switch (cause) {
    case 'overheat': {
      const [x, y, z] = sockets.cooling ?? [0, 0, 0]
      return {
        position: [x + jitter(0.2), y + 0.3, z],
        velocity: [jitter(0.6), 3 + Math.random() * 2, jitter(0.6)],
        lifeS: 2.2,
        sizeM: 0.08,
        growthMPerS: 0.25,
      }
    }
    case 'misfire': {
      const [x, y, z] = sockets.exhaust ?? [0, 0, 0]
      return {
        position: [x, y, z - 0.7],
        velocity: [jitter(1), 0.5 + Math.random(), -1.5 + jitter(1)],
        lifeS: 2,
        sizeM: 0.1,
        growthMPerS: 0.2,
      }
    }
    default: {
      const [x, y, z] = sockets.pistons ?? [0, 0, 0]
      return {
        position: [x, y, z],
        velocity: [jitter(5), 2 + Math.random() * 4, jitter(5)],
        lifeS: 2.5,
        sizeM: cause === 'overrev' ? 0.035 : 0.025,
        growthMPerS: 0,
      }
    }
  }
}

/** The GDD's piston through the hood: one piston shoots up, tumbles and lands somewhere behind the barn. */
function FlyingPiston({ from }: { readonly from: Vec3 }) {
  const meshRef = useRef<Mesh>(null)
  const velocity = useRef<[number, number, number]>([0.6, 7, -0.8])

  useEffect(() => {
    meshRef.current?.position.set(...from)
  }, [from])

  useFrame((_, frameS) => {
    const mesh = meshRef.current
    if (!mesh || mesh.position.y <= 0.05) return
    const dtS = Math.min(frameS, 0.1)
    const v = velocity.current
    v[1] -= GRAVITY_M_PER_S2 * dtS
    mesh.position.x += v[0] * dtS
    mesh.position.y = Math.max(0.05, mesh.position.y + v[1] * dtS)
    mesh.position.z += v[2] * dtS
    mesh.rotation.x += 9 * dtS
    mesh.rotation.z += 6 * dtS
  })

  return (
    <mesh ref={meshRef}>
      <cylinderGeometry args={[0.11, 0.11, 0.16, 10]} />
      <meshStandardMaterial color={palette.pistons} flatShading />
    </mesh>
  )
}

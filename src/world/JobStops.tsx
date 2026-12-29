import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { DoubleSide, type Group } from 'three'
import { type ClientId, type JobSpec, STOP_RADIUS_M } from '../quests/job'
import { useJobStore } from '../store/jobStore'
import { palette } from '../ui/palette'
import { groundHeightM } from './terrain'
import { rampHeightM, testGround } from './testGround'

// Where the job goes next: a ring to stop in, a light you see from afar and the client waving beside it.

const BEAM_HEIGHT_M = 40
const RING_ABOVE_M = 0.25
const CLIENT_BESIDE_M = 4.2
const CLOTHES: Readonly<Record<ClientId, { readonly coat: string; readonly head: string }>> = {
  halya: { coat: palette.cam, head: palette.danger },
  zoya: { coat: palette.standSteel, head: palette.trunk },
  max: { coat: palette.danger, head: palette.belt },
}

/** The top of a ramp counts as ground: that is where the antenna goes. */
function standingHeightM(x: number, z: number): number {
  const ramp = testGround.ramps.find(
    (r) => Math.abs(x - r.x) <= r.widthM / 2 && z >= r.z + r.lengthM && z <= r.z + r.lengthM + r.plateauM,
  )
  return ramp ? rampHeightM(ramp) : groundHeightM(x, z)
}

export function JobStops() {
  const job = useJobStore((s) => s.active)
  const stopIndex = useJobStore((s) => s.run.stopIndex)
  return job && <Stop job={job} index={Math.min(stopIndex, job.stops.length - 1)} />
}

function Stop({ job, index }: { readonly job: JobSpec; readonly index: number }) {
  const stop = job.stops[index]
  if (!stop) return null
  const y = standingHeightM(stop.x, stop.z)
  return (
    <group position={[stop.x, y, stop.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, RING_ABOVE_M, 0]}>
        <ringGeometry args={[STOP_RADIUS_M - 0.5, STOP_RADIUS_M, 40]} />
        <meshBasicMaterial color={palette.socketEmpty} transparent opacity={0.85} side={DoubleSide} />
      </mesh>
      <mesh position={[0, BEAM_HEIGHT_M / 2, 0]}>
        <cylinderGeometry args={[0.5, 0.5, BEAM_HEIGHT_M, 10, 1, true]} />
        <meshBasicMaterial
          color={palette.socketEmpty}
          transparent
          opacity={0.28}
          side={DoubleSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>
      <group position={[CLIENT_BESIDE_M, 0, 1]}>
        <Client who={job.client} />
      </group>
    </group>
  )
}

/** A low-poly villager, one arm up, facing the driver. */
function Client({ who }: { readonly who: ClientId }) {
  const arm = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (arm.current) arm.current.rotation.z = 2.5 + Math.sin(clock.elapsedTime * 7) * 0.35
  })
  const { coat, head } = CLOTHES[who]
  return (
    <group rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.36, 1.24, 8]} />
        <meshStandardMaterial color={coat} flatShading />
      </mesh>
      <mesh position={[0, 1.42, 0]} castShadow>
        <icosahedronGeometry args={[0.2, 1]} />
        <meshStandardMaterial color={palette.benchTop} flatShading />
      </mesh>
      {/* A headscarf, a cap or a helmet, whatever the colour says. */}
      <mesh position={[0, 1.5, -0.04]} castShadow>
        <icosahedronGeometry args={[0.215, 1]} />
        <meshStandardMaterial color={head} flatShading />
      </mesh>
      <group ref={arm} position={[0.22, 1.12, 0]}>
        <mesh position={[0, -0.27, 0]} castShadow>
          <boxGeometry args={[0.1, 0.56, 0.1]} />
          <meshStandardMaterial color={coat} flatShading />
        </mesh>
      </group>
      <mesh position={[-0.27, 0.86, 0]} rotation={[0, 0, -0.2]} castShadow>
        <boxGeometry args={[0.1, 0.56, 0.1]} />
        <meshStandardMaterial color={coat} flatShading />
      </mesh>
    </group>
  )
}

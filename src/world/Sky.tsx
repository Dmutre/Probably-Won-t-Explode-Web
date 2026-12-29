import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, type Group } from 'three'
import { type GradientStop, gradientSphere } from '../scene/gradientSphere'
import { type ReflectedLight, Reflections } from '../scene/Reflections'
import { palette } from '../ui/palette'
import { Instances, type Placement } from './Instances'
import { seededRandom } from './noise'
import { SUN_DIRECTION } from './Sunlight'

const SKY_STOPS: readonly GradientStop[] = [
  { at: -1, color: palette.grassDry },
  { at: -0.05, color: palette.skyHorizon },
  { at: 0.06, color: palette.skyHorizon },
  { at: 0.3, color: palette.sky },
  { at: 0.8, color: palette.skyTop },
  { at: 1, color: palette.skyTop },
]
const SUN_REFLECTION: readonly ReflectedLight[] = [
  {
    position: [SUN_DIRECTION.x * 15, SUN_DIRECTION.y * 15, SUN_DIRECTION.z * 15],
    size: [4, 4, 4],
    color: palette.sunLight,
    brightness: 12,
  },
]
const DOME_RADIUS_M = 1000
const CLOUD_COUNT = 16
const PUFFS_PER_CLOUD = 5
const CLOUD_DRIFT_RAD_PER_S = 0.002

/** Clumps of flattened puffs in a ring round the sky. */
function cloudPuffs(): Placement[] {
  const random = seededRandom(7)
  return Array.from({ length: CLOUD_COUNT }, (_, i) => {
    const angle = ((i + random() * 0.7) / CLOUD_COUNT) * Math.PI * 2
    const distance = 430 + random() * 350
    const height = 110 + random() * 120
    const scale = 14 + random() * 16
    return Array.from({ length: PUFFS_PER_CLOUD }, (_, puff) => {
      const size = scale * (1 - Math.abs(puff - 2) * 0.22) * (0.8 + random() * 0.4)
      const spread = (puff - 2) * scale * 0.95
      return {
        x: Math.sin(angle) * distance + Math.cos(angle) * spread,
        y: height + random() * 4,
        z: Math.cos(angle) * distance - Math.sin(angle) * spread,
        turnRad: random() * 6,
        size: [size, size * 0.5, size * 0.8] as const,
        tone: random(),
      }
    })
  }).flat()
}

/** Sky, clouds and the light they throw; the dome travels with the camera, so it has no edge. */
export function Sky() {
  const group = useRef<Group>(null)
  const clouds = useRef<Group>(null)
  const dome = useMemo(() => gradientSphere(SKY_STOPS, 32), [])
  const puffs = useMemo(cloudPuffs, [])
  useFrame(({ camera }, frameS) => {
    group.current?.position.copy(camera.position)
    if (clouds.current) clouds.current.rotation.y += CLOUD_DRIFT_RAD_PER_S * frameS
  })
  return (
    <>
      <Reflections stops={SKY_STOPS} lights={SUN_REFLECTION} intensity={0.55} />
      <hemisphereLight args={[palette.sky, palette.grassDry, 0.4]} />
      <group ref={group}>
        <mesh geometry={dome} scale={DOME_RADIUS_M} renderOrder={-2} frustumCulled={false}>
          <meshBasicMaterial vertexColors side={BackSide} fog={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={SUN_DIRECTION.clone().multiplyScalar(DOME_RADIUS_M * 0.9)} renderOrder={-1}>
          <icosahedronGeometry args={[32, 3]} />
          <meshBasicMaterial color={palette.cloud} fog={false} toneMapped={false} />
        </mesh>
        <group ref={clouds}>
          <Instances
            placements={puffs}
            colors={[palette.cloud, palette.skyHorizon]}
            hasFog={false}
            glow={0.45}
          >
            <icosahedronGeometry args={[1, 1]} />
          </Instances>
        </group>
      </group>
    </>
  )
}

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type DirectionalLight, type Object3D, Vector3 } from 'three'
import { palette } from '../ui/palette'

/** From the target towards the sun: afternoon light from the front left, so shadows give things shape. */
export const SUN_DIRECTION = new Vector3(0.55, 0.62, -0.4).normalize()
const SUN_DISTANCE_M = 90
/** Half of the square around the car that gets shadows, a little ahead of it. */
const SHADOW_HALF_M = 34
const SHADOW_MAP_SIZE = 2048
/** Moving the shadow box in whole steps keeps shadow edges from crawling as the car drives. */
const SNAP_M = 4

const position = new Vector3()

/** The sun. Its shadow box travels with the car: one box over the whole runway would be a blur. */
export function Sunlight({ target }: { readonly target: React.RefObject<Object3D | null> }) {
  const light = useRef<DirectionalLight>(null)
  useFrame(() => {
    const sun = light.current
    const car = target.current
    if (!sun || !car) return
    car.getWorldPosition(position)
    position.set(Math.round(position.x / SNAP_M) * SNAP_M, 0, Math.round(position.z / SNAP_M) * SNAP_M)
    sun.target.position.copy(position)
    sun.target.updateMatrixWorld()
    sun.position.copy(position).addScaledVector(SUN_DIRECTION, SUN_DISTANCE_M)
  })
  return (
    <directionalLight
      ref={light}
      color={palette.sunLight}
      intensity={3}
      castShadow
      shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    >
      <orthographicCamera
        attach="shadow-camera"
        args={[-SHADOW_HALF_M, SHADOW_HALF_M, SHADOW_HALF_M, -SHADOW_HALF_M, 1, SUN_DISTANCE_M * 2]}
      />
    </directionalLight>
  )
}

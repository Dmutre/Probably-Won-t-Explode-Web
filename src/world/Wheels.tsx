import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BoxGeometry,
  type BufferGeometry,
  type Group,
  LatheGeometry,
  type Mesh,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Metal } from '../garage/models/primitives'
import { palette } from '../ui/palette'
import { carMotion } from './carMotion'
import { MOUNT_Y_M, WHEELS } from './chassisLayout'

// Wheels and the arms and springs that hold them. Suspension travel comes from the physics; spin is drawn
// from the car's speed, plus wheelspin, minus a locked handbrake.

const TRAVEL_FOLLOW_PER_S = 28
/** A wheel spinning up on full throttle turns this much faster than the road, m/s at the tread. */
const WHEELSPIN_MS = 14
const FULL_SPIN_MS = 25
const TREAD_BLOCKS = 13
const ARM_INNER_X_M = 0.4
const SPRING_TOP = { x: 0.44, y: 0.3 } as const

type WheelsProps = {
  readonly controller: React.RefObject<DynamicRayCastVehicleController | null>
  readonly radiusM: number
  readonly restLengthM: number
}

/** A dragged wheel turns slower than the road, but not backwards. */
function treadSpeedMs(spinMs: number): number {
  const { speedMs } = carMotion
  return spinMs < 0 ? Math.max(0, speedMs + spinMs) : speedMs + spinMs
}

export function Wheels({ controller, radiusM, restLengthM }: WheelsProps) {
  const groups = useRef<(Group | null)[]>([])
  const arms = useRef<(Mesh | null)[]>([])
  const springs = useRef<(Mesh | null)[]>([])
  const lengths = useRef(WHEELS.map(() => restLengthM))
  const spins = useRef(WHEELS.map(() => 0))
  const tyre = useMemo(() => tyreGeometry(radiusM), [radiusM])

  useFrame((_, frameS) => {
    const vehicle = controller.current
    if (!vehicle) return
    const ease = 1 - Math.exp(-TRAVEL_FOLLOW_PER_S * frameS)
    WHEELS.forEach((mount, i) => {
      const group = groups.current[i]
      const motion = carMotion.wheels[i]
      if (!group || !motion) return
      const length = lengths.current[i] ?? restLengthM
      const eased = length + ((vehicle.wheelSuspensionLength(i) ?? restLengthM) - length) * ease
      lengths.current[i] = eased
      const slowShare = Math.max(0, 1 - Math.abs(carMotion.speedMs) / FULL_SPIN_MS)
      const treadMs = motion.isLocked ? 0 : treadSpeedMs(motion.wheelspin * WHEELSPIN_MS * slowShare)
      const spin = ((spins.current[i] ?? 0) + (treadMs / radiusM) * frameS) % (Math.PI * 2)
      spins.current[i] = spin

      const y = MOUNT_Y_M - eased
      group.position.set(mount.x, y, mount.z)
      // Steering is positive to the right; a positive turn about y is to the left.
      group.rotation.set(spin, mount.isFront ? -carMotion.steerRad : 0, 0, 'YXZ')
      const side = Math.sign(mount.x)
      stretch(arms.current[i], side * ARM_INNER_X_M, -0.12, side * (Math.abs(mount.x) - 0.1), y, mount.z)
      stretch(springs.current[i], side * SPRING_TOP.x, SPRING_TOP.y, side * 0.62, y + 0.02, mount.z)
    })
  })

  return WHEELS.map((mount, i) => (
    <group key={`${mount.x}:${mount.z}`}>
      <group
        ref={(group) => {
          groups.current[i] = group
        }}
      >
        <Wheel tyre={tyre} radiusM={radiusM} side={Math.sign(mount.x)} />
      </group>
      <mesh
        ref={(mesh) => {
          arms.current[i] = mesh
        }}
        castShadow
      >
        <boxGeometry args={[0.05, 1, 0.22]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
      <mesh
        ref={(mesh) => {
          springs.current[i] = mesh
        }}
        castShadow
      >
        <cylinderGeometry args={[0.035, 0.035, 1, 8]} />
        <Metal color={palette.danger} />
      </mesh>
    </group>
  ))
}

const from = new Vector3()
const to = new Vector3()
const Y_AXIS = new Vector3(0, 1, 0)

/** Lays a unit-long part between two points across the car. */
function stretch(
  mesh: Mesh | null | undefined,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  z: number,
) {
  if (!mesh) return
  from.set(fromX, fromY, z)
  to.set(toX, toY, z)
  mesh.position.lerpVectors(from, to, 0.5)
  to.sub(from)
  mesh.scale.y = to.length()
  mesh.quaternion.setFromUnitVectors(Y_AXIS, to.normalize())
}

/** A fat tyre with rounded shoulders and two rows of tread blocks, axle along y. */
function tyreGeometry(radiusM: number): BufferGeometry {
  const half = radiusM * 0.42
  const carcass = radiusM * 0.95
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
    for (let i = 0; i < TREAD_BLOCKS; i++) {
      const block = new BoxGeometry(radiusM * 0.1, half * 0.85, radiusM * 0.24).toNonIndexed()
      block.translate(carcass, row * half * 0.5, 0)
      block.rotateY(((i + (row > 0 ? 0.5 : 0)) / TREAD_BLOCKS) * Math.PI * 2)
      parts.push(block)
    }
  }
  return mergeGeometries(parts)
}

type WheelProps = { readonly tyre: BufferGeometry; readonly radiusM: number; readonly side: number }

function Wheel({ tyre, radiusM, side }: WheelProps) {
  const faceM = radiusM * 0.3
  return (
    // The axle is the geometry's y axis: +y becomes the outside of the wheel on either side of the car.
    <group rotation={[0, 0, (-side * Math.PI) / 2]}>
      <mesh geometry={tyre} castShadow>
        <meshStandardMaterial color={palette.rubber} flatShading roughness={0.95} />
      </mesh>
      <mesh position={[0, faceM * 0.7, 0]}>
        <cylinderGeometry args={[radiusM * 0.6, radiusM * 0.6, faceM * 0.4, 14]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
      {[0, 1, 2, 3, 4].map((spoke) => (
        <mesh key={spoke} position={[0, faceM, 0]} rotation={[0, (spoke / 5) * Math.PI * 2, 0]}>
          <boxGeometry args={[radiusM * 0.14, 0.03, radiusM * 1.1]} />
          <Metal color={palette.aluminium} metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, faceM * 1.1, 0]}>
        <cylinderGeometry args={[radiusM * 0.14, radiusM * 0.18, 0.05, 8]} />
        <Metal color={palette.chrome} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

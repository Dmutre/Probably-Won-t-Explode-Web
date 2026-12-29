import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { type Group, type Mesh, Vector3 } from 'three'
import { vehicleData } from '../data'
import { Metal } from '../garage/models/primitives'
import { restingSpringLengthM, type SuspensionId, type VehicleSetup, wheelRadiusM } from '../sim'
import { palette } from '../ui/palette'
import { carMotion } from './carMotion'
import { MOUNT_Y_M, WHEELS } from './chassisLayout'
import { DIFF_HALF_M, DRIVELINE_Y_M, isDrivenWheel } from './Drivetrain'
import { BrakeCaliper, BrakeRotor, tyreGeometry, Wheel } from './wheelParts'

// Wheels and the arms and springs that hold them. Suspension travel comes from the physics; spin is drawn
// from the car's speed, plus wheelspin, minus a locked handbrake.

const TRAVEL_FOLLOW_PER_S = 28
/** A wheel spinning up on full throttle turns this much faster than the road, m/s at the tread. */
const WHEELSPIN_MS = 14
const FULL_SPIN_MS = 25
const ARM_INNER_X_M = 0.4
const SPRING_TOP = { x: 0.44, y: 0.3 } as const

const SPRINGS: Readonly<Record<SuspensionId, { readonly radiusM: number; readonly color: string }>> = {
  city: { radiusM: 0.028, color: palette.fuelSystem },
  offRoad: { radiusM: 0.036, color: palette.danger },
  heavyDuty: { radiusM: 0.055, color: palette.standSteel },
}

type WheelsProps = {
  readonly setup: VehicleSetup
  /** Spring length of a wheel right now, or null before the physics knows it. */
  readonly springLengthM: (wheel: number) => number | null
}

/** A dragged wheel turns slower than the road, but not backwards. */
function treadSpeedMs(spinMs: number): number {
  const { speedMs } = carMotion
  return spinMs < 0 ? Math.max(0, speedMs + spinMs) : speedMs + spinMs
}

export function Wheels({ setup, springLengthM }: WheelsProps) {
  const radiusM = wheelRadiusM(setup.chassis, vehicleData)
  const restLengthM = restingSpringLengthM(setup.suspension, vehicleData)
  const hubs = useRef<(Group | null)[]>([])
  const shafts = useRef<(Mesh | null)[]>([])
  const groups = useRef<(Group | null)[]>([])
  const arms = useRef<(Mesh | null)[]>([])
  const springs = useRef<(Mesh | null)[]>([])
  const lengths = useRef(WHEELS.map(() => restLengthM))
  const spins = useRef(WHEELS.map(() => 0))
  const { tyres } = setup.chassis
  const tyre = useMemo(() => tyreGeometry(radiusM, tyres), [radiusM, tyres])
  const spring = SPRINGS[setup.suspension]

  useFrame((_, frameS) => {
    const ease = 1 - Math.exp(-TRAVEL_FOLLOW_PER_S * frameS)
    WHEELS.forEach((mount, i) => {
      const group = groups.current[i]
      const motion = carMotion.wheels[i]
      if (!group || !motion) return
      const length = lengths.current[i] ?? restLengthM
      const eased = length + ((springLengthM(i) ?? restLengthM) - length) * ease
      lengths.current[i] = eased
      const slowShare = Math.max(0, 1 - Math.abs(carMotion.speedMs) / FULL_SPIN_MS)
      const treadMs = motion.isLocked ? 0 : treadSpeedMs(motion.wheelspin * WHEELSPIN_MS * slowShare)
      const spin = ((spins.current[i] ?? 0) + (treadMs / radiusM) * frameS) % (Math.PI * 2)
      spins.current[i] = spin

      const y = MOUNT_Y_M - eased
      group.position.set(mount.x, y, mount.z)
      // Steering is positive to the right; a positive turn about y is to the left.
      group.rotation.set(spin, mount.isFront ? -carMotion.steerRad : 0, 0, 'YXZ')
      const hub = hubs.current[i]
      hub?.position.copy(group.position)
      hub?.rotation.set(0, group.rotation.y, 0)
      const side = Math.sign(mount.x)
      stretch(
        shafts.current[i],
        side * DIFF_HALF_M,
        DRIVELINE_Y_M,
        side * (Math.abs(mount.x) - 0.08),
        y,
        mount.z,
      )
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
        <BrakeRotor kind={setup.brakes} radiusM={radiusM} side={Math.sign(mount.x)} />
      </group>
      <group
        ref={(group) => {
          hubs.current[i] = group
        }}
      >
        <BrakeCaliper kind={setup.brakes} radiusM={radiusM} side={Math.sign(mount.x)} />
      </group>
      {isDrivenWheel(setup.chassis.drive, mount.isFront) && (
        <mesh
          ref={(mesh) => {
            shafts.current[i] = mesh
          }}
          castShadow
        >
          <cylinderGeometry args={[0.028, 0.028, 1, 8]} />
          <Metal color={palette.boost} metalness={0.4} />
        </mesh>
      )}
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
        <cylinderGeometry args={[spring.radiusM, spring.radiusM, 1, 8]} />
        <Metal color={spring.color} />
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

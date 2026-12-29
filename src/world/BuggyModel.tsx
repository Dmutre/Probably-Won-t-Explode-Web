import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, MeshStandardMaterial } from 'three'
import { Engine } from '../garage/Engine'
import { Metal, Tube } from '../garage/models/primitives'
import { engineTelemetry } from '../garage/motion'
import type { CargoKind } from '../quests/job'
import type { VehicleSetup } from '../sim'
import { jobById, useJobStore } from '../store/jobStore'
import { palette } from '../ui/palette'
import { Cargo } from './Cargo'
import { carMotion } from './carMotion'
import { Drivetrain } from './Drivetrain'

// The buggy: a tube frame with a roll cage, sheet-metal panels, a driver, and the stand's own engine model bolted in at
// the back, so the player sees their build on the road (GDD: "the engine sticks out").

/** The engine model is built at stand scale; this shrinks it into the buggy. */
const ENGINE_SCALE = 0.42
const FRAME_RADIUS_M = 0.035

type V = readonly [number, number, number]

const FRAME: readonly (readonly V[])[] = [
  // Floor rails, front to back, both sides.
  [
    [0.55, -0.15, 1.5],
    [0.6, -0.15, 0.2],
    [0.6, -0.12, -1.3],
  ],
  [
    [-0.55, -0.15, 1.5],
    [-0.6, -0.15, 0.2],
    [-0.6, -0.12, -1.3],
  ],
  // Roll hoop behind the seat.
  [
    [0.6, -0.15, -0.15],
    [0.55, 0.65, -0.2],
    [0.35, 0.95, -0.22],
    [-0.35, 0.95, -0.22],
    [-0.55, 0.65, -0.2],
    [-0.6, -0.15, -0.15],
  ],
  // Front hoop over the dashboard.
  [
    [0.55, -0.15, 0.75],
    [0.42, 0.55, 0.55],
    [-0.42, 0.55, 0.55],
    [-0.55, -0.15, 0.75],
  ],
  // Roof bars from the front hoop to the roll hoop.
  [
    [0.42, 0.55, 0.55],
    [0.36, 0.92, -0.18],
  ],
  [
    [-0.42, 0.55, 0.55],
    [-0.36, 0.92, -0.18],
  ],
  // Rear bars down to the back of the frame, around the engine.
  [
    [0.5, 0.8, -0.22],
    [0.6, 0.25, -1.25],
  ],
  [
    [-0.5, 0.8, -0.22],
    [-0.6, 0.25, -1.25],
  ],
]

/** What the running engine does to the light body: a tremble at idle, a heave as it labours, a twist on gas. */
const TREMBLE_RAD = 0.0012
const LUG_HEAVE_M = 0.014
const LUG_PITCH_RAD = 0.01
const GAS_TWIST_RAD = 0.014
const TWIST_FOLLOW_PER_S = 9

/** On the road the active job's load; in the garage a preview of the job being looked at. */
function useCargoOnBoard(): CargoKind | null {
  return useJobStore((s) => (s.active ?? jobById(s.selected))?.cargo ?? null)
}

export function BuggyBody({ setup }: { readonly setup: VehicleSetup }) {
  const cargo = useCargoOnBoard()
  const body = useRef<Group>(null)
  const twistRad = useRef(0)
  useFrame(({ clock }, frameS) => {
    if (!body.current) return
    const { isRunning, throttle } = engineTelemetry
    const { lugging } = carMotion
    const t = clock.elapsedTime
    // The crank's torque turns the car the other way round.
    const target = isRunning ? throttle * GAS_TWIST_RAD : 0
    twistRad.current += (target - twistRad.current) * (1 - Math.exp(-TWIST_FOLLOW_PER_S * frameS))
    const tremble = isRunning ? Math.sin(t * 62) * TREMBLE_RAD : 0
    body.current.position.y = Math.abs(Math.sin(t * 24)) * lugging * LUG_HEAVE_M
    body.current.rotation.set(Math.sin(t * 24) * lugging * LUG_PITCH_RAD, 0, twistRad.current + tremble)
  })
  return (
    <group ref={body}>
      {FRAME.map((points) => (
        <Tube
          key={points.map((p) => p.join(',')).join(';')}
          points={points}
          radiusM={FRAME_RADIUS_M}
          color={palette.standSteel}
          metalness={0.3}
          segments={12}
        />
      ))}
      <BodyPanels />
      <Drivetrain gearbox={setup.chassis.gearbox} drive={setup.chassis.drive} />
      <Lights />
      <Driver />
      {cargo && <Cargo kind={cargo} />}
      <group position={[0, -0.13, -0.78]} scale={ENGINE_SCALE}>
        <Engine />
      </group>
    </group>
  )
}

type Panel = {
  readonly name: string
  readonly at: V
  readonly size: V
  readonly tilt?: V
  readonly color: string
}

const PANELS: readonly Panel[] = [
  { name: 'floor', at: [0, -0.16, 0.3], size: [1.1, 0.04, 2.4], color: palette.castIron },
  {
    name: 'bonnet',
    at: [0, 0.13, 1.12],
    size: [0.84, 0.06, 0.86],
    tilt: [0.27, 0, 0],
    color: palette.danger,
  },
  {
    name: 'stripe',
    at: [0, 0.163, 1.12],
    size: [0.16, 0.01, 0.86],
    tilt: [0.27, 0, 0],
    color: palette.roadPaint,
  },
  {
    name: 'nose',
    at: [0, -0.05, 1.52],
    size: [0.84, 0.17, 0.08],
    tilt: [-0.15, 0, 0],
    color: palette.danger,
  },
  { name: 'noseLeft', at: [0.4, 0.0, 1.12], size: [0.05, 0.26, 0.84], color: palette.danger },
  { name: 'noseRight', at: [-0.4, 0.0, 1.12], size: [0.05, 0.26, 0.84], color: palette.danger },
  { name: 'dash', at: [0, 0.27, 0.66], size: [0.86, 0.2, 0.08], tilt: [-0.3, 0, 0], color: palette.rubber },
  { name: 'doorLeft', at: [0.6, 0.02, 0.28], size: [0.04, 0.26, 0.8], color: palette.danger },
  { name: 'doorRight', at: [-0.6, 0.02, 0.28], size: [0.04, 0.26, 0.8], color: palette.danger },
  { name: 'bumper', at: [0, -0.17, 1.64], size: [1.1, 0.08, 0.08], color: palette.standSteel },
  { name: 'rearBar', at: [0, -0.1, -1.36], size: [1.24, 0.08, 0.06], color: palette.standSteel },
  { name: 'roof', at: [0, 0.79, 0.17], size: [0.8, 0.03, 0.78], tilt: [0.47, 0, 0], color: palette.danger },
  { name: 'seat', at: [0, 0.0, 0.08], size: [0.5, 0.14, 0.44], color: palette.rubber },
  {
    name: 'seatBack',
    at: [0, 0.27, -0.16],
    size: [0.48, 0.56, 0.1],
    tilt: [-0.18, 0, 0],
    color: palette.rubber,
  },
]

/** Sheet metal over the tubes: a nose with a stripe, low doors, a roof panel, the dash and the seat. */
function BodyPanels() {
  return PANELS.map(({ name, at, size, tilt = [0, 0, 0], color }) => (
    <mesh key={name} position={[...at]} rotation={[...tilt]} castShadow receiveShadow>
      <boxGeometry args={[...size]} />
      <Metal color={color} metalness={0.1} roughness={0.45} />
    </mesh>
  ))
}

const TAIL_LIGHT_GLOW = { off: 0.25, braking: 3.5 } as const

/** Headlights, and tail lights that brighten under braking. */
function Lights() {
  const tailLights = useRef<(MeshStandardMaterial | null)[]>([])
  useFrame(() => {
    for (const material of tailLights.current)
      if (material)
        material.emissiveIntensity = carMotion.isBraking ? TAIL_LIGHT_GLOW.braking : TAIL_LIGHT_GLOW.off
  })
  return [-1, 1].map((side, i) => (
    <group key={side}>
      <mesh position={[side * 0.31, 0.17, 1.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.105, 0.07, 0.13, 10]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
      <mesh position={[side * 0.31, 0.17, 1.567]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.088, 0.088, 0.01, 10]} />
        <meshStandardMaterial
          color={palette.headlight}
          emissive={palette.headlight}
          emissiveIntensity={0.7}
        />
      </mesh>
      <mesh position={[side * 0.52, -0.02, -1.38]}>
        <boxGeometry args={[0.16, 0.08, 0.04]} />
        <meshStandardMaterial
          ref={(material) => {
            tailLights.current[i] = material
          }}
          color={palette.coil}
          emissive={palette.tailLight}
          emissiveIntensity={TAIL_LIGHT_GLOW.off}
        />
      </mesh>
    </group>
  ))
}

/** How far the driver's head leans against a corner or a pull, radians per m/s². */
const HEAD_LEAN_RAD_PER_MS2 = 0.022
/** The steering wheel turns several times further than the front wheels. */
const STEERING_WHEEL_RATIO = 3.2

/** Somebody at the wheel: a helmet that leans with the forces, and hands that hold the turning wheel. */
function Driver() {
  const head = useRef<Group>(null)
  const steeringWheel = useRef<Group>(null)
  useFrame(() => {
    // Thrown outwards: accelerating to the right leans the head to the left, pulling away tips it back.
    head.current?.rotation.set(
      -carMotion.accelerationMs2 * HEAD_LEAN_RAD_PER_MS2,
      -carMotion.steerRad * 0.5,
      -carMotion.sideAccelerationMs2 * HEAD_LEAN_RAD_PER_MS2,
    )
    if (steeringWheel.current) steeringWheel.current.rotation.z = carMotion.steerRad * STEERING_WHEEL_RATIO
  })
  return (
    <group>
      <mesh position={[0, 0.29, 0.02]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.34, 0.42, 0.22]} />
        <meshStandardMaterial color={palette.overalls} flatShading />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Tube
            points={[
              [side * 0.19, 0.44, 0.04],
              [side * 0.24, 0.28, 0.24],
              [side * 0.13, 0.35, 0.48],
            ]}
            radiusM={0.045}
            color={palette.overalls}
            metalness={0}
            segments={6}
          />
          <Tube
            points={[
              [side * 0.1, 0.1, 0.12],
              [side * 0.13, 0.17, 0.45],
              [side * 0.13, -0.08, 0.78],
            ]}
            radiusM={0.065}
            color={palette.overalls}
            metalness={0}
            segments={6}
          />
        </group>
      ))}
      <group ref={head} position={[0, 0.5, 0.0]}>
        <mesh position={[0, 0.13, 0]} castShadow>
          <icosahedronGeometry args={[0.155, 1]} />
          <Metal color={palette.oilFilter} metalness={0.05} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.13, 0.095]}>
          <boxGeometry args={[0.2, 0.085, 0.1]} />
          <Metal color={palette.rubber} metalness={0.4} roughness={0.2} />
        </mesh>
      </group>
      <group position={[0, 0.36, 0.52]} rotation={[-0.45, 0, 0]}>
        <group ref={steeringWheel}>
          <mesh>
            <torusGeometry args={[0.15, 0.02, 5, 14]} />
            <Metal color={palette.castIron} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.28, 0.035, 0.02]} />
            <Metal color={palette.aluminium} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

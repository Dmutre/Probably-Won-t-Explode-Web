import { Engine } from '../garage/Engine'
import { Metal, Tube } from '../garage/models/primitives'
import { palette } from '../ui/palette'

// The buggy: a tube frame with a roll cage, a seat, a nose, and the stand's own engine model bolted in at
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

export function BuggyBody() {
  return (
    <group>
      {FRAME.map((points) => (
        <Tube
          key={points.map((p) => p.join(',')).join(';')}
          points={points}
          radiusM={FRAME_RADIUS_M}
          color={palette.standSteel}
          metalness={0.3}
        />
      ))}
      {/* Floor pan, seat and nose. */}
      <mesh position={[0, -0.16, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.04, 2.2]} />
        <Metal color={palette.castIron} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.08, 0.05]} castShadow>
        <boxGeometry args={[0.5, 0.45, 0.45]} />
        <meshStandardMaterial color={palette.coil} flatShading />
      </mesh>
      <mesh position={[0, -0.02, 1.35]} rotation={[0.35, 0, 0]} castShadow>
        <boxGeometry args={[1.0, 0.08, 0.7]} />
        <meshStandardMaterial color={palette.danger} flatShading />
      </mesh>
      {/* Steering wheel. */}
      <mesh position={[0, 0.38, 0.45]} rotation={[-0.9, 0, 0]}>
        <torusGeometry args={[0.15, 0.025, 6, 14]} />
        <Metal color={palette.rubber} />
      </mesh>
      <group position={[0, -0.13, -0.78]} scale={ENGINE_SCALE}>
        <Engine />
      </group>
    </group>
  )
}

/** A chunky off-road tyre on a steel rim. The group is rotated by the controller for spin and steering. */
export function WheelModel({ radiusM, side }: { readonly radiusM: number; readonly side: number }) {
  const width = radiusM * 0.85
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[radiusM, radiusM, width, 16]} />
        <meshStandardMaterial color={palette.rubber} flatShading />
      </mesh>
      <mesh position={[0, (side * width) / 2 + side * 0.005, 0]}>
        <cylinderGeometry args={[radiusM * 0.55, radiusM * 0.55, 0.02, 10]} />
        <Metal color={palette.aluminium} metalness={0.7} />
      </mesh>
      {[0, Math.PI / 2].map((angle) => (
        <mesh key={angle} position={[0, (side * width) / 2 + side * 0.01, 0]} rotation={[0, angle, 0]}>
          <boxGeometry args={[radiusM * 1.05, 0.015, 0.05]} />
          <Metal color={palette.castIron} metalness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

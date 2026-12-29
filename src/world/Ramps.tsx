import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { palette } from '../ui/palette'
import { Sign } from './Sign'
import { type Ramp, rampAngleRad, rampHeightM, testGround } from './testGround'

const RAMP_THICKNESS_M = 0.5
const CURB_M = 0.18
const WALL_STEP_M = 1.5
const RAMP_COLORS: Readonly<Record<number, string>> = {
  10: palette.ok,
  15: palette.warning,
  25: palette.danger,
}

/** The three test ramps and the long hill, as solid boxes the car drives over. */
export function Ramps() {
  return testGround.ramps.map((ramp) => (
    <group key={`${ramp.x}:${ramp.z}`}>
      <RigidBody type="fixed" colliders={false}>
        {rampPieces(ramp).map((piece) => (
          <CuboidCollider
            key={piece.key}
            args={[piece.size[0] / 2, piece.size[1] / 2, piece.size[2] / 2]}
            position={[...piece.position]}
            rotation={[piece.rotationX, 0, 0]}
            friction={1}
          />
        ))}
      </RigidBody>
      <RampModel ramp={ramp} />
    </group>
  ))
}

/** An up-slope, a plateau and a down-slope, as solid boxes. The slope rises by the ramp's grade. */
function rampPieces(ramp: Ramp) {
  const angle = rampAngleRad(ramp)
  const height = rampHeightM(ramp)
  const slopeLength = Math.hypot(ramp.lengthM, height)
  const lift = (RAMP_THICKNESS_M / 2) * Math.cos(angle)
  return [
    {
      key: 'up',
      position: [ramp.x, height / 2 - lift, ramp.z + ramp.lengthM / 2] as const,
      rotationX: -angle,
      size: [ramp.widthM, RAMP_THICKNESS_M, slopeLength] as const,
    },
    {
      key: 'top',
      position: [ramp.x, height / 2, ramp.z + ramp.lengthM + ramp.plateauM / 2] as const,
      rotationX: 0,
      size: [ramp.widthM, height, ramp.plateauM] as const,
    },
    {
      key: 'down',
      position: [ramp.x, height / 2 - lift, ramp.z + ramp.lengthM * 1.5 + ramp.plateauM] as const,
      rotationX: angle,
      size: [ramp.widthM, RAMP_THICKNESS_M, slopeLength] as const,
    },
  ]
}

/** Asphalt with coloured edges, on a concrete wall; the grade is on a sign at its foot. */
function RampModel({ ramp }: { readonly ramp: Ramp }) {
  const color = RAMP_COLORS[ramp.gradePercent] ?? palette.asphalt
  return (
    <group>
      {rampPieces(ramp).map((piece) => (
        <group key={piece.key} position={[...piece.position]} rotation={[piece.rotationX, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[...piece.size]} />
            <meshStandardMaterial color={palette.asphalt} roughness={0.95} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (piece.size[0] / 2 - CURB_M), piece.size[1] / 2 + 0.006, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
            >
              <planeGeometry args={[CURB_M * 2, piece.size[2]]} />
              <meshStandardMaterial color={color} />
            </mesh>
          ))}
        </group>
      ))}
      <SideWalls ramp={ramp} />
      <Sign
        position={[ramp.x + ramp.widthM / 2 + 1.4, 0, ramp.z - 1]}
        text={`${ramp.gradePercent}%`}
        color={color}
        textColor={palette.text}
      />
    </group>
  )
}

/** Steps of concrete under the slopes, so a ramp is a solid hill and not a floating board. */
function SideWalls({ ramp }: { readonly ramp: Ramp }) {
  const height = rampHeightM(ramp)
  const steps = Math.max(8, Math.round(ramp.lengthM / WALL_STEP_M))
  const stepM = ramp.lengthM / steps
  return Array.from({ length: steps - 1 }, (_, i) => i + 1).flatMap((i) => {
    const top = (height * i) / steps - 0.06
    const up = ramp.z + stepM * (i + 0.5)
    const down = ramp.z + ramp.lengthM * 2 + ramp.plateauM - stepM * (i + 0.5)
    return [up, down].map((z) => (
      <mesh key={z} position={[ramp.x, top / 2, z]} receiveShadow>
        <boxGeometry args={[ramp.widthM - 0.3, top, stepM]} />
        <meshStandardMaterial color={palette.wall} flatShading />
      </mesh>
    ))
  })
}

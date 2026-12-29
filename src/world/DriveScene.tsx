import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier'
import { EngineAudio } from '../garage/EngineAudio'
import { palette } from '../ui/palette'
import { type Ramp, rampAngleRad, rampHeightM, testGround } from './testGround'
import { Vehicle } from './Vehicle'

const RAMP_THICKNESS_M = 0.5
const GROUND_DEPTH_M = 1
const RAMP_COLORS: Readonly<Record<number, string>> = {
  10: palette.ok,
  15: palette.warning,
  25: palette.danger,
}
const ZONE_COLORS: Readonly<Record<string, string>> = {
  asphalt: palette.asphalt,
  softSand: palette.sand,
  mud: palette.mud,
}

export function DriveScene() {
  const { size } = testGround
  const groundCenterZ = size.lengthM / 2 - 100
  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <fog attach="fog" args={[palette.sky, 120, 420]} />
      <hemisphereLight args={[palette.sky, palette.floor, 0.8]} />
      <directionalLight position={[40, 80, -30]} intensity={2} castShadow shadow-mapSize={[2048, 2048]} />
      <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            args={[size.widthM / 2, GROUND_DEPTH_M / 2, size.lengthM / 2]}
            position={[0, -GROUND_DEPTH_M / 2, groundCenterZ]}
            friction={1}
          />
          {testGround.ramps.map((ramp) => (
            <RampColliders key={ramp.gradePercent} ramp={ramp} />
          ))}
        </RigidBody>
        <Vehicle />
      </Physics>
      <Ground centerZ={groundCenterZ} />
      {testGround.ramps.map((ramp) => (
        <RampModel key={ramp.gradePercent} ramp={ramp} />
      ))}
      <BrakeZone />
      <GaragePad />
      <EngineAudio />
    </>
  )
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

function RampColliders({ ramp }: { readonly ramp: Ramp }) {
  return (
    <>
      {rampPieces(ramp).map((piece) => (
        <CuboidCollider
          key={piece.key}
          args={[piece.size[0] / 2, piece.size[1] / 2, piece.size[2] / 2]}
          position={[...piece.position]}
          rotation={[piece.rotationX, 0, 0]}
          friction={1}
        />
      ))}
    </>
  )
}

function RampModel({ ramp }: { readonly ramp: Ramp }) {
  const color = RAMP_COLORS[ramp.gradePercent] ?? palette.asphalt
  const height = rampHeightM(ramp)
  return (
    <group>
      {rampPieces(ramp).map((piece) => (
        <mesh
          key={piece.key}
          position={[...piece.position]}
          rotation={[piece.rotationX, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[...piece.size]} />
          <meshStandardMaterial color={piece.key === 'top' ? palette.asphalt : color} flatShading />
        </mesh>
      ))}
      {/* A signpost at the foot of the ramp, coloured like it: green 10%, amber 15%, red 25%. */}
      <group position={[ramp.x - ramp.widthM / 2 - 1, 0, ramp.z - 1]}>
        <mesh position={[0, 1, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 2, 6]} />
          <meshStandardMaterial color={palette.castIron} />
        </mesh>
        <mesh position={[0, 2.1, 0]}>
          <boxGeometry args={[1.2, 0.7, 0.08]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
        {/* One white tick per 5% of grade. */}
        {Array.from({ length: Math.round(ramp.gradePercent / 5) }, (_, i) => -0.45 + i * 0.18).map((x) => (
          <mesh key={x} position={[x, 2.1, 0.05]}>
            <boxGeometry args={[0.1, 0.4, 0.02]} />
            <meshStandardMaterial color={palette.text} />
          </mesh>
        ))}
      </group>
      <mesh
        position={[ramp.x, height + 0.01, ramp.z + ramp.lengthM + ramp.plateauM / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[ramp.widthM * 0.9, 0.3]} />
        <meshStandardMaterial color={palette.text} />
      </mesh>
    </group>
  )
}

/** Dirt everywhere, with the runway, sand and mud drawn on top and dashes down the runway's middle. */
function Ground({ centerZ }: { readonly centerZ: number }) {
  const { size, zones } = testGround
  const runway = zones.find((zone) => zone.name === 'runway')
  const dashes = runway
    ? Array.from(
        { length: Math.floor((runway.maxZ - runway.minZ) / 20) },
        (_, i) => runway.minZ + 10 + i * 20,
      )
    : []
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, centerZ]} receiveShadow>
        <planeGeometry args={[size.widthM, size.lengthM]} />
        <meshStandardMaterial color={palette.dirt} />
      </mesh>
      {zones.map((zone, i) => (
        <mesh
          key={zone.name}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[(zone.minX + zone.maxX) / 2, 0.01 + i * 0.002, (zone.minZ + zone.maxZ) / 2]}
          receiveShadow
        >
          <planeGeometry args={[zone.maxX - zone.minX, zone.maxZ - zone.minZ]} />
          <meshStandardMaterial color={ZONE_COLORS[zone.surface] ?? palette.dirt} />
        </mesh>
      ))}
      {dashes.map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, z]}>
          <planeGeometry args={[0.25, 8]} />
          <meshStandardMaterial color={palette.text} />
        </mesh>
      ))}
    </group>
  )
}

/** Cones down both sides of the braking zone at the end of the runway. */
function BrakeZone() {
  const { startZ, endZ, coneSpacingM, laneHalfWidthM } = testGround.brakeZone
  const zs = Array.from(
    { length: Math.floor((endZ - startZ) / coneSpacingM) + 1 },
    (_, i) => startZ + i * coneSpacingM,
  )
  return (
    <group>
      {zs.flatMap((z) =>
        [-laneHalfWidthM, laneHalfWidthM].map((x) => (
          <mesh key={`${x}:${z}`} position={[x, 0.35, z]} castShadow>
            <coneGeometry args={[0.25, 0.7, 10]} />
            <meshStandardMaterial color={palette.boost} flatShading />
          </mesh>
        )),
      )}
    </group>
  )
}

/** Grandpa's shed and the pad in front of it: stop on the pad and press G to work on the car. */
function GaragePad() {
  const pad = testGround.garagePad
  return (
    <group position={[pad.x, 0, pad.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[pad.sizeM * 0.42, pad.sizeM * 0.5, 4, 1, Math.PI / 4]} />
        <meshStandardMaterial color={palette.socketEmpty} />
      </mesh>
      <group position={[-pad.sizeM, 0, 0]}>
        <mesh position={[0, 1.6, 0]} castShadow>
          <boxGeometry args={[5, 3.2, 6]} />
          <meshStandardMaterial color={palette.brick} flatShading />
        </mesh>
        <mesh position={[0, 3.6, 0]} rotation={[0, 0, Math.PI / 4]} castShadow>
          <boxGeometry args={[2.6, 2.6, 6.2]} />
          <meshStandardMaterial color={palette.rollerDoor} flatShading />
        </mesh>
        <mesh position={[2.52, 1.3, 0]}>
          <boxGeometry args={[0.05, 2.4, 3]} />
          <meshStandardMaterial color={palette.rollerDoor} flatShading />
        </mesh>
      </group>
    </group>
  )
}

import { ConeCollider, CuboidCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import { useDriveStore } from '../store/gameStore'
import { palette } from '../ui/palette'
import { Instances, type Placement } from './Instances'
import { Sign } from './Sign'
import { testGround } from './testGround'

// Everything built on and beside the runway: paint, reflector posts, speed boards, the braking zone with
// its cones, and Grandpa's shed.

const DASH = { lengthM: 6, everyM: 14, widthM: 0.18 } as const
const POST_EVERY_M = 25
const PAINT_Y_M = 0.012
const CONE = { heightM: 0.7, radiusM: 0.24, massKg: 2 } as const

function range(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
}

const flat = (x: number, y: number, z: number, size: Placement['size']): Placement => ({
  x,
  y,
  z,
  turnRad: 0,
  size,
  tone: 0,
})

export function RoadDetails() {
  return (
    <>
      <RunwayPaint />
      <BrakeZone />
      {testGround.speedBoards.map((board) => (
        <Sign
          key={board.speedKmh}
          position={[-9, 0, board.z]}
          text={String(board.speedKmh)}
          color={palette.roadPaint}
          textColor={palette.danger}
        />
      ))}
      <GaragePad />
    </>
  )
}

/** Edge lines, centre dashes and reflector posts: the closer they rush past, the faster the car feels. */
function RunwayPaint() {
  const runway = testGround.zones.find((zone) => zone.surface === 'asphalt')
  const { paint, posts } = useMemo(() => {
    if (!runway) return { paint: [], posts: [] }
    const { minX, maxX, minZ, maxZ } = runway
    const middleZ = (minZ + maxZ) / 2
    const edges = [minX + 0.35, maxX - 0.35].map((x) =>
      flat(x, PAINT_Y_M, middleZ, [0.14, 0.004, maxZ - minZ]),
    )
    const dashes = range(minZ + DASH.everyM, maxZ - DASH.everyM, DASH.everyM).map((z) =>
      flat(0, PAINT_Y_M, z, [DASH.widthM, 0.004, DASH.lengthM]),
    )
    const start = flat(0, PAINT_Y_M, testGround.spawn.z + 2.2, [maxX - minX - 1.4, 0.004, 0.45])
    return {
      paint: [...edges, ...dashes, start],
      posts: range(minZ, maxZ, POST_EVERY_M).flatMap((z) =>
        [minX - 1, maxX + 1].map((x) => flat(x, 0.45, z, [0.1, 0.9, 0.1])),
      ),
    }
  }, [runway])
  return (
    <>
      <Instances placements={paint} colors={[palette.roadPaint, palette.roadPaint]}>
        <boxGeometry />
      </Instances>
      <Instances placements={posts} colors={[palette.roadPaint, palette.roadPaint]} castShadow>
        <boxGeometry />
      </Instances>
      <Instances
        placements={posts.map((post) => ({ ...post, y: 0.78, size: [0.12, 0.12, 0.12] as const }))}
        colors={[palette.danger, palette.danger]}
      >
        <boxGeometry />
      </Instances>
    </>
  )
}

/** Cones down both sides of the braking zone. They fly when hit; resetting the car sets them up again. */
function BrakeZone() {
  const { startZ, endZ, coneSpacingM, laneHalfWidthM } = testGround.brakeZone
  const resetCount = useDriveStore((s) => s.resetCount)
  const cones = range(startZ, endZ, coneSpacingM).flatMap((z) =>
    [-laneHalfWidthM, laneHalfWidthM].map((x) => ({ x, z })),
  )
  return (
    <>
      {cones.map(({ x, z }) => (
        <RigidBody
          key={`${resetCount}:${x}:${z}`}
          colliders={false}
          position={[x, CONE.heightM / 2 + 0.01, z]}
          angularDamping={0.8}
          linearDamping={0.2}
        >
          <ConeCollider args={[CONE.heightM / 2, CONE.radiusM]} mass={CONE.massKg} friction={0.8} />
          <mesh castShadow>
            <coneGeometry args={[CONE.radiusM * 0.8, CONE.heightM, 10]} />
            <meshStandardMaterial color={palette.boost} flatShading />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[CONE.radiusM * 0.4, CONE.radiusM * 0.56, 0.16, 10]} />
            <meshStandardMaterial color={palette.roadPaint} flatShading />
          </mesh>
          <mesh position={[0, -CONE.heightM / 2 + 0.02, 0]} castShadow>
            <boxGeometry args={[CONE.radiusM * 2, 0.04, CONE.radiusM * 2]} />
            <meshStandardMaterial color={palette.boost} flatShading />
          </mesh>
        </RigidBody>
      ))}
    </>
  )
}

const SHED = { widthM: 5, heightM: 2.8, depthM: 6, roofRiseM: 1.3, eavesM: 0.4 } as const

/** Grandpa's shed and the pad in front of it: stop on the pad and press G to work on the car. */
function GaragePad() {
  const pad = testGround.garagePad
  const { widthM, heightM, depthM, roofRiseM, eavesM } = SHED
  const roofHalfM = depthM / 2 + eavesM
  const roofSlope = Math.atan2(roofRiseM, roofHalfM)
  return (
    <group position={[pad.x, 0, pad.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[pad.sizeM, pad.sizeM]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[pad.sizeM * 0.62, pad.sizeM * 0.68, 4, 1, Math.PI / 4]} />
        <meshStandardMaterial color={palette.socketEmpty} />
      </mesh>
      <group position={[-pad.sizeM, 0, 0]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[widthM / 2, heightM / 2, depthM / 2]} position={[0, heightM / 2, 0]} />
        </RigidBody>
        <mesh position={[0, heightM / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[widthM, heightM, depthM]} />
          <meshStandardMaterial color={palette.brick} flatShading />
        </mesh>
        {/* Gable: a triangular prism under the two roof sheets. */}
        <mesh
          position={[0, heightM + roofRiseM / 3, 0]}
          rotation={[0, 0, Math.PI / 2]}
          scale={[roofRiseM / 1.5, 1, depthM / Math.sqrt(3)]}
          castShadow
        >
          <cylinderGeometry args={[1, 1, widthM, 3, 1, false, Math.PI / 2]} />
          <meshStandardMaterial color={palette.wall} flatShading />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[0, heightM + roofRiseM / 2, (side * roofHalfM) / 2]}
            rotation={[side * roofSlope, 0, 0]}
            castShadow
          >
            <boxGeometry args={[widthM + eavesM * 2, 0.1, Math.hypot(roofHalfM, roofRiseM) + 0.1]} />
            <meshStandardMaterial color={palette.rollerDoor} flatShading metalness={0.3} roughness={0.5} />
          </mesh>
        ))}
        <mesh position={[widthM / 2 + 0.03, 1.2, 0]}>
          <boxGeometry args={[0.06, 2.4, 3.2]} />
          <meshStandardMaterial color={palette.wallTrim} flatShading />
        </mesh>
        {range(0.25, 2.2, 0.3).map((y) => (
          <mesh key={y} position={[widthM / 2 + 0.08, y, 0]}>
            <boxGeometry args={[0.05, 0.24, 2.9]} />
            <meshStandardMaterial color={palette.rollerDoor} flatShading metalness={0.3} roughness={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

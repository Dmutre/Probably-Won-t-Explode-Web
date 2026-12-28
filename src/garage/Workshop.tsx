import { palette } from '../ui/palette'
import { Metal } from './models/primitives'

const WALL_HEIGHT_M = 3.2
const ROOM_HALF_M = 4.5

/** Grandpa's half-ruined garage: floor, two walls, a workbench and the yellow engine stand. */
export function Workshop() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[ROOM_HALF_M * 2, ROOM_HALF_M * 2]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.4, 0.002, -0.3]}>
        <circleGeometry args={[0.7, 14]} />
        <meshStandardMaterial color={palette.floorStain} transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, WALL_HEIGHT_M / 2, -ROOM_HALF_M]} receiveShadow>
        <boxGeometry args={[ROOM_HALF_M * 2, WALL_HEIGHT_M, 0.1]} />
        <meshStandardMaterial color={palette.wall} flatShading />
      </mesh>
      <mesh position={[-ROOM_HALF_M, WALL_HEIGHT_M / 2, 0]} receiveShadow>
        <boxGeometry args={[0.1, WALL_HEIGHT_M, ROOM_HALF_M * 2]} />
        <meshStandardMaterial color={palette.wall} flatShading />
      </mesh>
      <mesh position={[0, 0.5, -ROOM_HALF_M + 0.06]}>
        <boxGeometry args={[ROOM_HALF_M * 2, 0.08, 0.04]} />
        <meshStandardMaterial color={palette.wallTrim} flatShading />
      </mesh>
      <Workbench />
      <EngineStand />
    </group>
  )
}

function Workbench() {
  const jars = [-0.8, -0.55, -0.3, 0.6]
  return (
    <group position={[-2.2, 0, -ROOM_HALF_M + 0.5]}>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.08, 0.8]} />
        <meshStandardMaterial color={palette.benchTop} flatShading />
      </mesh>
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]} castShadow>
          <boxGeometry args={[0.1, 0.9, 0.7]} />
          <meshStandardMaterial color={palette.bench} flatShading />
        </mesh>
      ))}
      {jars.map((x) => (
        <mesh key={x} position={[x, 1.02, -0.15]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.16, 8]} />
          <meshStandardMaterial color={palette.steam} transparent opacity={0.7} flatShading />
        </mesh>
      ))}
      <mesh position={[0.2, 1.0, 0.1]} rotation={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.5, 0.12, 0.2]} />
        <meshStandardMaterial color={palette.coil} flatShading />
      </mesh>
    </group>
  )
}

/** A yellow stand frame: two rails under the engine mounts, four legs on casters. */
function EngineStand() {
  const legs: readonly [number, number][] = [
    [-0.45, -0.75],
    [0.45, -0.75],
    [-0.45, 0.75],
    [0.45, 0.75],
  ]
  return (
    <group>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} position={[x, 0.1, 0]} castShadow>
          <boxGeometry args={[0.08, 0.06, 1.6]} />
          <Metal color={palette.standSteel} metalness={0.3} />
        </mesh>
      ))}
      {legs.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[0.07, 0.12, 0.07]} />
            <Metal color={palette.standSteel} />
          </mesh>
          <mesh position={[0, 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.03, 0.03, 0.04, 8]} />
            <Metal color={palette.rubber} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

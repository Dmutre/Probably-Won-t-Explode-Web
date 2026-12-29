import { useLayoutEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, Object3D } from 'three'
import { palette } from '../ui/palette'
import { Metal } from './models/primitives'

// Grandpa Stepan's half-ruined garage. Low-poly props only; nothing here is clickable.
const WALL_HEIGHT_M = 3.2
const ROOM_HALF_M = 4.5
const BACK_WALL_Z = -ROOM_HALF_M
const LEFT_WALL_X = -ROOM_HALF_M
const BRICK = { width: 0.42, height: 0.14, gap: 0.02, rows: 7 } as const
const FLOOR_SLAB_M = 1.5

/** With the engine stand in the middle, or an empty floor for the car. */
export function Workshop({ hasStand }: { readonly hasStand: boolean }) {
  return (
    <group>
      <Floor />
      <BackWall />
      <LeftWall />
      <OpenSideWalls />
      <Workbench />
      <ToolCart />
      <TireStack position={[2.9, 0, -3.6]} />
      <Barrel position={[-3.8, 0, 1.6]} />
      <JerryCan position={[-3.4, 0, 2.3]} />
      <HangingLamp />
      {hasStand && <EngineStand />}
    </group>
  )
}

/** Concrete slab with expansion joints, oil stains and a floor drain. */
function Floor() {
  const joints = Array.from(
    { length: Math.floor((ROOM_HALF_M * 2) / FLOOR_SLAB_M) + 1 },
    (_, i) => -ROOM_HALF_M + i * FLOOR_SLAB_M,
  )
  const stains: readonly [number, number, number][] = [
    [0.4, -0.3, 0.7],
    [-1.6, 1.4, 0.35],
    [2.2, 1.9, 0.25],
  ]
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[ROOM_HALF_M * 2, ROOM_HALF_M * 2]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      {joints.map((p) => (
        <group key={p}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[p, 0.001, 0]}>
            <planeGeometry args={[0.02, ROOM_HALF_M * 2]} />
            <meshStandardMaterial color={palette.floorStain} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, p]}>
            <planeGeometry args={[ROOM_HALF_M * 2, 0.02]} />
            <meshStandardMaterial color={palette.floorStain} />
          </mesh>
        </group>
      ))}
      {stains.map(([x, z, r]) => (
        <mesh key={`${x}:${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.002, z]}>
          <circleGeometry args={[r, 12]} />
          <meshStandardMaterial color={palette.floorStain} transparent opacity={0.55} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.2, 0.003, 2.4]}>
        <planeGeometry args={[0.4, 0.4]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
    </group>
  )
}

/** A brick plinth along the bottom of a wall, as one instanced mesh. */
function BrickBand({ lengthM }: { readonly lengthM: number }) {
  const mesh = useRef<InstancedMesh>(null)
  const bricks = useMemo(() => {
    const perRow = Math.ceil(lengthM / (BRICK.width + BRICK.gap)) + 1
    const out: [number, number][] = []
    for (let row = 0; row < BRICK.rows; row++) {
      const offset = row % 2 === 0 ? 0 : (BRICK.width + BRICK.gap) / 2
      for (let i = 0; i < perRow; i++) {
        out.push([
          -lengthM / 2 + offset + i * (BRICK.width + BRICK.gap),
          BRICK.height / 2 + row * (BRICK.height + BRICK.gap),
        ])
      }
    }
    return out
  }, [lengthM])

  useLayoutEffect(() => {
    const instanced = mesh.current
    if (!instanced) return
    const dummy = new Object3D()
    bricks.forEach(([x, y], i) => {
      dummy.position.set(x, y, 0)
      dummy.updateMatrix()
      instanced.setMatrixAt(i, dummy.matrix)
    })
    instanced.instanceMatrix.needsUpdate = true
  }, [bricks])

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, bricks.length]} receiveShadow>
      <boxGeometry args={[BRICK.width, BRICK.height, 0.04]} />
      <meshStandardMaterial color={palette.brick} flatShading />
    </instancedMesh>
  )
}

function BackWall() {
  return (
    <group position={[0, 0, BACK_WALL_Z]}>
      <mesh position={[0, WALL_HEIGHT_M / 2, 0]} receiveShadow>
        <boxGeometry args={[ROOM_HALF_M * 2, WALL_HEIGHT_M, 0.1]} />
        <meshStandardMaterial color={palette.wall} flatShading />
      </mesh>
      <group position={[0, 0, 0.07]}>
        <BrickBand lengthM={ROOM_HALF_M * 2} />
      </group>
      <Window position={[1.6, 1.9, 0.06]} />
      <Pegboard position={[-2.2, 1.75, 0.06]} />
      <Blueprints position={[0.1, 1.85, 0.06]} />
    </group>
  )
}

function Window({ position }: { readonly position: readonly [number, number, number] }) {
  const bars: readonly [number, number, number, number][] = [
    [0, 0.52, 1.24, 0.06],
    [0, -0.52, 1.24, 0.06],
    [0.6, 0, 0.06, 1.1],
    [-0.6, 0, 0.06, 1.1],
    [0, 0, 0.04, 1.0],
    [0, 0, 1.16, 0.04],
  ]
  return (
    <group position={position}>
      <mesh>
        <planeGeometry args={[1.2, 1.04]} />
        <meshStandardMaterial
          color={palette.windowLight}
          emissive={palette.windowLight}
          emissiveIntensity={0.6}
        />
      </mesh>
      {bars.map(([x, y, w, h]) => (
        <mesh key={`${x}:${y}:${w}`} position={[x, y, 0.02]}>
          <boxGeometry args={[w, h, 0.05]} />
          <meshStandardMaterial color={palette.bench} flatShading />
        </mesh>
      ))}
    </group>
  )
}

/** Pegboard with Grandpa's tools: spanners, a hammer, a screwdriver. */
function Pegboard({ position }: { readonly position: readonly [number, number, number] }) {
  const spanners = [-0.55, -0.4, -0.25, -0.1]
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.6, 0.9, 0.03]} />
        <meshStandardMaterial color={palette.pegboard} flatShading />
      </mesh>
      {spanners.map((x, i) => (
        <group key={x} position={[x, 0.05, 0.03]}>
          <mesh>
            <boxGeometry args={[0.035, 0.3 + i * 0.04, 0.015]} />
            <Metal color={palette.chrome} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.17 + i * 0.02, 0]}>
            <torusGeometry args={[0.035, 0.012, 6, 10]} />
            <Metal color={palette.chrome} metalness={0.8} />
          </mesh>
        </group>
      ))}
      <group position={[0.25, 0, 0.03]} rotation={[0, 0, 0.15]}>
        <mesh position={[0, -0.05, 0]}>
          <boxGeometry args={[0.04, 0.36, 0.03]} />
          <meshStandardMaterial color={palette.benchTop} flatShading />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <boxGeometry args={[0.16, 0.06, 0.05]} />
          <Metal color={palette.castIron} metalness={0.6} />
        </mesh>
      </group>
      <group position={[0.55, 0, 0.03]}>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.14, 8]} />
          <meshStandardMaterial color={palette.coil} flatShading />
        </mesh>
        <mesh position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.2, 6]} />
          <Metal color={palette.chrome} metalness={0.9} />
        </mesh>
      </group>
    </group>
  )
}

/** Grandpa's blueprints from that month: drawn on napkins and receipts, pinned to the wall. */
function Blueprints({ position }: { readonly position: readonly [number, number, number] }) {
  const sheets: readonly [number, number, number, number, number][] = [
    [-0.3, 0.1, 0.34, 0.34, -0.08],
    [0.12, 0.18, 0.18, 0.42, 0.06],
    [0.42, -0.05, 0.3, 0.3, 0.12],
  ]
  return (
    <group position={position}>
      {sheets.map(([x, y, w, h, tilt]) => (
        <group key={x} position={[x, y, 0]} rotation={[0, 0, tilt]}>
          <mesh>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial color={palette.paper} />
          </mesh>
          {[0.25, 0, -0.25].map((line) => (
            <mesh key={line} position={[0, line * h, 0.002]}>
              <planeGeometry args={[w * 0.7, 0.012]} />
              <meshStandardMaterial color={palette.ink} />
            </mesh>
          ))}
          <mesh position={[0, h / 2 - 0.02, 0.004]}>
            <circleGeometry args={[0.012, 8]} />
            <meshStandardMaterial color={palette.coil} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/**
 * The right and front walls are single-sided planes facing into the room: seen from inside they close
 * the garage, and when the camera orbits outside them they vanish instead of blocking the view.
 */
function OpenSideWalls() {
  const walls: readonly { position: [number, number, number]; rotationY: number }[] = [
    { position: [ROOM_HALF_M, WALL_HEIGHT_M / 2, 0], rotationY: -Math.PI / 2 },
    { position: [0, WALL_HEIGHT_M / 2, ROOM_HALF_M], rotationY: Math.PI },
  ]
  return (
    <>
      {walls.map(({ position, rotationY }) => (
        <group key={rotationY} position={position} rotation={[0, rotationY, 0]}>
          <mesh receiveShadow>
            <planeGeometry args={[ROOM_HALF_M * 2, WALL_HEIGHT_M]} />
            <meshStandardMaterial color={palette.wall} />
          </mesh>
          <mesh position={[0, -WALL_HEIGHT_M / 2 + 0.5, 0.01]}>
            <planeGeometry args={[ROOM_HALF_M * 2, 1.0]} />
            <meshStandardMaterial color={palette.brick} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function LeftWall() {
  return (
    <group position={[LEFT_WALL_X, 0, 0]}>
      <mesh position={[0, WALL_HEIGHT_M / 2, 0]} receiveShadow>
        <boxGeometry args={[0.1, WALL_HEIGHT_M, ROOM_HALF_M * 2]} />
        <meshStandardMaterial color={palette.wall} flatShading />
      </mesh>
      <group position={[0.07, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <BrickBand lengthM={ROOM_HALF_M * 2} />
      </group>
      <RollerDoor />
      <Shelf />
    </group>
  )
}

/** The ribbed roller door Grandpa never quite fixed after the explosion. */
function RollerDoor() {
  const ribs = Array.from({ length: 14 }, (_, i) => 0.12 + i * 0.17)
  return (
    <group position={[0.08, 0, 1.2]}>
      {ribs.map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow>
          <boxGeometry args={[0.05, 0.15, 2.4]} />
          <Metal color={palette.rollerDoor} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 2.5, 0]}>
        <boxGeometry args={[0.2, 0.2, 2.6]} />
        <Metal color={palette.castIron} metalness={0.4} />
      </mesh>
    </group>
  )
}

/** A steel shelf with paint tins and oil cans. */
function Shelf() {
  const boards = [0.5, 1.1, 1.7]
  const tins: readonly [number, number, string][] = [
    [0.5, -2.6, palette.coil],
    [0.5, -2.3, palette.fuelSystem],
    [1.1, -2.9, palette.plugs],
    [1.1, -2.55, palette.cooling],
    [1.7, -2.7, palette.oilFilter],
  ]
  return (
    <group position={[0.3, 0, 0]}>
      {boards.map((y) => (
        <mesh key={y} position={[0, y, -2.6]} castShadow>
          <boxGeometry args={[0.45, 0.04, 1.2]} />
          <Metal color={palette.castIron} metalness={0.4} />
        </mesh>
      ))}
      {[-3.18, -2.02].map((z) => (
        <mesh key={z} position={[0, 0.95, z]}>
          <boxGeometry args={[0.45, 1.9, 0.04]} />
          <Metal color={palette.castIron} metalness={0.4} />
        </mesh>
      ))}
      {tins.map(([y, z, color]) => (
        <mesh key={`${y}:${z}`} position={[0, y + 0.1, z]} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.17, 10]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Workbench() {
  const jars = [-0.8, -0.55, -0.3]
  return (
    <group position={[-2.2, 0, BACK_WALL_Z + 0.5]}>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.08, 0.8]} />
        <meshStandardMaterial color={palette.benchTop} flatShading />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[2.2, 0.04, 0.7]} />
        <meshStandardMaterial color={palette.bench} flatShading />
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
      <Vise position={[0.9, 0.94, 0.2]} />
      <mesh position={[0.2, 1.0, 0.1]} rotation={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.5, 0.12, 0.2]} />
        <meshStandardMaterial color={palette.coil} flatShading />
      </mesh>
    </group>
  )
}

function Vise({ position }: { readonly position: readonly [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[0.16, 0.12, 0.22]} />
        <Metal color={palette.fuelSystem} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.07, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.16, 6]} />
        <Metal color={palette.chrome} metalness={0.9} />
      </mesh>
    </group>
  )
}

/** A red rolling tool chest with drawers. */
function ToolCart() {
  const drawers = [0.25, 0.45, 0.65, 0.85]
  return (
    <group position={[2.8, 0, -2.2]} rotation={[0, -0.5, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.7, 0.9, 0.45]} />
        <Metal color={palette.coil} metalness={0.3} />
      </mesh>
      {drawers.map((y) => (
        <mesh key={y} position={[0, y, 0.23]}>
          <boxGeometry args={[0.36, 0.025, 0.02]} />
          <Metal color={palette.chrome} metalness={0.9} />
        </mesh>
      ))}
      {[-0.28, 0.28].flatMap((x) =>
        [-0.16, 0.16].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.05, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.05, 0.05, 0.04, 8]} />
            <Metal color={palette.rubber} />
          </mesh>
        )),
      )}
    </group>
  )
}

function TireStack({ position }: { readonly position: readonly [number, number, number] }) {
  return (
    <group position={position}>
      {[0.12, 0.36, 0.6].map((y, i) => (
        <mesh key={y} position={[i * 0.04, y, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.3, 0.12, 8, 16]} />
          <meshStandardMaterial color={palette.rubber} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Barrel({ position }: { readonly position: readonly [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.9, 14]} />
        <Metal color={palette.barrel} metalness={0.3} />
      </mesh>
      {[0.25, 0.65].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <torusGeometry args={[0.305, 0.015, 4, 14]} />
          <Metal color={palette.castIron} metalness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

function JerryCan({ position }: { readonly position: readonly [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.6, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <boxGeometry args={[0.18, 0.44, 0.34]} />
        <Metal color={palette.danger} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.47, 0.08]}>
        <boxGeometry args={[0.06, 0.05, 0.16]} />
        <Metal color={palette.danger} metalness={0.2} />
      </mesh>
    </group>
  )
}

/** A shop lamp hanging over the stand on its cord. */
function HangingLamp() {
  return (
    <group position={[0.3, 0, 0.4]}>
      <mesh position={[0, 3.0, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.6, 4]} />
        <meshStandardMaterial color={palette.wire} />
      </mesh>
      <mesh position={[0, 2.62, 0]} castShadow>
        <coneGeometry args={[0.22, 0.2, 12, 1, true]} />
        <Metal color={palette.cooling} metalness={0.3} />
      </mesh>
      <mesh position={[0, 2.56, 0]}>
        <sphereGeometry args={[0.06, 8, 6]} />
        <meshStandardMaterial
          color={palette.windowLight}
          emissive={palette.windowLight}
          emissiveIntensity={2}
        />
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

import { CuboidCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { SurfaceId } from '../sim'
import { palette } from '../ui/palette'
import { valueNoise } from './noise'
import { buildTerrain, distanceToFlatM, groundBounds, type TerrainMesh } from './terrain'
import { surfaceAt } from './testGround'

const WALL_HALF_HEIGHT_M = 40
const PATCH_LENGTH_M = 38
/** Grass takes over from bare earth this far from the road. */
const GRASS_FROM_M = 4
const GRASS_FULL_M = 40

const SURFACE_COLORS: Readonly<Record<SurfaceId, string>> = {
  asphalt: palette.asphalt,
  flatDirt: palette.dirt,
  brokenRoad: palette.dirt,
  steepDirt: palette.dirt,
  softSand: palette.sand,
  mud: palette.mud,
}

/** Colour of one triangle: its surface, dry grass on the dirt away from the road, and a little variation. */
function paintFace(color: Color, x: number, z: number): Color {
  const surface = surfaceAt(x, z)
  const isRampFoot = surface === 'asphalt' && Math.abs(x) > 10
  color.set(isRampFoot ? palette.dirt : SURFACE_COLORS[surface])
  if (surface === 'flatDirt') {
    const patch = valueNoise(x / PATCH_LENGTH_M, z / PATCH_LENGTH_M)
    const away = (distanceToFlatM(x, z) - GRASS_FROM_M) / (GRASS_FULL_M - GRASS_FROM_M)
    const share = Math.min(1, Math.max(0, away)) * Math.min(1, 0.35 + patch)
    color.lerp(new Color(palette.grassDry).lerp(new Color(palette.grass), patch), share)
  }
  const variation = surface === 'asphalt' ? 0.03 : 0.1
  return color.multiplyScalar(1 + (valueNoise(x * 1.7, z * 1.7) - 0.5) * variation)
}

/** Unshared corners, so every triangle gets its own flat colour and flat light. */
function terrainGeometry({ vertices, indices }: TerrainMesh): BufferGeometry {
  const positions = new Float32Array(indices.length * 3)
  const colors = new Float32Array(indices.length * 3)
  const color = new Color()
  indices.forEach((vertex, i) => {
    positions.set(vertices.subarray(vertex * 3, vertex * 3 + 3), i * 3)
  })
  for (let face = 0; face < positions.length; face += 9) {
    const middle = (axis: number) =>
      ((positions[face + axis] ?? 0) +
        (positions[face + 3 + axis] ?? 0) +
        (positions[face + 6 + axis] ?? 0)) /
      3
    paintFace(color, middle(0), middle(2))
    for (let corner = 0; corner < 3; corner++) color.toArray(colors, face + corner * 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** The ground: what the player sees and what the wheels touch are the same triangles. */
export function Ground() {
  const terrain = useMemo(buildTerrain, [])
  const geometry = useMemo(() => terrainGeometry(terrain), [terrain])
  const { minX, maxX, minZ, maxZ } = groundBounds
  const centerZ = (minZ + maxZ) / 2
  const halfX = (maxX - minX) / 2
  const halfZ = (maxZ - minZ) / 2
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[terrain.vertices, terrain.indices]} friction={0.8} />
        {/* Invisible walls on top of the hills: the map ends here. */}
        <CuboidCollider args={[1, WALL_HALF_HEIGHT_M, halfZ]} position={[minX, 0, centerZ]} />
        <CuboidCollider args={[1, WALL_HALF_HEIGHT_M, halfZ]} position={[maxX, 0, centerZ]} />
        <CuboidCollider args={[halfX, WALL_HALF_HEIGHT_M, 1]} position={[0, 0, minZ]} />
        <CuboidCollider args={[halfX, WALL_HALF_HEIGHT_M, 1]} position={[0, 0, maxZ]} />
      </RigidBody>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
    </>
  )
}

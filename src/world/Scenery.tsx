import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import { palette } from '../ui/palette'
import { Instances, type Placement } from './Instances'
import { seededRandom } from './noise'
import { distanceToFlatM, groundBounds, groundHeightM } from './terrain'
import { surfaceAt, testGround } from './testGround'

// Trees, rocks and grass round the test ground, scattered the same way on every load. They give the eye
// something to measure speed by. Everything is instanced: a handful of draw calls for thousands of things.

/** Props stand a little in the ground, so slopes never show a gap under them. */
const SINK_M = 0.15
const TREE_TRUNK_RADIUS_M = 0.22
const EDGE_M = 6
const FAR_HILL_COUNT = 34

type Spot = { readonly x: number; readonly z: number }

/** Random spots on the dirt, at least `clearanceM` away from the runway, ramps and garage. */
function scatter(count: number, clearanceM: number, random: () => number): Spot[] {
  const { minX, maxX, minZ, maxZ } = groundBounds
  const spots: Spot[] = []
  // Bounded, in case the data ever leaves no room.
  for (let tries = 0; spots.length < count && tries < count * 20; tries++) {
    const x = minX + EDGE_M + random() * (maxX - minX - EDGE_M * 2)
    const z = minZ + EDGE_M + random() * (maxZ - minZ - EDGE_M * 2)
    if (surfaceAt(x, z) === 'flatDirt' && distanceToFlatM(x, z) > clearanceM) spots.push({ x, z })
  }
  return spots
}

function place(spot: Spot, random: () => number, size: Placement['size'], liftM = 0): Placement {
  return {
    ...spot,
    y: groundHeightM(spot.x, spot.z) - SINK_M + liftM,
    turnRad: random() * Math.PI * 2,
    size,
    tone: random(),
  }
}

function growTrees() {
  const random = seededRandom(11)
  const { trees, roadClearanceM } = testGround.scenery
  const trunks: Placement[] = []
  const firs: Placement[] = []
  const crowns: Placement[] = []
  for (const spot of scatter(trees, roadClearanceM, random)) {
    const s = 0.75 + random() * 0.7
    const isFir = random() < 0.55
    trunks.push(place(spot, random, [s, s, s], 0.9 * s))
    if (isFir) {
      for (const [level, width, height] of [
        [2.2, 1.5, 2.4],
        [3.6, 1.15, 2.1],
        [4.9, 0.75, 1.8],
      ] as const)
        firs.push(place(spot, random, [width * s, height * s, width * s], level * s))
    } else {
      crowns.push(place(spot, random, [1.6 * s, 1.35 * s, 1.6 * s], 2.8 * s))
      const side = { x: spot.x + (random() - 0.5) * 1.6 * s, z: spot.z + (random() - 0.5) * 1.6 * s }
      crowns.push(place(side, random, [1.1 * s, 0.95 * s, 1.1 * s], 3.7 * s))
    }
  }
  return { trunks, firs, crowns }
}

function scatterRocks(): Placement[] {
  const random = seededRandom(23)
  return scatter(testGround.scenery.rocks, 9, random).map((spot) => {
    const s = 0.2 + random() ** 3 * 1.1
    return place(spot, random, [s * (0.8 + random() * 0.6), s * 0.75, s], SINK_M)
  })
}

function growTufts(): Placement[] {
  const random = seededRandom(31)
  return scatter(testGround.scenery.tufts, 1.5, random).map((spot) => {
    const s = 0.6 + random() * 0.8
    return place(spot, random, [0.16 * s, 0.42 * s, 0.16 * s], SINK_M + 0.12 * s)
  })
}

/** Hazy hills beyond the map, so the world does not stop at the fence. */
function farHills(): Placement[] {
  const random = seededRandom(43)
  const centerZ = (groundBounds.minZ + groundBounds.maxZ) / 2
  return Array.from({ length: FAR_HILL_COUNT }, (_, i) => {
    const angle = (i / FAR_HILL_COUNT) * Math.PI * 2
    const width = 90 + random() * 80
    return {
      x: Math.sin(angle) * (330 + random() * 90),
      y: -12,
      z: centerZ + Math.cos(angle) * (690 + random() * 90),
      turnRad: random() * 6,
      size: [width, 38 + random() * 50, width] as const,
      tone: random(),
    }
  })
}

export function Scenery() {
  const { trunks, firs, crowns } = useMemo(growTrees, [])
  const rocks = useMemo(scatterRocks, [])
  const tufts = useMemo(growTufts, [])
  const hills = useMemo(farHills, [])
  const bigRocks = rocks.filter((rock) => rock.size[1] > 0.45)
  return (
    <>
      <Instances placements={trunks} colors={[palette.trunk, palette.bench]} castShadow>
        <cylinderGeometry args={[0.14, TREE_TRUNK_RADIUS_M, 2.2, 6]} />
      </Instances>
      <Instances placements={firs} colors={[palette.leaf, palette.leafLight]} castShadow>
        <coneGeometry args={[1, 1, 7]} />
      </Instances>
      <Instances placements={crowns} colors={[palette.leafLight, palette.leaf]} castShadow>
        <icosahedronGeometry args={[1, 0]} />
      </Instances>
      <Instances placements={rocks} colors={[palette.rock, palette.wallTrim]} castShadow>
        <dodecahedronGeometry args={[1, 0]} />
      </Instances>
      <Instances placements={tufts} colors={[palette.grass, palette.grassDry]}>
        <coneGeometry args={[1, 1, 4, 1, true]} />
      </Instances>
      <Instances placements={hills} colors={[palette.farHill, palette.grass]}>
        <icosahedronGeometry args={[1, 1]} />
      </Instances>
      <RigidBody type="fixed" colliders={false}>
        {trunks.map((tree) => (
          <CylinderCollider
            key={`${tree.x}:${tree.z}`}
            args={[1.5, TREE_TRUNK_RADIUS_M]}
            position={[tree.x, tree.y, tree.z]}
          />
        ))}
        {bigRocks.map((rock) => (
          <CylinderCollider
            key={`${rock.x}:${rock.z}`}
            args={[rock.size[1] * 0.8, rock.size[2] * 0.85]}
            position={[rock.x, rock.y, rock.z]}
          />
        ))}
      </RigidBody>
    </>
  )
}

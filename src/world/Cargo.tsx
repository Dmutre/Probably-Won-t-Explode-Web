import { Metal } from '../garage/models/primitives'
import type { CargoKind } from '../quests/job'
import { palette } from '../ui/palette'

// The load on the roof rack. Its weight counts in the physics; its height above the car does not.

type Box = {
  readonly at: readonly [number, number, number]
  readonly size: readonly [number, number, number]
  readonly color: string
}

const RACK_Y_M = 1.02
const RACK: readonly Box[] = [
  { at: [0.34, 0, 0.1], size: [0.04, 0.04, 1], color: palette.castIron },
  { at: [-0.34, 0, 0.1], size: [0.04, 0.04, 1], color: palette.castIron },
  { at: [0, 0, 0.58], size: [0.72, 0.04, 0.04], color: palette.castIron },
  { at: [0, 0, 0.1], size: [0.72, 0.04, 0.04], color: palette.castIron },
  { at: [0, 0, -0.38], size: [0.72, 0.04, 0.04], color: palette.castIron },
  { at: [0.34, -0.24, 0.55], size: [0.03, 0.48, 0.03], color: palette.castIron },
  { at: [-0.34, -0.24, 0.55], size: [0.03, 0.48, 0.03], color: palette.castIron },
]

const GOAT: readonly Box[] = [
  { at: [0, 0.42, 0.05], size: [0.26, 0.28, 0.62], color: palette.oilFilter },
  { at: [0, 0.68, 0.38], size: [0.15, 0.32, 0.15], color: palette.oilFilter },
  { at: [0, 0.84, 0.48], size: [0.17, 0.17, 0.3], color: palette.oilFilter },
  { at: [0, 0.72, 0.6], size: [0.05, 0.13, 0.04], color: palette.steam },
  { at: [0.05, 0.99, 0.4], size: [0.03, 0.18, 0.03], color: palette.trunk },
  { at: [-0.05, 0.99, 0.4], size: [0.03, 0.18, 0.03], color: palette.trunk },
  { at: [0.09, 0.88, 0.55], size: [0.02, 0.04, 0.04], color: palette.rubber },
  { at: [-0.09, 0.88, 0.55], size: [0.02, 0.04, 0.04], color: palette.rubber },
  { at: [0, 0.58, -0.28], size: [0.06, 0.14, 0.05], color: palette.steam },
  ...[0.08, -0.08].flatMap((x) =>
    [0.28, -0.18].map((z) => ({
      at: [x, 0.15, z] as const,
      size: [0.07, 0.3, 0.07] as const,
      color: palette.wallTrim,
    })),
  ),
]
const PLANKS: readonly Box[] = [0, 1, 2].flatMap((row) =>
  [-0.22, 0, 0.22].map((x) => ({
    at: [x, 0.05 + row * 0.07, 0.15 + row * 0.05] as const,
    size: [0.19, 0.05, 2.1] as const,
    color: row % 2 === 0 ? palette.benchTop : palette.bench,
  })),
)
const MEDICINE: readonly Box[] = [
  { at: [0, 0.17, 0.1], size: [0.5, 0.3, 0.36], color: palette.cloud },
  { at: [0, 0.325, 0.1], size: [0.24, 0.02, 0.07], color: palette.danger },
  { at: [0, 0.325, 0.1], size: [0.07, 0.02, 0.24], color: palette.danger },
]
const ANTENNA: readonly Box[] = [
  { at: [0, 0.1, 0.1], size: [0.07, 0.07, 2.6], color: palette.chrome },
  ...[-0.9, -0.45, 0, 0.45, 0.9, 1.3].map((z, i) => ({
    at: [0, 0.14, z] as const,
    size: [1.1 - i * 0.13, 0.03, 0.03] as const,
    color: palette.chrome,
  })),
]
const BOXES: Readonly<Record<Exclude<CargoKind, 'milk' | 'pump'>, readonly Box[]>> = {
  goat: GOAT,
  planks: PLANKS,
  medicine: MEDICINE,
  antenna: ANTENNA,
}

export function Cargo({ kind }: { readonly kind: CargoKind }) {
  return (
    <group position={[0, RACK_Y_M, 0]}>
      <Boxes boxes={RACK} />
      {kind === 'milk' && <MilkCans />}
      {kind === 'pump' && <Pump />}
      {kind !== 'milk' && kind !== 'pump' && <Boxes boxes={BOXES[kind]} />}
    </group>
  )
}

function Boxes({ boxes }: { readonly boxes: readonly Box[] }) {
  return boxes.map(({ at, size, color }) => (
    <mesh key={at.join(':') + size.join(':')} position={[...at]} castShadow>
      <boxGeometry args={[...size]} />
      <Metal color={color} metalness={0.1} />
    </mesh>
  ))
}

function MilkCans() {
  const cans = [-0.2, 0.2].flatMap((x) => [-0.12, 0.32].map((z) => [x, z] as const))
  return cans.map(([x, z]) => (
    <group key={`${x}:${z}`} position={[x, 0.02, z]}>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.15, 0.36, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.08, 0.14, 0.12, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.05, 10]} />
        <Metal color={palette.barrel} />
      </mesh>
    </group>
  ))
}

function Pump() {
  return (
    <group position={[0, 0.24, 0.1]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.6, 12]} />
        <Metal color={palette.barrel} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.24, 0.12]}>
        <cylinderGeometry args={[0.07, 0.07, 0.2, 10]} />
        <Metal color={palette.castIron} />
      </mesh>
      <mesh position={[0, 0, 0.34]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.1, 10]} />
        <Metal color={palette.gasket} />
      </mesh>
    </group>
  )
}

import { gameData } from '../data'
import type { SlotPartId } from '../sim'
import type { EngineSlot } from '../sim/types'
import { palette } from '../ui/palette'
import type { BlockLayout } from './layout'

type PartMeshProps<S extends EngineSlot> = {
  readonly slot: S
  readonly part: SlotPartId[S]
  readonly layout: BlockLayout
}

/** Low-poly stand-ins for every part: oversized and colour-coded so they read at a glance. */
export function PartMesh<S extends EngineSlot>({ slot, part, layout }: PartMeshProps<S>) {
  const cylinderOffsets = sectionOffsets(layout)
  switch (slot) {
    case 'pistons':
      return <Pistons offsets={cylinderOffsets} color={pistonColor(part as SlotPartId['pistons'])} />
    case 'cam':
      return (
        <mesh>
          <boxGeometry args={[layout.widthM * 0.7, 0.1, layout.lengthM * 0.9]} />
          <meshStandardMaterial color={palette.cam} flatShading />
        </mesh>
      )
    case 'plugs':
      return (
        <Plugs
          offsets={cylinderOffsets}
          color={part === 'sparkWorn' || part === 'glowWorn' ? palette.plugsWorn : palette.plugs}
        />
      )
    case 'fuelSystem':
      return part === 'injector' ? <InjectionRail lengthM={layout.lengthM} /> : <Carburettor />
    case 'boost':
      return part === 'none' ? <BlankingCap /> : <Turbo scale={part === 'big' ? 1.4 : 1} />
    case 'exhaust':
      return <Exhaust isStraight={part === 'straightPipe'} />
    case 'cooling':
      return <Radiator size={part as SlotPartId['cooling']} widthM={layout.widthM} />
    default:
      return null
  }
}

function sectionOffsets(layout: BlockLayout): number[] {
  const step = layout.lengthM / (layout.sectionsPerBank + 0.6)
  const first = -((layout.sectionsPerBank - 1) * step) / 2
  return Array.from({ length: layout.sectionsPerBank }, (_, i) => first + i * step)
}

function pistonColor(part: SlotPartId['pistons']): string {
  if (part === 'forged') return palette.pistonsForged
  if (part === 'old') return palette.pistonsOld
  return palette.pistons
}

function Pistons({ offsets, color }: { readonly offsets: readonly number[]; readonly color: string }) {
  return (
    <group>
      {offsets.map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <cylinderGeometry args={[0.11, 0.11, 0.08, 10]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Plugs({ offsets, color }: { readonly offsets: readonly number[]; readonly color: string }) {
  return (
    <group>
      {offsets.map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <cylinderGeometry args={[0.03, 0.04, 0.16, 6]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
      ))}
    </group>
  )
}

function Carburettor() {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.18, 0.16, 0.18]} />
        <meshStandardMaterial color={palette.fuelSystem} flatShading />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.08, 10]} />
        <meshStandardMaterial color={palette.standFrame} flatShading />
      </mesh>
    </group>
  )
}

function InjectionRail({ lengthM }: { readonly lengthM: number }) {
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.05, 0.05, lengthM * 0.8, 8]} />
      <meshStandardMaterial color={palette.fuelSystem} flatShading />
    </mesh>
  )
}

function Turbo({ scale }: { readonly scale: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.1, 0.06, 6, 10]} />
        <meshStandardMaterial color={palette.boost} flatShading />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.06, 0.06, 0.16, 8]} />
        <meshStandardMaterial color={palette.boost} flatShading />
      </mesh>
    </group>
  )
}

function BlankingCap() {
  return (
    <mesh rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.05, 0.05, 0.04, 8]} />
      <meshStandardMaterial color={palette.standFrame} flatShading />
    </mesh>
  )
}

function Exhaust({ isStraight }: { readonly isStraight: boolean }) {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.25]}>
        <cylinderGeometry args={[0.04, 0.04, 0.5, 8]} />
        <meshStandardMaterial color={palette.exhaustStraight} flatShading />
      </mesh>
      {!isStraight && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.55]}>
          <cylinderGeometry args={[0.11, 0.11, 0.32, 10]} />
          <meshStandardMaterial color={palette.exhaust} flatShading />
        </mesh>
      )}
    </group>
  )
}

// A radiator's face area grows with the heat it sheds, so its width and height grow with the square root.
const REFERENCE_RADIATOR_KW = 100

function Radiator({ size, widthM }: { readonly size: SlotPartId['cooling']; readonly widthM: number }) {
  const scale = Math.sqrt(gameData.parts.cooling[size].capacityKw / REFERENCE_RADIATOR_KW)
  return (
    <mesh>
      <boxGeometry args={[widthM * 1.1 * scale, 0.55 * scale, 0.08]} />
      <meshStandardMaterial color={palette.cooling} flatShading />
    </mesh>
  )
}

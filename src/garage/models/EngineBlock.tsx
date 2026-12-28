import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, Mesh } from 'three'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import { BANK, type BankLayout, type EngineLayout } from '../layout'
import { engineMotion } from '../motion'
import { Metal, Tube } from './primitives'

type BlockProps = {
  readonly layout: EngineLayout
  readonly isDiesel: boolean
  /** See-through block and heads, so the moving pistons show. */
  readonly isXray: boolean
}

/** Crankcase, oil pan, front drive and flywheel housing: the parts every block has. */
export function EngineBlock({ layout, isDiesel, isXray }: BlockProps) {
  const color = isDiesel ? palette.engineBlockDiesel : palette.engineBlock
  const { crankcase, bankLengthM, crankY, frontZ, backZ } = layout
  const height = crankcase.topY - crankcase.bottomY

  return (
    <group>
      <mesh position={[0, crankcase.bottomY + height / 2, 0]} castShadow>
        <boxGeometry args={[crankcase.widthM, height, bankLengthM]} />
        <XrayMetal color={color} isXray={isXray} />
      </mesh>
      {/* Oil pan: narrower and a little deeper at the back, like a real sump. */}
      <mesh position={[0, crankcase.bottomY - 0.05, -0.03]} castShadow>
        <boxGeometry args={[crankcase.widthM * 0.8, 0.1, bankLengthM * 0.9]} />
        <Metal color={palette.castIron} />
      </mesh>
      <FrontDrive layout={layout} />
      <mesh position={[0, crankY, backZ - 0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[crankcase.widthM * 0.62, crankcase.widthM * 0.5, 0.14, 12]} />
        <Metal color={palette.aluminium} metalness={0.5} />
      </mesh>
      <EngineMounts layout={layout} />
      <mesh position={[0, crankY + 0.1, frontZ + 0.03]} castShadow>
        <boxGeometry args={[crankcase.widthM * 0.7, 0.36, 0.06]} />
        <Metal color={palette.castIron} />
      </mesh>
    </group>
  )
}

type BankProps = {
  readonly layout: EngineLayout
  readonly bank: BankLayout
  readonly cam: SlotPartId['cam'] | null
  readonly isDiesel: boolean
  readonly isXray: boolean
  /** Draw only the valve cover: it belongs to the camshaft slot, the rest to the pistons. */
  readonly coverOnly?: boolean
}

/** One row of cylinders: barrels, head and the valve cover (whose colour shows the camshaft inside). */
export function Bank({ layout, bank, cam, isDiesel, isXray, coverOnly = false }: BankProps) {
  const color = isDiesel ? palette.engineBlockDiesel : palette.engineBlock
  const barrelHeight = BANK.deckY - BANK.barrelBottomY
  const headHeight = BANK.headTopY - BANK.deckY
  const pitch = layout.bankLengthM / layout.cylinderZs.length

  const transform = {
    position: [0, layout.crankY, 0] as const,
    rotation: [0, 0, bank.angleRad] as const,
    scale: [bank.mirror, 1, 1] as const,
  }
  if (coverOnly) {
    return (
      <group {...transform}>
        {cam !== null && <ValveCover layout={layout} bank={bank} cam={cam} isXray={isXray} />}
      </group>
    )
  }

  return (
    <group {...transform}>
      {layout.cylinderZs.map((z) => (
        <mesh key={z} position={[0, BANK.barrelBottomY + barrelHeight / 2, z]} castShadow>
          <boxGeometry args={[bank.widthM, barrelHeight, pitch * 0.94]} />
          <XrayMetal color={color} isXray={isXray} />
        </mesh>
      ))}
      <mesh position={[0, BANK.deckY + headHeight / 2, 0]} castShadow>
        <boxGeometry args={[bank.widthM * 1.06, headHeight, layout.bankLengthM]} />
        <XrayMetal color={palette.cylinderHead} isXray={isXray} />
      </mesh>
    </group>
  )
}

const CAM_COLORS: Readonly<Record<SlotPartId['cam'], string>> = {
  low: palette.camLow,
  uni: palette.cam,
  sport: palette.camSport,
}

type ValveCoverProps = {
  readonly layout: EngineLayout
  readonly bank: BankLayout
  readonly cam: SlotPartId['cam']
  readonly isXray: boolean
}

function ValveCover({ layout, bank, cam, isXray }: ValveCoverProps) {
  const height = BANK.coverTopY - BANK.headTopY
  const ribs = cam === 'sport' ? [-0.1, -0.05, 0, 0.05, 0.1] : [0]
  return (
    <group position={[0, BANK.headTopY + height / 2, 0]}>
      <mesh castShadow>
        <boxGeometry args={[bank.widthM * 0.82, height, layout.bankLengthM * 0.96]} />
        <XrayMetal color={CAM_COLORS[cam]} isXray={isXray} />
      </mesh>
      {ribs.map((x) => (
        <mesh key={x} position={[x * bank.widthM * 2.5, height / 2 + 0.01, 0]}>
          <boxGeometry args={[0.02, 0.02, layout.bankLengthM * 0.8]} />
          <Metal color={palette.aluminium} metalness={0.6} />
        </mesh>
      ))}
      <mesh position={[bank.widthM * 0.22, height / 2 + 0.02, layout.bankLengthM * 0.3]}>
        <cylinderGeometry args={[0.035, 0.035, 0.04, 8]} />
        <Metal color={palette.rubber} />
      </mesh>
    </group>
  )
}

/** Pistons and connecting rods, moving with the crank. Only drawn when the block is see-through. */
export function PistonsInMotion({
  layout,
  pistons,
}: {
  readonly layout: EngineLayout
  readonly pistons: SlotPartId['pistons']
}) {
  const color =
    pistons === 'forged' ? palette.pistonsForged : pistons === 'old' ? palette.pistonsOld : palette.pistons
  const refs = useRef<(Mesh | null)[]>([])
  const count = layout.cylinderZs.length

  useFrame(() => {
    layout.banks.forEach((_, bankIndex) => {
      layout.cylinderZs.forEach((_, i) => {
        const mesh = refs.current[bankIndex * count + i]
        if (!mesh) return
        // Firing order spreads the cylinders evenly over two crank turns.
        const phase = (i * Math.PI * 2 * (count > 1 ? 2 : 1)) / count + (bankIndex * Math.PI) / 2
        mesh.position.y = BANK.pistonRestY + BANK.strokeM * Math.cos(engineMotion.crankAngleRad + phase)
      })
    })
  })

  return (
    <>
      {layout.banks.map((bank, bankIndex) => (
        <group
          key={bank.angleRad}
          position={[0, layout.crankY, 0]}
          rotation={[0, 0, bank.angleRad]}
          scale={[bank.mirror, 1, 1]}
        >
          {layout.cylinderZs.map((z, i) => (
            <mesh
              key={z}
              position={[0, BANK.pistonRestY, z]}
              ref={(mesh) => {
                refs.current[bankIndex * count + i] = mesh
              }}
            >
              <cylinderGeometry args={[bank.widthM * 0.36, bank.widthM * 0.36, 0.09, 12]} />
              <Metal color={color} metalness={0.6} roughness={0.35} />
              <mesh position={[0, -0.12, 0]}>
                <boxGeometry args={[0.04, 0.2, 0.03]} />
                <Metal color={palette.castIron} metalness={0.5} />
              </mesh>
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}

function XrayMetal({ color, isXray }: { readonly color: string; readonly isXray: boolean }) {
  // Keyed on isXray: Three.js only recompiles a material's shader when it is recreated,
  // so toggling `transparent` on a live material would keep it opaque.
  return (
    <meshStandardMaterial
      key={isXray ? 'xray' : 'solid'}
      color={color}
      flatShading
      metalness={0.25}
      roughness={0.6}
      transparent={isXray}
      opacity={isXray ? 0.18 : 1}
      depthWrite={!isXray}
    />
  )
}

// The pump and alternator pulleys are smaller than the crank pulley, so the shared belt turns them faster.
const PUMP_SPEED_RATIO = 1.8

/** Crank pulley, water pump, alternator and the belt between them; the pulleys turn with the crank. */
function FrontDrive({ layout }: { readonly layout: EngineLayout }) {
  const spinning = useRef<Group[]>([])
  const z = layout.frontZ + 0.09
  const crank: [number, number, number] = [0, layout.crankY, z]
  const pump: [number, number, number] = [0, layout.crankY + 0.27, z]
  const alternator: [number, number, number] = [-layout.crankcase.widthM / 2 - 0.02, layout.crankY + 0.16, z]

  useFrame(() => {
    spinning.current.forEach((group, i) => {
      group.rotation.z = engineMotion.crankAngleRad * (i === 0 ? 1 : PUMP_SPEED_RATIO)
    })
  })

  const pulley = (position: [number, number, number], radius: number, index: number) => (
    <group
      position={position}
      ref={(group) => {
        if (group) spinning.current[index] = group
      }}
    >
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[radius, radius, 0.05, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <mesh position={[radius * 0.6, 0, 0.03]}>
        <boxGeometry args={[radius * 0.4, 0.02, 0.01]} />
        <Metal color={palette.castIron} />
      </mesh>
    </group>
  )

  return (
    <group>
      {pulley(crank, 0.1, 0)}
      {pulley(pump, 0.065, 1)}
      <Fan at={pump} />
      {pulley(alternator, 0.055, 2)}
      <mesh
        position={[alternator[0] - 0.02, alternator[1], z - 0.12]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
      >
        <cylinderGeometry args={[0.08, 0.08, 0.18, 10]} />
        <Metal color={palette.aluminium} metalness={0.5} />
      </mesh>
      <Tube
        points={[
          [crank[0] + 0.1, crank[1], z],
          [pump[0] + 0.07, pump[1], z],
          [pump[0], pump[1] + 0.07, z],
          [alternator[0], alternator[1] + 0.06, z],
          [alternator[0] - 0.06, alternator[1], z],
          [crank[0] - 0.05, crank[1] - 0.09, z],
          [crank[0] + 0.1, crank[1], z],
        ]}
        radiusM={0.012}
        color={palette.belt}
        metalness={0}
        segments={40}
      />
    </group>
  )
}

const FAN_BLADE_ANGLES = Array.from({ length: 5 }, (_, i) => (i * Math.PI * 2) / 5)
const FAN_OFFSET_M = 0.16
const FAN_RADIUS_M = 0.2
const FAN_PITCH_RAD = 0.45

/**
 * The cooling fan bolted to the water pump shaft, so it turns with the pump pulley. Each blade is pitched
 * around its own long axis; tilting the whole fan instead would make it wobble as it spins.
 */
function Fan({ at }: { readonly at: readonly [number, number, number] }) {
  const spinning = useRef<Group>(null)
  useFrame(() => {
    if (spinning.current) spinning.current.rotation.z = engineMotion.crankAngleRad * PUMP_SPEED_RATIO
  })
  return (
    <group position={[at[0], at[1], at[2] + FAN_OFFSET_M / 2]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, FAN_OFFSET_M, 8]} />
        <Metal color={palette.castIron} metalness={0.5} />
      </mesh>
      <group ref={spinning} position={[0, 0, FAN_OFFSET_M / 2]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.04, 10]} />
          <Metal color={palette.castIron} metalness={0.5} />
        </mesh>
        {FAN_BLADE_ANGLES.map((angle) => (
          <group key={angle} rotation={[0, 0, angle]}>
            <mesh position={[0, FAN_RADIUS_M / 2 + 0.03, 0]} rotation={[0, FAN_PITCH_RAD, 0]}>
              <boxGeometry args={[0.07, FAN_RADIUS_M, 0.008]} />
              <Metal color={palette.rubber} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function EngineMounts({ layout }: { readonly layout: EngineLayout }) {
  const x = layout.crankcase.widthM / 2 + 0.06
  return (
    <>
      {[-x, x].map((mx) => (
        <mesh key={mx} position={[mx, layout.crankcase.bottomY + 0.05, 0]} castShadow>
          <boxGeometry args={[0.14, 0.1, 0.16]} />
          <Metal color={palette.rubber} />
        </mesh>
      ))}
    </>
  )
}

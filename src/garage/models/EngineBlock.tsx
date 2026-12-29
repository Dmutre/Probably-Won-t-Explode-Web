import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group } from 'three'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import { BANK, type BankLayout, type EngineLayout } from '../layout'
import { engineMotion } from '../motion'
import { ENGINE_PARTS } from '../solids'
import { crankcaseGeometry, oilPanGeometry, timingCoverGeometry, valveCoverGeometry } from './castings'
import { Metal, Tube } from './primitives'

// Flywheel housing behind the block: a short cone, wide at the block and narrower at the back.
const OIL_PAN_DEPTH_M = 0.11
const HOUSING_OFFSET_M = ENGINE_PARTS.housingOffsetM
const HOUSING_LENGTH_M = ENGINE_PARTS.housingLengthM
const HOUSING_FRONT_RADIUS_SHARE = ENGINE_PARTS.housingFrontRadiusShare
const HOUSING_BACK_RADIUS_SHARE = 0.5

type BlockProps = {
  readonly layout: EngineLayout
  readonly isDiesel: boolean
  /** See-through block and heads, so the moving pistons show. */
  readonly isXray: boolean
}

/** Crankcase, oil pan, front drive and flywheel housing: the parts every block has. */
export function EngineBlock({ layout, isDiesel, isXray }: BlockProps) {
  const color = isDiesel ? palette.engineBlockDiesel : palette.engineBlock
  const { crankcase, bankLengthM, crankY, backZ } = layout
  const height = crankcase.topY - crankcase.bottomY
  const crankcaseShape = useMemo(
    () => crankcaseGeometry(crankcase.widthM, height, bankLengthM),
    [crankcase.widthM, height, bankLengthM],
  )
  const oilPanShape = useMemo(
    () => oilPanGeometry(crankcase.widthM * 0.86, OIL_PAN_DEPTH_M, bankLengthM * 0.9),
    [crankcase.widthM, bankLengthM],
  )

  return (
    <group>
      <mesh geometry={crankcaseShape} position={[0, crankcase.bottomY, 0]} castShadow>
        <XrayMetal color={color} isXray={isXray} />
      </mesh>
      {/* Oil pan: narrower at the bottom with rounded corners, like a real sump, with its drain plug. */}
      <mesh geometry={oilPanShape} position={[0, crankcase.bottomY, -0.02]} castShadow>
        <Metal color={palette.castIron} />
      </mesh>
      <mesh position={[0, crankcase.bottomY - OIL_PAN_DEPTH_M, -bankLengthM * 0.3]}>
        <cylinderGeometry args={[0.02, 0.02, 0.02, 6]} />
        <Metal color={palette.chrome} metalness={0.9} />
      </mesh>
      <OilFilterAndDipstick layout={layout} />
      <StarterMotor layout={layout} />
      <FrontDrive layout={layout} />
      <mesh position={[0, crankY, backZ - HOUSING_OFFSET_M]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry
          args={[
            crankcase.widthM * HOUSING_FRONT_RADIUS_SHARE,
            crankcase.widthM * HOUSING_BACK_RADIUS_SHARE,
            HOUSING_LENGTH_M,
            12,
          ]}
        />
        <Metal color={palette.aluminium} metalness={0.5} />
      </mesh>
      <BellhousingBolts layout={layout} />
      <EngineMounts layout={layout} />
      <TimingCover layout={layout} />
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
      <mesh position={[0, BANK.barrelBottomY + barrelHeight / 2, 0]} castShadow>
        <boxGeometry args={[bank.widthM * 0.9, barrelHeight, layout.bankLengthM * 0.98]} />
        <XrayMetal color={color} isXray={isXray} />
      </mesh>
      {/* Each cylinder's water jacket bulges out of the block side: the scalloped look of a real casting. */}
      {layout.cylinderZs.map((z) => (
        <mesh
          key={z}
          position={[0, BANK.barrelBottomY + barrelHeight / 2, z]}
          scale={[1, 1, pitch / bank.widthM]}
          castShadow
        >
          <cylinderGeometry args={[bank.widthM / 2, bank.widthM / 2, barrelHeight, 16]} />
          <XrayMetal color={color} isXray={isXray} />
        </mesh>
      ))}
      <RoundedBox
        args={[bank.widthM * 1.06, headHeight, layout.bankLengthM]}
        radius={0.02}
        smoothness={2}
        position={[0, BANK.deckY + headHeight / 2, 0]}
        castShadow
      >
        <XrayMetal color={palette.cylinderHead} isXray={isXray} />
      </RoundedBox>
      <HeadBolts layout={layout} bank={bank} />
      {!isXray && <BlockCastingDetail layout={layout} bank={bank} />}
    </group>
  )
}

/**
 * What makes a box read as a cast block: the copper head-gasket line, a rib between every pair of
 * cylinders, and round core plugs along the side.
 */
function BlockCastingDetail({ layout, bank }: { readonly layout: EngineLayout; readonly bank: BankLayout }) {
  const pitch = layout.bankLengthM / layout.cylinderZs.length
  const half = bank.widthM / 2
  const midY = (BANK.barrelBottomY + BANK.deckY) / 2
  const ribZs = layout.cylinderZs.slice(1).map((z) => z - pitch / 2)
  return (
    <>
      <mesh position={[0, BANK.deckY, 0]}>
        <boxGeometry args={[bank.widthM * 1.07, 0.012, layout.bankLengthM * 1.01]} />
        <Metal color={palette.gasket} metalness={0.6} roughness={0.4} />
      </mesh>
      {ribZs.flatMap((z) =>
        [-half, half].map((x) => (
          <mesh key={`${x}:${z}`} position={[x * 1.02, midY, z]}>
            <boxGeometry args={[0.02, BANK.deckY - BANK.barrelBottomY - 0.04, 0.03]} />
            <Metal color={palette.engineBlock} />
          </mesh>
        )),
      )}
      {layout.cylinderZs.map((z) => (
        <mesh key={z} position={[-half - 0.006, midY - 0.04, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.028, 0.028, 0.012, 10]} />
          <Metal color={palette.aluminium} metalness={0.7} />
        </mesh>
      ))}
    </>
  )
}

/** The front cover wrapping the crank pulley and the cam drive, with the thermostat housing above. */
function TimingCover({ layout }: { readonly layout: EngineLayout }) {
  const height = layout.headTopY - 0.07 - layout.crankY
  const bottomRadius = layout.crankcase.widthM * (layout.isV ? 0.3 : 0.32)
  const topRadius = layout.crankcase.widthM * (layout.isV ? 0.34 : 0.22)
  const z = layout.frontZ + 0.035
  const coverShape = useMemo(
    () => timingCoverGeometry(bottomRadius, topRadius, height, 0.05),
    [bottomRadius, topRadius, height],
  )
  const bolts: readonly (readonly [number, number])[] = [
    [-bottomRadius * 0.8, -bottomRadius * 0.4],
    [bottomRadius * 0.8, -bottomRadius * 0.4],
    [-topRadius * 0.85, height],
    [topRadius * 0.85, height],
    [-(bottomRadius + topRadius) * 0.48, height * 0.5],
    [(bottomRadius + topRadius) * 0.48, height * 0.5],
  ]
  return (
    <group>
      <mesh geometry={coverShape} position={[0, layout.crankY, z]} castShadow>
        <Metal color={palette.castIron} metalness={0.35} />
      </mesh>
      {bolts.map(([x, y]) => (
        <mesh key={`${x}:${y}`} position={[x, layout.crankY + y, z + 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.012, 6]} />
          <Metal color={palette.chrome} metalness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, layout.crankY + 0.5, layout.frontZ + 0.02]} castShadow>
        <boxGeometry args={[0.09, 0.06, 0.09]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
    </group>
  )
}

/**
 * A ring of bolts on the back face of the flywheel housing. The housing narrows towards the back
 * (radius 0.5 × block width there), so the ring sits just inside that edge.
 */
function BellhousingBolts({ layout }: { readonly layout: EngineLayout }) {
  const radius = layout.crankcase.widthM * HOUSING_BACK_RADIUS_SHARE * 0.85
  const angles = Array.from({ length: 10 }, (_, i) => (i * Math.PI * 2) / 10)
  return (
    <group position={[0, layout.crankY, layout.backZ - HOUSING_OFFSET_M - HOUSING_LENGTH_M / 2 - 0.005]}>
      {angles.map((a) => (
        <mesh
          key={a}
          position={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.014, 0.014, 0.02, 6]} />
          <Metal color={palette.chrome} metalness={0.9} />
        </mesh>
      ))}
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
  const coverShape = useMemo(
    () => valveCoverGeometry(bank.widthM * 0.84, height, layout.bankLengthM * 0.94),
    [bank.widthM, height, layout.bankLengthM],
  )
  const ribs = cam === 'sport' ? [-0.1, -0.05, 0, 0.05, 0.1] : [0]
  return (
    <group position={[0, BANK.headTopY + height / 2, 0]}>
      <mesh geometry={coverShape} position={[0, -height / 2, 0]} castShadow>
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
      {[-0.06, -0.02, 0.02, 0.06].map((offset) => (
        <mesh
          key={offset}
          position={[alternator[0] - 0.02, alternator[1], z - 0.12 + offset]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.086, 0.086, 0.008, 12]} />
          <Metal color={palette.castIron} metalness={0.5} />
        </mesh>
      ))}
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
const FAN_OFFSET_M = ENGINE_PARTS.fanOffsetM
// Blade length; with the hub it spans ENGINE_PARTS.fanRadiusM, the disc the clearance test checks.
const FAN_RADIUS_M = ENGINE_PARTS.fanRadiusM - 0.03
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

/** A bolt either side of every cylinder, along the head's top edges. */
function HeadBolts({ layout, bank }: { readonly layout: EngineLayout; readonly bank: BankLayout }) {
  const pitch = layout.bankLengthM / layout.cylinderZs.length
  const zs = [...layout.cylinderZs.map((z) => z - pitch / 2), (layout.cylinderZs.at(-1) ?? 0) + pitch / 2]
  const x = bank.widthM * 0.47
  return (
    <>
      {zs.flatMap((z) =>
        [-x, x].map((bx) => (
          <mesh key={`${bx}:${z}`} position={[bx, BANK.headTopY + 0.008, z]}>
            <cylinderGeometry args={[0.012, 0.012, 0.016, 6]} />
            <Metal color={palette.chrome} metalness={0.9} roughness={0.3} />
          </mesh>
        )),
      )}
    </>
  )
}

/** The white oil filter canister and the dipstick: the first things a mechanic looks for. */
function OilFilterAndDipstick({ layout }: { readonly layout: EngineLayout }) {
  const side = -(layout.crankcase.widthM / 2 + 0.06)
  const filterZ = layout.frontZ * 0.35
  return (
    <group>
      <group position={[side, layout.crankY - 0.12, filterZ]} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.12, 12]} />
          <Metal color={palette.oilFilter} metalness={0.1} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.057, 0.057, 0.025, 12]} />
          <Metal color={palette.oilFilterStripe} metalness={0.1} />
        </mesh>
      </group>
      <mesh position={[side + 0.04, layout.crankY + 0.08, -layout.frontZ * 0.3]}>
        <cylinderGeometry args={[0.006, 0.006, 0.3, 6]} />
        <Metal color={palette.chrome} metalness={0.9} />
      </mesh>
      <mesh
        position={[side + 0.04, layout.crankY + 0.25, -layout.frontZ * 0.3]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <torusGeometry args={[0.025, 0.008, 6, 10]} />
        <Metal color={palette.coil} metalness={0} />
      </mesh>
    </group>
  )
}

/** Starter motor and its solenoid, bolted next to the flywheel housing. */
function StarterMotor({ layout }: { readonly layout: EngineLayout }) {
  const x = layout.crankcase.widthM / 2 + 0.05
  const y = layout.crankY - 0.16
  const z = layout.backZ + 0.08
  return (
    <group position={[x, y, z]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.18, 10]} />
        <Metal color={palette.rubber} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.06, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.1, 8]} />
        <Metal color={palette.chrome} metalness={0.8} />
      </mesh>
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

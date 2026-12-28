import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group, Mesh } from 'three'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import { BANK, type BankLayout, type EngineLayout } from '../layout'
import { engineMotion } from '../motion'
import { Metal } from './primitives'

const CRANK_THROW_M = 0.07
const ROD_LENGTH_M = 0.19
const PISTON_HEIGHT_M = 0.09
const CAM_Y_M = BANK.deckY + 0.08
/** A pushrod V8 carries one camshaft in the block, in the V between the banks, above the crank. */
const CAM_IN_BLOCK_Y_M = 0.3
/** The camshaft turns once for every two crank turns (four-stroke). */
const CAM_SPEED_SHARE = 0.5

/**
 * Crank pin angles. A four-cylinder inline crank is flat (0°, 180°, 180°, 0°); a V8 crank is cross-plane
 * (0°, 90°, 270°, 180°) with both banks sharing each pin.
 */
function pinPhases(cylindersPerBank: number, isV: boolean): number[] {
  if (isV) return [0, Math.PI / 2, (3 * Math.PI) / 2, Math.PI].slice(0, cylindersPerBank)
  if (cylindersPerBank === 4) return [0, Math.PI, Math.PI, 0]
  return Array.from({ length: cylindersPerBank }, (_, i) => (i * 2 * Math.PI) / cylindersPerBank)
}

type Slider = {
  readonly pinX: number
  readonly pinY: number
  readonly pistonY: number
  readonly rodAngle: number
}

/**
 * Slider-crank in the bank's own frame: the piston sits on the cylinder axis at
 * y = pin_y + √(L² − pin_x²), and the rod leans by atan2(pin_x, piston_y − pin_y).
 */
function slider(bank: BankLayout, crankAngle: number): Slider {
  const x = CRANK_THROW_M * Math.sin(crankAngle)
  const y = CRANK_THROW_M * Math.cos(crankAngle)
  const cos = Math.cos(bank.angleRad)
  const sin = Math.sin(bank.angleRad)
  const pinX = (x * cos + y * sin) * bank.mirror
  const pinY = -x * sin + y * cos
  const pistonY = pinY + Math.sqrt(ROD_LENGTH_M ** 2 - pinX ** 2)
  return { pinX, pinY, pistonY, rodAngle: Math.atan2(pinX, pistonY - pinY) }
}

type InternalsProps = { readonly layout: EngineLayout; readonly pistons: SlotPartId['pistons'] | null }

/** What the see-through block shows: crankshaft, rods, pistons and camshafts, all turning together. */
export function Internals({ layout, pistons }: InternalsProps) {
  const phases = useMemo(() => pinPhases(layout.cylinderZs.length, layout.isV), [layout])
  return (
    <group>
      <Crankshaft layout={layout} phases={phases} />
      {layout.banks.map((bank) => (
        <group
          key={bank.angleRad}
          position={[0, layout.crankY, 0]}
          rotation={[0, 0, bank.angleRad]}
          scale={[bank.mirror, 1, 1]}
        >
          {pistons !== null &&
            layout.cylinderZs.map((z, i) => (
              <PistonAndRod key={z} z={z} bank={bank} phase={phases[i] ?? 0} pistons={pistons} />
            ))}
          {!layout.isV && <Camshaft layout={layout} phases={phases} heightM={CAM_Y_M} />}
        </group>
      ))}
      {layout.isV && (
        <group position={[0, layout.crankY, 0]}>
          <Camshaft layout={layout} phases={phases} heightM={CAM_IN_BLOCK_Y_M} />
        </group>
      )}
    </group>
  )
}

function pistonColor(pistons: SlotPartId['pistons']): string {
  if (pistons === 'forged') return palette.pistonsForged
  if (pistons === 'old') return palette.pistonsOld
  return palette.pistons
}

type PistonProps = {
  readonly z: number
  readonly bank: BankLayout
  readonly phase: number
  readonly pistons: SlotPartId['pistons']
}

function PistonAndRod({ z, bank, phase, pistons }: PistonProps) {
  const piston = useRef<Mesh>(null)
  const rod = useRef<Mesh>(null)
  const radius = bank.widthM * 0.34

  useFrame(() => {
    const s = slider(bank, engineMotion.crankAngleRad + phase)
    piston.current?.position.set(0, s.pistonY + PISTON_HEIGHT_M * 0.25, z)
    rod.current?.position.set(s.pinX / 2, (s.pinY + s.pistonY) / 2, z)
    // Turning +y by β points it at (−sin β, cos β): the rod then runs from the pin up to the piston.
    rod.current?.rotation.set(0, 0, s.rodAngle)
  })

  return (
    <>
      <mesh ref={piston}>
        <cylinderGeometry args={[radius, radius, PISTON_HEIGHT_M, 14]} />
        <Metal color={pistonColor(pistons)} metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh ref={rod}>
        <boxGeometry args={[0.035, ROD_LENGTH_M, 0.025]} />
        <Metal color={palette.castIron} metalness={0.6} />
      </mesh>
    </>
  )
}

/** Main journal, a pair of webs and a pin for every cylinder (V8 banks share the pins). */
function Crankshaft({
  layout,
  phases,
}: {
  readonly layout: EngineLayout
  readonly phases: readonly number[]
}) {
  const crank = useRef<Group>(null)
  // A point at angle φ turned by rotation.z = −θ ends up at angle φ + θ, matching slider().
  useFrame(() => {
    if (crank.current) crank.current.rotation.z = -engineMotion.crankAngleRad
  })
  return (
    <group ref={crank} position={[0, layout.crankY, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.028, layout.bankLengthM, 10]} />
        <Metal color={palette.chrome} metalness={0.8} roughness={0.25} />
      </mesh>
      {layout.cylinderZs.map((z, i) => {
        const phase = phases[i] ?? 0
        const pin: [number, number, number] = [
          CRANK_THROW_M * Math.sin(phase),
          CRANK_THROW_M * Math.cos(phase),
          z,
        ]
        return (
          <group key={z}>
            {[-0.045, 0.045].map((offset) => (
              <mesh key={offset} position={[pin[0] / 2, pin[1] / 2, z + offset]} rotation={[0, 0, -phase]}>
                <boxGeometry args={[0.09, CRANK_THROW_M + 0.07, 0.02]} />
                <Metal color={palette.castIron} metalness={0.6} />
              </mesh>
            ))}
            <mesh position={pin} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.09, 8]} />
              <Metal color={palette.chrome} metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

type CamshaftProps = {
  readonly layout: EngineLayout
  readonly phases: readonly number[]
  readonly heightM: number
}

/**
 * The camshaft, a lobe per cylinder, turning at half crank speed: in the head of an overhead-cam inline
 * engine, in the block valley of a pushrod V8.
 */
function Camshaft({ layout, phases, heightM }: CamshaftProps) {
  const cam = useRef<Group>(null)
  useFrame(() => {
    if (cam.current) cam.current.rotation.z = -engineMotion.crankAngleRad * CAM_SPEED_SHARE
  })
  return (
    <group ref={cam} position={[0, heightM, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.016, 0.016, layout.bankLengthM * 0.95, 8]} />
        <Metal color={palette.cam} metalness={0.7} />
      </mesh>
      {layout.cylinderZs.map((z, i) => (
        <group key={z} position={[0, 0, z]} rotation={[0, 0, -(phases[i] ?? 0) / 2]}>
          <mesh position={[0, 0.018, 0]}>
            <boxGeometry args={[0.03, 0.05, 0.03]} />
            <Metal color={palette.cam} metalness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

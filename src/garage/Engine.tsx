import type { ThreeEvent } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Color, type Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial } from 'three'
import { gameData } from '../data'
import { ENGINE_SLOTS } from '../sim'
import type { EngineSlot } from '../sim/types'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { DropIn } from './DropIn'
import { BANK, type EngineLayout, engineLayout } from './layout'
import { Radiator } from './models/Cooling'
import { Bank, EngineBlock } from './models/EngineBlock'
import { ExhaustManifold, Tailpipe, Turbo } from './models/Exhaust'
import { Intake } from './models/Intake'
import { Internals } from './models/Internals'
import { Plugs } from './models/Plugs'
import { engineMotion, VISUAL_SPEED_SHARE } from './motion'

// Shaking amplitude at the redline, and extra when a part is about to give out.
const SHAKE_AT_REDLINE_M = 0.004
const SHAKE_UNDER_STRESS_M = 0.025
const GLOW_START_SHARE = 0.35
const HOVER_TINT = new Color(palette.socketHover)
// Exploded view: how far each module moves away from the block, metres.
const EXPLODE_OFFSETS: Readonly<Record<EngineSlot, readonly [number, number, number]>> = {
  pistons: [0, 0, 0],
  cam: [0, 0.35, 0],
  plugs: [0, 0.7, 0],
  fuelSystem: [-0.45, 0.2, 0],
  boost: [0.45, 0.25, -0.35],
  exhaust: [0.4, -0.05, -0.4],
  cooling: [0, 0.05, 0.55],
}
const EXPLODE_EASE_PER_S = 5
const NO_TINT = new Color('#000000')

export function Engine() {
  const build = useStandStore((s) => s.build)
  const selectedSlot = useStandStore((s) => s.selectedSlot)
  const block = gameData.blocks[build.block]
  const layout = useMemo(() => engineLayout(block), [block])
  const [hoveredSlot, setHoveredSlot] = useState<EngineSlot | null>(null)
  const shakeRef = useRef<Group>(null)
  const isDiesel = block.fuel === 'diesel'
  const isXrayMode = useStandStore((s) => s.isXray)
  const isXray = isXrayMode || selectedSlot === 'pistons' || hoveredSlot === 'pistons'

  useFrame(({ clock }, frameS) => {
    const { stand, stats } = useStandStore.getState()
    engineMotion.crankAngleRad += (stand.rpm / 60) * Math.PI * 2 * VISUAL_SPEED_SHARE * frameS
    // Pipes start to glow past a third of peak power and are fully hot at peak.
    const powerShare = stats ? stand.powerKw / Math.max(1, stats.peakPowerKw) : 0
    const glowTarget = Math.max(0, (powerShare - GLOW_START_SHARE) / (1 - GLOW_START_SHARE))
    engineMotion.exhaustGlow += (glowTarget - engineMotion.exhaustGlow) * Math.min(1, frameS * 0.8)

    const group = shakeRef.current
    if (!group) return
    if (!stand.isRunning || !stats) {
      group.position.set(0, 0, 0)
      return
    }
    const worstStress = Math.max(stand.stress.overrev, stand.stress.overpressure, stand.stress.misfire)
    const amplitude = (stand.rpm / stats.redlineRpm) * SHAKE_AT_REDLINE_M + worstStress * SHAKE_UNDER_STRESS_M
    const t = clock.elapsedTime * 90
    group.position.set(
      Math.sin(t) * amplitude,
      Math.sin(t * 1.3) * amplitude * 0.5,
      Math.cos(t * 0.7) * amplitude,
    )
  })

  const slotProps = (slot: EngineSlot) => ({ slot, hoveredSlot, onHover: setHoveredSlot })

  return (
    <group ref={shakeRef}>
      <EngineBlock layout={layout} isDiesel={isDiesel} isXray={isXray} />
      <SlotGroup {...slotProps('pistons')}>
        {layout.banks.map((bank) => (
          <Bank
            key={bank.angleRad}
            layout={layout}
            bank={bank}
            cam={null}
            isDiesel={isDiesel}
            isXray={isXray}
          />
        ))}
        {isXray && <Internals layout={layout} pistons={build.pistons} />}
        {/* Pistons are hidden inside the block; the drop still plays its clunk. */}
        {build.pistons !== null && <DropIn key={`${build.block}-${build.pistons}`}>{null}</DropIn>}
      </SlotGroup>
      <SlotGroup {...slotProps('cam')}>
        {build.cam !== null && (
          <DropIn key={`${build.block}-${build.cam}`}>
            {layout.banks.map((bank) => (
              <Bank
                key={bank.angleRad}
                layout={layout}
                bank={bank}
                cam={build.cam}
                isDiesel={isDiesel}
                isXray={isXray}
                coverOnly
              />
            ))}
          </DropIn>
        )}
      </SlotGroup>
      <SlotGroup {...slotProps('plugs')}>
        {build.plugs !== null && (
          <DropIn key={`${build.block}-${build.plugs}`}>
            <Plugs layout={layout} plugs={build.plugs} />
          </DropIn>
        )}
      </SlotGroup>
      <SlotGroup {...slotProps('fuelSystem')}>
        {build.fuelSystem !== null && (
          <DropIn key={`${build.block}-${build.fuelSystem}`}>
            <Intake layout={layout} fuelSystem={build.fuelSystem} />
          </DropIn>
        )}
      </SlotGroup>
      <SlotGroup {...slotProps('boost')}>
        {build.boost !== null && (
          <DropIn key={`${build.block}-${build.boost}`}>
            <Turbo layout={layout} boost={build.boost} />
          </DropIn>
        )}
      </SlotGroup>
      <SlotGroup {...slotProps('exhaust')}>
        <ExhaustManifold layout={layout} />
        {build.exhaust !== null && (
          <DropIn key={`${build.block}-${build.exhaust}`}>
            <Tailpipe layout={layout} exhaust={build.exhaust} />
          </DropIn>
        )}
      </SlotGroup>
      <SlotGroup {...slotProps('cooling')}>
        {build.cooling !== null && (
          <DropIn key={`${build.block}-${build.cooling}`}>
            <Radiator layout={layout} cooling={build.cooling} />
          </DropIn>
        )}
      </SlotGroup>
      {ENGINE_SLOTS.map((slot) => (
        <SlotMarker
          key={slot}
          slot={slot}
          layout={layout}
          isHovered={hoveredSlot === slot}
          onHover={setHoveredSlot}
        />
      ))}
    </group>
  )
}

type SlotGroupProps = {
  readonly slot: EngineSlot
  readonly hoveredSlot: EngineSlot | null
  readonly onHover: (slot: EngineSlot | null) => void
  readonly children: ReactNode
}

/** Makes every mesh of a part clickable; hovering tints the whole part. */
function SlotGroup({ slot, hoveredSlot, onHover, children }: SlotGroupProps) {
  const selectSlot = useStandStore((s) => s.selectSlot)
  const isExploded = useStandStore((s) => s.isExploded)
  const isSelected = useStandStore((s) => s.selectedSlot === slot)
  const group = useRef<Group>(null)
  // Pistons are shown in their own colour (old, standard, forged), so their slot is never tinted.
  const isLit = (hoveredSlot === slot || isSelected) && slot !== 'pistons'

  useEffect(() => {
    group.current?.traverse((object) => {
      const material = (object as Mesh).material as MeshStandardMaterial | undefined
      // See-through x-ray parts stay untinted so the pistons behind them read clearly.
      if (!material || !('emissive' in material) || material.transparent) return
      // Exhaust pipes drive their own glow every frame; everything else takes the hover tint.
      material.emissive.copy(isLit ? HOVER_TINT : NO_TINT)
      material.emissiveIntensity = isLit ? 0.35 : 1
    })
  })

  useFrame((_, frameS) => {
    const g = group.current
    if (!g) return
    const [x, y, z] = isExploded ? EXPLODE_OFFSETS[slot] : [0, 0, 0]
    const ease = Math.min(1, frameS * EXPLODE_EASE_PER_S)
    g.position.set(
      g.position.x + (x - g.position.x) * ease,
      g.position.y + (y - g.position.y) * ease,
      g.position.z + (z - g.position.z) * ease,
    )
  })

  return (
    <group
      ref={group}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation()
        selectSlot(slot)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        onHover(slot)
      }}
      onPointerOut={() => onHover(null)}
    >
      {children}
    </group>
  )
}

type SlotMarkerProps = {
  readonly slot: EngineSlot
  readonly layout: EngineLayout
  readonly isHovered: boolean
  readonly onHover: (slot: EngineSlot | null) => void
}

/** A pulsing box where a part is missing, so empty sockets are easy to find and click. */
function SlotMarker({ slot, layout, isHovered, onHover }: SlotMarkerProps) {
  const isEmpty = useStandStore((s) => s.build[slot] === null)
  const selectSlot = useStandStore((s) => s.selectSlot)
  const mesh = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const material = mesh.current?.material as MeshBasicMaterial | undefined
    if (material) material.opacity = 0.25 + 0.2 * Math.sin(clock.elapsedTime * 5)
  })

  if (!isEmpty) return null
  const size = slot === 'pistons' ? [0.5, 0.3, layout.bankLengthM] : [0.3, 0.22, 0.3]
  const [x, y, z] =
    slot === 'pistons' ? [0, layout.crankY + (BANK.deckY + BANK.barrelBottomY) / 2, 0] : layout.sockets[slot]

  return (
    <mesh
      ref={mesh}
      position={[x, y, z]}
      onClick={(event) => {
        event.stopPropagation()
        selectSlot(slot)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        onHover(slot)
      }}
      onPointerOut={() => onHover(null)}
    >
      <boxGeometry args={size as [number, number, number]} />
      <meshBasicMaterial
        color={isHovered ? palette.socketHover : palette.socketEmpty}
        transparent
        depthWrite={false}
      />
    </mesh>
  )
}

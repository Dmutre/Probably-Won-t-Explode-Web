import type { ThreeEvent } from '@react-three/fiber'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import type { Group } from 'three'
import { gameData } from '../data'
import { ENGINE_SLOTS } from '../sim'
import type { EngineSlot } from '../sim/types'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { type BlockLayout, blockLayout, SECTION_SIZE } from './layout'
import { PartMesh } from './PartMesh'

// Shaking amplitude at the redline, and extra when a part is about to give out.
const SHAKE_AT_REDLINE_M = 0.006
const SHAKE_UNDER_STRESS_M = 0.03

export function Engine() {
  const block = useStandStore((s) => s.build.block)
  const layout = useMemo(() => blockLayout(gameData.blocks[block]), [block])
  const shakeRef = useRef<Group>(null)

  useFrame(({ clock }) => {
    const group = shakeRef.current
    if (!group) return
    const { stand, stats } = useStandStore.getState()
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

  return (
    <group ref={shakeRef}>
      <BlockBody layout={layout} isDiesel={gameData.blocks[block].fuel === 'diesel'} />
      {ENGINE_SLOTS.map((slot) => (
        <Socket key={slot} slot={slot} layout={layout} />
      ))}
    </group>
  )
}

function BlockBody({ layout, isDiesel }: { readonly layout: BlockLayout; readonly isDiesel: boolean }) {
  const color = isDiesel ? palette.engineBlockDiesel : palette.engineBlock
  const sections = Array.from({ length: layout.sectionsPerBank }, (_, i) => i)
  const sectionGap = layout.lengthM / (layout.sectionsPerBank + 0.6)
  const first = -((layout.sectionsPerBank - 1) * sectionGap) / 2

  return (
    <group>
      <mesh position={[0, layout.heightM * 0.3, 0]} castShadow>
        <boxGeometry args={[layout.widthM, layout.heightM * 0.6, layout.lengthM]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
      {layout.bankAngles.map((angle) => (
        <group key={angle} position={[0, layout.heightM * 0.6, 0]} rotation={[0, 0, angle]}>
          {sections.map((i) => (
            <mesh key={i} position={[0, SECTION_SIZE.heightM * 0.3, first + i * sectionGap]} castShadow>
              <boxGeometry
                args={[SECTION_SIZE.widthM * 0.8, SECTION_SIZE.heightM * 0.6, sectionGap * 0.92]}
              />
              <meshStandardMaterial color={palette.cylinderHead} flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Socket({ slot, layout }: { readonly slot: EngineSlot; readonly layout: BlockLayout }) {
  const part = useStandStore((s) => s.build[slot])
  const isSelected = useStandStore((s) => s.selectedSlot === slot)
  const selectSlot = useStandStore((s) => s.selectSlot)
  const [isHovered, setHovered] = useState(false)

  const onClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    selectSlot(slot)
  }
  const highlight = isSelected
    ? palette.socketSelected
    : isHovered
      ? palette.socketHover
      : palette.socketEmpty
  const showMarker = part === null || isHovered || isSelected

  return (
    <group position={layout.sockets[slot]}>
      {part !== null && <PartMesh slot={slot} part={part} layout={layout} />}
      {/* An invisible, generous hit box: small parts stay easy to click. */}
      <mesh
        onClick={onClick}
        onPointerOver={(event) => {
          event.stopPropagation()
          setHovered(true)
        }}
        onPointerOut={() => setHovered(false)}
      >
        <boxGeometry args={[0.34, 0.24, 0.34]} />
        <meshBasicMaterial
          color={highlight}
          transparent
          opacity={showMarker ? 0.35 : 0}
          depthWrite={false}
          wireframe={part !== null}
        />
      </mesh>
    </group>
  )
}

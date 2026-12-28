import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { gameData } from '../../data'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { engineMotion } from '../motion'
import { add, Metal, Tube } from './primitives'

// A radiator's face area grows with the heat it sheds, so width and height grow with the square root.
const REFERENCE_RADIATOR_KW = 100
const REFERENCE_FACE_M = { width: 0.62, height: 0.5 }
const CORE_FINS = 9
const FAN_BLADE_ANGLES = Array.from({ length: 5 }, (_, i) => (i * Math.PI * 2) / 5)

/** Radiator with its frame, a fan that turns with the engine, and the two hoses to the block. */
export function Radiator({
  layout,
  cooling,
}: {
  readonly layout: EngineLayout
  readonly cooling: SlotPartId['cooling']
}) {
  const scale = Math.sqrt(gameData.parts.cooling[cooling].capacityKw / REFERENCE_RADIATOR_KW)
  const width = REFERENCE_FACE_M.width * scale
  const height = REFERENCE_FACE_M.height * scale
  const center = layout.radiatorCenter
  const fan = useRef<Group>(null)

  useFrame(() => {
    if (fan.current) fan.current.rotation.z = engineMotion.crankAngleRad * 1.2
  })

  const top: Vec3 = add(center, [width * 0.3, height / 2 + 0.03, 0])
  const bottom: Vec3 = add(center, [-width * 0.3, -height / 2 - 0.03, 0])
  const thermostat: Vec3 = [0, layout.crankY + 0.5, layout.frontZ]
  const waterPump: Vec3 = [0, layout.crankY + 0.27, layout.frontZ + 0.02]
  const fins = Array.from({ length: CORE_FINS }, (_, i) => -height / 2 + ((i + 1) * height) / (CORE_FINS + 1))

  return (
    <group>
      <group position={center}>
        <mesh castShadow>
          <boxGeometry args={[width, height, 0.05]} />
          <Metal color={palette.cooling} metalness={0.3} />
        </mesh>
        {fins.map((y) => (
          <mesh key={y} position={[0, y, 0.028]}>
            <boxGeometry args={[width * 0.92, 0.012, 0.01]} />
            <Metal color={palette.castIron} />
          </mesh>
        ))}
        <mesh position={[0, height / 2 + 0.03, 0]}>
          <boxGeometry args={[width + 0.04, 0.06, 0.08]} />
          <Metal color={palette.castIron} />
        </mesh>
        <mesh position={[0, -height / 2 - 0.03, 0]}>
          <boxGeometry args={[width + 0.04, 0.06, 0.08]} />
          <Metal color={palette.castIron} />
        </mesh>
        <group ref={fan} position={[0, 0, -0.12]}>
          {FAN_BLADE_ANGLES.map((angle) => (
            <mesh key={angle} rotation={[0, 0.35, angle]}>
              <boxGeometry args={[0.05, Math.min(width, height) * 0.4, 0.01]} />
              <Metal color={palette.rubber} />
            </mesh>
          ))}
        </group>
      </group>
      <Tube
        points={[top, add(top, [0, 0.06, -0.15]), thermostat]}
        radiusM={0.03}
        color={palette.rubber}
        metalness={0}
      />
      <Tube
        points={[bottom, add(bottom, [0, -0.04, -0.15]), waterPump]}
        radiusM={0.03}
        color={palette.rubber}
        metalness={0}
      />
    </group>
  )
}

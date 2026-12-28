import { RoundedBox } from '@react-three/drei'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, type InstancedMesh, Object3D } from 'three'
import { gameData } from '../../data'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { add, Metal, Tube } from './primitives'

// A radiator's face area grows with the heat it sheds, so width and height grow with the square root.
const REFERENCE_RADIATOR_KW = 100
const REFERENCE_CORE_M = { width: 0.56, height: 0.46 }
const CORE_DEPTH_M = 0.05
const TANK_WIDTH_M = 0.07
const FIN_PITCH_M = 0.018
const SHROUD_RADIUS_M = 0.24

type RadiatorProps = { readonly layout: EngineLayout; readonly cooling: SlotPartId['cooling'] }

/**
 * A crossflow radiator: an aluminium core of thin fins between two side tanks, a filler cap, a fan shroud
 * facing the engine, hose necks, and its own feet down to the floor.
 */
export function Radiator({ layout, cooling }: RadiatorProps) {
  const scale = Math.sqrt(gameData.parts.cooling[cooling].capacityKw / REFERENCE_RADIATOR_KW)
  const width = REFERENCE_CORE_M.width * scale
  const height = REFERENCE_CORE_M.height * scale
  const center = layout.radiatorCenter
  const tankX = width / 2 + TANK_WIDTH_M / 2
  const shroudRadius = SHROUD_RADIUS_M * Math.min(1, scale)

  const inlet: Vec3 = add(center, [-tankX, height * 0.35, -0.04])
  const outlet: Vec3 = add(center, [tankX, -height * 0.35, -0.04])
  const thermostat: Vec3 = [0, layout.crankY + 0.5, layout.frontZ]
  const waterPump: Vec3 = [0.05, layout.crankY + 0.27, layout.frontZ + 0.04]

  return (
    <group>
      <group position={center}>
        <mesh castShadow>
          <boxGeometry args={[width, height, CORE_DEPTH_M]} />
          <Metal color={palette.castIron} metalness={0.4} />
        </mesh>
        <CoreFins width={width} height={height} />
        {[-tankX, tankX].map((x) => (
          <RoundedBox
            key={x}
            args={[TANK_WIDTH_M, height + 0.06, CORE_DEPTH_M + 0.03]}
            radius={0.02}
            position={[x, 0, 0]}
            castShadow
          >
            <Metal color={palette.cooling} metalness={0.2} roughness={0.5} />
          </RoundedBox>
        ))}
        <mesh position={[tankX, height / 2 + 0.05, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.025, 10]} />
          <Metal color={palette.chrome} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, -CORE_DEPTH_M / 2 - 0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[shroudRadius, shroudRadius, 0.08, 18, 1, true]} />
          <meshStandardMaterial color={palette.rubber} flatShading side={DoubleSide} />
        </mesh>
        <RadiatorFeet width={width} height={height} centerY={center[1]} />
      </group>
      <Tube
        points={[inlet, add(inlet, [0.05, 0.1, -0.12]), thermostat]}
        radiusM={0.028}
        color={palette.rubber}
        metalness={0}
      />
      <Tube
        points={[outlet, add(outlet, [-0.05, -0.05, -0.15]), waterPump]}
        radiusM={0.028}
        color={palette.rubber}
        metalness={0}
      />
    </group>
  )
}

/** Thin vertical fins drawn as one instanced mesh, so a large radiator costs one draw call. */
function CoreFins({ width, height }: { readonly width: number; readonly height: number }) {
  const mesh = useRef<InstancedMesh>(null)
  const xs = useMemo(() => {
    const count = Math.floor(width / FIN_PITCH_M)
    return Array.from({ length: count }, (_, i) => -width / 2 + (i + 0.5) * (width / count))
  }, [width])

  useLayoutEffect(() => {
    const instanced = mesh.current
    if (!instanced) return
    const dummy = new Object3D()
    xs.forEach((x, i) => {
      dummy.position.set(x, 0, CORE_DEPTH_M / 2 + 0.004)
      dummy.updateMatrix()
      instanced.setMatrixAt(i, dummy.matrix)
    })
    instanced.instanceMatrix.needsUpdate = true
  }, [xs])

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, xs.length]}>
      <boxGeometry args={[0.004, height * 0.98, 0.012]} />
      <Metal color={palette.aluminium} metalness={0.7} roughness={0.35} />
    </instancedMesh>
  )
}

type FeetProps = { readonly width: number; readonly height: number; readonly centerY: number }

/** Two steel legs from the radiator to the floor: it stands on its own instead of hanging in the air. */
function RadiatorFeet({ width, height, centerY }: FeetProps) {
  const legLength = centerY - height / 2
  return (
    <>
      {[-width * 0.35, width * 0.35].map((x) => (
        <group key={x} position={[x, -height / 2 - legLength / 2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.035, legLength, 0.035]} />
            <Metal color={palette.standSteel} />
          </mesh>
          <mesh position={[0, -legLength / 2 + 0.01, 0]}>
            <boxGeometry args={[0.1, 0.02, 0.14]} />
            <Metal color={palette.standSteel} />
          </mesh>
        </group>
      ))}
    </>
  )
}

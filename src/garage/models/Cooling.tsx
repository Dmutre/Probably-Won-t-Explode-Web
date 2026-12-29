import { RoundedBox } from '@react-three/drei'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, type InstancedMesh, Object3D } from 'three'
import { gameData } from '../../data'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout } from '../layout'
import { radiatorBracketRoutes, radiatorFrame, radiatorHoseRoutes, waterPumpInlet } from '../routes'
import { ENGINE_PARTS } from '../solids'
import { Metal, Tube } from './primitives'

const CORE_DEPTH_M = ENGINE_PARTS.radiatorCore.depth
const TANK_WIDTH_M = ENGINE_PARTS.radiatorTankWidthM
const FIN_PITCH_M = 0.018
const SHROUD_RADIUS_M = 0.24

type RadiatorProps = { readonly layout: EngineLayout; readonly cooling: SlotPartId['cooling'] }

/**
 * A crossflow radiator: an aluminium core of thin fins between two side tanks, a filler cap, a fan shroud
 * facing the engine, hose necks, and two brackets that bolt it to the front of the engine.
 */
export function Radiator({ layout, cooling }: RadiatorProps) {
  // Size and hose ends come from the same functions the clearance test checks (routes.ts, solids.ts).
  const frame = radiatorFrame(layout, gameData.parts.cooling[cooling].capacityKw)
  const { width, height, center, tankX } = frame
  const shroudRadius = SHROUD_RADIUS_M * Math.min(1, width / ENGINE_PARTS.radiatorCore.width)
  const pumpInlet = waterPumpInlet(layout)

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
      </group>
      {[...radiatorHoseRoutes(layout, frame), ...radiatorBracketRoutes(layout, frame)].map((route) => (
        <Tube
          key={route.name}
          points={route.points}
          radiusM={route.radiusM}
          color={route.name.includes('bracket') ? palette.castIron : palette.rubber}
          metalness={route.name.includes('bracket') ? 0.5 : 0}
        />
      ))}
      <mesh position={pumpInlet} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.05, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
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

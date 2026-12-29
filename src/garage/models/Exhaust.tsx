import { useFrame } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import { Color, type Group, type MeshStandardMaterial } from 'three'
import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { engineMotion } from '../motion'
import {
  chargePipeRoute,
  collectorOf,
  exhaustCollectorRoutes,
  exhaustRunnerRoutes,
  turboScale,
} from '../routes'
import { add, Metal, Tube } from './primitives'

const RUNNER_RADIUS_M = 0.032
const MUFFLER_LENGTH_M = 0.46
const HOT = new Color(palette.exhaustHot)

/**
 * Runners from every exhaust port into a collector per bank, then around the flywheel housing to the
 * merge point behind the engine. Paths from routes.ts, where a test checks they clear the engine.
 */
export function ExhaustManifold({ layout }: { readonly layout: EngineLayout }) {
  return (
    <group>
      {layout.exhaustPorts.flatMap((ports) => {
        const { outward } = collectorOf(layout, ports)
        return ports.map((port) => (
          <mesh key={`flange:${port[0]}:${port[2]}`} position={add(port, [outward * 0.008, 0, 0])}>
            <boxGeometry args={[0.016, 0.09, 0.09]} />
            <Metal color={palette.castIron} metalness={0.5} />
          </mesh>
        ))
      })}
      {[...exhaustRunnerRoutes(layout), ...exhaustCollectorRoutes(layout)].map((route) => (
        <GlowingTube
          key={`${route.name}:${route.points[0]?.join(',')}`}
          points={route.points}
          radiusM={route.radiusM}
        />
      ))}
    </group>
  )
}

/** Exhaust pipes glow from dull steel to orange with the power the engine is making. */
function GlowingTube({ points, radiusM }: { readonly points: readonly Vec3[]; readonly radiusM: number }) {
  return (
    <GlowMaterialScope>
      <Tube points={points} radiusM={radiusM} color={palette.exhaustStraight} metalness={0.5} />
    </GlowMaterialScope>
  )
}

function GlowMaterialScope({ children }: { readonly children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame(() => {
    group.current?.traverse((object) => {
      const material = (object as { material?: MeshStandardMaterial }).material
      if (!material || !('emissive' in material)) return
      material.emissive.copy(HOT)
      material.emissiveIntensity = engineMotion.exhaustGlow * 0.7
    })
  })
  return <group ref={group}>{children}</group>
}

/** The tailpipe from the merge point (or turbo) to the back, with a muffler or a bare straight pipe. */
export function Tailpipe({
  layout,
  exhaust,
}: {
  readonly layout: EngineLayout
  readonly exhaust: SlotPartId['exhaust']
}) {
  const start = layout.exhaustMerge
  const end = layout.tailpipeEnd
  const mid: Vec3 = [start[0], (start[1] + end[1]) / 2, (start[2] + end[2]) / 2]
  const isStraight = exhaust === 'straightPipe'
  const mufflerCenter: Vec3 = [end[0], end[1] + 0.05, (mid[2] + end[2]) / 2 + 0.05]
  // The pipe levels out before the muffler so it enters the muffler's front end, not its top.
  const mufflerInlet: Vec3 = [end[0], mufflerCenter[1], mufflerCenter[2] + MUFFLER_LENGTH_M / 2 + 0.08]
  const path: readonly Vec3[] = isStraight
    ? [start, add(start, [0, -0.1, -0.12]), mid, end]
    : [
        start,
        add(start, [0, -0.1, -0.12]),
        [mid[0], mufflerCenter[1] + 0.06, mid[2]],
        mufflerInlet,
        mufflerCenter,
      ]

  return (
    <group>
      <GlowingTube points={path} radiusM={RUNNER_RADIUS_M * 1.25} />
      {isStraight ? (
        <mesh position={end} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.045, 0.16, 10]} />
          <Metal color={palette.chrome} metalness={0.9} roughness={0.2} />
        </mesh>
      ) : (
        <mesh position={mufflerCenter} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.75]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, MUFFLER_LENGTH_M, 12]} />
          <Metal color={palette.exhaust} metalness={0.4} />
        </mesh>
      )}
    </group>
  )
}

/** Turbo at the exhaust merge: hot turbine snail, cold compressor, and the charge pipe to the intake. */
export function Turbo({
  layout,
  boost,
}: {
  readonly layout: EngineLayout
  readonly boost: SlotPartId['boost']
}) {
  if (boost === 'none') return null
  const scale = turboScale(boost)
  const at = layout.exhaustMerge
  const charge = chargePipeRoute(layout, boost)
  return (
    <group>
      <group position={at} scale={scale}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <torusGeometry args={[0.075, 0.045, 6, 12]} />
          <Metal color={palette.boost} metalness={0.5} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.08]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.1, 8]} />
          <Metal color={palette.castIron} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.15]} castShadow>
          <cylinderGeometry args={[0.1, 0.085, 0.07, 12]} />
          <Metal color={palette.aluminium} metalness={0.6} />
        </mesh>
      </group>
      <Tube
        points={charge.points}
        radiusM={charge.radiusM * scale}
        color={palette.aluminium}
        metalness={0.6}
      />
    </group>
  )
}

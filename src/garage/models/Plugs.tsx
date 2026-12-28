import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { add, Metal, Tube } from './primitives'

/** Spark plugs with their leads to the ignition coil; diesels get glow plugs on a bus bar instead. */
export function Plugs({
  layout,
  plugs,
}: {
  readonly layout: EngineLayout
  readonly plugs: SlotPartId['plugs']
}) {
  const isWorn = plugs === 'sparkWorn' || plugs === 'glowWorn'
  const isGlow = plugs === 'glowNew' || plugs === 'glowWorn'
  const color = isWorn ? palette.plugsWorn : palette.plugs
  const coil: Vec3 = [0, layout.crankY + 0.85, layout.backZ - 0.05]

  return (
    <group>
      {layout.plugTops.map((top) => (
        <group key={`${top[0]}:${top[2]}`} position={top}>
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.03, 0.12, 6]} />
            <Metal color={color} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.03, 6]} />
            <Metal color={palette.chrome} metalness={0.9} />
          </mesh>
        </group>
      ))}
      {isGlow ? (
        <Tube
          points={layout.plugTops.map((p) => add(p, [0, 0.08, 0]))}
          radiusM={0.01}
          color={palette.chrome}
        />
      ) : (
        <>
          <mesh position={coil} castShadow>
            <boxGeometry args={[0.1, 0.08, 0.08]} />
            <Metal color={palette.coil} metalness={0.2} />
          </mesh>
          {layout.plugTops.map((top) => (
            <Tube
              key={`${top[0]}:${top[2]}`}
              points={[add(top, [0, 0.08, 0]), add(top, [0, 0.16, -0.05]), coil]}
              radiusM={0.008}
              color={palette.wire}
              metalness={0}
              segments={12}
            />
          ))}
        </>
      )}
    </group>
  )
}

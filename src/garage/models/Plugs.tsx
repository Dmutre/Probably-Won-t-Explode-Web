import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { add, Metal, Tube } from './primitives'

/** Spark plugs with leads to the distributor (and its coil); diesels get glow plugs on a bus bar instead. */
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
  const cap: Vec3 = add(layout.distributor, [0, 0.1, 0])
  const coil: Vec3 = add(layout.distributor, [0.12, 0.02, -0.08])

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
          <Distributor at={layout.distributor} />
          <mesh position={coil} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.12, 10]} />
            <Metal color={palette.coil} metalness={0.2} />
          </mesh>
          <Tube
            points={[coil, add(coil, [-0.04, 0.08, 0.02]), add(cap, [0, 0.03, 0])]}
            radiusM={0.008}
            color={palette.wire}
            metalness={0}
            segments={10}
          />
          {layout.plugTops.map((top) => (
            <Tube
              key={`${top[0]}:${top[2]}`}
              points={[add(top, [0, 0.08, 0]), add(top, [0, 0.16, -0.05]), cap]}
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

/** The distributor body with its black cap and a terminal for every lead. */
function Distributor({ at }: { readonly at: Vec3 }) {
  return (
    <group position={at}>
      <mesh castShadow>
        <cylinderGeometry args={[0.035, 0.03, 0.12, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.09, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.05, 0.06, 12]} />
        <Metal color={palette.rubber} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.125, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.02, 6]} />
        <Metal color={palette.chrome} metalness={0.9} />
      </mesh>
    </group>
  )
}

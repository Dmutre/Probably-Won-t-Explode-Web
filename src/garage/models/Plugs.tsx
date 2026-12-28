import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, PlugSeat, Vec3 } from '../layout'
import { add, Metal, Tube } from './primitives'

const PLUG_LENGTH_M = 0.12
const LEAD_START_M = 0.08

/** Point `distanceM` along a plug's axis from its seat. */
function alongPlug(seat: PlugSeat, distanceM: number): Vec3 {
  return add(seat.position, [-Math.sin(seat.tiltRad) * distanceM, Math.cos(seat.tiltRad) * distanceM, 0])
}

type PlugsProps = { readonly layout: EngineLayout; readonly plugs: SlotPartId['plugs'] }

/**
 * Ignition as real engines do it. Several cylinders: leads from every plug to a distributor that hands
 * the coil's spark round in turn. One cylinder (the Rattler): nothing to distribute, so the coil feeds its
 * single plug directly. Diesels have no spark at all: glow plugs on a bus bar.
 */
export function Plugs({ layout, plugs }: PlugsProps) {
  const isWorn = plugs === 'sparkWorn' || plugs === 'glowWorn'
  const isGlow = plugs === 'glowNew' || plugs === 'glowWorn'
  const color = isWorn ? palette.plugsWorn : palette.plugs

  return (
    <group>
      {layout.plugs.map((seat) => (
        <group
          key={`${seat.position[0]}:${seat.position[2]}`}
          position={seat.position}
          rotation={[0, 0, seat.tiltRad]}
        >
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.03, PLUG_LENGTH_M, 6]} />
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
          points={layout.plugs.map((seat) => alongPlug(seat, LEAD_START_M))}
          radiusM={0.01}
          color={palette.chrome}
        />
      ) : layout.plugs.length === 1 ? (
        <DirectCoil seat={layout.plugs[0]} />
      ) : (
        <DistributedIgnition layout={layout} />
      )}
    </group>
  )
}

function Coil({ at }: { readonly at: Vec3 }) {
  return (
    <mesh position={at} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.035, 0.035, 0.12, 10]} />
      <Metal color={palette.coil} metalness={0.2} />
    </mesh>
  )
}

function DirectCoil({ seat }: { readonly seat: PlugSeat | undefined }) {
  if (!seat) return null
  const top = alongPlug(seat, LEAD_START_M)
  const coil = add(top, [0.14, 0.02, -0.12])
  return (
    <>
      <Coil at={coil} />
      <Tube
        points={[top, add(top, [0.04, 0.07, -0.04]), coil]}
        radiusM={0.008}
        color={palette.wire}
        metalness={0}
        segments={10}
      />
    </>
  )
}

function DistributedIgnition({ layout }: { readonly layout: EngineLayout }) {
  const cap: Vec3 = add(layout.distributor, [0, 0.1, 0])
  const coil: Vec3 = add(layout.distributor, [0.12, 0.02, -0.08])
  return (
    <>
      <Distributor at={layout.distributor} />
      <Coil at={coil} />
      <Tube
        points={[coil, add(coil, [-0.04, 0.08, 0.02]), add(cap, [0, 0.03, 0])]}
        radiusM={0.008}
        color={palette.wire}
        metalness={0}
        segments={10}
      />
      {layout.plugs.map((seat) => {
        const top = alongPlug(seat, LEAD_START_M)
        return (
          <Tube
            key={`${seat.position[0]}:${seat.position[2]}`}
            points={[top, alongPlug(seat, LEAD_START_M + 0.08), cap]}
            radiusM={0.008}
            color={palette.wire}
            metalness={0}
            segments={12}
          />
        )
      })}
    </>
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

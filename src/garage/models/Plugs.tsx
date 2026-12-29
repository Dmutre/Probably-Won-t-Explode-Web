import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, PlugSeat, Vec3 } from '../layout'
import {
  alongPlug,
  coilLeadRoute,
  directCoil,
  directCoilLeadRoute,
  plugLeadRoutes,
  type Route,
} from '../routes'
import { Metal, Tube } from './primitives'

const PLUG_LENGTH_M = 0.12
const GLOW_BUS_HEIGHT_M = 0.08

type PlugsProps = { readonly layout: EngineLayout; readonly plugs: SlotPartId['plugs'] }

/**
 * Ignition as real engines do it. Several cylinders: leads from every plug to a distributor that hands
 * the coil's spark round in turn. One cylinder (the Rattler): nothing to distribute, so the coil feeds its
 * single plug directly. Diesels have no spark at all: glow plugs on a bus bar. Lead paths come from
 * routes.ts, where a test checks they clear the engine.
 */
export function Plugs({ layout, plugs }: PlugsProps) {
  const isWorn = plugs === 'sparkWorn' || plugs === 'glowWorn'
  const isGlow = plugs === 'glowNew' || plugs === 'glowWorn'
  const color = isWorn ? palette.plugsWorn : palette.plugs
  const single = layout.plugs.length === 1 ? layout.plugs[0] : undefined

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
          points={layout.plugs.map((seat) => alongPlug(seat, GLOW_BUS_HEIGHT_M))}
          radiusM={0.01}
          color={palette.chrome}
        />
      ) : single ? (
        <DirectCoil seat={single} />
      ) : (
        <DistributedIgnition layout={layout} />
      )}
    </group>
  )
}

function Lead({ route }: { readonly route: Route }) {
  return (
    <Tube points={route.points} radiusM={route.radiusM} color={palette.wire} metalness={0} segments={24} />
  )
}

function Coil({ at }: { readonly at: Vec3 }) {
  return (
    <mesh position={at} castShadow>
      <cylinderGeometry args={[0.035, 0.035, 0.1, 10]} />
      <Metal color={palette.coil} metalness={0.2} />
    </mesh>
  )
}

function DirectCoil({ seat }: { readonly seat: PlugSeat }) {
  return (
    <>
      <Coil at={directCoil(seat)} />
      <Lead route={directCoilLeadRoute(seat)} />
    </>
  )
}

function DistributedIgnition({ layout }: { readonly layout: EngineLayout }) {
  const coil = coilLeadRoute(layout).points[0]
  return (
    <>
      <Distributor at={layout.distributor} />
      {coil && <Coil at={[coil[0], coil[1] - 0.04, coil[2]]} />}
      <Lead route={coilLeadRoute(layout)} />
      {plugLeadRoutes(layout).map((route) => (
        <Lead key={route.name} route={route} />
      ))}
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

import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import {
  fuelLineRoute,
  fuelRailRoutes,
  injectionLineRoutes,
  injectionPump,
  injectorSeats,
  intakeRunnerRoutes,
  mechanicalFuelPump,
  type Route,
} from '../routes'
import { ENGINE_PARTS, plenumLengthM } from '../solids'
import { add, Metal, Tube } from './primitives'

type IntakeProps = { readonly layout: EngineLayout; readonly fuelSystem: SlotPartId['fuelSystem'] }

/**
 * Intake runners into a plenum, topped by whatever feeds the engine fuel. Every pipe follows a path from
 * routes.ts, where a test checks it clears the engine.
 */
export function Intake({ layout, fuelSystem }: IntakeProps) {
  const plenum = layout.intakePlenum
  const plenumLength = plenumLengthM(layout)

  return (
    <group>
      {intakeRunnerRoutes(layout).map((route) => (
        <RouteTube key={route.name} route={route} color={palette.aluminium} metalness={0.5} />
      ))}
      {layout.intakePorts.flat().map((port) => (
        <mesh
          key={`flange:${port[0]}:${port[2]}`}
          position={add(port, [Math.sign(plenum[0] - port[0]) * 0.008, 0, 0])}
        >
          <boxGeometry args={[0.016, 0.08, 0.08]} />
          <Metal color={palette.aluminium} metalness={0.5} />
        </mesh>
      ))}
      <mesh position={plenum} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[ENGINE_PARTS.plenumRadiusM, ENGINE_PARTS.plenumRadiusM, plenumLength, 10]} />
        <Metal color={palette.aluminium} metalness={0.55} />
      </mesh>
      {fuelSystem === 'carburettor' && <Carburettor at={plenum} />}
      {fuelSystem === 'carburettor' && <MechanicalFuelPump layout={layout} />}
      {fuelSystem === 'injector' && <InjectionRail layout={layout} />}
      {fuelSystem === 'injectionPump' && <InjectionPump layout={layout} />}
    </group>
  )
}

type RouteTubeProps = { readonly route: Route; readonly color: string; readonly metalness?: number }

function RouteTube({ route, color, metalness = 0.3 }: RouteTubeProps) {
  return (
    <Tube points={route.points} radiusM={route.radiusM} color={color} metalness={metalness} segments={24} />
  )
}

/** A blue carburettor body under the classic round air-filter pancake. */
function Carburettor({ at }: { readonly at: Vec3 }) {
  return (
    <group position={add(at, [0, 0.1, 0])}>
      <mesh castShadow>
        <boxGeometry args={[0.12, 0.1, 0.12]} />
        <Metal color={palette.fuelSystem} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.09, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.07, 14]} />
        <Metal color={palette.castIron} />
      </mesh>
      <mesh position={[0, 0.135, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.03, 6]} />
        <Metal color={palette.chrome} metalness={0.9} />
      </mesh>
    </group>
  )
}

/**
 * Fuel rail along the runners with an injector into each one, and a throttle body with a cone filter
 * bolted to the front end of the plenum.
 */
function InjectionRail({ layout }: { readonly layout: EngineLayout }) {
  const plenum = layout.intakePlenum
  const throttleBody: Vec3 = [plenum[0], plenum[1], plenum[2] + plenumLengthM(layout) / 2 + 0.035]
  const rails = fuelRailRoutes(layout)
  return (
    <group>
      {rails.map((route) => (
        <RouteTube key={route.name} route={route} color={palette.fuelSystem} />
      ))}
      {rails.flatMap((route) =>
        route.points.slice(1, -1).map((point) => (
          <mesh key={`${route.name}:${point[2]}`} position={add(point, [0, -0.035, 0])} castShadow>
            <cylinderGeometry args={[0.016, 0.012, 0.06, 6]} />
            <Metal color={palette.rubber} />
          </mesh>
        )),
      )}
      <mesh position={throttleBody} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 0.07, 10]} />
        <Metal color={palette.fuelSystem} metalness={0.6} />
      </mesh>
      <mesh position={add(throttleBody, [0, 0, 0.11])} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.09, 0.15, 10]} />
        <Metal color={palette.coil} metalness={0} />
      </mesh>
    </group>
  )
}

/** The diesel's injection pump low on the block, with a steel line to the injector over every cylinder. */
function InjectionPump({ layout }: { readonly layout: EngineLayout }) {
  return (
    <group>
      <mesh position={injectionPump(layout)} castShadow>
        <boxGeometry args={[0.12, 0.16, 0.24]} />
        <Metal color={palette.fuelSystem} metalness={0.5} />
      </mesh>
      {injectorSeats(layout).map((seat) => (
        <mesh key={`${seat[0]}:${seat[2]}`} position={seat} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.05, 6]} />
          <Metal color={palette.chrome} metalness={0.8} />
        </mesh>
      ))}
      {injectionLineRoutes(layout).map((route) => (
        <RouteTube key={route.name} route={route} color={palette.chrome} metalness={0.8} />
      ))}
    </group>
  )
}

/** A mechanical fuel pump on the block, driven by the cam, with its line up to the carburettor. */
function MechanicalFuelPump({ layout }: { readonly layout: EngineLayout }) {
  return (
    <group>
      <mesh position={mechanicalFuelPump(layout)} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.045, 0.045, 0.07, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <RouteTube route={fuelLineRoute(layout)} color={palette.fuelSystem} />
    </group>
  )
}

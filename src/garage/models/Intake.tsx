import type { SlotPartId } from '../../sim'
import { palette } from '../../ui/palette'
import type { EngineLayout, Vec3 } from '../layout'
import { add, Metal, Tube } from './primitives'

/** Intake runners into a plenum, topped by whatever feeds the engine fuel. */
export function Intake({
  layout,
  fuelSystem,
}: {
  readonly layout: EngineLayout
  readonly fuelSystem: SlotPartId['fuelSystem']
}) {
  const plenum = layout.intakePlenum
  const plenumLength = layout.isV ? layout.bankLengthM * 0.75 : layout.bankLengthM * 0.85

  return (
    <group>
      {layout.intakePorts.flat().map((port) => (
        <Tube
          key={`${port[0]}:${port[2]}`}
          points={[port, midpoint(port, plenum, 0.08), [plenum[0], plenum[1] - 0.02, port[2]]]}
          radiusM={0.03}
          color={palette.aluminium}
          metalness={0.5}
        />
      ))}
      {layout.intakePorts.flat().map((port) => (
        <mesh
          key={`flange:${port[0]}:${port[2]}`}
          position={add(port, [-Math.sign(port[0] || -1) * 0.008, 0, 0])}
        >
          <boxGeometry args={[0.016, 0.08, 0.08]} />
          <Metal color={palette.aluminium} metalness={0.5} />
        </mesh>
      ))}
      <mesh position={plenum} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, plenumLength, 10]} />
        <Metal color={palette.aluminium} metalness={0.55} />
      </mesh>
      {fuelSystem === 'carburettor' && <Carburettor at={plenum} />}
      {fuelSystem === 'carburettor' && <MechanicalFuelPump layout={layout} />}
      {fuelSystem === 'injector' && <InjectionRail layout={layout} />}
      {fuelSystem === 'injectionPump' && <InjectionPump layout={layout} />}
    </group>
  )
}

function midpoint(a: Vec3, b: Vec3, lift: number): Vec3 {
  return [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + lift, a[2]]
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

/** A fuel rail with one injector per cylinder, and a throttle body with a cone filter at the front. */
function InjectionRail({ layout }: { readonly layout: EngineLayout }) {
  const plenum = layout.intakePlenum
  const front: Vec3 = [plenum[0], plenum[1], layout.frontZ + 0.02]
  return (
    <group>
      {layout.intakePorts.map((ports) => {
        const first = ports[0]
        const last = ports[ports.length - 1]
        if (!first || !last) return null
        const lift: Vec3 = [0, 0.07, 0]
        return (
          <group key={first[0]}>
            <Tube
              points={[add(first, [0, 0.07, -0.06]), add(last, [0, 0.07, 0.06])]}
              radiusM={0.018}
              color={palette.fuelSystem}
            />
            {ports.map((port) => (
              <mesh key={port[2]} position={add(port, lift)} castShadow>
                <cylinderGeometry args={[0.018, 0.014, 0.08, 6]} />
                <Metal color={palette.rubber} />
              </mesh>
            ))}
          </group>
        )
      })}
      <mesh position={front} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 0.07, 10]} />
        <Metal color={palette.fuelSystem} metalness={0.6} />
      </mesh>
      <mesh position={add(front, [0, 0, 0.12])} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.09, 0.16, 10]} />
        <Metal color={palette.coil} metalness={0} />
      </mesh>
    </group>
  )
}

/** The diesel's injection pump low on the block, with a steel line to every cylinder. */
function InjectionPump({ layout }: { readonly layout: EngineLayout }) {
  const ports = layout.intakePorts.flat()
  const pump: Vec3 = [-(layout.crankcase.widthM / 2 + 0.1), layout.crankY + 0.05, layout.frontZ - 0.15]
  return (
    <group>
      <mesh position={pump} castShadow>
        <boxGeometry args={[0.12, 0.16, 0.24]} />
        <Metal color={palette.fuelSystem} metalness={0.5} />
      </mesh>
      {ports.map((port, i) => (
        <Tube
          key={port[2]}
          points={[
            add(pump, [0, 0.09, -0.06 + i * 0.03]),
            add(port, [0.02, 0.12, 0]),
            add(port, [0.12, 0.14, 0]),
          ]}
          radiusM={0.008}
          color={palette.chrome}
          metalness={0.8}
        />
      ))}
    </group>
  )
}

/** A mechanical fuel pump on the block, driven by the cam, with its line up to the carburettor. */
function MechanicalFuelPump({ layout }: { readonly layout: EngineLayout }) {
  const pump: Vec3 = [-(layout.crankcase.widthM / 2 + 0.05), layout.crankY + 0.02, layout.frontZ * 0.55]
  const carb = add(layout.intakePlenum, [0.07, 0.12, 0])
  return (
    <group>
      <mesh position={pump} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.045, 0.045, 0.07, 10]} />
        <Metal color={palette.aluminium} metalness={0.6} />
      </mesh>
      <Tube
        points={[
          add(pump, [-0.02, 0.04, 0]),
          add(pump, [-0.06, 0.2, -0.05]),
          add(carb, [-0.06, 0, 0.05]),
          carb,
        ]}
        radiusM={0.007}
        color={palette.fuelSystem}
        metalness={0.3}
        segments={16}
      />
    </group>
  )
}

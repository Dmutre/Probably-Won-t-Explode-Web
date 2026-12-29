import { CatmullRomCurve3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import { engineLayout, type Vec3 } from '../../src/garage/layout'
import {
  chargePipeRoute,
  coilLeadRoute,
  directCoilLeadRoute,
  exhaustCollectorRoutes,
  exhaustRunnerRoutes,
  fuelLineRoute,
  fuelRailRoutes,
  injectionLineRoutes,
  intakeRunnerRoutes,
  plugLeadRoutes,
  type Route,
  radiatorBracketRoutes,
  radiatorFrame,
  radiatorHoseRoutes,
} from '../../src/garage/routes'
import { engineSolids, isInside } from '../../src/garage/solids'
import type { BlockId } from '../../src/sim/types'

// Every hose, pipe and wire must go around the engine's solid parts, not through them. A tube may touch
// what it is attached to, so samples near its two ends are not checked.
const SAMPLES = 80
const END_ALLOWANCE_M = 0.08

function crossings(route: Route, solids: ReturnType<typeof engineSolids>, crankY: number): string[] {
  const curve = new CatmullRomCurve3(route.points.map((p) => new Vector3(...p)))
  const start = new Vector3(...(route.points[0] ?? [0, 0, 0]))
  const end = new Vector3(...(route.points[route.points.length - 1] ?? [0, 0, 0]))
  const hits = new Set<string>()
  for (const p of curve.getPoints(SAMPLES)) {
    if (p.distanceTo(start) < END_ALLOWANCE_M || p.distanceTo(end) < END_ALLOWANCE_M) continue
    const point: Vec3 = [p.x, p.y, p.z]
    for (const solid of solids) if (isInside(solid, point, crankY, route.radiusM)) hits.add(solid.name)
  }
  return [...hits].map((solid) => `${route.name} → ${solid}`)
}

const blocks = Object.keys(gameData.blocks) as BlockId[]

describe.each(blocks)('%s: hoses, pipes and wires clear the engine', (block) => {
  const spec = gameData.blocks[block]
  const layout = engineLayout(spec)
  const isDiesel = spec.fuel === 'diesel'

  it.each(Object.entries(gameData.parts.cooling).map(([id, part]) => [id, part.capacityKw] as const))(
    'with radiator %s',
    (_id, capacityKw) => {
      const solids = engineSolids(layout, capacityKw)
      const frame = radiatorFrame(layout, capacityKw)
      const routes: Route[] = [
        ...radiatorHoseRoutes(layout, frame),
        ...radiatorBracketRoutes(layout, frame),
        ...intakeRunnerRoutes(layout),
        ...exhaustRunnerRoutes(layout),
        ...exhaustCollectorRoutes(layout),
        chargePipeRoute(layout, 'small'),
        chargePipeRoute(layout, 'big'),
        ...(isDiesel ? injectionLineRoutes(layout) : [fuelLineRoute(layout), ...fuelRailRoutes(layout)]),
        ...(isDiesel
          ? []
          : layout.plugs.length === 1 && layout.plugs[0]
            ? [directCoilLeadRoute(layout.plugs[0])]
            : [...plugLeadRoutes(layout), coilLeadRoute(layout)]),
      ]
      // Runners start on the block and end in the plenum or collector: they are allowed to touch those.
      const ownSolids = (route: Route) =>
        solids.filter((s) => !(route.name.startsWith('intake runner') && s.name === 'intake plenum'))
      const problems = routes.flatMap((route) => crossings(route, ownSolids(route), layout.crankY))
      expect(problems, problems.join('; ')).toHaveLength(0)
    },
  )
})

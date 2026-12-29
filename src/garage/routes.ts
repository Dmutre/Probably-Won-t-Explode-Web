import { BANK, type BankLayout, bankToEngine, type EngineLayout, type PlugSeat, type Vec3 } from './layout'
import { ENGINE_PARTS, plenumLengthM, radiatorSize, waterPumpCenter } from './solids'

// Paths of every hose, pipe and wire on the engine, in engine space. The models draw tubes along them and
// tests/garage/routes.test.ts checks that each one goes around the solid parts instead of through them.
// Waypoints carry the routing: up and over a valve cover, outside the fan disc, behind the flywheel housing.

export type Route = {
  readonly name: string
  readonly points: readonly Vec3[]
  readonly radiusM: number
}

export const ROUTE_RADII = {
  plugLead: 0.008,
  hose: 0.028,
  bracket: 0.012,
  fuelLine: 0.007,
  injectionLine: 0.008,
  exhaustRunner: 0.032,
  exhaustCollector: 0.042,
  chargePipe: 0.04,
} as const

const PLUG_LEAD_START_M = 0.08
const CLEARANCE_M = 0.06

function add([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): Vec3 {
  return [ax + bx, ay + by, az + bz]
}

/** Point `distanceM` along a plug's axis from its seat. */
export function alongPlug(seat: PlugSeat, distanceM: number): Vec3 {
  return add(seat.position, [-Math.sin(seat.tiltRad) * distanceM, Math.cos(seat.tiltRad) * distanceM, 0])
}

// ---- Ignition ----

export function distributorCap(layout: EngineLayout): Vec3 {
  return add(layout.distributor, [0, 0.1, 0])
}

export function ignitionCoil(layout: EngineLayout): Vec3 {
  return add(layout.distributor, [0.13, 0.02, -0.1])
}

/** The bank a plug belongs to, found by the side of the engine it sits on. */
function bankOf(layout: EngineLayout, seat: PlugSeat): BankLayout | undefined {
  if (!layout.isV) return layout.banks[0]
  return (
    layout.banks.find((bank) => Math.sign(bank.mirror) === Math.sign(seat.position[0])) ?? layout.banks[0]
  )
}

/**
 * Leads from every plug to the distributor cap. Side-mounted V8 plugs first climb over the outer edge
 * of their valve cover; every lead then runs above the covers to the back of the engine and drops to
 * the cap there.
 */
export function plugLeadRoutes(layout: EngineLayout): Route[] {
  const cap = distributorCap(layout)
  const overCoversY = layout.headTopY + 0.12
  return layout.plugs.map((seat, i) => {
    const top = alongPlug(seat, PLUG_LEAD_START_M)
    const bank = bankOf(layout, seat)
    const overEdge =
      layout.isV && bank
        ? bankToEngine(bank, layout.crankY, [bank.widthM * 0.42, BANK.coverTopY + 0.07, seat.position[2]])
        : add(top, [0, 0.08, 0])
    const aboveCap: Vec3 = [cap[0] + (overEdge[0] - cap[0]) * 0.3, overCoversY, layout.backZ + 0.02]
    return {
      name: `plug lead ${i + 1}`,
      points: [
        top,
        add(top, [0, 0.03, 0]),
        overEdge,
        [overEdge[0] * 0.6, overCoversY, seat.position[2]],
        aboveCap,
        add(cap, [0, 0.04, 0]),
      ],
      radiusM: ROUTE_RADII.plugLead,
    }
  })
}

export function coilLeadRoute(layout: EngineLayout): Route {
  const coil = ignitionCoil(layout)
  const cap = distributorCap(layout)
  return {
    name: 'coil lead',
    points: [add(coil, [0, 0.04, 0]), add(coil, [-0.04, 0.1, 0.03]), add(cap, [0, 0.05, 0])],
    radiusM: ROUTE_RADII.plugLead,
  }
}

/** The single cylinder's coil sits beside the head and feeds its plug directly. */
export function directCoil(seat: PlugSeat): Vec3 {
  return add(alongPlug(seat, PLUG_LEAD_START_M), [0.18, 0.02, -0.14])
}

export function directCoilLeadRoute(seat: PlugSeat): Route {
  const top = alongPlug(seat, PLUG_LEAD_START_M)
  const coil = directCoil(seat)
  return {
    name: 'coil lead',
    points: [top, add(top, [0.03, 0.06, -0.03]), add(coil, [-0.04, 0.05, 0]), coil],
    radiusM: ROUTE_RADII.plugLead,
  }
}

// ---- Cooling ----

/** Thermostat housing outlet on top of the timing cover, where the upper hose starts. */
export function thermostatOutlet(layout: EngineLayout): Vec3 {
  return [0, layout.crankY + 0.5, layout.frontZ + 0.07]
}

/** Water pump inlet neck on the timing cover's face, to the side of the belt. */
export function waterPumpInlet(layout: EngineLayout): Vec3 {
  const [, pumpY] = waterPumpCenter(layout)
  return [0.15, pumpY - 0.12, layout.frontZ + 0.075]
}

export type RadiatorFrame = {
  readonly center: Vec3
  readonly width: number
  readonly height: number
  readonly tankX: number
}

export function radiatorFrame(layout: EngineLayout, capacityKw: number): RadiatorFrame {
  const { width, height } = radiatorSize(capacityKw)
  return {
    center: layout.radiatorCenter,
    width,
    height,
    tankX: width / 2 + ENGINE_PARTS.radiatorTankWidthM / 2,
  }
}

/**
 * Upper hose: from the left tank's top neck, around the outside of the fan disc, to the thermostat.
 * Lower hose: from the right tank's bottom neck, under and outside the fan, to the water pump inlet.
 */
export function radiatorHoseRoutes(layout: EngineLayout, frame: RadiatorFrame): Route[] {
  const { center, height, tankX } = frame
  const fanZ = layout.frontZ + ENGINE_PARTS.pulleyZOffsetM + ENGINE_PARTS.fanOffsetM
  const [, pumpY] = waterPumpCenter(layout)
  const outsideFanM = ENGINE_PARTS.fanRadiusM + ROUTE_RADII.hose + CLEARANCE_M
  const inlet: Vec3 = [center[0] - tankX, center[1] + height * 0.35, center[2] - 0.05]
  const outlet: Vec3 = [center[0] + tankX, center[1] - height * 0.35, center[2] - 0.05]
  const thermostat = thermostatOutlet(layout)
  const pumpInlet = waterPumpInlet(layout)
  // Where each hose crosses the fan's plane: diagonally out from the fan hub, far enough to miss the blades.
  const upperCross: Vec3 = [-outsideFanM * 0.72, pumpY + outsideFanM * 0.72, fanZ]
  const lowerCross: Vec3 = [outsideFanM * 0.75, pumpY - outsideFanM * 0.75, fanZ]
  return [
    {
      name: 'upper radiator hose',
      points: [
        inlet,
        add(inlet, [0, 0.02, -0.06]),
        upperCross,
        add(thermostat, [-0.05, 0.03, 0.08]),
        thermostat,
      ],
      radiusM: ROUTE_RADII.hose,
    },
    {
      name: 'lower radiator hose',
      points: [
        outlet,
        add(outlet, [0, -0.02, -0.06]),
        lowerCross,
        add(pumpInlet, [0.06, -0.02, 0.07]),
        pumpInlet,
      ],
      radiusM: ROUTE_RADII.hose,
    },
  ]
}

/** Two stays from the radiator's tank tops to the timing cover, passing outside the fan. */
export function radiatorBracketRoutes(layout: EngineLayout, frame: RadiatorFrame): Route[] {
  const { center, height, tankX } = frame
  const fanZ = layout.frontZ + ENGINE_PARTS.pulleyZOffsetM + ENGINE_PARTS.fanOffsetM
  const [, pumpY] = waterPumpCenter(layout)
  const topY = center[1] + height / 2
  return [-1, 1].map((side) => {
    const reach = ENGINE_PARTS.fanRadiusM + ROUTE_RADII.bracket + CLEARANCE_M
    return {
      name: `radiator bracket ${side < 0 ? 'left' : 'right'}`,
      points: [
        [side * tankX, topY - 0.01, center[2] - 0.04],
        [side * Math.max(tankX * 0.85, reach * 0.8), Math.max(topY, pumpY + reach * 0.75), fanZ],
        [side * layout.crankcase.widthM * 0.2, layout.headTopY - 0.12, layout.frontZ + 0.075],
      ],
      radiusM: ROUTE_RADII.bracket,
    }
  })
}

// ---- Fuel ----

export function mechanicalFuelPump(layout: EngineLayout): Vec3 {
  return [-(layout.crankcase.widthM / 2 + 0.05), layout.crankY + 0.02, 0]
}

/** The carburettor's fuel inlet, on the side facing the engine. */
export function carburettorInlet(layout: EngineLayout): Vec3 {
  return add(layout.intakePlenum, [0.07, 0.1, 0])
}

/**
 * From the cam-driven pump to the carburettor. Inline: straight up between the middle intake runners.
 * V8: the carburettor sits in the valley, so the line climbs the outside of the left bank, crosses over
 * its valve cover, and drops into the valley between two cylinders.
 */
export function fuelLineRoute(layout: EngineLayout): Route {
  const pump = mechanicalFuelPump(layout)
  const carb = carburettorInlet(layout)
  const betweenRunnersZ = 0
  const leftBank = layout.banks.find((bank) => bank.mirror < 0)
  if (layout.isV && leftBank) {
    const at = (local: Vec3) => bankToEngine(leftBank, layout.crankY, local)
    return {
      name: 'fuel line',
      points: [
        add(pump, [-0.04, 0.03, 0]),
        at([leftBank.widthM * 0.75, BANK.deckY, betweenRunnersZ]),
        at([leftBank.widthM * 0.6, BANK.coverTopY + 0.07, betweenRunnersZ]),
        at([-leftBank.widthM * 0.3, BANK.coverTopY + 0.07, betweenRunnersZ]),
        add(carb, [0, 0.06, 0]),
        carb,
      ],
      radiusM: ROUTE_RADII.fuelLine,
    }
  }
  return {
    name: 'fuel line',
    points: [
      add(pump, [-0.04, 0.03, 0]),
      [pump[0] - 0.08, pump[1] + 0.15, betweenRunnersZ],
      [carb[0] + 0.02, layout.crankY + BANK.portY - 0.08, betweenRunnersZ],
      add(carb, [0.03, -0.03, 0]),
      carb,
    ],
    radiusM: ROUTE_RADII.fuelLine,
  }
}

/** High on the intake side at the front, driven off the timing gears. */
export function injectionPump(layout: EngineLayout): Vec3 {
  return [-(layout.crankcase.widthM / 2 + 0.1), layout.crankY + 0.12, layout.frontZ - 0.12]
}

/** Where each diesel injector sits: on the head top beside the valve cover, over its cylinder. */
export function injectorSeats(layout: EngineLayout): Vec3[] {
  return layout.banks.flatMap((bank) =>
    layout.cylinderZs.map((z) =>
      bankToEngine(bank, layout.crankY, [-bank.widthM * 0.46, BANK.headTopY + 0.02, z + 0.06]),
    ),
  )
}

/**
 * Steel injection lines, routed as a tidy bundle the way a diesel has them: up from the pump past the
 * front cylinder, then together along the top of the head beside the valve cover, each one peeling off
 * to its injector.
 */
export function injectionLineRoutes(layout: EngineLayout): Route[] {
  const pump = injectionPump(layout)
  const seats = injectorSeats(layout)
  const frontRiseZ = layout.frontZ - 0.08
  return seats.map((seat, i) => {
    const offset = i * 0.018
    const bundleX = seat[0] - 0.03 - offset
    const bundleY = seat[1] + 0.06 + offset * 0.5
    return {
      name: `injection line ${i + 1}`,
      points: [
        add(pump, [0.02, 0.09, 0.08 - offset]),
        [pump[0] + 0.02, layout.crankY + BANK.headTopY - 0.05, frontRiseZ - offset],
        [bundleX, bundleY, frontRiseZ - offset],
        [bundleX, bundleY, seat[2] + 0.06],
        add(seat, [0, 0.04, 0]),
        seat,
      ],
      radiusM: ROUTE_RADII.injectionLine,
    }
  })
}

// ---- Intake ----

/** Each runner leaves its port square to the head (as from a flange), then curves up into the plenum. */
export function intakeRunnerRoutes(layout: EngineLayout): Route[] {
  const plenum = layout.intakePlenum
  return layout.intakePorts.flat().map((port, i) => {
    const towardPlenum = Math.sign(plenum[0] - port[0]) || -1
    const outOfFlange = add(port, [towardPlenum * 0.07, 0, 0])
    return {
      name: `intake runner ${i + 1}`,
      points: [
        port,
        outOfFlange,
        [(outOfFlange[0] + plenum[0]) / 2, Math.max(port[1], plenum[1]) + 0.06, port[2]],
        [plenum[0], plenum[1] - 0.02, port[2]],
      ],
      radiusM: 0.03,
    }
  })
}

/**
 * Fuel injection: one rail per bank, lying on the runners just out from the head, with a point over each
 * runner where its injector goes in (the injectors hang below these points).
 */
export function fuelRailRoutes(layout: EngineLayout): Route[] {
  const plenum = layout.intakePlenum
  return layout.intakePorts.map((ports, bankIndex) => {
    const over = ports.map((port) => {
      const towardPlenum = Math.sign(plenum[0] - port[0]) || -1
      // In a V8's valley the plenum is close, so the rails sit tighter to the heads.
      return add(port, [towardPlenum * (layout.isV ? 0.05 : 0.1), 0.075, 0])
    })
    const first = over[0] ?? plenum
    const last = over[over.length - 1] ?? plenum
    return {
      name: `fuel rail ${bankIndex + 1}`,
      points: [add(first, [0, 0, -0.07]), ...over, add(last, [0, 0, 0.07])],
      radiusM: 0.018,
    }
  })
}

// ---- Exhaust and turbo ----

export type CollectorLayout = { readonly x: number; readonly y: number; readonly outward: number }

export function collectorOf(layout: EngineLayout, ports: readonly Vec3[]): CollectorLayout {
  const outward = Math.sign(ports[0]?.[0] ?? 1) || 1
  return { outward, x: (ports[0]?.[0] ?? 0) + outward * 0.12, y: (ports[0]?.[1] ?? layout.crankY) - 0.14 }
}

export function exhaustRunnerRoutes(layout: EngineLayout): Route[] {
  return layout.exhaustPorts.flatMap((ports) => {
    const collector = collectorOf(layout, ports)
    return ports.map((port, i) => ({
      name: `exhaust runner ${i + 1}`,
      points: [
        port,
        add(port, [collector.outward * 0.09, -0.02, 0]),
        [collector.x, collector.y, port[2] - 0.04],
      ],
      radiusM: ROUTE_RADII.exhaustRunner,
    }))
  })
}

/**
 * Each bank's collector runs back along the block, then goes out and down around the flywheel housing
 * before meeting the other bank behind the engine.
 */
export function exhaustCollectorRoutes(layout: EngineLayout): Route[] {
  return layout.exhaustPorts.map((ports, bankIndex) => {
    const { x, y } = collectorOf(layout, ports)
    const housingClearY =
      layout.crankY - layout.crankcase.widthM * ENGINE_PARTS.housingFrontRadiusShare - 0.08
    const behindHousingZ = layout.backZ - ENGINE_PARTS.housingOffsetM - ENGINE_PARTS.housingLengthM
    const aroundHousing: readonly Vec3[] = layout.isV
      ? [
          [x, y, layout.backZ + 0.05],
          [x * 1.05, housingClearY + 0.1, layout.backZ - 0.05],
          [x * 0.7, housingClearY, behindHousingZ - 0.05],
        ]
      : [
          [x, y, layout.backZ + 0.05],
          [x, y - 0.02, behindHousingZ + 0.02],
        ]
    return {
      name: `exhaust collector ${bankIndex + 1}`,
      points: [[x, y, (ports[ports.length - 1]?.[2] ?? 0) + 0.04], ...aroundHousing, layout.exhaustMerge],
      radiusM: ROUTE_RADII.exhaustCollector,
    }
  })
}

export function turboScale(boost: 'small' | 'big'): number {
  return boost === 'big' ? 1.35 : 1
}

/** The compressor's outlet, on the cold side of the turbo facing the engine. */
export function compressorOutlet(layout: EngineLayout, boost: 'small' | 'big'): Vec3 {
  return add(layout.exhaustMerge, [0, 0.03, 0.17 * turboScale(boost)])
}

/**
 * Charge pipe from the compressor up behind the engine and into the intake. On an inline engine it
 * crosses behind the head to the plenum's back end; on the V8 it climbs over the back of the valley and
 * drops into the top of the plenum.
 */
export function chargePipeRoute(layout: EngineLayout, boost: 'small' | 'big'): Route {
  const outlet = compressorOutlet(layout, boost)
  const plenum = layout.intakePlenum
  const behindZ = layout.backZ - 0.3
  // Inline: across the back below the head top and above the flywheel housing. V8: over the valley.
  const overY = layout.isV ? layout.headTopY + 0.32 : layout.crankY + BANK.headTopY - 0.08
  const plenumBack = plenum[2] - plenumLengthM(layout) / 2
  const points: readonly Vec3[] = layout.isV
    ? [
        outlet,
        add(outlet, [0, 0.12, -0.05]),
        [0, overY, behindZ],
        [0, overY, plenumBack + 0.05],
        [0, plenum[1] + ENGINE_PARTS.plenumRadiusM, plenumBack + 0.12],
      ]
    : [
        outlet,
        add(outlet, [0, 0.14, -0.08]),
        [outlet[0], overY, behindZ],
        [plenum[0], overY, behindZ],
        [plenum[0], plenum[1], plenumBack - 0.02],
      ]
  return { name: 'charge pipe', points, radiusM: ROUTE_RADII.chargePipe }
}

import type { BlockSpec, EngineSlot } from '../sim/types'

export type Vec3 = readonly [number, number, number]

/**
 * Engine geometry in metres, slightly exaggerated for readability. Everything is derived from the block's
 * cylinder count and layout, so a future block workshop only changes parameters.
 *
 * Bank-local axes: x across the bank (+x is the exhaust side), y along the cylinder axis from the crank,
 * z along the crankshaft (+z is the front, where the radiator sits).
 */
export const BANK = {
  barrelBottomY: 0.08,
  deckY: 0.4,
  headTopY: 0.53,
  coverTopY: 0.63,
  portY: 0.47,
  plugTopY: 0.72,
  pistonRestY: 0.26,
  strokeM: 0.07,
} as const

const CYLINDER_PITCH_M = 0.25
const BANK_END_MARGIN_M = 0.14
const INLINE_BANK_WIDTH_M = 0.42
const V_BANK_WIDTH_M = 0.34
const V_BANK_ANGLE_RAD = 0.72
/** Crank axis height above the stand's top. */
const CRANK_Y_M = 0.5

export type BankLayout = {
  readonly angleRad: number
  /** -1 mirrors the bank so its exhaust side always faces outwards. */
  readonly mirror: 1 | -1
  readonly widthM: number
}

export type PlugSeat = { readonly position: Vec3; readonly tiltRad: number }

export type EngineLayout = {
  readonly banks: readonly BankLayout[]
  readonly cylinderZs: readonly number[]
  readonly bankLengthM: number
  readonly crankY: number
  readonly frontZ: number
  readonly backZ: number
  readonly crankcase: { readonly widthM: number; readonly bottomY: number; readonly topY: number }
  readonly isV: boolean
  /** Per bank, per cylinder. */
  readonly exhaustPorts: readonly (readonly Vec3[])[]
  readonly intakePorts: readonly (readonly Vec3[])[]
  /** Spark or glow plug seats with the plug's tilt about z (0 = straight up). */
  readonly plugs: readonly PlugSeat[]
  /** Where the exhaust of all banks meets behind the engine; the turbo sits here. */
  readonly exhaustMerge: Vec3
  readonly tailpipeEnd: Vec3
  readonly intakePlenum: Vec3
  readonly radiatorCenter: Vec3
  /** Ignition distributor: back of the head on the intake side, or the back of the valley on a V. */
  readonly distributor: Vec3
  /** Top of the timing cover at the front, up to the cam. */
  readonly headTopY: number
  readonly sockets: Readonly<Record<EngineSlot, Vec3>>
}

/** Tilt about z that points a plug outwards and up from the side of a V bank. */
function outwardTilt(bank: BankLayout): number {
  const localX = 0.6 * bank.mirror
  const localY = 0.8
  const dx = localX * Math.cos(bank.angleRad) - localY * Math.sin(bank.angleRad)
  const dy = localX * Math.sin(bank.angleRad) + localY * Math.cos(bank.angleRad)
  // A y-up axis turned by t about z points at (−sin t, cos t).
  return Math.atan2(-dx, dy)
}

/** Bank-local point to engine space. */
export function bankToEngine(bank: BankLayout, crankY: number, [x, y, z]: Vec3): Vec3 {
  const mx = x * bank.mirror
  const cos = Math.cos(bank.angleRad)
  const sin = Math.sin(bank.angleRad)
  return [mx * cos - y * sin, crankY + mx * sin + y * cos, z]
}

export function engineLayout(block: BlockSpec): EngineLayout {
  const isV = block.layout === 'v'
  const perBank = isV ? block.cylinders / 2 : block.cylinders
  const bankLengthM = perBank * CYLINDER_PITCH_M + BANK_END_MARGIN_M
  const firstZ = -((perBank - 1) * CYLINDER_PITCH_M) / 2
  const cylinderZs = Array.from({ length: perBank }, (_, i) => firstZ + i * CYLINDER_PITCH_M)
  const widthM = isV ? V_BANK_WIDTH_M : INLINE_BANK_WIDTH_M
  // The left bank leans left (+angle) and is mirrored so its exhaust faces left, away from the valley.
  const banks: BankLayout[] = isV
    ? [
        { angleRad: V_BANK_ANGLE_RAD, mirror: -1, widthM },
        { angleRad: -V_BANK_ANGLE_RAD, mirror: 1, widthM },
      ]
    : [{ angleRad: 0, mirror: 1, widthM }]

  const crankY = CRANK_Y_M
  const frontZ = bankLengthM / 2
  const backZ = -bankLengthM / 2
  const at = (bank: BankLayout, local: Vec3) => bankToEngine(bank, crankY, local)

  const exhaustPorts = banks.map((bank) => cylinderZs.map((z) => at(bank, [widthM / 2, BANK.portY, z])))
  const intakePorts = banks.map((bank) => cylinderZs.map((z) => at(bank, [-widthM / 2, BANK.portY, z])))
  // Inline overhead-cam heads take the plugs straight down the middle. A classic pushrod V8 has them in
  // the outer side of each head, above and between the exhaust ports, leaning outwards.
  const plugs: PlugSeat[] = isV
    ? banks.flatMap((bank) =>
        cylinderZs.map((z) => ({
          position: at(bank, [widthM / 2 + 0.03, BANK.headTopY - 0.02, z + CYLINDER_PITCH_M * 0.25]),
          tiltRad: outwardTilt(bank),
        })),
      )
    : cylinderZs.map((z) => ({
        position: at(banks[0] ?? { angleRad: 0, mirror: 1, widthM }, [0, BANK.plugTopY, z]),
        tiltRad: 0,
      }))

  const headTopY = Math.max(...banks.map((bank) => at(bank, [0, BANK.coverTopY, 0])[1]))
  const intakePlenum: Vec3 = isV
    ? [0, headTopY + 0.08, 0]
    : [-(widthM / 2 + 0.2), crankY + BANK.headTopY + 0.04, 0]
  // Far enough behind the flywheel housing that a turbo's compressor clears it.
  const exhaustMerge: Vec3 = isV
    ? [0, crankY - 0.05, backZ - 0.45]
    : [widthM / 2 + 0.2, crankY + 0.2, backZ - 0.2]
  const tailpipeEnd: Vec3 = [exhaustMerge[0], 0.22, backZ - 1.05]
  const radiatorCenter: Vec3 = [0, crankY + 0.2, frontZ + 0.5]
  const crankcaseWidth = isV ? 0.62 : widthM * 1.08

  return {
    banks,
    cylinderZs,
    bankLengthM,
    crankY,
    frontZ,
    backZ,
    crankcase: { widthM: crankcaseWidth, bottomY: 0.12, topY: crankY + BANK.barrelBottomY + 0.02 },
    isV,
    exhaustPorts,
    intakePorts,
    plugs,
    exhaustMerge,
    tailpipeEnd,
    intakePlenum,
    radiatorCenter,
    // Bolted to the back of the head (inline, driven off the cam) or the back of the valley (V8).
    distributor: isV
      ? [0, headTopY + 0.02, backZ + 0.02]
      : [-(widthM / 2) + 0.07, crankY + BANK.headTopY - 0.02, backZ - 0.05],
    headTopY,
    sockets: {
      pistons: [0, crankY + (isV ? 0.2 : BANK.pistonRestY), 0],
      cam: [0, headTopY - 0.03, 0],
      plugs: plugs[plugs.length - 1]?.position ?? [0, headTopY, 0],
      fuelSystem: intakePlenum,
      boost: exhaustMerge,
      exhaust: [tailpipeEnd[0], 0.32, backZ - 0.75],
      cooling: radiatorCenter,
    },
  }
}

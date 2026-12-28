import type { BlockSpec, EngineSlot } from '../sim/types'

export type Vec3 = readonly [number, number, number]

/** Sizes of one cylinder section and the block around it, in metres (exaggerated, low-poly). */
const SECTION_LENGTH_M = 0.34
const BLOCK_WIDTH_M = 0.5
const BLOCK_HEIGHT_M = 0.62
const V_BANK_ANGLE_RAD = 0.45

export type BlockLayout = {
  /** Cylinders per bank and the banks' tilt (one bank for inline engines). */
  readonly sectionsPerBank: number
  readonly bankAngles: readonly number[]
  readonly lengthM: number
  readonly widthM: number
  readonly heightM: number
  readonly sockets: Readonly<Record<EngineSlot, Vec3>>
}

export const SECTION_SIZE = { lengthM: SECTION_LENGTH_M, widthM: BLOCK_WIDTH_M, heightM: BLOCK_HEIGHT_M }

/** Where each part sits on a block. The block is built from identical one-cylinder sections. */
export function blockLayout(block: BlockSpec): BlockLayout {
  const isV = block.layout === 'v'
  const sectionsPerBank = isV ? block.cylinders / 2 : block.cylinders
  const lengthM = sectionsPerBank * SECTION_LENGTH_M + 0.2
  const widthM = isV ? BLOCK_WIDTH_M * 1.7 : BLOCK_WIDTH_M
  const heightM = BLOCK_HEIGHT_M
  const top = heightM + 0.12
  const halfWidth = widthM / 2
  const halfLength = lengthM / 2

  return {
    sectionsPerBank,
    bankAngles: isV ? [-V_BANK_ANGLE_RAD, V_BANK_ANGLE_RAD] : [0],
    lengthM,
    widthM,
    heightM,
    sockets: {
      pistons: [0, top + 0.02, 0],
      cam: [0, top + 0.2, -0.02],
      plugs: [0, top + 0.34, 0.06],
      fuelSystem: [-halfWidth - 0.24, heightM * 0.75, 0],
      boost: [halfWidth + 0.32, heightM * 0.85, halfLength * 0.5],
      exhaust: [halfWidth + 0.26, heightM * 0.35, -halfLength * 0.3],
      cooling: [0, heightM * 0.55, halfLength + 0.35],
    },
  }
}

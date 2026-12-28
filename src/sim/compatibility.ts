import type { BlockSpec, Fuel } from './types'

/** A part fits a block when it lists no fuels or lists the block's fuel. */
export function fitsBlock(part: { readonly fuels?: readonly Fuel[] }, block: BlockSpec): boolean {
  return part.fuels === undefined || part.fuels.includes(block.fuel)
}

import { fitsBlock } from './compatibility'
import type {
  BlockId,
  BoostId,
  CamId,
  CoolingId,
  EngineBuild,
  EngineSlot,
  ExhaustId,
  Fuel,
  FuelSystemId,
  GameData,
  PistonsId,
  PlugsId,
} from './types'

export type SlotPartId = {
  readonly pistons: PistonsId
  readonly cam: CamId
  readonly boost: BoostId
  readonly cooling: CoolingId
  readonly plugs: PlugsId
  readonly fuelSystem: FuelSystemId
  readonly exhaust: ExhaustId
}

/** A build on the stand: a block plus whatever is installed. An empty slot is null. */
export type StandBuild = { readonly block: BlockId } & {
  readonly [S in EngineSlot]: SlotPartId[S] | null
}

export const ENGINE_SLOTS: readonly EngineSlot[] = [
  'pistons',
  'cam',
  'plugs',
  'fuelSystem',
  'boost',
  'exhaust',
  'cooling',
]

/** Parts that fit this slot of this block, in catalog order. */
export function partOptions<S extends EngineSlot>(slot: S, block: BlockId, data: GameData): SlotPartId[S][] {
  const catalog: Readonly<Record<string, { readonly fuels?: readonly Fuel[] }>> = data.parts[slot]
  const blockSpec = data.blocks[block]
  const ids = Object.keys(catalog) as SlotPartId[S][]
  return ids.filter((id) => {
    const part = catalog[id]
    return part !== undefined && fitsBlock(part, blockSpec)
  })
}

/** The build, or null while any slot is empty. */
export function completeBuild(build: StandBuild): EngineBuild | null {
  const { block, pistons, cam, boost, cooling, plugs, fuelSystem, exhaust } = build
  if (!(pistons && cam && boost && cooling && plugs && fuelSystem && exhaust)) return null
  return { block, pistons, cam, boost, cooling, plugs, fuelSystem, exhaust }
}

export function withPart<S extends EngineSlot>(
  build: StandBuild,
  slot: S,
  part: SlotPartId[S] | null,
): StandBuild {
  return { ...build, [slot]: part }
}

export type PartFilter = (slot: EngineSlot, part: string) => boolean

/**
 * Moves the parts onto another block; a part that doesn't fit is swapped for the first available one that
 * does, or the slot stays empty.
 */
export function moveToBlock(
  build: StandBuild,
  block: BlockId,
  data: GameData,
  isAvailable: PartFilter = () => true,
): StandBuild {
  let next: StandBuild = { ...build, block }
  for (const slot of ENGINE_SLOTS) {
    const options = partOptions(slot, block, data)
    const current = build[slot]
    const keeps = current !== null && (options as readonly string[]).includes(current)
    next = withPart(next, slot, keeps ? current : (options.find((part) => isAvailable(slot, part)) ?? null))
  }
  return next
}

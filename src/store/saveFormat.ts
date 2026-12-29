import { gameData, jobs } from '../data'
import type { JobId } from '../quests/job'
import {
  type Inventory,
  isShopItem,
  STARTER_BUILD,
  STARTER_CAR_PARTS,
  STARTER_INVENTORY,
  STARTER_ITEMS,
} from '../quests/shop'
import {
  CAR_PARTS,
  CAR_SLOTS,
  type CarParts,
  ENGINE_SLOTS,
  partOptions,
  type SlotPartId,
  type StandBuild,
  withPart,
} from '../sim'
import type { BlockId, EngineSlot } from '../sim/types'

// What a save holds: parts, money and finished jobs, never computed stats, so balance changes can't break it.

export const SAVE_VERSION = 1

export type SaveGame = {
  readonly version: typeof SAVE_VERSION
  readonly inventory: Inventory
  readonly finishedJobs: readonly JobId[]
  readonly build: StandBuild
  readonly carParts: CarParts
}

export const NEW_GAME: SaveGame = {
  version: SAVE_VERSION,
  inventory: STARTER_INVENTORY,
  finishedJobs: [],
  build: STARTER_BUILD,
  carParts: STARTER_CAR_PARTS,
}

type Fields = Readonly<Record<string, unknown>>
const fieldsOf = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : {}
const stringsOf = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []

function readPart<S extends EngineSlot>(slot: S, block: BlockId, value: unknown): SlotPartId[S] | null {
  return partOptions(slot, block, gameData).find((part) => part === value) ?? null
}

function readBuild(value: unknown): StandBuild {
  const fields = fieldsOf(value)
  const block = (Object.keys(gameData.blocks) as BlockId[]).find((id) => id === fields.block)
  if (!block) return STARTER_BUILD
  let build: StandBuild = { ...STARTER_BUILD, block }
  for (const slot of ENGINE_SLOTS) build = withPart(build, slot, readPart(slot, block, fields[slot]))
  return build
}

function readCarParts(value: unknown): CarParts {
  const fields = fieldsOf(value)
  const parts: Record<string, string> = { ...STARTER_CAR_PARTS }
  for (const slot of CAR_SLOTS) {
    const known: readonly string[] = CAR_PARTS[slot]
    const saved = known.find((part) => part === fields[slot])
    if (saved) parts[slot] = saved
  }
  return parts as CarParts
}

/** Reads whatever the browser kept. Unknown parts are dropped, so a renamed part can't break an old save. */
export function parseSave(value: unknown): SaveGame | null {
  const fields = fieldsOf(value)
  if (fields.version !== SAVE_VERSION) return null
  const { washers, owned, broken } = fieldsOf(fields.inventory)
  const ownedItems = [...new Set([...STARTER_ITEMS, ...stringsOf(owned).filter(isShopItem)])]
  const finished = stringsOf(fields.finishedJobs)
  return {
    version: SAVE_VERSION,
    inventory: {
      washers:
        typeof washers === 'number' && Number.isFinite(washers)
          ? Math.max(0, washers)
          : STARTER_INVENTORY.washers,
      owned: ownedItems,
      broken: stringsOf(broken).filter((item) => ownedItems.some((ownedItem) => ownedItem === item)),
    },
    finishedJobs: jobs.map((job) => job.id).filter((id) => finished.includes(id)),
    build: readBuild(fields.build),
    carParts: readCarParts(fields.carParts),
  }
}

import { economy, gameData } from '../data'
import { CAR_PARTS, CAR_SLOTS, type CarParts, type CarSlot, ENGINE_SLOTS, type StandBuild } from '../sim'
import type { BlockId, EngineSlot } from '../sim/types'

// What can be bought, as one flat list of ids: 'block:v8', 'engine.cooling:M', 'car.brakes:disc'.

export type ShopItem = `block:${string}` | `engine.${EngineSlot}:${string}` | `car.${CarSlot}:${string}`

export const blockItem = (block: BlockId): ShopItem => `block:${block}`
export const engineItem = (slot: EngineSlot, part: string): ShopItem => `engine.${slot}:${part}`
export const carItem = (slot: CarSlot, part: string): ShopItem => `car.${slot}:${part}`

function buildPrices(): ReadonlyMap<string, number> {
  const prices = new Map<string, number>()
  for (const [block, price] of Object.entries(economy.blocks)) prices.set(`block:${block}`, price)
  for (const slot of ENGINE_SLOTS) {
    for (const [part, spec] of Object.entries(gameData.parts[slot]))
      prices.set(engineItem(slot, part), spec.price)
  }
  for (const slot of CAR_SLOTS) {
    const slotPrices: Readonly<Record<string, number>> = economy.carParts[slot]
    for (const part of CAR_PARTS[slot]) prices.set(carItem(slot, part), slotPrices[part] ?? 0)
  }
  return prices
}
const PRICES = buildPrices()

export const isShopItem = (id: string): id is ShopItem => PRICES.has(id)

export function priceOf(item: ShopItem): number {
  const price = PRICES.get(item)
  if (price === undefined) throw new Error(`Unknown shop item: ${item}`)
  return price
}

/** The Rattler as Grandpa left it: old pistons, small radiator. */
export const STARTER_BUILD: StandBuild = {
  block: 'single',
  pistons: 'old',
  cam: 'uni',
  plugs: 'sparkNew',
  fuelSystem: 'carburettor',
  boost: 'none',
  exhaust: 'muffler',
  cooling: 'S',
}

export const STARTER_CAR_PARTS: CarParts = {
  gearbox: 'road',
  drive: 'twoWheel',
  suspension: 'offRoad',
  wheels: 'std',
  tyres: 'allTerrain',
  brakes: 'drum',
}

function starterItems(): readonly ShopItem[] {
  const engine = ENGINE_SLOTS.flatMap((slot) => {
    const part = STARTER_BUILD[slot]
    return part === null ? [] : [engineItem(slot, part)]
  })
  return [
    blockItem(STARTER_BUILD.block),
    ...engine,
    ...CAR_SLOTS.map((slot) => carItem(slot, STARTER_CAR_PARTS[slot])),
  ]
}
/** Kept for ever and mended for free, so there is always a car that can earn money. */
export const STARTER_ITEMS = starterItems()

export type Inventory = {
  readonly washers: number
  readonly owned: readonly string[]
  readonly broken: readonly string[]
}

export const STARTER_INVENTORY: Inventory = {
  washers: economy.startingWashers,
  owned: STARTER_ITEMS,
  broken: [],
}

export function isReady(inventory: Inventory, item: ShopItem): boolean {
  return inventory.owned.includes(item) && !inventory.broken.includes(item)
}

/** What fitting this part costs now: nothing if it is on the shelf, a share of its price if it is broken. */
export function costOf(inventory: Inventory, item: ShopItem): number {
  if (isReady(inventory, item) || STARTER_ITEMS.includes(item)) return 0
  const share = inventory.broken.includes(item) ? economy.repairShare : 1
  return Math.round(priceOf(item) * share)
}

/** The inventory after buying or mending the part, or null when there are too few washers. */
export function obtain(inventory: Inventory, item: ShopItem): Inventory | null {
  const cost = costOf(inventory, item)
  if (cost > inventory.washers) return null
  return {
    washers: inventory.washers - cost,
    owned: inventory.owned.includes(item) ? inventory.owned : [...inventory.owned, item],
    broken: inventory.broken.filter((id) => id !== item),
  }
}

export function withBroken(inventory: Inventory, item: ShopItem): Inventory {
  if (!inventory.owned.includes(item) || inventory.broken.includes(item)) return inventory
  return { ...inventory, broken: [...inventory.broken, item] }
}

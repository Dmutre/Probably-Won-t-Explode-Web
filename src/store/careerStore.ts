import { create } from 'zustand'
import type { JobId } from '../quests/job'
import {
  blockItem,
  carItem,
  engineItem,
  type Inventory,
  isReady,
  obtain,
  type ShopItem,
  STARTER_INVENTORY,
  withBroken,
} from '../quests/shop'
import { type CarParts, type CarSlot, carParts, type SlotPartId, type StandBuild } from '../sim'
import type { BlockId, EngineSlot } from '../sim/types'
import { useGameStore } from './gameStore'
import type { SaveGame } from './saveFormat'
import { useStandStore } from './standStore'

// The old man's washers, shelf of parts and finished jobs. Everything the player fits goes through here.

type Shelved = { readonly build: StandBuild; readonly carParts: CarParts }

type CareerStore = {
  readonly inventory: Inventory
  readonly finishedJobs: readonly JobId[]
  /** The real car while the free garage is open: there every part is free, but no job pays. */
  readonly shelved: Shelved | null

  /** Each buys or mends the part first if needed, and does nothing when there are too few washers. */
  readonly fitEnginePart: <S extends EngineSlot>(slot: S, part: SlotPartId[S]) => void
  readonly fitBlock: (block: BlockId) => void
  readonly fitCarPart: <S extends CarSlot>(slot: S, part: CarParts[S]) => void
  readonly breakPart: (item: ShopItem) => void
  readonly finishJob: (job: JobId, washers: number) => void
  readonly toggleFreeGarage: () => void
  readonly restore: (save: SaveGame) => void
}

function putBack({ build, carParts: parts }: Shelved): void {
  useStandStore.getState().loadBuild(build)
  useGameStore.getState().loadCarParts(parts)
}

export const useCareerStore = create<CareerStore>((set, get) => {
  const pay = (item: ShopItem): boolean => {
    const { shelved, inventory } = get()
    if (shelved) return true
    const next = obtain(inventory, item)
    if (next) set({ inventory: next })
    return next !== null
  }
  return {
    inventory: STARTER_INVENTORY,
    finishedJobs: [],
    shelved: null,

    fitEnginePart: (slot, part) => {
      if (useStandStore.getState().stand.failure) return
      if (pay(engineItem(slot, part))) useStandStore.getState().installPart(slot, part)
    },
    fitBlock: (block) => {
      if (useStandStore.getState().stand.failure || !pay(blockItem(block))) return
      const { shelved, inventory } = get()
      useStandStore
        .getState()
        .selectBlock(block, (slot, part) => shelved !== null || isReady(inventory, engineItem(slot, part)))
    },
    fitCarPart: (slot, part) => {
      if (pay(carItem(slot, part))) useGameStore.getState().installCarPart(slot, part)
    },
    breakPart: (item) => {
      if (!get().shelved) set({ inventory: withBroken(get().inventory, item) })
    },
    finishJob: (job, washers) => {
      const { inventory, finishedJobs } = get()
      set({
        inventory: { ...inventory, washers: inventory.washers + washers },
        finishedJobs: finishedJobs.includes(job) ? finishedJobs : [...finishedJobs, job],
      })
    },
    toggleFreeGarage: () => {
      const { shelved } = get()
      if (shelved) {
        putBack(shelved)
        set({ shelved: null })
        return
      }
      const { build } = useStandStore.getState()
      set({ shelved: { build, carParts: carParts(useGameStore.getState().vehicle) } })
    },
    restore: (save) => {
      putBack(save)
      set({ inventory: save.inventory, finishedJobs: save.finishedJobs, shelved: null })
    },
  }
})

if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { careerStore: useCareerStore })
}

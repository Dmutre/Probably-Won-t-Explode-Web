import { create } from 'zustand'
import { gameData } from '../data'
import { STARTER_BUILD } from '../quests/shop'
import {
  completeBuild,
  type EngineFailure,
  type EngineSlot,
  type EngineStats,
  engineStats,
  moveToBlock,
  type PartFilter,
  type SlotPartId,
  type StandBuild,
  type StandInput,
  type StandState,
  startEngine,
  stepStand,
  stopEngine,
  stoppedStand,
  withPart,
} from '../sim'
import type { BlockId } from '../sim/types'

const { standModel, environment } = gameData

type StandStore = {
  readonly build: StandBuild
  /** Null while a slot is empty: the engine can't start then. */
  readonly stats: EngineStats | null
  /** Stats of the build before the last change, drawn dashed on the graph. */
  readonly previousStats: EngineStats | null
  readonly stand: StandState
  readonly input: StandInput
  readonly selectedSlot: EngineSlot | null
  /** Counts failures so effects can restart for each new one. */
  readonly failureCount: number
  /** View modes: a see-through block shows pistons, crank and cam; exploded pulls the modules apart. */
  readonly isXray: boolean
  readonly isExploded: boolean

  readonly selectSlot: (slot: EngineSlot | null) => void
  readonly toggleXray: () => void
  readonly toggleExploded: () => void
  readonly installPart: <S extends EngineSlot>(slot: S, part: SlotPartId[S]) => void
  readonly selectBlock: (block: BlockId, isAvailable?: PartFilter) => void
  /** Another engine altogether: from a save, or back from the free garage. */
  readonly loadBuild: (build: StandBuild) => void
  readonly start: () => void
  readonly stop: () => void
  readonly setThrottle: (throttle: number) => void
  readonly setDynoLoad: (dynoLoad: number) => void
  readonly tick: (dtS: number) => void
  /** The engine gave out on the road: the stand holds the wreck until the part is taken out. */
  readonly failOnRoad: (failure: EngineFailure) => void
  /** After a failure: the broken part is removed and the stand is reset. Testing is free. */
  readonly clearFailure: () => void
}

function statsOf(build: StandBuild): EngineStats | null {
  const complete = completeBuild(build)
  return complete ? engineStats(complete, gameData, environment) : null
}

export const useStandStore = create<StandStore>((set, get) => {
  const changeBuild = (build: StandBuild) => {
    const { stats, stand } = get()
    set({
      build,
      stats: statsOf(build),
      previousStats: stats ?? get().previousStats,
      stand: stopEngine(stand),
    })
  }

  return {
    build: STARTER_BUILD,
    stats: statsOf(STARTER_BUILD),
    previousStats: null,
    stand: stoppedStand(environment),
    input: { throttle: 0, dynoLoad: 1 },
    selectedSlot: null,
    failureCount: 0,
    isXray: false,
    isExploded: false,

    selectSlot: (slot) => set({ selectedSlot: slot }),
    toggleXray: () => set({ isXray: !get().isXray }),
    toggleExploded: () => set({ isExploded: !get().isExploded }),
    installPart: (slot, part) => {
      const { build, stand } = get()
      if (stand.failure || build[slot] === part) return
      changeBuild(withPart(build, slot, part))
    },
    selectBlock: (block, isAvailable) => {
      const { build, stand } = get()
      if (stand.failure || build.block === block) return
      changeBuild(moveToBlock(build, block, gameData, isAvailable))
    },
    loadBuild: (build) =>
      set({ build, stats: statsOf(build), previousStats: null, stand: stoppedStand(environment) }),
    start: () => {
      const { stats, stand } = get()
      if (stats) set({ stand: startEngine(stand, standModel, stats) })
    },
    stop: () => set({ stand: stopEngine(get().stand), input: { ...get().input, throttle: 0 } }),
    setThrottle: (throttle) => set({ input: { ...get().input, throttle } }),
    setDynoLoad: (dynoLoad) => set({ input: { ...get().input, dynoLoad } }),
    tick: (dtS) => {
      const { stats, stand, input, failureCount } = get()
      const isSettled = !stand.isRunning && stand.rpm === 0 && stand.coolantTempC <= environment.airTempC
      if (!stats || isSettled) return
      const next = stepStand(stand, input, dtS, stats, standModel, environment)
      const hasFailed = next.failure !== null && stand.failure === null
      set({
        stand: next,
        failureCount: hasFailed ? failureCount + 1 : failureCount,
        input: hasFailed ? { ...input, throttle: 0 } : input,
      })
    },
    failOnRoad: (failure) =>
      set({ stand: { ...stoppedStand(environment), failure }, failureCount: get().failureCount + 1 }),
    clearFailure: () => {
      const { build, stand } = get()
      if (!stand.failure) return
      const broken = withPart(build, stand.failure.brokenSlot, null)
      set({
        build: broken,
        stats: statsOf(broken),
        stand: stoppedStand(environment),
        selectedSlot: stand.failure.brokenSlot,
      })
    },
  }
})

// Dev builds expose the store so scripts and agents can drive the stand without clicking 3D sockets.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { standStore: useStandStore })
}

import { create } from 'zustand'
import { STARTER_CAR_PARTS } from '../quests/shop'
import {
  type CarParts,
  type CarSlot,
  type Escalation,
  type FailureCause,
  type StallCause,
  type SurfaceId,
  type Transmission,
  type VehicleSetup,
  withCarPart,
} from '../sim'

export type GameMode = 'garage' | 'drive'

/** What the garage shows: the engine on its stand, the car it goes into, or the jobs waiting for it. */
export type GarageView = 'engine' | 'car' | 'jobs'

function buggyWith({ brakes, suspension, ...chassis }: CarParts): VehicleSetup {
  return { chassis: { body: 'buggy', ...chassis }, brakes, suspension, cargoKg: 0 }
}

type GameStore = {
  readonly mode: GameMode
  readonly vehicle: VehicleSetup
  /** Manual by default: the player shifts, revs and feels the engine. */
  readonly transmission: Transmission
  readonly garageView: GarageView
  readonly selectedCarSlot: CarSlot | null
  /** The ground the garage's numbers are for. */
  readonly garageGround: SurfaceId
  readonly setGarageView: (view: GarageView) => void
  readonly selectCarSlot: (slot: CarSlot | null) => void
  readonly setGarageGround: (ground: SurfaceId) => void
  readonly installCarPart: <S extends CarSlot>(slot: S, part: CarParts[S]) => void
  readonly loadCarParts: (parts: CarParts) => void
  readonly setMode: (mode: GameMode) => void
  readonly toggleTransmission: () => void
}

export const useGameStore = create<GameStore>((set) => ({
  mode: 'garage',
  vehicle: buggyWith(STARTER_CAR_PARTS),
  transmission: 'manual',
  garageView: 'engine',
  selectedCarSlot: null,
  garageGround: 'asphalt',
  setGarageView: (garageView) => set({ garageView, selectedCarSlot: null }),
  selectCarSlot: (selectedCarSlot) => set({ selectedCarSlot }),
  setGarageGround: (garageGround) => set({ garageGround }),
  installCarPart: (slot, part) => set((s) => ({ vehicle: withCarPart(s.vehicle, slot, part) })),
  loadCarParts: (parts) => set({ vehicle: buggyWith(parts) }),
  setMode: (mode) => set({ mode }),
  toggleTransmission: () =>
    set((s) => ({ transmission: s.transmission === 'manual' ? 'automatic' : 'manual' })),
}))

export type DriveNotice = 'gearGrind' | 'starterBlocked'

/** What the dashboard shows while driving; written by the vehicle every frame. */
export type DriveReadout = {
  readonly speedKmh: number
  readonly gear: number
  readonly rpm: number
  readonly brakeTempC: number
  readonly surface: string
  readonly gradePercent: number
  readonly bestSpeedKmh: number
  /** Last 0–60 km/h time from a standstill, seconds. */
  readonly zeroTo60S: number | null
  readonly isOnGaragePad: boolean
  readonly redlineRpm: number
  readonly isAtLimiter: boolean
  readonly isEngineRunning: boolean
  readonly isCranking: boolean
  readonly stallCause: StallCause | null
  /** 0 (up) to 1 (to the floor). */
  readonly clutchPedal: number
  readonly notice: DriveNotice | null
  readonly coolantTempC: number
  /** What strains the engine right now, worst first. */
  readonly strain: { readonly cause: FailureCause; readonly level: Escalation } | null
}

export const useDriveStore = create<
  DriveReadout & { readonly resetCount: number; readonly requestReset: () => void }
>((set, get) => ({
  speedKmh: 0,
  gear: 1,
  rpm: 0,
  brakeTempC: 20,
  surface: 'asphalt',
  gradePercent: 0,
  bestSpeedKmh: 0,
  zeroTo60S: null,
  isOnGaragePad: false,
  redlineRpm: 6000,
  isAtLimiter: false,
  isEngineRunning: true,
  isCranking: false,
  stallCause: null,
  clutchPedal: 0,
  notice: null,
  coolantTempC: 20,
  strain: null,
  resetCount: 0,
  requestReset: () => set({ resetCount: get().resetCount + 1 }),
}))

// Dev builds expose the stores so scripts and agents can drive without a keyboard.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { gameStore: useGameStore, driveStore: useDriveStore })
}

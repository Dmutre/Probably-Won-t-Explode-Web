import { create } from 'zustand'
import type { Transmission } from '../sim'
import type { BrakesId, Chassis, SuspensionId } from '../sim/vehicle'

export type GameMode = 'garage' | 'drive'

/** The vehicle the stand's engine goes into. Chosen in the vehicle garage (task 2.2); a buggy for now. */
export type VehicleSetup = {
  readonly chassis: Chassis
  readonly brakes: BrakesId
  readonly suspension: SuspensionId
  readonly cargoKg: number
}

const STARTER_BUGGY: VehicleSetup = {
  chassis: { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
  brakes: 'disc',
  suspension: 'offRoad',
  cargoKg: 0,
}

type GameStore = {
  readonly mode: GameMode
  readonly vehicle: VehicleSetup
  /** Manual by default: the player shifts, revs and feels the engine. */
  readonly transmission: Transmission
  readonly setMode: (mode: GameMode) => void
  readonly toggleTransmission: () => void
}

export const useGameStore = create<GameStore>((set) => ({
  mode: 'garage',
  vehicle: STARTER_BUGGY,
  transmission: 'manual',
  setMode: (mode) => set({ mode }),
  toggleTransmission: () =>
    set((s) => ({ transmission: s.transmission === 'manual' ? 'automatic' : 'manual' })),
}))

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
  resetCount: 0,
  requestReset: () => set({ resetCount: get().resetCount + 1 }),
}))

// Dev builds expose the stores so scripts and agents can drive without a keyboard.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { gameStore: useGameStore, driveStore: useDriveStore })
}

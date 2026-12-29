import { gameData, vehicleData } from '../../src/data'
import {
  type Car,
  type DriveEvent,
  type DriveInput,
  type DrivetrainState,
  driveEnvironment,
  engineStats,
  type SurfaceId,
  startDrivetrain,
  stepDrivetrain,
  vehicleMassKg,
} from '../../src/sim'
import { G_M_PER_S2, msToKmh } from '../../src/sim/constants'
import { stepClutch } from '../../src/world/useDriveKeys'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

// A driver with a clutch pedal, on an endless straight: holds keys for a while, like a player does.

const STEP_S = 1 / 60

export const ENGINES = {
  rattler: { block: 'single', pistons: 'old', cooling: 'S' },
  inline4: { block: 'inline4' },
  diesel: { block: 'diesel4' },
  v8: { block: 'v8', cooling: 'L' },
} as const satisfies Record<string, ReferenceEngineBuild>

type Held = Partial<Omit<DriveInput, 'clutch' | 'shift'>> & { readonly isClutchDown?: boolean }

export function createManualDrive(
  build: ReferenceEngineBuild,
  slopePercent = 0,
  surface: SurfaceId = 'asphalt',
) {
  const { airTempC } = gameData.environment
  const engine = engineStats(referenceBuild(build), gameData, gameData.environment)
  const car: Car = {
    engine,
    chassis: { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
    brakes: 'disc',
    cargoKg: 0,
  }
  const massKg = vehicleMassKg(engine, car.chassis, 0, vehicleData)
  const slopeMs2 = G_M_PER_S2 * Math.sin(Math.atan(slopePercent / 100))
  const events: DriveEvent[] = []
  let state: DrivetrainState = startDrivetrain(airTempC, gameData.standModel.idleRpm)
  let speedMs = 0
  let clutch = 0
  let maxRpm = 0
  let maxTractionUse = 0

  const step = (held: Held, shift: -1 | 0 | 1) => {
    clutch = stepClutch(clutch, held.isClutchDown ? 1 : 0, STEP_S)
    const { throttle = 0, brake = 0, isStarting = false } = held
    const { state: next, output } = stepDrivetrain(
      state,
      { throttle, brake, isStarting, clutch, shift },
      speedMs,
      STEP_S,
      car,
      { cargoKg: 0, ...vehicleData.surfaces[surface] },
      driveEnvironment(engine, gameData, 'manual'),
      vehicleData,
      vehicleData.driving,
    )
    state = next
    if (output.event) events.push(output.event)
    maxRpm = Math.max(maxRpm, state.engineRpm)
    maxTractionUse = Math.max(maxTractionUse, output.tractionUse)
    const pushed = speedMs + (output.driveForceN / massKg - slopeMs2) * STEP_S
    // Brakes and rolling resistance only ever stop the car, they never push it.
    const heldBackMs = ((output.brakeForceN + output.resistanceN) / massKg) * STEP_S
    speedMs = Math.sign(pushed) * Math.max(0, Math.abs(pushed) - heldBackMs)
  }

  const hold = (held: Held, seconds: number) => {
    for (let t = 0; t < seconds; t += STEP_S) step(held, 0)
  }
  return {
    events,
    engine,
    hold,
    /** Clutch down, one gear up or down, clutch let up again with this much throttle. */
    shift(direction: 1 | -1, throttle: number, settleS = 0.6) {
      hold({ isClutchDown: true, throttle: 0 }, 0.12)
      step({ isClutchDown: true }, direction)
      hold({ throttle }, settleS)
    },
    /** Moves the lever without touching the clutch. */
    lever(direction: 1 | -1) {
      step({}, direction)
    },
    look: () => ({ ...state, speedKmh: msToKmh(speedMs), maxRpm, maxTractionUse }),
    resetPeaks() {
      maxRpm = 0
      maxTractionUse = 0
    },
  }
}

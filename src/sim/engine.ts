import { TORQUE_NM_PER_BAR_LITRE, TORQUE_RPM_PER_KW } from './constants'
import type { EngineBuild, EngineStats, Environment, GameData, TorqueCurve } from './types'

/** Torque at an rpm: a two-sided parabola around the peak, zero past the redline (see SIMPLIFICATIONS). */
export function torqueAt(curve: TorqueCurve, rpm: number): number {
  if (rpm > curve.redlineRpm) return 0
  const falloff = rpm < curve.peakRpm ? curve.falloffBelowPeak : curve.falloffAbovePeak
  const offPeakShare = (rpm - curve.peakRpm) / curve.peakRpm
  return Math.max(0, curve.peakTorqueNm * (1 - falloff * offPeakShare ** 2))
}

export function powerKwAt(curve: TorqueCurve, rpm: number): number {
  return (torqueAt(curve, rpm) * rpm) / TORQUE_RPM_PER_KW
}

/** Stats of an engine build. `environment` has no effect in the demo; it is here for climate later. */
export function engineStats(build: EngineBuild, data: GameData, _environment: Environment): EngineStats {
  const { blocks, parts, engineModel: model } = data
  const block = blocks[build.block]
  const pistons = parts.pistons[build.pistons]
  const cam = parts.cam[build.cam]
  const boost = parts.boost[build.boost]

  const pressureLimitBar =
    pistons.pressureLimitBar * (block.fuel === 'diesel' ? model.dieselPistonLimitMultiplier : 1)
  const redlineRpm = block.maxRpm * pistons.rpmMultiplier

  const bmepBar =
    block.baseBmepBar *
    cam.bmepMultiplier *
    parts.plugs[build.plugs].bmepMultiplier *
    parts.fuelSystem[build.fuelSystem].bmepMultiplier *
    parts.exhaust[build.exhaust].bmepMultiplier *
    (1 + model.boostBmepGain * boost.boostLevel)

  const maxPeakRpm = redlineRpm * model.peakRpmMaxShareOfRedline
  const camPeakRpm = Math.min(block.peakTorqueRpm * cam.peakRpmMultiplier, maxPeakRpm)
  const peakRpm = Math.min(camPeakRpm * boost.peakRpmMultiplier, maxPeakRpm)

  const curve: TorqueCurve = {
    peakTorqueNm: TORQUE_NM_PER_BAR_LITRE * bmepBar * block.displacementL,
    peakRpm,
    redlineRpm,
    falloffBelowPeak: model.falloffBelowPeak,
    falloffAbovePeak: model.falloffAbovePeak,
  }

  const peakPower = findPeakPower(curve, model.powerSampleStartRpm, model.powerSampleStepRpm)
  const coolingCapacityKw = parts.cooling[build.cooling].capacityKw
  const load = bmepBar / pressureLimitBar
  const heat = peakPower.powerKw / coolingCapacityKw
  const loadPenalty = Math.max(0, load - model.loadSafeShare) * model.loadPenaltyPerUnit
  const heatPenalty = Math.max(0, heat - model.heatSafeShare) * model.heatPenaltyPerUnit

  return {
    massKg: block.massKg,
    fuel: block.fuel,
    bmepBar,
    peakTorqueNm: curve.peakTorqueNm,
    peakPowerKw: peakPower.powerKw,
    peakPowerRpm: peakPower.rpm,
    peakRpm,
    redlineRpm,
    load,
    heat,
    reliability: clamp(100 - loadPenalty - heatPenalty, 0, 100),
    curve,
    displacementL: block.displacementL,
    coolingCapacityKw,
    hasWornPlugs: parts.plugs[build.plugs].isWorn,
    fuelConsumptionMultiplier: parts.fuelSystem[build.fuelSystem].consumptionMultiplier,
    fuelSpec: data.fuels[block.fuel],
    exhaustLoudnessDb: parts.exhaust[build.exhaust].loudnessDb,
    inertiaKgM2: block.inertiaKgM2,
    stallRpm: block.stallRpm,
    thermalMassKjPerK: block.thermalMassKjPerK,
  }
}

// Sampled like balance.py (up to, not including, the whole-rpm redline) so the numbers match exactly.
function findPeakPower(curve: TorqueCurve, startRpm: number, stepRpm: number) {
  let best = { powerKw: 0, rpm: startRpm }
  for (let rpm = startRpm; rpm < Math.trunc(curve.redlineRpm); rpm += stepRpm) {
    const powerKw = powerKwAt(curve, rpm)
    if (powerKw > best.powerKw) best = { powerKw, rpm }
  }
  return best
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

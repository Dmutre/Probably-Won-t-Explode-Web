import { describe, expect, it } from 'vitest'
import { gameData, vehicleData } from '../../src/data'
import {
  type BrakesId,
  brakeHeat,
  type Chassis,
  engineStats,
  stoppingDistanceM,
  vehiclePerformance,
  type WheelsId,
} from '../../src/sim'
import type { BodyId, GearboxId, GroundKind, TyresId } from '../../src/sim/vehicle'
import fixtures from '../fixtures/balance.json'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

const PRECISION = 3

type ReferenceVehicle = {
  readonly engine: ReferenceEngineBuild
  readonly body: string
  readonly gearbox: string
  readonly awd?: boolean
  readonly wheels?: string
  readonly cargo?: number
  readonly rolling?: number
  readonly grip?: number
  readonly tyres?: string
  readonly ground?: string
}

function run(build: ReferenceVehicle) {
  const engine = engineStats(referenceBuild(build.engine), gameData, gameData.environment)
  const chassis: Chassis = {
    body: build.body as BodyId,
    gearbox: build.gearbox as GearboxId,
    drive: build.awd ? 'fourByFour' : 'twoWheel',
    wheels: (build.wheels ?? 'std') as WheelsId,
    tyres: (build.tyres ?? 'allTerrain') as TyresId,
  }
  // balance.py's defaults: empty, on asphalt.
  const conditions = {
    cargoKg: build.cargo ?? 0,
    rollingResistance: build.rolling ?? 0.015,
    grip: build.grip ?? 0.8,
    ground: (build.ground ?? 'asphalt') as GroundKind,
  }
  return vehiclePerformance(engine, chassis, conditions, vehicleData)
}

function label(build: ReferenceVehicle): string {
  const extras = [
    build.awd && '4x4',
    build.wheels,
    build.cargo && `${build.cargo} kg`,
    build.rolling && `crr ${build.rolling}`,
  ]
  return [build.engine.block, build.body, build.gearbox, ...extras.filter(Boolean)].join(' ')
}

describe('vehicle results match the reference model', () => {
  it.each(fixtures.vehicles.map((f) => [label(f.build), f] as const))('%s', (_name, fixture) => {
    const result = run(fixture.build)
    expect(result.topSpeedKmh).toBeCloseTo(fixture.result.kmh, PRECISION)
    expect(result.maxGradePercent).toBeCloseTo(fixture.result.grade, PRECISION)
    if (fixture.result.t60 === null) expect(result.zeroTo60S).toBeNull()
    else expect(result.zeroTo60S).toBeCloseTo(fixture.result.t60, 2)
  })
})

describe('brakes match the reference model', () => {
  const air = gameData.environment.airTempC

  it.each(
    fixtures.brakeHeat.map(
      (f) => [`${f.build.brakes} ${f.build.mass} kg from ${f.build.v_from_kmh}`, f] as const,
    ),
  )('heat: %s', (_name, { build, result }) => {
    const series = {
      massKg: build.mass,
      fromKmh: build.v_from_kmh,
      toKmh: build.v_to_kmh,
      stops: build.stops,
      intervalS: build.interval_s,
    }
    const heat = brakeHeat(series, vehicleData.brakes[build.brakes as BrakesId], air)
    expect(heat.peakTempC).toBeCloseTo(result.peak_c, PRECISION)
    expect(heat.isFading).toBe(result.fades)
    expect(heat.hasFailed).toBe(result.fails)
  })

  it.each(
    fixtures.stopping.map(
      (f) =>
        [`${f.build.brakes} from ${f.build.v_kmh} grip ${f.build.grip} at ${f.build.temp_c} °C`, f] as const,
    ),
  )('stopping: %s', (_name, { build, metres }) => {
    const brakes = vehicleData.brakes[build.brakes as BrakesId]
    expect(stoppingDistanceM(build.v_kmh, brakes, build.grip, build.temp_c, vehicleData.model)).toBeCloseTo(
      metres,
      PRECISION,
    )
  })
})

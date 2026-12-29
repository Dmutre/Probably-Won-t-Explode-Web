import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import {
  engineStats,
  escalationOf,
  type StandInput,
  type StandState,
  startEngine,
  stepStand,
  stopEngine,
  stoppedStand,
} from '../../src/sim'
import { type ReferenceEngineBuild, referenceBuild } from './referenceBuild'

const { standModel, environment } = gameData
const FULL_THROTTLE: StandInput = { throttle: 1, dynoLoad: 1 }
const FRAME_S = 0.1

function statsOf(build: ReferenceEngineBuild) {
  return engineStats(referenceBuild(build), gameData, environment)
}

function runStand(
  build: ReferenceEngineBuild,
  input: StandInput,
  durationS: number,
  from?: StandState,
): StandState {
  const stats = statsOf(build)
  let state = from ?? startEngine(stoppedStand(environment), standModel, stats)
  const endS = state.timeS + durationS
  while (state.timeS < endS && !state.failure) {
    state = stepStand(state, input, FRAME_S, stats, standModel, environment)
  }
  return state
}

describe('test stand', () => {
  it('a reliable inline four survives a minute at full throttle', () => {
    expect(runStand({ block: 'inline4' }, FULL_THROTTLE, 60).failure).toBeNull()
  })

  it('full throttle settles close to the rpm of peak power', () => {
    const state = runStand({ block: 'inline4' }, FULL_THROTTLE, 20)
    const { peakPowerRpm } = statsOf({ block: 'inline4' })
    expect(Math.abs(state.rpm - peakPowerRpm) / peakPowerRpm).toBeLessThan(0.1)
  })

  it('a big turbo on standard pistons blows a piston', () => {
    const state = runStand({ block: 'inline4', boost: 'big', cam: 'sport' }, FULL_THROTTLE, 60)
    expect(state.failure).toEqual({ cause: 'overpressure', brokenSlot: 'pistons' })
  })

  it('radiator S boils with an inline four', () => {
    const state = runStand({ block: 'inline4', cooling: 'S' }, FULL_THROTTLE, 60)
    expect(state.failure).toEqual({ cause: 'overheat', brokenSlot: 'cooling' })
  })

  it('revving with no load bounces off the limiter until the pistons give out', () => {
    const state = runStand({ block: 'inline4' }, { throttle: 1, dynoLoad: 0 }, 60)
    expect(state.failure).toEqual({ cause: 'overrev', brokenSlot: 'pistons' })
  })

  it('worn spark plugs misfire and finally give out', () => {
    const state = runStand({ block: 'inline4', plugs: 'sparkWorn' }, FULL_THROTTLE, 60)
    expect(state.misfires).toBeGreaterThan(10)
    expect(state.failure).toEqual({ cause: 'misfire', brokenSlot: 'plugs' })
  })

  it('new spark plugs never misfire', () => {
    expect(runStand({ block: 'inline4' }, FULL_THROTTLE, 10).misfires).toBe(0)
  })

  it('easing off the throttle during a warning saves the engine', () => {
    const build = { block: 'inline4', boost: 'big', cam: 'sport' }
    const stats = statsOf(build)
    let state = startEngine(stoppedStand(environment), standModel, stats)
    while (escalationOf(state.stress.overpressure, standModel) === 'ok') {
      state = stepStand(state, FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    }
    expect(runStand(build, { throttle: 0.5, dynoLoad: 1 }, 60, state).failure).toBeNull()
  })

  it('an engine with a broken part does not start', () => {
    const broken = runStand({ block: 'inline4', cooling: 'S' }, FULL_THROTTLE, 60)
    expect(startEngine(broken, standModel, statsOf({ block: 'inline4' })).isRunning).toBe(false)
  })

  it('worn spark plugs crank longer before the engine catches', () => {
    const start = (plugs: string) =>
      startEngine(stoppedStand(environment), standModel, statsOf({ block: 'inline4', plugs })).crankingS
    expect(start('sparkWorn')).toBeGreaterThan(start('sparkNew'))
  })

  it('the engine catches, holds a fast idle, then settles to idle', () => {
    const idle = { throttle: 0, dynoLoad: 1 }
    const caught = runStand({ block: 'inline4' }, idle, standModel.crankTimeS + 0.8)
    expect(caught.crankingS).toBe(0)
    expect(caught.rpm).toBeGreaterThan(standModel.idleRpm * 1.1)
    const settled = runStand({ block: 'inline4' }, idle, 6, caught)
    expect(Math.abs(settled.rpm - standModel.idleRpm) / standModel.idleRpm).toBeLessThan(0.2)
  })

  it('the V8 burns more fuel and is louder than the Rattler at full throttle', () => {
    const rattler = runStand({ block: 'single', pistons: 'old', cooling: 'S' }, FULL_THROTTLE, 10)
    const v8 = runStand({ block: 'v8', cooling: 'L' }, FULL_THROTTLE, 10)
    expect(v8.fuelLph).toBeGreaterThan(rattler.fuelLph * 5)
    expect(v8.noiseDb).toBeGreaterThan(rattler.noiseDb)
  })

  it('a straight pipe is ten decibels louder than a muffler', () => {
    const quiet = runStand({ block: 'inline4' }, FULL_THROTTLE, 10)
    const loud = runStand({ block: 'inline4', exhaust: 'straightPipe' }, FULL_THROTTLE, 10)
    expect(loud.noiseDb - quiet.noiseDb).toBeGreaterThan(9.5)
  })

  it('switched off, the engine coasts to a stop instead of stopping dead', () => {
    const stats = statsOf({ block: 'inline4' })
    const running = runStand({ block: 'inline4' }, { throttle: 0.5, dynoLoad: 1 }, 5)
    const justOff = stepStand(stopEngine(running), FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    expect(justOff.rpm).toBeGreaterThan(0)
    expect(justOff.rpm).toBeLessThan(running.rpm)
    let state = justOff
    for (let t = 0; t < 3; t += FRAME_S)
      state = stepStand(state, FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    expect(state.rpm).toBe(0)
  })

  it('one long step gives the same result as many short ones', () => {
    const stats = statsOf({ block: 'v8', cooling: 'L' })
    const start = startEngine(stoppedStand(environment), standModel, stats)
    const once = stepStand(start, FULL_THROTTLE, 1, stats, standModel, environment)
    let many = start
    for (let i = 0; i < 10; i++)
      many = stepStand(many, FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    expect(once.rpm).toBeCloseTo(many.rpm, 0)
    expect(once.coolantTempC).toBeCloseTo(many.coolantTempC, 1)
  })
})

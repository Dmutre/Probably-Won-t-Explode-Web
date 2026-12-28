import { describe, expect, it } from 'vitest'
import { gameData } from '../../src/data'
import {
  engineStats,
  escalationOf,
  type StandInput,
  type StandState,
  startEngine,
  stepStand,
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
  from: StandState = startEngine(stoppedStand(environment), standModel),
): StandState {
  const stats = statsOf(build)
  let state = from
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
    let state = startEngine(stoppedStand(environment), standModel)
    while (escalationOf(state.stress.overpressure, standModel) === 'ok') {
      state = stepStand(state, FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    }
    expect(runStand(build, { throttle: 0.5, dynoLoad: 1 }, 60, state).failure).toBeNull()
  })

  it('an engine with a broken part does not start', () => {
    const broken = runStand({ block: 'inline4', cooling: 'S' }, FULL_THROTTLE, 60)
    expect(startEngine(broken, standModel).isRunning).toBe(false)
  })

  it('one long step gives the same result as many short ones', () => {
    const stats = statsOf({ block: 'v8', cooling: 'L' })
    const start = startEngine(stoppedStand(environment), standModel)
    const once = stepStand(start, FULL_THROTTLE, 1, stats, standModel, environment)
    let many = start
    for (let i = 0; i < 10; i++)
      many = stepStand(many, FULL_THROTTLE, FRAME_S, stats, standModel, environment)
    expect(once.rpm).toBeCloseTo(many.rpm, 0)
    expect(once.coolantTempC).toBeCloseTo(many.coolantTempC, 1)
  })
})

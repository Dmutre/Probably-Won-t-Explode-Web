import { beforeEach, describe, expect, it } from 'vitest'
import { useStandStore } from '../src/store/standStore'

const initial = useStandStore.getState()

function runFor(seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) useStandStore.getState().tick(0.1)
}

describe('stand store', () => {
  beforeEach(() => useStandStore.setState(initial, true))

  it('the starter Rattler starts and holds full throttle', () => {
    const store = useStandStore.getState()
    store.start()
    store.setThrottle(1)
    runFor(20)
    expect(useStandStore.getState().stand.isRunning).toBe(true)
    expect(useStandStore.getState().stand.failure).toBeNull()
  })

  it('changing a part keeps the old stats for the dashed comparison', () => {
    const before = useStandStore.getState().stats
    useStandStore.getState().installPart('exhaust', 'straightPipe')
    expect(useStandStore.getState().previousStats).toBe(before)
  })

  it('after an explosion only the broken part is removed', () => {
    const store = useStandStore.getState()
    store.selectBlock('inline4')
    useStandStore.getState().installPart('pistons', 'std')
    useStandStore.getState().installPart('cooling', 'M')
    useStandStore.getState().installPart('boost', 'big')
    useStandStore.getState().installPart('cam', 'sport')
    useStandStore.getState().start()
    useStandStore.getState().setThrottle(1)
    runFor(30)
    expect(useStandStore.getState().stand.failure?.cause).toBe('overpressure')

    useStandStore.getState().clearFailure()
    const { build, stats, selectedSlot } = useStandStore.getState()
    expect(build.pistons).toBeNull()
    expect(build.boost).toBe('big')
    expect(stats).toBeNull()
    expect(selectedSlot).toBe('pistons')
  })

  it('an engine with an empty slot does not start', () => {
    const store = useStandStore.getState()
    store.selectBlock('inline4')
    useStandStore.setState({ build: { ...useStandStore.getState().build, plugs: null }, stats: null })
    useStandStore.getState().start()
    expect(useStandStore.getState().stand.isRunning).toBe(false)
  })
})

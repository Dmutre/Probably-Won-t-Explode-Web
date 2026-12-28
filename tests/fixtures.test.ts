import { describe, expect, it } from 'vitest'
import fixtures from './fixtures/balance.json'

// Guards the fixtures themselves; src/sim is compared against them in tests/sim (stage 1, task 1.3).
describe('balance fixtures', () => {
  it('every reference quest check passes', () => {
    for (const check of fixtures.checks) expect(check, check.name).toMatchObject({ ok: true })
  })

  it('contain the four blocks from the GDD', () => {
    const blocks = new Set(fixtures.engines.map((e) => e.build.block))
    expect([...blocks].sort()).toEqual(['diesel4', 'inline4', 'single', 'v8'])
  })
})

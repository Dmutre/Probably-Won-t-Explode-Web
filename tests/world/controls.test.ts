import { describe, expect, it } from 'vitest'
import { stickToSteer } from '../../src/world/gamepad'
import { PEDALS_AT_REST, type Pedals, stepPedals } from '../../src/world/useDriveKeys'

const STEP_S = 1 / 60

function hold(codes: string[], seconds: number, from: Pedals = PEDALS_AT_REST): Pedals {
  let pedals = from
  for (let t = 0; t < seconds; t += STEP_S) pedals = stepPedals(pedals, new Set(codes), null, STEP_S)
  return pedals
}

describe('controls', () => {
  it('a tap steers a little, holding reaches full lock', () => {
    expect(hold(['KeyD'], 0.08).steer).toBeLessThan(0.4)
    expect(hold(['KeyD'], 0.5).steer).toBe(1)
  })

  it('the wheel comes back faster than it turns in', () => {
    const full = hold(['KeyA'], 1)
    expect(Math.abs(hold([], 0.2, full).steer)).toBeLessThan(0.1)
  })

  it('Space is the handbrake, not the brake pedal', () => {
    expect(hold(['Space'], 0.5)).toMatchObject({ brake: 0, isHandbrake: true })
  })

  it('the stick ignores a small wobble, is gentle near the centre and still reaches full lock', () => {
    expect(Math.abs(stickToSteer(0.1))).toBe(0)
    expect(stickToSteer(0.5)).toBeLessThan(0.4)
    expect(stickToSteer(-1)).toBe(-1)
  })
})

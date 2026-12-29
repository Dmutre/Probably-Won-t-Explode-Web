import { useEffect, useRef } from 'react'

const SHIFT_UP_KEYS = ['KeyE', 'ShiftLeft', 'ShiftRight']
const SHIFT_DOWN_KEYS = ['KeyQ', 'ControlLeft', 'ControlRight']

/**
 * Gear changes asked for since the physics last looked: one press, one shift, however long the key is held.
 * Call `take()` in the physics step.
 */
export function useShiftRequests(): React.RefObject<{ take: () => -1 | 0 | 1 }> {
  const pending = useRef<(-1 | 1)[]>([])
  const api = useRef({ take: (): -1 | 0 | 1 => pending.current.shift() ?? 0 })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (SHIFT_UP_KEYS.includes(event.code)) pending.current.push(1)
      if (SHIFT_DOWN_KEYS.includes(event.code)) pending.current.push(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return api
}

/** Keys held right now, by `KeyboardEvent.code`. Read inside the physics step, never stored in React state. */
export function useHeldKeys(): React.RefObject<Set<string>> {
  const held = useRef(new Set<string>())
  useEffect(() => {
    const down = (event: KeyboardEvent) => held.current.add(event.code)
    const up = (event: KeyboardEvent) => held.current.delete(event.code)
    const clear = () => held.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])
  return held
}

const STEER_RATE_PER_S = 3.5
const STEER_RETURN_PER_S = 5

export type HeldControls = { readonly throttle: number; readonly brake: number; readonly steerTarget: number }

export function readControls(keys: ReadonlySet<string>): HeldControls {
  const isDown = (...codes: string[]) => codes.some((code) => keys.has(code))
  const handbrake = isDown('Space')
  return {
    throttle: isDown('KeyW', 'ArrowUp') ? 1 : 0,
    brake: handbrake || isDown('KeyS', 'ArrowDown') ? 1 : 0,
    steerTarget: (isDown('KeyD', 'ArrowRight') ? 1 : 0) - (isDown('KeyA', 'ArrowLeft') ? 1 : 0),
  }
}

/** Keyboard steering ramps in and springs back, like a wheel being turned, instead of jumping. */
export function smoothSteer(current: number, target: number, dtS: number): number {
  const rate = target === 0 ? STEER_RETURN_PER_S : STEER_RATE_PER_S
  const step = rate * dtS
  if (Math.abs(target - current) <= step) return target
  return current + Math.sign(target - current) * step
}

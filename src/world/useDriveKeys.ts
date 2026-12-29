import { useEffect, useRef } from 'react'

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

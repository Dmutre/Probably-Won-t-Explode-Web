import { useEffect, useRef } from 'react'
import type { GamepadControls } from './gamepad'

const SHIFT_UP_KEYS = ['KeyE']
// Never Ctrl: together with W, the throttle, it closes the browser tab.
const SHIFT_DOWN_KEYS = ['KeyQ']
const STARTER_KEY = 'KeyF'
/** Keys the browser would scroll the page or press a focused button with. */
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

type KeyRequests = {
  /** One press, one shift, however long the key is held. */
  readonly takeShift: () => -1 | 0 | 1
  /** The starter key was tapped, even if it is already up again. */
  readonly takeStart: () => boolean
}

/** Key taps since the physics last looked, so none is lost on a slow screen. Take them in the physics step. */
export function useKeyRequests(): React.RefObject<KeyRequests> {
  const pending = useRef<(-1 | 1)[]>([])
  const isStartAsked = useRef(false)
  const api = useRef<KeyRequests>({
    takeShift: () => pending.current.shift() ?? 0,
    takeStart: () => {
      const isAsked = isStartAsked.current
      isStartAsked.current = false
      return isAsked
    },
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (SHIFT_UP_KEYS.includes(event.code)) pending.current.push(1)
      if (SHIFT_DOWN_KEYS.includes(event.code)) pending.current.push(-1)
      if (event.code === STARTER_KEY) isStartAsked.current = true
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
    const down = (event: KeyboardEvent) => {
      if (GAME_KEYS.includes(event.code)) event.preventDefault()
      held.current.add(event.code)
    }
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

export type Pedals = {
  readonly throttle: number
  readonly brake: number
  /** −1 (left) to 1 (right). */
  readonly steer: number
  readonly isHandbrake: boolean
  /** 0 (up) to 1 (to the floor). */
  readonly clutch: number
  /** The starter key held down. */
  readonly isStarting: boolean
}

export const PEDALS_AT_REST: Pedals = {
  throttle: 0,
  brake: 0,
  steer: 0,
  isHandbrake: false,
  clutch: 0,
  isStarting: false,
}

// How fast a key press becomes a full pedal or full lock, per second. Quick enough to feel direct, slow
// enough that a tap is a small correction. Letting go and changing direction are quicker than turning in.
const THROTTLE_ON_PER_S = 6
const BRAKE_ON_PER_S = 5
const PEDAL_OFF_PER_S = 12
const STEER_ON_PER_S = 3.2
const STEER_BACK_PER_S = 6
/** The clutch goes down at once and comes up as fast as a foot lets it: tapping the key again slips it. */
const CLUTCH_UP_PER_S = 2

function approach(current: number, target: number, perS: number, dtS: number): number {
  const step = perS * dtS
  return Math.abs(target - current) <= step ? target : current + Math.sign(target - current) * step
}

/** Keyboard steering turns in smoothly and comes back faster, like a wheel let go. */
export function smoothSteer(current: number, target: number, dtS: number): number {
  const isComingBack = target === 0 || current * target < 0
  return approach(current, target, isComingBack ? STEER_BACK_PER_S : STEER_ON_PER_S, dtS)
}

function pressPedal(current: number, target: number, onPerS: number, dtS: number): number {
  return approach(current, target, target > current ? onPerS : PEDAL_OFF_PER_S, dtS)
}

export function stepClutch(current: number, target: number, dtS: number): number {
  return target > current ? target : approach(current, target, CLUTCH_UP_PER_S, dtS)
}

/** Pedals and steering this step: a gamepad's sticks go straight through, keys are smoothed. */
export function stepPedals(
  current: Pedals,
  keys: ReadonlySet<string>,
  pad: GamepadControls | null,
  dtS: number,
): Pedals {
  const isDown = (...codes: string[]) => codes.some((code) => keys.has(code))
  const throttleKey = isDown('KeyW', 'ArrowUp') ? 1 : 0
  const brakeKey = isDown('KeyS', 'ArrowDown') ? 1 : 0
  const steerKeys = (isDown('KeyD', 'ArrowRight') ? 1 : 0) - (isDown('KeyA', 'ArrowLeft') ? 1 : 0)
  const isStickSteering = steerKeys === 0 && pad !== null && pad.steer !== 0
  return {
    throttle: pressPedal(current.throttle, Math.max(throttleKey, pad?.throttle ?? 0), THROTTLE_ON_PER_S, dtS),
    brake: pressPedal(current.brake, Math.max(brakeKey, pad?.brake ?? 0), BRAKE_ON_PER_S, dtS),
    steer: isStickSteering
      ? approach(current.steer, pad.steer, STEER_BACK_PER_S * 2, dtS)
      : smoothSteer(current.steer, steerKeys, dtS),
    isHandbrake: isDown('Space') || (pad?.isHandbrake ?? false),
    clutch: stepClutch(
      current.clutch,
      isDown('ShiftLeft', 'ShiftRight', 'KeyC') || pad?.isClutch ? 1 : 0,
      dtS,
    ),
    isStarting: isDown(STARTER_KEY) || (pad?.isStarter ?? false),
  }
}

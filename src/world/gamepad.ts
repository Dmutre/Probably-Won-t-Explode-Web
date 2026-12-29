// A gamepad in the browser's standard layout (Xbox naming): left stick steers, RT gas, LT brake,
// A handbrake, LB clutch, RB up a gear, B down, X starter, Y resets the car.

const STICK_DEAD_ZONE = 0.12
/** Above 1 the stick is gentler round its centre: fine corrections at speed, full lock at the end. */
const STICK_CURVE = 1.7
const BUTTON = {
  handbrake: 0,
  shiftDown: 1,
  starter: 2,
  reset: 3,
  clutch: 4,
  shiftUp: 5,
  brake: 6,
  throttle: 7,
} as const

export type GamepadControls = {
  readonly throttle: number
  readonly brake: number
  readonly steer: number
  readonly isHandbrake: boolean
  readonly isClutch: boolean
  readonly isStarter: boolean
  readonly isShiftUp: boolean
  readonly isShiftDown: boolean
  readonly isReset: boolean
}

export function stickToSteer(axis: number): number {
  const pushed = Math.max(0, Math.abs(axis) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE)
  return Math.sign(axis) * Math.min(1, pushed) ** STICK_CURVE
}

/** The first connected gamepad, or null. Browsers only report it after a button press. */
export function readGamepad(): GamepadControls | null {
  const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
  if (!pad) return null
  const isPressed = (button: number) => pad.buttons[button]?.pressed ?? false
  return {
    throttle: pad.buttons[BUTTON.throttle]?.value ?? 0,
    brake: pad.buttons[BUTTON.brake]?.value ?? 0,
    steer: stickToSteer(pad.axes[0] ?? 0),
    isHandbrake: isPressed(BUTTON.handbrake),
    isClutch: isPressed(BUTTON.clutch),
    isStarter: isPressed(BUTTON.starter),
    isShiftUp: isPressed(BUTTON.shiftUp),
    isShiftDown: isPressed(BUTTON.shiftDown),
    isReset: isPressed(BUTTON.reset),
  }
}

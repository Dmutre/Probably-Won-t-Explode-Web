import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type Object3D, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { carMotion } from './carMotion'
import { groundHeightM } from './terrain'

// A chase camera the player can swing round the car: drag to orbit, wheel to zoom, double-click to snap
// back. While driving it drifts back behind the car a few seconds after the mouse lets go. It follows the
// drawn car, not the physics body, and only its angle, height and distance are smoothed: so the car never
// jitters against the background, whatever the screen's refresh rate.

const DEFAULT_DISTANCE_M = 5.6
const MIN_DISTANCE_M = 3.2
const MAX_DISTANCE_M = 18
const DEFAULT_PITCH_RAD = 0.24
const MIN_PITCH_RAD = 0.05
const MAX_PITCH_RAD = 1.35
const DRAG_RAD_PER_PX = 0.006
const ZOOM_PER_WHEEL_STEP = 0.0015
/** The camera's own height over the car, and the point it looks at: low, so the car clears the dashboard. */
const CAMERA_ABOVE_M = 0.75
const LOOK_ABOVE_M = 0.25
const RETURN_AFTER_S = 2.5
const RETURN_PER_S = 1.5
/** Only drift back behind the car while it is actually moving. */
const RETURN_ABOVE_MS = 3
/** The camera swings after the car's nose with a small lag, so a turn or a slide shows the car's side. */
const YAW_FOLLOW_PER_S = 5
/** Springs and bumps move the car on the screen, not the horizon. */
const HEIGHT_FOLLOW_PER_S = 9
const EASE_PER_S = 3
/** The view widens and backs off with speed and acceleration: the sense of speed. */
const BASE_FOV_DEG = 55
const FOV_GAIN_DEG = 20
const FULL_EFFECT_MS = 42
const DISTANCE_GAIN_M = 1.1
const DISTANCE_PER_MS2 = 0.06
const SHAKE_AT_FULL_SPEED_M = 0.012
const MIN_CLEARANCE_M = 0.5

const position = new Vector3()
const rotation = new Quaternion()
const forward = new Vector3()

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function ChaseCamera({ target }: { readonly target: React.RefObject<Object3D | null> }) {
  const canvas = useThree((state) => state.gl.domElement)
  const orbit = useRef({
    yaw: 0,
    pitch: DEFAULT_PITCH_RAD,
    distance: DEFAULT_DISTANCE_M,
    sinceDragS: Infinity,
  })
  const follow = useRef({ isStarted: false, yaw: 0, height: 0, speedShare: 0, pull: 0 })

  useEffect(() => {
    let last: { x: number; y: number } | null = null
    const down = (event: PointerEvent) => {
      last = { x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!last) return
      const o = orbit.current
      o.yaw -= (event.clientX - last.x) * DRAG_RAD_PER_PX
      o.pitch = Math.min(
        MAX_PITCH_RAD,
        Math.max(MIN_PITCH_RAD, o.pitch + (event.clientY - last.y) * DRAG_RAD_PER_PX),
      )
      o.sinceDragS = 0
      last = { x: event.clientX, y: event.clientY }
    }
    const up = () => {
      last = null
    }
    const wheel = (event: WheelEvent) => {
      const o = orbit.current
      o.distance = Math.min(
        MAX_DISTANCE_M,
        Math.max(MIN_DISTANCE_M, o.distance * (1 + event.deltaY * ZOOM_PER_WHEEL_STEP)),
      )
    }
    const reset = () =>
      Object.assign(orbit.current, { yaw: 0, pitch: DEFAULT_PITCH_RAD, distance: DEFAULT_DISTANCE_M })
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('wheel', wheel, { passive: true })
    canvas.addEventListener('dblclick', reset)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('dblclick', reset)
    }
  }, [canvas])

  useFrame(({ camera, clock }, frameS) => {
    const car = target.current
    if (!car) return
    car.getWorldPosition(position)
    car.getWorldQuaternion(rotation)
    const ease = (perS: number) => 1 - Math.exp(-perS * frameS)
    const speedMs = Math.abs(carMotion.speedMs)

    const o = orbit.current
    o.sinceDragS += frameS
    if (o.sinceDragS > RETURN_AFTER_S && speedMs > RETURN_ABOVE_MS) {
      o.yaw -= o.yaw * ease(RETURN_PER_S)
      o.pitch += (DEFAULT_PITCH_RAD - o.pitch) * ease(RETURN_PER_S)
    }

    // Only the car's heading: its pitch and roll would throw the camera about on ramps.
    forward.set(0, 0, 1).applyQuaternion(rotation)
    const heading = Math.atan2(forward.x, forward.z)
    const f = follow.current
    const hasJumped = Math.abs(f.height - position.y) > 5
    if (!f.isStarted || hasJumped) Object.assign(f, { isStarted: true, yaw: heading, height: position.y })
    f.yaw += wrapAngle(heading - f.yaw) * ease(YAW_FOLLOW_PER_S)
    f.height += (position.y - f.height) * ease(HEIGHT_FOLLOW_PER_S)
    f.speedShare += (Math.min(1, speedMs / FULL_EFFECT_MS) - f.speedShare) * ease(EASE_PER_S)
    f.pull += (carMotion.accelerationMs2 * DISTANCE_PER_MS2 - f.pull) * ease(EASE_PER_S)

    const distance = o.distance + DISTANCE_GAIN_M * f.speedShare + f.pull
    const angle = f.yaw + o.yaw
    const flat = Math.cos(o.pitch) * distance
    const shake = SHAKE_AT_FULL_SPEED_M * f.speedShare ** 2
    const t = clock.elapsedTime
    camera.position.set(
      position.x - Math.sin(angle) * flat,
      f.height + CAMERA_ABOVE_M + Math.sin(o.pitch) * distance + Math.sin(t * 47) * shake,
      position.z - Math.cos(angle) * flat,
    )
    const floor = groundHeightM(camera.position.x, camera.position.z) + MIN_CLEARANCE_M
    camera.position.y = Math.max(camera.position.y, floor)
    camera.lookAt(position.x, f.height + LOOK_ABOVE_M, position.z)

    const lens = camera as PerspectiveCamera
    lens.fov = BASE_FOV_DEG + FOV_GAIN_DEG * f.speedShare
    lens.updateProjectionMatrix()
  })
  return null
}

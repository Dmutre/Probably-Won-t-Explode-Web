import { useFrame, useThree } from '@react-three/fiber'
import type { RapierRigidBody } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { Quaternion, Vector3 } from 'three'

// A chase camera the player can swing round the car: drag to orbit, wheel to zoom, double-click to snap
// back. While driving it drifts back behind the car a few seconds after the mouse lets go.

const DEFAULT_DISTANCE_M = 7
const MIN_DISTANCE_M = 3.5
const MAX_DISTANCE_M = 18
const DEFAULT_PITCH_RAD = 0.36
const MIN_PITCH_RAD = 0.05
const MAX_PITCH_RAD = 1.35
const DRAG_RAD_PER_PX = 0.006
const ZOOM_PER_WHEEL_STEP = 0.0015
const LOOK_ABOVE_M = 0.8
// Stiff enough to keep up at 150 km/h, soft enough to smooth out bumps.
const FOLLOW_PER_S = 10
const RETURN_AFTER_S = 2.5
const RETURN_PER_S = 1.5
/** Only drift back behind the car while it is actually moving. */
const RETURN_ABOVE_MS = 3

const FORWARD = new Vector3(0, 0, 1)
const heading = new Quaternion()
const forward = new Vector3()
const goal = new Vector3()
const look = new Vector3()

export function ChaseCamera({ body }: { readonly body: React.RefObject<RapierRigidBody | null> }) {
  const canvas = useThree((state) => state.gl.domElement)
  const orbit = useRef({
    yaw: 0,
    pitch: DEFAULT_PITCH_RAD,
    distance: DEFAULT_DISTANCE_M,
    sinceDragS: Infinity,
  })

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

  useFrame(({ camera }, frameS) => {
    const chassis = body.current
    if (!chassis) return
    const o = orbit.current
    o.sinceDragS += frameS
    const v = chassis.linvel()
    if (o.sinceDragS > RETURN_AFTER_S && Math.hypot(v.x, v.z) > RETURN_ABOVE_MS) {
      const ease = 1 - Math.exp(-RETURN_PER_S * frameS)
      o.yaw -= o.yaw * ease
      o.pitch += (DEFAULT_PITCH_RAD - o.pitch) * ease
    }

    const p = chassis.translation()
    const r = chassis.rotation()
    // Only the car's heading: its pitch and roll would throw the camera about on ramps.
    heading.set(r.x, r.y, r.z, r.w)
    forward.copy(FORWARD).applyQuaternion(heading).setY(0).normalize()
    const angle = Math.atan2(forward.x, forward.z) + o.yaw
    const flat = Math.cos(o.pitch) * o.distance
    goal.set(p.x - Math.sin(angle) * flat, p.y + Math.sin(o.pitch) * o.distance, p.z - Math.cos(angle) * flat)
    camera.position.lerp(goal, 1 - Math.exp(-FOLLOW_PER_S * frameS))
    look.set(p.x, p.y + LOOK_ABOVE_M, p.z)
    camera.lookAt(look)
  })
  return null
}

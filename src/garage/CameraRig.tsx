import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import type { Vector3 } from 'three'

const CAMERA_EASE_PER_S = 4
/** After this long the mouse has the camera back. */
const EASE_S = 1.5

/** The part of OrbitControls the rig moves. */
type Orbit = { readonly target: Vector3; readonly update: () => void }

export type CameraGoal = { readonly target: Vector3; readonly position: Vector3 }

/** Eases the camera towards a new goal, then hands it back to the player's mouse. */
export function CameraRig({ goal }: { readonly goal: CameraGoal }) {
  const controls = useThree((state) => state.controls) as unknown as Orbit | null
  const camera = useThree((state) => state.camera)
  const easing = useRef<{ goal: CameraGoal | null; leftS: number }>({ goal: null, leftS: 0 })

  useFrame((_, frameS) => {
    if (easing.current.goal !== goal) easing.current = { goal, leftS: EASE_S }
    if (!controls || easing.current.leftS <= 0) return
    easing.current.leftS -= frameS
    const ease = 1 - Math.exp(-CAMERA_EASE_PER_S * frameS)
    controls.target.lerp(goal.target, ease)
    camera.position.lerp(goal.position, ease)
    controls.update()
  })

  return null
}

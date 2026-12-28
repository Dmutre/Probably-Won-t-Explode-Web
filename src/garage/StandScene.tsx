import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { gameData } from '../data'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { FailureEffects, WarningEffects } from './Effects'
import { Engine } from './Engine'
import { blockLayout } from './layout'

// Longest simulated frame: after a hidden tab the sim shouldn't jump minutes ahead.
const MAX_FRAME_S = 0.1
const OVERVIEW_CAMERA = new Vector3(2.2, 1.8, 2.6)
const OVERVIEW_TARGET = new Vector3(0, 0.6, 0)
// The camera backs off further from bigger blocks so the whole socket area stays in view.
const FOCUS_DISTANCE_M = 1.4
const CAMERA_EASE_PER_S = 4

export function StandScene() {
  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 6, 4]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      <StandFrame />
      <Engine />
      <WarningEffects />
      <FailureEffects />
      <SimulationTicker />
      <CameraRig />
      <OrbitControls makeDefault minDistance={0.8} maxDistance={6} maxPolarAngle={Math.PI / 2.1} />
    </>
  )
}

/** A low steel pallet the engine is bolted to. */
function StandFrame() {
  return (
    <mesh position={[0, -0.04, 0]} receiveShadow>
      <boxGeometry args={[1.6, 0.08, 2]} />
      <meshStandardMaterial color={palette.standFrame} flatShading />
    </mesh>
  )
}

function SimulationTicker() {
  const tick = useStandStore((s) => s.tick)
  useFrame((_, frameS) => tick(Math.min(frameS, MAX_FRAME_S)))
  return null
}

/** The part of OrbitControls the rig moves. */
type Orbit = { readonly target: Vector3; readonly update: () => void }

/** Eases the camera towards the selected socket, or back to the overview when nothing is selected. */
function CameraRig() {
  const selectedSlot = useStandStore((s) => s.selectedSlot)
  const block = useStandStore((s) => s.build.block)
  const controls = useThree((state) => state.controls) as unknown as Orbit | null
  const camera = useThree((state) => state.camera)

  const goal = useMemo(() => {
    if (selectedSlot === null) return { target: OVERVIEW_TARGET, position: OVERVIEW_CAMERA }
    const layout = blockLayout(gameData.blocks[block])
    const [x, y, z] = layout.sockets[selectedSlot]
    const target = new Vector3(x, y, z)
    const outward = new Vector3(x, 0.5, z)
      .normalize()
      .add(new Vector3(0.35, 0.45, 0.35))
      .normalize()
    const distanceM = FOCUS_DISTANCE_M + layout.lengthM * 0.8
    return { target, position: target.clone().addScaledVector(outward, distanceM) }
  }, [selectedSlot, block])

  // Ease for a moment after each change, then hand the camera back to the player's mouse.
  const easingLeftS = useRef(0)
  useEffect(() => {
    easingLeftS.current = goal ? 1.5 : 0
  }, [goal])

  useFrame((_, frameS) => {
    if (!controls || easingLeftS.current <= 0) return
    easingLeftS.current -= frameS
    const ease = 1 - Math.exp(-CAMERA_EASE_PER_S * frameS)
    controls.target.lerp(goal.target, ease)
    camera.position.lerp(goal.position, ease)
    controls.update()
  })

  return null
}

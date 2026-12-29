import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { gameData } from '../data'
import type { GradientStop } from '../scene/gradientSphere'
import { type ReflectedLight, Reflections } from '../scene/Reflections'
import { isCranking } from '../sim'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { FailureEffects, WarningEffects } from './Effects'
import { Engine } from './Engine'
import { EngineAudio } from './EngineAudio'
import { engineLayout } from './layout'
import { engineTelemetry } from './motion'
import { Workshop } from './Workshop'

// Longest simulated frame: after a hidden tab the sim shouldn't jump minutes ahead.
const MAX_FRAME_S = 0.1
const OVERVIEW_CAMERA = new Vector3(2.4, 1.9, 2.8)
const OVERVIEW_TARGET = new Vector3(0, 0.6, 0)
// The camera backs off further from bigger blocks so the whole socket area stays in view.
const FOCUS_DISTANCE_M = 1.4
const CAMERA_EASE_PER_S = 4
const PISTON_VIEW = new Vector3(1, 0.3, 0.55).normalize()

// What the engine's metal reflects: warm floor, pale walls, a window and a workshop lamp.
const ROOM_STOPS: readonly GradientStop[] = [
  { at: -1, color: palette.floor },
  { at: -0.1, color: palette.wallTrim },
  { at: 0.1, color: palette.wall },
  { at: 1, color: palette.wall },
]
const ROOM_LIGHTS: readonly ReflectedLight[] = [
  { position: [9, 7, 9], size: [6, 6, 1], color: palette.windowLight, brightness: 8 },
  { position: [-12, 5, 4], size: [1, 7, 4], color: palette.sky, brightness: 5 },
  { position: [0, 12, 0], size: [5, 0.5, 2], color: palette.windowLight, brightness: 6 },
]

export function StandScene() {
  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <hemisphereLight args={[palette.sky, palette.floor, 0.35]} />
      <Reflections stops={ROOM_STOPS} lights={ROOM_LIGHTS} intensity={0.55} />
      <pointLight position={[0.3, 2.6, 0.4]} intensity={6} distance={6} color={palette.steam} />
      <directionalLight
        position={[3, 6, 4]}
        color={palette.sunLight}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <Workshop />
      <Engine />
      <WarningEffects />
      <FailureEffects />
      <SimulationTicker />
      <EngineAudio />
      <CameraRig />
      {import.meta.env.DEV && <RenderInfo />}
      <OrbitControls makeDefault minDistance={0.8} maxDistance={6} maxPolarAngle={Math.PI / 2.1} />
    </>
  )
}

/** Dev only: exposes the renderer's per-frame counts (triangles, draw calls) for budget checks. */
export function RenderInfo() {
  const gl = useThree((state) => state.gl)
  useEffect(() => {
    Object.assign(window, { renderInfo: gl.info })
  }, [gl])
  return null
}

/** Steps the stand and publishes what its engine is doing for the model and the sound. */
function SimulationTicker() {
  const tick = useStandStore((s) => s.tick)
  useFrame((_, frameS) => {
    tick(Math.min(frameS, MAX_FRAME_S))
    const { stand, input } = useStandStore.getState()
    Object.assign(engineTelemetry, {
      rpm: stand.rpm,
      throttle: input.throttle,
      powerKw: stand.powerKw,
      isRunning: stand.isRunning,
      isCranking: isCranking(stand),
      stress: Math.max(stand.stress.overrev, stand.stress.overpressure, stand.stress.misfire),
    })
  })
  return null
}

/**
 * Looks at a socket from its own side of the engine, a little above and to the front, never from
 * straight overhead.
 */
function sideView(x: number, z: number): Vector3 {
  const horizontal = new Vector3(x, 0, z)
  if (horizontal.lengthSq() < 1e-4) horizontal.set(1, 0, 1)
  horizontal.normalize()
  return new Vector3(horizontal.x + 0.3, 0.55, horizontal.z + 0.4).normalize()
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
    const layout = engineLayout(gameData.blocks[block])
    const [x, y, z] = layout.sockets[selectedSlot]
    const target = new Vector3(x, y, z)
    // Pistons are seen through the side of the block; everything else from outside its own socket.
    const outward = selectedSlot === 'pistons' ? PISTON_VIEW : sideView(x, z)
    const distanceM = FOCUS_DISTANCE_M + layout.bankLengthM * 0.8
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

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import type { GradientStop } from '../scene/gradientSphere'
import { type ReflectedLight, Reflections } from '../scene/Reflections'
import { isCranking } from '../sim'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { EngineAudio } from './EngineAudio'
import { engineTelemetry } from './motion'
import { Workshop } from './Workshop'

// Longest simulated frame: after a hidden tab the sim shouldn't jump minutes ahead.
const MAX_FRAME_S = 0.1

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

/** Grandpa's garage with its light and the running stand: the room around the engine or the car. */
export function GarageRoom({ hasStand }: { readonly hasStand: boolean }) {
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
      <Workshop hasStand={hasStand} />
      <SimulationTicker />
      <EngineAudio />
      {import.meta.env.DEV && <RenderInfo />}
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

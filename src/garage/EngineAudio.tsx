import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { playBackfire, playExplosion, updateEngineSound } from '../audio/engineAudio'
import { gameData } from '../data'
import { useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { engineTelemetry } from './motion'

/** Feeds the engine's telemetry to the synthesized sound every frame; plays the stand's misfires and explosions. */
export function EngineAudio() {
  const heardMisfires = useRef(0)
  const heardFailures = useRef(0)

  useFrame(() => {
    const { stand, stats, build, failureCount } = useStandStore.getState()
    const engine = engineTelemetry
    updateEngineSound({
      rpm: engine.rpm,
      throttle: engine.throttle,
      cylinders: gameData.blocks[build.block].cylinders,
      isRunning: engine.isRunning,
      block: build.block,
      isCranking: engine.isCranking,
      idleRpm: gameData.standModel.idleRpm,
      exhaustLoudnessDb: stats?.exhaustLoudnessDb ?? 0,
      redlineRpm: stats?.redlineRpm ?? gameData.standModel.idleRpm * 7,
      isDriving: useGameStore.getState().mode === 'drive',
    })
    const misfires = Math.floor(stand.misfires)
    if (misfires > heardMisfires.current) playBackfire()
    heardMisfires.current = misfires
    if (failureCount > heardFailures.current) playExplosion()
    heardFailures.current = failureCount
  })

  return null
}

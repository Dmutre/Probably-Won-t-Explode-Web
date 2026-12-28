import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { playBackfire, playExplosion, updateEngineSound } from '../audio/engineAudio'
import { gameData } from '../data'
import { isCranking } from '../sim'
import { useStandStore } from '../store/standStore'

/** Feeds the stand's state to the synthesized engine sound every frame; plays misfires and explosions. */
export function EngineAudio() {
  const heardMisfires = useRef(0)
  const heardFailures = useRef(0)

  useFrame(() => {
    const { stand, stats, input, build, failureCount } = useStandStore.getState()
    updateEngineSound({
      rpm: stand.rpm,
      throttle: input.throttle,
      cylinders: gameData.blocks[build.block].cylinders,
      isRunning: stand.isRunning,
      isCranking: isCranking(stand),
      starterRpm: gameData.standModel.starterRpm,
      exhaustLoudnessDb: stats?.exhaustLoudnessDb ?? 0,
    })
    const misfires = Math.floor(stand.misfires)
    if (misfires > heardMisfires.current) playBackfire()
    heardMisfires.current = misfires
    if (failureCount > heardFailures.current) playExplosion()
    heardFailures.current = failureCount
  })

  return null
}

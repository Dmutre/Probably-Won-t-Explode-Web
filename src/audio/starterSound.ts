import type { SfxOutput } from './sfx'

// The starter is a real recording (CC0, see docs/assets.md): about a second of cranking that speeds up,
// the bang of the engine catching, then a fade. While the starter turns, the cranking part loops; when
// the engine catches, the recording plays on from the catch and the synthesized engine voice takes over.

const SAMPLE_URL = `${import.meta.env.BASE_URL}audio/engine-start.wav`
/** Cranking section of the recording that loops while the starter turns, seconds. */
const CRANK_LOOP = { startS: 0.2, endS: 0.9 } as const
/** Where the engine catches in the recording. */
const CATCH_AT_S = 0.95
const STARTER_VOLUME = 0.9
/**
 * The recording is a four-cylinder; fewer cylinders mean fewer compression strokes per turn, so the
 * "rrr" is slower, more cylinders make it faster.
 */
const RATE_PER_CYLINDER = 0.05
const RATE_RANGE = { min: 0.8, max: 1.15 } as const

export type StarterVoice = {
  /** `isRunning` tells a catch (engine keeps running) from an abort (stopped while cranking). */
  readonly update: (isCranking: boolean, isRunning: boolean, cylinders: number) => void
}

export function createStarterVoice(out: SfxOutput): StarterVoice {
  const { context } = out
  const gain = context.createGain()
  gain.gain.value = STARTER_VOLUME
  gain.connect(out.destination)

  let sample: AudioBuffer | null = null
  fetch(SAMPLE_URL)
    .then((response) => response.arrayBuffer())
    .then((bytes) => context.decodeAudioData(bytes))
    .then((decoded) => {
      sample = decoded
    })
    .catch((error: unknown) => console.warn('Starter sound failed to load', error))

  let cranking: AudioBufferSourceNode | null = null
  let wasCranking = false

  const play = (offsetS: number, rate: number, loop: boolean): AudioBufferSourceNode | null => {
    if (!sample) return null
    const source = context.createBufferSource()
    source.buffer = sample
    source.playbackRate.value = rate
    source.loop = loop
    source.loopStart = CRANK_LOOP.startS
    source.loopEnd = CRANK_LOOP.endS
    source.connect(gain)
    source.start(context.currentTime, offsetS)
    return source
  }

  return {
    update(isCranking, isRunning, cylinders) {
      if (isCranking && !wasCranking) {
        const rate = Math.min(RATE_RANGE.max, Math.max(RATE_RANGE.min, 0.8 + cylinders * RATE_PER_CYLINDER))
        cranking = play(0, rate, true)
      }
      if (!isCranking && wasCranking) {
        cranking?.stop()
        cranking = null
        if (isRunning) play(CATCH_AT_S, 1, false)
      }
      wasCranking = isCranking
    },
  }
}

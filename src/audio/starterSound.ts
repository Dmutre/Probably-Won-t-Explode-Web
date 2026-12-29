import type { EngineSoundProfile, StarterSampleId } from './profiles'
import { starterSamples } from './profiles'
import type { SfxOutput } from './sfx'

// The starter is a real recording (CC0, see docs/assets.md): about a second of cranking that speeds up,
// the bang of the engine catching, then a fade. A light recording serves the small petrol engines and a
// heavier one the diesel and the V8; each engine type plays it at its own speed and brightness. While
// the starter turns, the cranking part loops; when the engine catches, the recording plays on from the
// catch and the synthesized engine voice takes over.

export type StarterVoice = {
  /** `isRunning` tells a catch (engine keeps running) from an abort (stopped while cranking). */
  readonly update: (isCranking: boolean, isRunning: boolean, profile: EngineSoundProfile) => void
}

export function createStarterVoice(out: SfxOutput): StarterVoice {
  const { context } = out
  const buffers = new Map<StarterSampleId, AudioBuffer>()
  for (const [id, sample] of Object.entries(starterSamples) as [
    StarterSampleId,
    (typeof starterSamples)[StarterSampleId],
  ][]) {
    fetch(`${import.meta.env.BASE_URL}${sample.url}`)
      .then((response) => response.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes))
      .then((decoded) => buffers.set(id, decoded))
      .catch((error: unknown) => console.warn(`Starter sound ${id} failed to load`, error))
  }

  let cranking: AudioBufferSourceNode | null = null
  let wasCranking = false

  const play = (profile: EngineSoundProfile, from: 'start' | 'catch'): AudioBufferSourceNode | null => {
    const { sample: id, playbackRate, lowpassHz, gain: volume } = profile.starter
    const buffer = buffers.get(id)
    if (!buffer) return null
    const sample = starterSamples[id]
    const source = context.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = playbackRate
    source.loop = from === 'start'
    source.loopStart = sample.crankLoopStartS
    source.loopEnd = sample.crankLoopEndS
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = lowpassHz
    const gain = context.createGain()
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(out.destination)
    source.start(context.currentTime, from === 'start' ? 0 : sample.catchAtS)
    return source
  }

  return {
    update(isCranking, isRunning, profile) {
      if (isCranking && !wasCranking) cranking = play(profile, 'start')
      if (!isCranking && wasCranking) {
        cranking?.stop()
        cranking = null
        if (isRunning) play(profile, 'catch')
      }
      wasCranking = isCranking
    },
  }
}

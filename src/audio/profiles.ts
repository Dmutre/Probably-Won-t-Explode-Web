import soundJson from '../data/sound.json'
import type { BlockId } from '../sim/types'

export type StarterSampleId = 'light' | 'heavy'

export type StarterSample = {
  readonly url: string
  /** Cranking section that loops while the starter turns, seconds into the recording. */
  readonly crankLoopStartS: number
  readonly crankLoopEndS: number
  /** Where the engine catches in the recording. */
  readonly catchAtS: number
}

/**
 * How one engine type sounds. The firing frequency comes from rpm and cylinders; this is the character.
 */
export type EngineSoundProfile = {
  /** Relative amplitudes of the firing frequency's harmonics. */
  readonly harmonics: readonly number[]
  /** Loudness swing from uneven firing (a cross-plane V8's burble), as a share of the level. */
  readonly lopeDepth: number
  /** Frequency of that swing as a share of the firing frequency (a V8 repeats its pattern every cycle). */
  readonly lopeShareOfFiring: number
  /** Diesel knock: a burst of high noise on every firing, as a share of the level. */
  readonly clatter: number
  readonly clatterHz: number
  readonly lowpassBaseHz: number
  readonly lowpassThrottleHz: number
  readonly gain: number
  readonly starter: {
    readonly sample: StarterSampleId
    readonly playbackRate: number
    readonly lowpassHz: number
    readonly gain: number
  }
}

export const starterSamples = soundJson.starterSamples as Readonly<Record<StarterSampleId, StarterSample>>
export const engineSoundProfiles = soundJson.engines as Readonly<Record<BlockId, EngineSoundProfile>>

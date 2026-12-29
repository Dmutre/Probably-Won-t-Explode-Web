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

/** How one engine type sounds when it starts: which recording, how fast and how bright. */
export type EngineSoundProfile = {
  readonly starter: {
    readonly sample: StarterSampleId
    readonly playbackRate: number
    readonly lowpassHz: number
    readonly gain: number
  }
}

export const starterSamples = soundJson.starterSamples as Readonly<Record<StarterSampleId, StarterSample>>
export const engineSoundProfiles = soundJson.engines as Readonly<Record<BlockId, EngineSoundProfile>>

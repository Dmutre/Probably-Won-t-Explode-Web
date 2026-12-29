import soundJson from '../data/sound.json'
import type { SfxOutput } from './sfx'

// The engine on the road is two real recordings (CC0, see docs/assets.md) of a running engine, one low
// and one high, looping and played faster as the rpm rises, with an equal-power crossfade between them.
// The firing frequency (rpm / 60 · cylinders / 2) sets the pitch, compressed by an exponent so the top of
// the rev range doesn't turn into a whine. Off the throttle (engine braking) the sound drops and muffles.

type DriveLoop = { readonly url: string; readonly fundamentalHz: number }
type DriveLoopSettings = {
  readonly low: DriveLoop
  readonly high: DriveLoop
  readonly pitchExponent: number
  readonly minPlaybackRate: number
  readonly maxPlaybackRate: number
  readonly idleGain: number
  readonly throttleGain: number
  readonly overrunGain: number
  readonly lowpassIdleHz: number
  readonly lowpassThrottleHz: number
}

const settings = soundJson.driveLoops as DriveLoopSettings
const SMOOTHING_S = 0.05

export type DriveSoundState = {
  readonly isActive: boolean
  readonly rpm: number
  readonly idleRpm: number
  readonly redlineRpm: number
  readonly throttle: number
  readonly cylinders: number
  readonly exhaustLoudnessDb: number
}

export type DriveVoice = { readonly update: (state: DriveSoundState) => void }

type Layer = { readonly loop: DriveLoop; source: AudioBufferSourceNode | null; readonly gain: GainNode }

export function createDriveVoice(out: SfxOutput): DriveVoice {
  const { context } = out
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  const master = context.createGain()
  master.gain.value = 0
  filter.connect(master).connect(out.destination)

  const layers: Layer[] = [settings.low, settings.high].map((loop) => {
    const gain = context.createGain()
    gain.gain.value = 0
    gain.connect(filter)
    const layer: Layer = { loop, source: null, gain }
    fetch(`${import.meta.env.BASE_URL}${loop.url}`)
      .then((response) => response.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        const source = context.createBufferSource()
        source.buffer = buffer
        source.loop = true
        source.connect(gain)
        source.start()
        layer.source = source
      })
      .catch((error: unknown) => console.warn(`Engine loop ${loop.url} failed to load`, error))
    return layer
  })

  return {
    update(state) {
      const now = context.currentTime
      const firingHz = Math.max(1, (state.rpm / 60) * (state.cylinders / 2))
      const revShare = Math.min(
        1,
        Math.max(0, (state.rpm - state.idleRpm) / (state.redlineRpm - state.idleRpm)),
      )
      // Equal-power crossfade: the low loop fades out as the high one fades in, without a dip in the middle.
      const shares = [Math.cos((revShare * Math.PI) / 2), Math.sin((revShare * Math.PI) / 2)]
      layers.forEach((layer, i) => {
        const rate = (firingHz / layer.loop.fundamentalHz) ** settings.pitchExponent
        const clamped = Math.min(settings.maxPlaybackRate, Math.max(settings.minPlaybackRate, rate))
        layer.source?.playbackRate.setTargetAtTime(clamped, now, SMOOTHING_S)
        layer.gain.gain.setTargetAtTime(shares[i] ?? 0, now, SMOOTHING_S)
      })

      const isOverrun = state.throttle === 0 && state.rpm > state.idleRpm * 1.2
      const level = isOverrun
        ? settings.overrunGain
        : settings.idleGain + settings.throttleGain * state.throttle
      const loudness = 10 ** (state.exhaustLoudnessDb / 40)
      master.gain.setTargetAtTime(state.isActive ? level * loudness : 0, now, SMOOTHING_S)
      const brightness = 1 + state.exhaustLoudnessDb / 10
      const lowpassHz = (settings.lowpassIdleHz + settings.lowpassThrottleHz * state.throttle) * brightness
      filter.frequency.setTargetAtTime(lowpassHz, now, SMOOTHING_S)
    },
  }
}

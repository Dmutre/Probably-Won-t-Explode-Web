import type { SfxOutput } from './sfx'

// Tyres and wind, from filtered noise: a low rumble that rises with speed, gravel hiss on loose ground, wind
// that grows with the square of speed, and the squeal of tyres sliding on tarmac. Quiet next to the engine.

export type RoadSoundState = {
  readonly speedMs: number
  /** 0–1: how much of the car rolls on loose ground. */
  readonly looseShare: number
  /** 0–1: how hard the tyres slide on tarmac. */
  readonly squeal: number
  /** 0–1: how hard the tyres slide on loose ground. */
  readonly scrape: number
}

export type RoadVoice = { readonly update: (state: RoadSoundState | null) => void }

const SMOOTHING_S = 0.08
const FULL_SPEED_MS = 40
const GAIN = { rumble: 0.16, gravel: 0.1, wind: 0.09, squeal: 0.5 } as const
/** Two close pitches beat against each other, as real tyres do. */
const SQUEAL_HZ = [830, 1180] as const

type NoiseBand = { readonly filter: BiquadFilterNode; readonly gain: GainNode }

function noiseBand(out: SfxOutput, type: BiquadFilterType, hz: number, q: number): NoiseBand {
  const { context } = out
  const source = context.createBufferSource()
  source.buffer = out.noise
  source.loop = true
  const filter = context.createBiquadFilter()
  filter.type = type
  filter.frequency.value = hz
  filter.Q.value = q
  const gain = context.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(out.destination)
  source.start()
  return { filter, gain }
}

export function createRoadVoice(out: SfxOutput): RoadVoice {
  const rumble = noiseBand(out, 'lowpass', 120, 0.7)
  const gravel = noiseBand(out, 'bandpass', 1900, 0.6)
  const wind = noiseBand(out, 'bandpass', 500, 0.5)
  const squeals = SQUEAL_HZ.map((hz) => noiseBand(out, 'bandpass', hz, 28))

  return {
    update(state) {
      const now = out.context.currentTime
      const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, SMOOTHING_S)
      const { speedMs, looseShare, squeal, scrape } = state ?? {
        speedMs: 0,
        looseShare: 0,
        squeal: 0,
        scrape: 0,
      }
      const speed = Math.min(1, Math.abs(speedMs) / FULL_SPEED_MS)
      set(rumble.gain.gain, GAIN.rumble * Math.sqrt(speed) * (0.6 + 0.8 * looseShare))
      set(rumble.filter.frequency, 90 + 260 * speed)
      set(gravel.gain.gain, GAIN.gravel * Math.min(1, looseShare * speed * 1.4 + scrape * 0.8))
      set(wind.gain.gain, GAIN.wind * speed ** 2)
      set(wind.filter.frequency, 350 + 650 * speed)
      squeals.forEach((band, i) => {
        set(band.gain.gain, GAIN.squeal * squeal)
        set(band.filter.frequency, (SQUEAL_HZ[i] ?? 1000) * (0.9 + 0.2 * squeal))
      })
    },
  }
}

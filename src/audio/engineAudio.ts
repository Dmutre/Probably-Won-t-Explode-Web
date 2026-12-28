import { create } from 'zustand'
import { burst, type SfxOutput, thump } from './sfx'
import { createStarterVoice, type StarterVoice } from './starterSound'

// Engine sound synthesized in the browser (GDD: "Engine sound: synthesized, driven by rpm").
// The fundamental is the firing frequency: rpm / 60 revolutions a second, and a four-stroke cylinder
// fires every second revolution, so cylinders / 2 firings per revolution.

const MASTER_VOLUME = 0.5
const IDLE_GAIN = 0.07
const THROTTLE_GAIN = 0.2
const SMOOTHING_S = 0.04

type EngineVoice = {
  readonly firing: OscillatorNode
  readonly harmonic: OscillatorNode
  readonly filter: BiquadFilterNode
  readonly gain: GainNode
}

let output: SfxOutput | null = null
let master: GainNode | null = null
let voice: EngineVoice | null = null
let starter: StarterVoice | null = null
let wasCranking = false

export const useAudioSettings = create<{ isMuted: boolean; toggleMute: () => void }>((set, get) => ({
  isMuted: false,
  toggleMute: () => {
    const isMuted = !get().isMuted
    if (master && output)
      master.gain.setTargetAtTime(isMuted ? 0 : MASTER_VOLUME, output.context.currentTime, 0.05)
    set({ isMuted })
  },
}))

/** Browsers only allow sound after a user gesture; call this from the first click. */
export function unlockAudio(): void {
  if (output) {
    void output.context.resume()
    return
  }
  const context = new AudioContext()
  master = context.createGain()
  master.gain.value = useAudioSettings.getState().isMuted ? 0 : MASTER_VOLUME
  master.connect(context.destination)
  output = { context, destination: master, noise: whiteNoise(context, 2) }
  voice = createEngineVoice(context, master)
  starter = createStarterVoice(output)
}

function whiteNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

function createEngineVoice(ctx: AudioContext, destination: AudioNode): EngineVoice {
  const gain = ctx.createGain()
  gain.gain.value = 0
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 4
  filter.connect(gain)
  gain.connect(destination)

  const firing = ctx.createOscillator()
  firing.type = 'sawtooth'
  firing.connect(filter)
  const harmonic = ctx.createOscillator()
  harmonic.type = 'square'
  const harmonicGain = ctx.createGain()
  harmonicGain.gain.value = 0.35
  harmonic.connect(harmonicGain)
  harmonicGain.connect(filter)

  for (const oscillator of [firing, harmonic]) oscillator.start()
  return { firing, harmonic, filter, gain }
}

export type EngineSoundState = {
  readonly rpm: number
  readonly throttle: number
  readonly cylinders: number
  readonly isRunning: boolean
  readonly isCranking: boolean
  /** Crank speed while the starter turns it. */
  readonly starterRpm: number
  /** Extra loudness of the exhaust over a muffler, dB. */
  readonly exhaustLoudnessDb: number
}

export function updateEngineSound(state: EngineSoundState): void {
  if (!output || !voice) return
  const now = output.context.currentTime
  const firingHz = Math.max(1, (state.rpm / 60) * (state.cylinders / 2))
  // A louder exhaust is also brighter: less muffling of the high harmonics.
  const brightness = 1 + state.exhaustLoudnessDb / 10
  const level = state.isRunning && !state.isCranking ? IDLE_GAIN + THROTTLE_GAIN * state.throttle : 0
  const loudness = 10 ** (state.exhaustLoudnessDb / 40)

  voice.firing.frequency.setTargetAtTime(firingHz, now, SMOOTHING_S)
  voice.harmonic.frequency.setTargetAtTime(firingHz / 2, now, SMOOTHING_S)
  voice.filter.frequency.setTargetAtTime((300 + 2200 * state.throttle) * brightness, now, SMOOTHING_S)
  voice.gain.gain.setTargetAtTime(level * loudness, now, SMOOTHING_S)

  starter?.update(state.isCranking, state.cylinders, state.starterRpm)
  // The first firings as it catches: a cough from the exhaust before the engine voice takes over.
  if (wasCranking && !state.isCranking && state.isRunning) {
    burst(output, { durationS: 0.12, filterHz: 800, volume: 0.45 })
    burst(output, { durationS: 0.1, filterHz: 650, volume: 0.35, delayS: 0.11 })
  }
  wasCranking = state.isCranking
}

/** A misfire: the unburnt mixture pops in the exhaust. */
export function playBackfire(): void {
  if (output) burst(output, { durationS: 0.09, filterHz: 700, volume: 0.6 })
}

export function playExplosion(): void {
  if (!output) return
  burst(output, { durationS: 1.6, filterHz: 3000, volume: 1, sweepToHz: 80 })
  thump(output, 70, 25, 1.2, 0.9)
}

/** A part landing in its socket. */
export function playClunk(): void {
  if (!output) return
  thump(output, 160, 60, 0.14, 0.5)
  burst(output, { durationS: 0.04, filterHz: 2500, volume: 0.15 })
}

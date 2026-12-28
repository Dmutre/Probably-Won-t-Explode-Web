import { create } from 'zustand'

// Engine sound synthesized in the browser (GDD: "Engine sound: synthesized, driven by rpm").
// The fundamental is the firing frequency: rpm / 60 revolutions a second, and a four-stroke cylinder
// fires every second revolution, so cylinders / 2 firings per revolution.

const MASTER_VOLUME = 0.5
const IDLE_GAIN = 0.07
const THROTTLE_GAIN = 0.2
const STARTER_WHINE_HZ = 720
/** How deep the starter's pitch dips on every compression stroke, as a share of its pitch. */
const COMPRESSION_DIP_SHARE = 0.22
const SMOOTHING_S = 0.04

type EngineVoice = {
  readonly firing: OscillatorNode
  readonly harmonic: OscillatorNode
  readonly starter: OscillatorNode
  readonly starterGain: GainNode
  readonly filter: BiquadFilterNode
  readonly gain: GainNode
}

let context: AudioContext | null = null
let master: GainNode | null = null
let voice: EngineVoice | null = null
let noise: AudioBuffer | null = null

export const useAudioSettings = create<{ isMuted: boolean; toggleMute: () => void }>((set, get) => ({
  isMuted: false,
  toggleMute: () => {
    const isMuted = !get().isMuted
    if (master && context) master.gain.setTargetAtTime(isMuted ? 0 : MASTER_VOLUME, context.currentTime, 0.05)
    set({ isMuted })
  },
}))

/** Browsers only allow sound after a user gesture; call this from the first click. */
export function unlockAudio(): void {
  if (context) {
    void context.resume()
    return
  }
  context = new AudioContext()
  master = context.createGain()
  master.gain.value = useAudioSettings.getState().isMuted ? 0 : MASTER_VOLUME
  master.connect(context.destination)
  noise = whiteNoise(context, 2)
  voice = createEngineVoice(context, master)
}

function whiteNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

function createEngineVoice(ctx: AudioContext, output: AudioNode): EngineVoice {
  const gain = ctx.createGain()
  gain.gain.value = 0
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 4
  filter.connect(gain)
  gain.connect(output)

  const firing = ctx.createOscillator()
  firing.type = 'sawtooth'
  firing.connect(filter)
  const harmonic = ctx.createOscillator()
  harmonic.type = 'square'
  const harmonicGain = ctx.createGain()
  harmonicGain.gain.value = 0.35
  harmonic.connect(harmonicGain)
  harmonicGain.connect(filter)

  const starter = ctx.createOscillator()
  // An electric motor's whine through a gearbox: a bright sawtooth, softened by a lowpass.
  starter.type = 'sawtooth'
  starter.frequency.value = STARTER_WHINE_HZ
  const starterFilter = ctx.createBiquadFilter()
  starterFilter.type = 'lowpass'
  starterFilter.frequency.value = 1800
  const starterGain = ctx.createGain()
  starterGain.gain.value = 0
  starter.connect(starterFilter)
  starterFilter.connect(starterGain)
  starterGain.connect(output)

  for (const oscillator of [firing, harmonic, starter]) oscillator.start()
  return { firing, harmonic, starter, starterGain, filter, gain }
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
  if (!context || !voice) return
  const now = context.currentTime
  const firingHz = Math.max(1, (state.rpm / 60) * (state.cylinders / 2))
  // A louder exhaust is also brighter: less muffling of the high harmonics.
  const brightness = 1 + state.exhaustLoudnessDb / 10
  const level = state.isRunning && !state.isCranking ? IDLE_GAIN + THROTTLE_GAIN * state.throttle : 0
  const loudness = 10 ** (state.exhaustLoudnessDb / 40)

  voice.firing.frequency.setTargetAtTime(firingHz, now, SMOOTHING_S)
  voice.harmonic.frequency.setTargetAtTime(firingHz / 2, now, SMOOTHING_S)
  voice.filter.frequency.setTargetAtTime((300 + 2200 * state.throttle) * brightness, now, SMOOTHING_S)
  voice.gain.gain.setTargetAtTime(level * loudness, now, SMOOTHING_S)
  updateStarter(state, now)
}

let nextCompressionAt = 0
let wasCranking = false

/**
 * Cranking: each cylinder's compression stroke loads the starter, so its whine dips and the engine
 * chugs at the compression rate (starter rpm / 60 × cylinders / 2). When it catches, a short cough.
 */
function updateStarter(state: EngineSoundState, now: number): void {
  if (!voice) return
  voice.starterGain.gain.setTargetAtTime(state.isCranking ? 0.05 : 0, now, 0.02)
  if (wasCranking && !state.isCranking && state.isRunning) playCatch()
  wasCranking = state.isCranking
  if (!state.isCranking) {
    nextCompressionAt = now
    return
  }
  if (now < nextCompressionAt) return
  const compressionsPerS = (state.starterRpm / 60) * Math.max(1, state.cylinders / 2)
  const intervalS = 1 / compressionsPerS
  const dipped = STARTER_WHINE_HZ * (1 - COMPRESSION_DIP_SHARE)
  voice.starter.frequency.cancelScheduledValues(now)
  voice.starter.frequency.setValueAtTime(STARTER_WHINE_HZ, now)
  voice.starter.frequency.linearRampToValueAtTime(dipped, now + intervalS * 0.35)
  voice.starter.frequency.linearRampToValueAtTime(STARTER_WHINE_HZ, now + intervalS * 0.9)
  burst(Math.min(0.12, intervalS * 0.8), 350, 0.35)
  thump(95, 55, Math.min(0.1, intervalS * 0.7), 0.25)
  nextCompressionAt = now + intervalS
}

/** The first firings as the engine catches. */
function playCatch(): void {
  burst(0.18, 900, 0.5)
  thump(120, 50, 0.2, 0.45)
}

/** A short burst of filtered noise. */
function burst(durationS: number, filterHz: number, volume: number, sweepToHz?: number): void {
  if (!context || !master || !noise) return
  const now = context.currentTime
  const source = context.createBufferSource()
  source.buffer = noise
  const filter = context.createBiquadFilter()
  filter.type = sweepToHz ? 'lowpass' : 'bandpass'
  filter.frequency.setValueAtTime(filterHz, now)
  if (sweepToHz) filter.frequency.exponentialRampToValueAtTime(sweepToHz, now + durationS)
  const gain = context.createGain()
  gain.gain.setValueAtTime(volume, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationS)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(master)
  source.start(now)
  source.stop(now + durationS)
}

function thump(fromHz: number, toHz: number, durationS: number, volume: number): void {
  if (!context || !master) return
  const now = context.currentTime
  const oscillator = context.createOscillator()
  oscillator.frequency.setValueAtTime(fromHz, now)
  oscillator.frequency.exponentialRampToValueAtTime(toHz, now + durationS)
  const gain = context.createGain()
  gain.gain.setValueAtTime(volume, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationS)
  oscillator.connect(gain)
  gain.connect(master)
  oscillator.start(now)
  oscillator.stop(now + durationS)
}

/** A misfire: the unburnt mixture pops in the exhaust. */
export function playBackfire(): void {
  burst(0.09, 700, 0.6)
}

export function playExplosion(): void {
  burst(1.6, 3000, 1, 80)
  thump(70, 25, 1.2, 0.9)
}

/** A part landing in its socket. */
export function playClunk(): void {
  thump(160, 60, 0.14, 0.5)
  burst(0.04, 2500, 0.15)
}

import { create } from 'zustand'
import type { BlockId } from '../sim/types'
import { type EngineSoundProfile, engineSoundProfiles } from './profiles'
import { burst, type SfxOutput, thump } from './sfx'
import { createStarterVoice, type StarterVoice } from './starterSound'

// Engine sound synthesized in the browser (GDD: "Engine sound: synthesized, driven by rpm").
// The fundamental is the firing frequency: rpm / 60 revolutions a second, and a four-stroke cylinder
// fires every second revolution, so cylinders / 2 firings per revolution. Each engine type adds its own
// character from src/data/sound.json: its harmonics, a V8's uneven-firing burble, a diesel's knock.

const MASTER_VOLUME = 0.5
const IDLE_GAIN = 0.07
const THROTTLE_GAIN = 0.2
const SMOOTHING_S = 0.04
/** Switched off, the crank still pumps air as it coasts down: a quieter, falling putter. */
const COAST_GAIN = 0.05

type EngineVoice = {
  readonly firing: OscillatorNode
  readonly filter: BiquadFilterNode
  readonly gain: GainNode
  /** Amplitude modulation for the burble: an LFO added onto the main gain. */
  readonly lope: OscillatorNode
  readonly lopeDepth: GainNode
  /** Diesel knock: band-passed noise whose gain pulses at the firing frequency. */
  readonly clatterPulse: OscillatorNode
  readonly clatterPulseDepth: GainNode
  readonly clatterGain: GainNode
  readonly clatterFilter: BiquadFilterNode
}

let output: SfxOutput | null = null
let master: GainNode | null = null
let voice: EngineVoice | null = null
let starter: StarterVoice | null = null
let currentProfile: BlockId | null = null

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
  voice = createEngineVoice(output)
  starter = createStarterVoice(output)
}

function whiteNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

function createEngineVoice(out: SfxOutput): EngineVoice {
  const ctx = out.context
  const gain = ctx.createGain()
  gain.gain.value = 0
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 3
  filter.connect(gain).connect(out.destination)

  const firing = ctx.createOscillator()
  firing.connect(filter)

  const lope = ctx.createOscillator()
  const lopeDepth = ctx.createGain()
  lopeDepth.gain.value = 0
  lope.connect(lopeDepth).connect(gain.gain)

  const clatterSource = ctx.createBufferSource()
  clatterSource.buffer = out.noise
  clatterSource.loop = true
  const clatterFilter = ctx.createBiquadFilter()
  clatterFilter.type = 'bandpass'
  clatterFilter.Q.value = 2.5
  const clatterGain = ctx.createGain()
  clatterGain.gain.value = 0
  clatterSource.connect(clatterFilter).connect(clatterGain).connect(out.destination)
  const clatterPulse = ctx.createOscillator()
  clatterPulse.type = 'square'
  const clatterPulseDepth = ctx.createGain()
  clatterPulseDepth.gain.value = 0
  clatterPulse.connect(clatterPulseDepth).connect(clatterGain.gain)

  for (const source of [firing, lope, clatterSource, clatterPulse]) source.start()
  return {
    firing,
    filter,
    gain,
    lope,
    lopeDepth,
    clatterPulse,
    clatterPulseDepth,
    clatterGain,
    clatterFilter,
  }
}

/** The firing waveform from the profile's harmonics (no DC term). */
function applyProfile(ctx: AudioContext, target: EngineVoice, profile: EngineSoundProfile): void {
  const real = new Float32Array(profile.harmonics.length + 1)
  const imag = new Float32Array([0, ...profile.harmonics])
  target.firing.setPeriodicWave(ctx.createPeriodicWave(real, imag))
  target.clatterFilter.frequency.value = profile.clatterHz
}

export type EngineSoundState = {
  readonly block: BlockId
  readonly rpm: number
  readonly throttle: number
  readonly cylinders: number
  readonly isRunning: boolean
  readonly isCranking: boolean
  readonly idleRpm: number
  /** Extra loudness of the exhaust over a muffler, dB. */
  readonly exhaustLoudnessDb: number
}

export function updateEngineSound(state: EngineSoundState): void {
  if (!output || !voice) return
  const { context } = output
  const now = context.currentTime
  const profile = engineSoundProfiles[state.block]
  if (currentProfile !== state.block) {
    applyProfile(context, voice, profile)
    currentProfile = state.block
  }

  const firingHz = Math.max(1, (state.rpm / 60) * (state.cylinders / 2))
  // A louder exhaust is also brighter: less muffling of the high harmonics.
  const brightness = 1 + state.exhaustLoudnessDb / 10
  const baseLevel = state.isCranking
    ? 0
    : state.isRunning
      ? IDLE_GAIN + THROTTLE_GAIN * state.throttle
      : COAST_GAIN * Math.min(1, state.rpm / state.idleRpm)
  const level = baseLevel * profile.gain * 10 ** (state.exhaustLoudnessDb / 40)
  const cutoffHz = (profile.lowpassBaseHz + profile.lowpassThrottleHz * state.throttle) * brightness

  voice.firing.frequency.setTargetAtTime(firingHz, now, SMOOTHING_S)
  voice.filter.frequency.setTargetAtTime(cutoffHz, now, SMOOTHING_S)
  voice.gain.gain.setTargetAtTime(level, now, SMOOTHING_S)
  voice.lope.frequency.setTargetAtTime(firingHz * profile.lopeShareOfFiring, now, SMOOTHING_S)
  voice.lopeDepth.gain.setTargetAtTime(level * profile.lopeDepth, now, SMOOTHING_S)
  // The pulse swings ±depth around the base, so the knock opens and closes on every firing.
  const clatterLevel = state.isRunning && !state.isCranking ? level * profile.clatter : 0
  voice.clatterPulse.frequency.setTargetAtTime(firingHz, now, SMOOTHING_S)
  voice.clatterGain.gain.setTargetAtTime(clatterLevel, now, SMOOTHING_S)
  voice.clatterPulseDepth.gain.setTargetAtTime(clatterLevel, now, SMOOTHING_S)

  starter?.update(state.isCranking, state.isRunning, profile)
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

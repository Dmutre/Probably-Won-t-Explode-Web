import { create } from 'zustand'
import type { BlockId } from '../sim/types'
import { createDriveVoice, type DriveVoice } from './driveSound'
import { engineSoundProfiles } from './profiles'
import { createRoadVoice, type RoadSoundState, type RoadVoice } from './roadSound'
import { burst, type SfxOutput, thump } from './sfx'
import { createStarterVoice, type StarterVoice } from './starterSound'

// Engine sound synthesized in the browser (GDD: "Engine sound: synthesized, driven by rpm").
// The fundamental is the firing frequency: rpm / 60 revolutions a second, and a four-stroke cylinder
// fires every second revolution, so cylinders / 2 firings per revolution. A sawtooth at that frequency
// plus a square an octave below, through a lowpass that opens with the throttle. The engine type changes
// the pitch through the firing frequency; the starter recording differs per type (src/data/sound.json).

const MASTER_VOLUME = 0.5
const IDLE_GAIN = 0.07
const THROTTLE_GAIN = 0.2
const SMOOTHING_S = 0.04
/** Switched off, the crank still pumps air as it coasts down: a quieter, falling putter. */
const COAST_GAIN = 0.05
const SUB_OCTAVE_GAIN = 0.35
const LOWPASS_BASE_HZ = 300
const LOWPASS_THROTTLE_HZ = 2200

type EngineVoice = {
  readonly firing: OscillatorNode
  readonly subOctave: OscillatorNode
  readonly filter: BiquadFilterNode
  readonly gain: GainNode
}

let output: SfxOutput | null = null
let master: GainNode | null = null
let voice: EngineVoice | null = null
let starter: StarterVoice | null = null
let drive: DriveVoice | null = null
let road: RoadVoice | null = null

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
  drive = createDriveVoice(output)
  road = createRoadVoice(output)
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
  filter.connect(gain).connect(destination)

  const firing = ctx.createOscillator()
  firing.type = 'sawtooth'
  firing.connect(filter)
  const subOctave = ctx.createOscillator()
  subOctave.type = 'square'
  const subGain = ctx.createGain()
  subGain.gain.value = SUB_OCTAVE_GAIN
  subOctave.connect(subGain).connect(filter)

  for (const oscillator of [firing, subOctave]) oscillator.start()
  return { firing, subOctave, filter, gain }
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
  readonly redlineRpm: number
  /** On the road the recorded engine plays; on the stand, the synthesized one. */
  readonly isDriving: boolean
}

export function updateEngineSound(state: EngineSoundState): void {
  if (!output || !voice) return
  const now = output.context.currentTime
  const firingHz = Math.max(1, (state.rpm / 60) * (state.cylinders / 2))
  // A louder exhaust is also brighter: less muffling of the high harmonics.
  const brightness = 1 + state.exhaustLoudnessDb / 10
  const baseLevel = state.isCranking
    ? 0
    : state.isRunning
      ? IDLE_GAIN + THROTTLE_GAIN * state.throttle
      : COAST_GAIN * Math.min(1, state.rpm / state.idleRpm)
  const level = state.isDriving ? 0 : baseLevel * 10 ** (state.exhaustLoudnessDb / 40)

  voice.firing.frequency.setTargetAtTime(firingHz, now, SMOOTHING_S)
  voice.subOctave.frequency.setTargetAtTime(firingHz / 2, now, SMOOTHING_S)
  voice.filter.frequency.setTargetAtTime(
    (LOWPASS_BASE_HZ + LOWPASS_THROTTLE_HZ * state.throttle) * brightness,
    now,
    SMOOTHING_S,
  )
  voice.gain.gain.setTargetAtTime(level, now, SMOOTHING_S)

  starter?.update(state.isCranking, state.isRunning, engineSoundProfiles[state.block])
  drive?.update({
    isActive: state.isDriving && state.isRunning,
    rpm: state.rpm,
    idleRpm: state.idleRpm,
    redlineRpm: state.redlineRpm,
    throttle: state.throttle,
    cylinders: state.cylinders,
    exhaustLoudnessDb: state.exhaustLoudnessDb,
  })
}

/** Tyres and wind while driving; `null` fades them out when the car is left. */
export function updateRoadSound(state: RoadSoundState | null): void {
  road?.update(state)
}

/** The car landing on its springs, 0–1. */
export function playLanding(strength: number): void {
  if (!output) return
  thump(output, 90, 38, 0.18, 0.5 * strength)
  burst(output, { durationS: 0.08, filterHz: 900, volume: 0.2 * strength })
}

/** The engine dies: a few last uneven strokes, each lower and further apart, and the car's tin rattles. */
export function playStall(): void {
  if (!output) return
  const strokes = [0, 0.09, 0.21, 0.37]
  strokes.forEach((delayS, i) => {
    if (!output) return
    const share = 1 - i / strokes.length
    thump(output, 75 - i * 10, 30, 0.13, 0.55 * share, delayS)
    burst(output, { durationS: 0.06, filterHz: 1400, volume: 0.12 * share, delayS })
  })
}

/** Gear teeth that refuse to mesh: a fast metallic rattle. */
export function playGearGrind(): void {
  if (!output) return
  const teeth = 14
  for (let i = 0; i < teeth; i++)
    burst(output, { durationS: 0.03, filterHz: i % 2 ? 2300 : 3100, volume: 0.35, delayS: i * 0.022 })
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

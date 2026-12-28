import { burst, type SfxOutput, thump } from './sfx'

// The starter, as it sounds on a real car: the solenoid clacks in, the electric motor whines through its
// reduction gear and brushes hiss, and every compression stroke loads it so the pitch sags and the motor
// groans ("rrr-rrr-rrr"). A tired battery sags the pitch the longer you crank. When the engine catches,
// the solenoid clacks out and the engine voice takes over as rpm climbs.

const MOTOR_HZ = 165
/** The reduction gear sings at a multiple of the motor's pitch. */
const GEAR_MESH_RATIO = 3.3
const MOTOR_GAIN = 0.05
const GEAR_GAIN = 0.022
const BRUSH_GAIN = 0.012
/** How far the pitch sags on a compression stroke, and how much louder the loaded motor gets. */
const COMPRESSION_SAG_SHARE = 0.28
const COMPRESSION_GROAN_SHARE = 0.6
/** Pitch lost per second of cranking as the battery voltage drops. */
const BATTERY_SAG_PER_S = 0.05
const MAX_BATTERY_SAG_SHARE = 0.25

export type StarterVoice = {
  readonly update: (isCranking: boolean, cylinders: number, starterRpm: number) => void
}

export function createStarterVoice(out: SfxOutput): StarterVoice {
  const { context } = out
  const bus = context.createGain()
  bus.gain.value = 0
  bus.connect(out.destination)

  const motor = context.createOscillator()
  motor.type = 'square'
  const motorFilter = context.createBiquadFilter()
  motorFilter.type = 'bandpass'
  motorFilter.frequency.value = 700
  motorFilter.Q.value = 0.8
  const motorGain = context.createGain()
  motorGain.gain.value = MOTOR_GAIN
  motor.connect(motorFilter).connect(motorGain).connect(bus)

  const gear = context.createOscillator()
  gear.type = 'sawtooth'
  const gearFilter = context.createBiquadFilter()
  gearFilter.type = 'lowpass'
  gearFilter.frequency.value = 2400
  const gearGain = context.createGain()
  gearGain.gain.value = GEAR_GAIN
  gear.connect(gearFilter).connect(gearGain).connect(bus)

  const brushes = context.createBufferSource()
  brushes.buffer = out.noise
  brushes.loop = true
  const brushFilter = context.createBiquadFilter()
  brushFilter.type = 'highpass'
  brushFilter.frequency.value = 3500
  const brushGain = context.createGain()
  brushGain.gain.value = BRUSH_GAIN
  brushes.connect(brushFilter).connect(brushGain).connect(bus)

  for (const source of [motor, gear, brushes]) source.start()

  let wasCranking = false
  let crankStartedAt = 0
  let nextCompressionAt = 0

  const setPitch = (hz: number, at: number) => {
    motor.frequency.setValueAtTime(hz, at)
    gear.frequency.setValueAtTime(hz * GEAR_MESH_RATIO, at)
  }
  const rampPitch = (hz: number, at: number) => {
    motor.frequency.linearRampToValueAtTime(hz, at)
    gear.frequency.linearRampToValueAtTime(hz * GEAR_MESH_RATIO, at)
  }

  const solenoidClack = (volume: number) => {
    thump(out, 420, 140, 0.05, volume)
    burst(out, { durationS: 0.03, filterHz: 4000, volume: volume * 0.8, filterType: 'highpass' })
  }

  return {
    update(isCranking, cylinders, starterRpm) {
      const now = context.currentTime
      if (isCranking && !wasCranking) {
        solenoidClack(0.5)
        crankStartedAt = now
        nextCompressionAt = now + 0.06
        bus.gain.cancelScheduledValues(now)
        bus.gain.setTargetAtTime(1, now, 0.03)
      }
      if (!isCranking && wasCranking) {
        solenoidClack(0.35)
        bus.gain.cancelScheduledValues(now)
        bus.gain.setTargetAtTime(0, now, 0.05)
      }
      wasCranking = isCranking
      if (!isCranking || now < nextCompressionAt) return

      // One compression stroke every two revolutions per cylinder: rpm / 60 × cylinders / 2 a second.
      const intervalS = 1 / ((starterRpm / 60) * Math.max(0.5, cylinders / 2))
      const batterySag = Math.min(MAX_BATTERY_SAG_SHARE, (now - crankStartedAt) * BATTERY_SAG_PER_S)
      const freeHz = MOTOR_HZ * (1 - batterySag)
      const loadedHz = freeHz * (1 - COMPRESSION_SAG_SHARE)

      for (const param of [motor.frequency, gear.frequency]) param.cancelScheduledValues(now)
      setPitch(freeHz, now)
      rampPitch(loadedHz, now + intervalS * 0.4)
      rampPitch(freeHz, now + intervalS * 0.95)
      motorGain.gain.cancelScheduledValues(now)
      motorGain.gain.setValueAtTime(MOTOR_GAIN, now)
      motorGain.gain.linearRampToValueAtTime(
        MOTOR_GAIN * (1 + COMPRESSION_GROAN_SHARE),
        now + intervalS * 0.4,
      )
      motorGain.gain.linearRampToValueAtTime(MOTOR_GAIN, now + intervalS * 0.95)
      // Air squeezed and let out through the valves: a soft chuff on every stroke.
      burst(out, {
        durationS: Math.min(0.14, intervalS * 0.8),
        filterHz: 260,
        volume: 0.22,
        filterType: 'lowpass',
      })
      nextCompressionAt = now + intervalS
    },
  }
}

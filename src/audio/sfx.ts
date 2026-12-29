// One-shot sounds built from noise and sine sweeps. Shared by the engine and the starter.

export type SfxOutput = {
  readonly context: AudioContext
  readonly destination: AudioNode
  readonly noise: AudioBuffer
}

type BurstOptions = {
  readonly durationS: number
  readonly filterHz: number
  readonly volume: number
  readonly filterType?: BiquadFilterType
  /** Sweep the filter to this frequency over the burst (an explosion's rumble falling away). */
  readonly sweepToHz?: number
  readonly delayS?: number
}

/** A short burst of filtered noise: pops, puffs, clacks, the boom of an explosion. */
export function burst(out: SfxOutput, options: BurstOptions): void {
  const start = out.context.currentTime + (options.delayS ?? 0)
  const end = start + options.durationS
  const source = out.context.createBufferSource()
  source.buffer = out.noise
  const filter = out.context.createBiquadFilter()
  filter.type = options.filterType ?? (options.sweepToHz ? 'lowpass' : 'bandpass')
  filter.frequency.setValueAtTime(options.filterHz, start)
  if (options.sweepToHz) filter.frequency.exponentialRampToValueAtTime(options.sweepToHz, end)
  const gain = out.context.createGain()
  gain.gain.setValueAtTime(options.volume, start)
  gain.gain.exponentialRampToValueAtTime(0.001, end)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(out.destination)
  source.start(start)
  source.stop(end)
}

/** A falling sine: the body of a thump or a clunk. */
export function thump(
  out: SfxOutput,
  fromHz: number,
  toHz: number,
  durationS: number,
  volume: number,
  delayS = 0,
): void {
  const now = out.context.currentTime + delayS
  const oscillator = out.context.createOscillator()
  oscillator.frequency.setValueAtTime(fromHz, now)
  oscillator.frequency.exponentialRampToValueAtTime(toHz, now + durationS)
  const gain = out.context.createGain()
  gain.gain.setValueAtTime(volume, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationS)
  oscillator.connect(gain)
  gain.connect(out.destination)
  oscillator.start(now)
  oscillator.stop(now + durationS)
}

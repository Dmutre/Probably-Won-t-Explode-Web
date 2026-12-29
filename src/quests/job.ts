// One job from taking it to being paid. Pure, like src/sim: the world tells it what the car does each step.

export type JobId = 'milk' | 'medicine' | 'planks' | 'antenna' | 'goat' | 'pump' | 'race'
export type JobKind = 'speed' | 'haul' | 'careful'
export type ClientId = 'halya' | 'zoya' | 'max'
export type CargoKind = 'milk' | 'medicine' | 'planks' | 'antenna' | 'goat' | 'pump'

/** What the cargo puts up with before it spills, breaks or panics. */
export type Fragility = {
  /** Friction holds the cargo up to this acceleration; past it, it slides. */
  readonly calmMs2: number
  /** Vertical kicks smaller than this, per physics step, don't matter. */
  readonly joltMs: number
  /** All the sliding and kicking it survives, as a speed change. */
  readonly toleranceMs: number
  readonly maxSpeedKmh: number | null
}

export type JobSpec = {
  readonly id: JobId
  readonly kind: JobKind
  readonly client: ClientId
  readonly cargo: CargoKind | null
  readonly cargoKg: number
  readonly payWashers: number
  /** Places to stop at, in order; the last one is the delivery. */
  readonly stops: readonly { readonly x: number; readonly z: number }[]
  /** Faster than this earns the time bonus. */
  readonly parTimeS: number
  /** Later than this the job is lost. */
  readonly limitTimeS: number | null
  /** The finish counts at any speed: a race, not a delivery. */
  readonly isFlyingFinish?: boolean
  readonly fragility: Fragility | null
}

export type JobFailure = 'late' | 'cargo' | 'breakdown'

export type JobRun = {
  readonly status: 'driving' | 'done' | JobFailure
  readonly stopIndex: number
  /** The clock starts when the car first moves. */
  readonly timeS: number
  readonly hasMoved: boolean
  readonly stalls: number
  /** Driven on the manual the whole way so far. */
  readonly isAllManual: boolean
  /** 1 = whole, 0 = nothing left to deliver. */
  readonly cargoShare: number
}

export type JobStep = {
  readonly x: number
  readonly z: number
  readonly speedKmh: number
  /** Along and across the car together. */
  readonly accelerationMs2: number
  /** Change of vertical speed in this step. */
  readonly joltMs: number
  readonly isManual: boolean
  readonly hasStalled: boolean
  readonly hasBrokenDown: boolean
}

export const STOP_RADIUS_M = 6
const STANDING_KMH = 2
const MOVING_KMH = 1
/** An animal above its speed limit panics this fast, share of its calm per second. */
const PANIC_PER_S = 0.12

export const NEW_RUN: JobRun = {
  status: 'driving',
  stopIndex: 0,
  timeS: 0,
  hasMoved: false,
  stalls: 0,
  isAllManual: true,
  cargoShare: 1,
}

/** Share of the cargo lost in one step: Δv it slides or is thrown, over what it survives. */
export function cargoLoss(fragility: Fragility, step: JobStep, dtS: number): number {
  const slideMs = Math.max(0, step.accelerationMs2 - fragility.calmMs2) * dtS
  const kickMs = Math.max(0, Math.abs(step.joltMs) - fragility.joltMs)
  const isPanicking = fragility.maxSpeedKmh !== null && step.speedKmh > fragility.maxSpeedKmh
  return (slideMs + kickMs) / fragility.toleranceMs + (isPanicking ? PANIC_PER_S * dtS : 0)
}

function hasReachedStop(job: JobSpec, stopIndex: number, step: JobStep): boolean {
  const stop = job.stops[stopIndex]
  if (!stop) return false
  const isLast = stopIndex === job.stops.length - 1
  if (isLast && job.isFlyingFinish) return step.z >= stop.z
  return Math.hypot(step.x - stop.x, step.z - stop.z) <= STOP_RADIUS_M && step.speedKmh < STANDING_KMH
}

export function stepJob(job: JobSpec, run: JobRun, step: JobStep, dtS: number): JobRun {
  if (run.status !== 'driving') return run
  const hasMoved = run.hasMoved || step.speedKmh > MOVING_KMH
  const loss = job.fragility ? cargoLoss(job.fragility, step, dtS) : 0
  const next: JobRun = {
    ...run,
    hasMoved,
    timeS: hasMoved ? run.timeS + dtS : 0,
    // Parked at the start the player may still choose the gearbox.
    isAllManual: hasMoved ? run.isAllManual && step.isManual : true,
    stalls: run.stalls + (step.hasStalled ? 1 : 0),
    cargoShare: Math.max(0, run.cargoShare - loss),
  }
  if (step.hasBrokenDown) return { ...next, status: 'breakdown' }
  if (next.cargoShare === 0) return { ...next, status: 'cargo' }
  if (job.limitTimeS !== null && next.timeS > job.limitTimeS) return { ...next, status: 'late' }
  if (!hasReachedStop(job, next.stopIndex, step)) return next
  const stopIndex = next.stopIndex + 1
  return { ...next, stopIndex, status: stopIndex === job.stops.length ? 'done' : 'driving' }
}

export type PayLine = 'job' | 'onTime' | 'intact' | 'noStall'
export type PayRules = { readonly repeatPayShare: number; readonly bonusShare: number }

/** Cargo counts as whole down to here. */
const INTACT_SHARE = 0.9

/** What a finished job pays, line by line. Nobody stalls an automatic, so that bonus is for the clutch. */
export function jobPay(
  job: JobSpec,
  run: JobRun,
  isRepeat: boolean,
  rules: PayRules,
): readonly { readonly line: PayLine; readonly washers: number }[] {
  if (run.status !== 'done') return []
  const base = Math.round(job.payWashers * (isRepeat ? rules.repeatPayShare : 1))
  const bonus = Math.round(base * rules.bonusShare)
  const pay: { line: PayLine; washers: number }[] = [{ line: 'job', washers: base }]
  if (run.timeS <= job.parTimeS) pay.push({ line: 'onTime', washers: bonus })
  if (job.fragility && run.cargoShare >= INTACT_SHARE) pay.push({ line: 'intact', washers: bonus })
  if (run.isAllManual && run.stalls === 0) pay.push({ line: 'noStall', washers: bonus })
  return pay
}

/** Jobs open one after another: everything finished, plus the first one that isn't. */
export function openJobs(jobs: readonly JobSpec[], finished: readonly JobId[]): readonly JobSpec[] {
  const next = jobs.findIndex((job) => !finished.includes(job.id))
  return next === -1 ? jobs : jobs.slice(0, next + 1)
}

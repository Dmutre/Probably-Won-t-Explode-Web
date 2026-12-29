import { create } from 'zustand'
import { economy, jobs } from '../data'
import {
  type JobId,
  type JobRun,
  type JobSpec,
  type JobStep,
  jobPay,
  NEW_RUN,
  type PayLine,
  stepJob,
} from '../quests/job'
import { useCareerStore } from './careerStore'
import { useGameStore } from './gameStore'

// The job in hand: chosen in the garage, driven on the road, paid at the last stop.

type JobStore = {
  /** Looked at in the garage's list. */
  readonly selected: JobId | null
  /** Being driven right now. */
  readonly active: JobSpec | null
  readonly run: JobRun
  readonly pay: readonly { readonly line: PayLine; readonly washers: number }[]
  /** From the car to the next stop: how far, and how far right of the nose. */
  readonly distanceM: number
  readonly bearingRad: number

  readonly select: (job: JobId | null) => void
  readonly take: (job: JobSpec) => void
  readonly restart: () => void
  /** The job is over or given up: the cargo comes off the car. */
  readonly drop: () => void
  readonly advance: (step: JobStep, forward: { readonly x: number; readonly z: number }, dtS: number) => void
}

function loadCargo(cargoKg: number): void {
  useGameStore.setState((s) => ({ vehicle: { ...s.vehicle, cargoKg } }))
}

export function jobById(id: JobId | null): JobSpec | null {
  return jobs.find((job) => job.id === id) ?? null
}

export const useJobStore = create<JobStore>((set, get) => {
  const settle = (job: JobSpec, run: JobRun) => {
    const { finishedJobs, finishJob } = useCareerStore.getState()
    const pay = jobPay(job, run, finishedJobs.includes(job.id), economy)
    set({ pay })
    if (run.status === 'done')
      finishJob(
        job.id,
        pay.reduce((sum, { washers }) => sum + washers, 0),
      )
  }
  return {
    selected: null,
    active: null,
    run: NEW_RUN,
    pay: [],
    distanceM: 0,
    bearingRad: 0,

    select: (selected) => set({ selected }),
    take: (job) => {
      loadCargo(job.cargoKg)
      set({ active: job, run: NEW_RUN, pay: [] })
    },
    restart: () => {
      if (get().run.status !== 'done') set({ run: NEW_RUN, pay: [] })
    },
    drop: () => {
      if (!get().active) return
      loadCargo(0)
      set({ active: null, run: NEW_RUN, pay: [], selected: null })
    },
    advance: (step, forward, dtS) => {
      const { active, run } = get()
      if (!active || run.status !== 'driving') return
      const next = stepJob(active, run, step, dtS)
      const stop = active.stops[Math.min(next.stopIndex, active.stops.length - 1)]
      const toX = (stop?.x ?? step.x) - step.x
      const toZ = (stop?.z ?? step.z) - step.z
      // The car's right is −x when it faces +z.
      const ahead = toX * forward.x + toZ * forward.z
      const right = toZ * forward.x - toX * forward.z
      set({ run: next, distanceM: Math.hypot(toX, toZ), bearingRad: Math.atan2(right, ahead) })
      if (next.status !== 'driving') settle(active, next)
    },
  }
})

if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { jobStore: useJobStore })
}

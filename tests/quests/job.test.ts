import { describe, expect, it } from 'vitest'
import { economy, jobs } from '../../src/data'
import en from '../../src/i18n/en.json'
import {
  type JobId,
  type JobSpec,
  type JobStep,
  jobPay,
  NEW_RUN,
  openJobs,
  stepJob,
} from '../../src/quests/job'

const STEP_S = 1 / 60
const cruising: JobStep = {
  x: 0,
  z: 0,
  speedKmh: 50,
  accelerationMs2: 1,
  joltMs: 0,
  isManual: true,
  hasStalled: false,
  hasBrokenDown: false,
}

function job(id: JobId): JobSpec {
  const found = jobs.find((spec) => spec.id === id)
  if (!found) throw new Error(`No job ${id}`)
  return found
}
function atStop(spec: JobSpec, index: number, speedKmh = 0): JobStep {
  const stop = spec.stops[index]
  if (!stop) throw new Error(`No stop ${index}`)
  return { ...cruising, ...stop, speedKmh }
}
function hold(spec: JobSpec, step: JobStep, seconds: number, run = NEW_RUN) {
  let next = run
  for (let i = 0; i < seconds / STEP_S; i++) next = stepJob(spec, next, step, STEP_S)
  return next
}

describe('a job on the road', () => {
  it('is delivered only when the car stands still at the stop', () => {
    const milk = job('milk')
    expect(stepJob(milk, NEW_RUN, atStop(milk, 0, 40), STEP_S).status).toBe('driving')
    expect(stepJob(milk, NEW_RUN, atStop(milk, 0), STEP_S).status).toBe('done')
  })

  it('the antenna has to stop at the foot of the hill before the top counts', () => {
    const antenna = job('antenna')
    expect(stepJob(antenna, NEW_RUN, atStop(antenna, 1), STEP_S).status).toBe('driving')
    const loaded = stepJob(antenna, NEW_RUN, atStop(antenna, 0), STEP_S)
    expect(stepJob(antenna, loaded, atStop(antenna, 1), STEP_S).status).toBe('done')
  })

  it('the race is won at full speed', () => {
    const race = job('race')
    expect(stepJob(race, NEW_RUN, atStop(race, 0, 150), STEP_S).status).toBe('done')
  })

  it('the clock waits until the car moves', () => {
    expect(hold(job('medicine'), { ...cruising, speedKmh: 0 }, 100).timeS).toBe(0)
  })

  it('late medicine is not paid', () => {
    const medicine = job('medicine')
    expect(hold(medicine, cruising, (medicine.limitTimeS ?? 0) + 1).status).toBe('late')
  })

  it('milk survives a calm drive and spills under a long hard slide', () => {
    expect(hold(job('milk'), { ...cruising, accelerationMs2: 3 }, 60).cargoShare).toBe(1)
    expect(hold(job('milk'), { ...cruising, accelerationMs2: 8 }, 4).status).toBe('cargo')
  })

  it('the goat panics above 60 km/h', () => {
    expect(hold(job('goat'), { ...cruising, speedKmh: 58 }, 20).cargoShare).toBe(1)
    expect(hold(job('goat'), { ...cruising, speedKmh: 70 }, 20).status).toBe('cargo')
  })

  it('a broken engine ends the job', () => {
    expect(stepJob(job('milk'), NEW_RUN, { ...cruising, hasBrokenDown: true }, STEP_S).status).toBe(
      'breakdown',
    )
  })
})

describe('pay', () => {
  const milk = job('milk')
  const done = { ...NEW_RUN, status: 'done', timeS: 1 } as const
  const lines = (run: typeof NEW_RUN, isRepeat = false) =>
    jobPay(milk, run, isRepeat, economy).map(({ line }) => line)

  it('good driving earns every bonus, sloppy driving only the job', () => {
    expect(lines(done)).toEqual(['job', 'onTime', 'intact', 'noStall'])
    expect(lines({ ...done, timeS: 999, cargoShare: 0.3, stalls: 2 })).toEqual(['job'])
  })

  it('any stretch on the automatic loses the clutch bonus', () => {
    const helped = hold(milk, { ...cruising, isManual: false }, 1)
    const run = stepJob(milk, helped, atStop(milk, 0), STEP_S)
    expect(run.status).toBe('done')
    expect(lines(run)).not.toContain('noStall')
  })

  it('a repeat pays less, a failed job nothing', () => {
    const [first] = jobPay(milk, done, false, economy)
    const [again] = jobPay(milk, done, true, economy)
    expect(again?.washers).toBeLessThan(first?.washers ?? 0)
    expect(lines({ ...NEW_RUN, status: 'late' })).toEqual([])
  })
})

describe('the line of jobs', () => {
  it('each finished job opens the next', () => {
    expect(openJobs(jobs, []).map(({ id }) => id)).toEqual(['milk'])
    expect(openJobs(jobs, ['milk']).map(({ id }) => id)).toEqual(['milk', 'medicine'])
    expect(
      openJobs(
        jobs,
        jobs.map(({ id }) => id),
      ),
    ).toHaveLength(jobs.length)
  })

  it('every job has its texts', () => {
    for (const { id, client } of jobs) {
      for (const key of ['name', 'goal', 'text', 'thanks']) expect(en).toHaveProperty([`job.${id}.${key}`])
      expect(en).toHaveProperty([`client.${client}`])
    }
  })
})

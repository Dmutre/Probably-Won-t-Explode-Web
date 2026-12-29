import { type TextKey, useT } from '../i18n'
import type { JobId, JobSpec } from '../quests/job'
import { useDriveStore } from '../store/gameStore'
import { useJobStore } from '../store/jobStore'
import { goToGarage } from '../store/travel'
import { whole } from './format'

const WARN_CARGO_SHARE = 0.9
const DANGER_CARGO_SHARE = 0.4
const HURRY_S = 8

/** The job in hand: where to, how far, how long and how the cargo is doing; then how it ended. */
export function JobHud() {
  const job = useJobStore((s) => s.active)
  const status = useJobStore((s) => s.run.status)
  if (!job) return null
  if (status === 'driving') return <JobProgress job={job} />
  // A breakdown has its own card with the cause and the tow.
  return status === 'breakdown' ? null : <JobResult job={job} />
}

function JobProgress({ job }: { readonly job: JobSpec }) {
  const t = useT()
  const run = useJobStore((s) => s.run)
  const distanceM = useJobStore((s) => s.distanceM)
  const bearingRad = useJobStore((s) => s.bearingRad)
  const cargoTone =
    run.cargoShare < DANGER_CARGO_SHARE ? 'danger' : run.cargoShare < WARN_CARGO_SHARE ? 'warn' : ''
  const isHurrying = job.limitTimeS !== null && job.limitTimeS - run.timeS < HURRY_S
  const time = job.limitTimeS === null ? run.timeS : Math.max(0, job.limitTimeS - run.timeS)
  return (
    <section className="panel job-hud">
      <strong>{t(`job.${job.id}.name`)}</strong>
      <span className="muted">{t(stopKey(job, run.stopIndex))}</span>
      <div className="job-target">
        <span className="job-arrow" style={{ transform: `rotate(${bearingRad}rad)` }} aria-hidden="true">
          ↑
        </span>
        <span>
          {whole(distanceM)} {t('unit.metres')}
        </span>
      </div>
      <div className="gauges job-gauges">
        <div className={isHurrying ? 'gauge danger' : 'gauge'}>
          <span className="gauge-label">{job.limitTimeS === null ? t('job.time') : t('job.timeLeft')}</span>
          <span className="gauge-value">
            {time.toFixed(1)} {t('unit.seconds')}
          </span>
        </div>
        {job.fragility && (
          <div className={`gauge ${cargoTone}`}>
            <span className="gauge-label">{t(`cargo.${job.cargo ?? 'milk'}`)}</span>
            <span className="gauge-value">{whole(run.cargoShare * 100)}%</span>
          </div>
        )}
      </div>
    </section>
  )
}

/** What to do at the stop on the way, for the jobs that have one: it takes away the run-up. */
const FIRST_STOP_KEYS: Readonly<Partial<Record<JobId, TextKey>>> = {
  antenna: 'job.antenna.firstStop',
  pump: 'job.pump.firstStop',
}

function stopKey(job: JobSpec, stopIndex: number): TextKey {
  const isFinalLeg = stopIndex >= job.stops.length - 1
  return (isFinalLeg ? undefined : FIRST_STOP_KEYS[job.id]) ?? `job.${job.id}.goal`
}

function JobResult({ job }: { readonly job: JobSpec }) {
  const t = useT()
  const run = useJobStore((s) => s.run)
  const pay = useJobStore((s) => s.pay)
  const isDone = run.status === 'done'
  const total = pay.reduce((sum, { washers }) => sum + washers, 0)
  return (
    <div className="failure" role="alertdialog" aria-labelledby="job-result-title">
      <div className="panel failure-card job-result">
        <h2 id="job-result-title" className={isDone ? 'job-done' : ''}>
          {isDone ? t('job.done') : t('job.failed')}
        </h2>
        {isDone ? (
          <p className="grandpa">{t(`job.${job.id}.thanks`)}</p>
        ) : (
          <p className="failure-hint">{t(run.status === 'late' ? 'job.failed.late' : 'job.failed.cargo')}</p>
        )}
        {isDone && (
          <dl className="pay-lines">
            {pay.map(({ line, washers }) => (
              <div key={line}>
                <dt>{t(`pay.${line}`)}</dt>
                <dd>+{washers}</dd>
              </div>
            ))}
            <div className="pay-total">
              <dt>{t('pay.total')}</dt>
              <dd>{t('unit.washers', { count: total })}</dd>
            </div>
          </dl>
        )}
        <div className="result-actions">
          {!isDone && (
            <button type="button" className="primary" onClick={() => useDriveStore.getState().requestReset()}>
              {t('job.tryAgain')}
            </button>
          )}
          <button type="button" className={isDone ? 'primary' : 'chip'} onClick={() => goToGarage('jobs')}>
            {t('job.toGarage')}
          </button>
        </div>
      </div>
    </div>
  )
}

import { jobs } from '../data'
import { useT } from '../i18n'
import { type JobKind, openJobs } from '../quests/job'
import { useCareerStore } from '../store/careerStore'
import { useJobStore } from '../store/jobStore'
import { startOver } from '../store/saveGame'
import { DriveButton } from './DriveButton'
import { palette } from './palette'

const KIND_COLORS: Readonly<Record<JobKind, string>> = {
  speed: palette.danger,
  haul: palette.standSteel,
  careful: palette.cooling,
}

/** The line of jobs: finished ones, the next one, and how many are still to come. */
export function JobsPanel() {
  const t = useT()
  const finished = useCareerStore((s) => s.finishedJobs)
  const selected = useJobStore((s) => s.selected)
  const select = useJobStore((s) => s.select)
  const open = openJobs(jobs, finished)
  const hiddenCount = jobs.length - open.length

  const confirmStartOver = () => {
    if (window.confirm(t('job.startOverConfirm'))) startOver()
  }
  return (
    <nav className="sidebar-section modules" aria-label={t('garage.jobs')}>
      <h3>{t('garage.jobs')}</h3>
      <ul>
        {open.map((job) => {
          const isFinished = finished.includes(job.id)
          return (
            <li key={job.id}>
              <button
                type="button"
                className={job.id === selected ? 'module selected' : 'module'}
                onClick={() => select(job.id === selected ? null : job.id)}
              >
                <span className="module-dot" style={{ background: KIND_COLORS[job.kind] }} />
                <span className="module-name">{t(`job.${job.id}.name`)}</span>
                <span className={isFinished ? 'module-part' : 'module-part empty'}>
                  {isFinished ? t('job.finished') : t('job.new')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {hiddenCount > 0 && <p className="muted">{t('job.more', { count: hiddenCount })}</p>}
      <DriveButton isJobList />
      <button type="button" className="ghost start-over" onClick={confirmStartOver}>
        {t('job.startOver')}
      </button>
    </nav>
  )
}

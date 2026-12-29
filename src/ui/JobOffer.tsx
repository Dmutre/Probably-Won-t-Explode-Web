import { economy } from '../data'
import { useT } from '../i18n'
import type { JobSpec } from '../quests/job'
import { useCareerStore } from '../store/careerStore'
import { jobById, useJobStore } from '../store/jobStore'
import { driveOut } from '../store/travel'
import { useCanDrive } from './DriveButton'

/** The selected job: what the client says, then the facts, then the pay. The joke never hides a condition. */
export function JobOffer() {
  const t = useT()
  const job = jobById(useJobStore((s) => s.selected))
  const select = useJobStore((s) => s.select)
  const isRepeat = useCareerStore((s) => job !== null && s.finishedJobs.includes(job.id))
  const isFreeGarage = useCareerStore((s) => s.shelved !== null)
  const canDrive = useCanDrive()
  if (!job) return null

  const pay = Math.round(job.payWashers * (isRepeat ? economy.repeatPayShare : 1))
  return (
    <aside className="panel picker job-offer">
      <header className="picker-header">
        <h2>{t(`job.${job.id}.name`)}</h2>
        <button type="button" className="ghost" onClick={() => select(null)}>
          {t('ui.close')}
        </button>
      </header>
      <p className="job-client">{t(`client.${job.client}`)}</p>
      <p className="grandpa">{t(`job.${job.id}.text`)}</p>
      <ul className="job-facts">
        <JobFacts job={job} />
      </ul>
      <p className="job-pay">
        {t('job.pay')} <strong>{pay}</strong>
        <span className="muted">{isRepeat ? t('job.repeatPay') : t('job.plusBonuses')}</span>
      </p>
      <button
        type="button"
        className="primary"
        disabled={!canDrive || isFreeGarage}
        onClick={() => driveOut(job)}
      >
        {t('job.take')}
      </button>
      {isFreeGarage && <p className="muted">{t('job.notInFreeGarage')}</p>}
      {!canDrive && <p className="muted">{t('ui.needsCompleteEngine')}</p>}
    </aside>
  )
}

function JobFacts({ job }: { readonly job: JobSpec }) {
  const t = useT()
  const facts = [t(`job.${job.id}.goal`)]
  if (job.cargoKg > 0) facts.push(t('job.fact.cargo', { kg: job.cargoKg }))
  if (job.limitTimeS !== null) facts.push(t('job.fact.limit', { seconds: job.limitTimeS }))
  if (job.fragility) facts.push(t('job.fact.fragile'))
  if (job.fragility?.maxSpeedKmh) facts.push(t('job.fact.maxSpeed', { kmh: job.fragility.maxSpeedKmh }))
  facts.push(t('job.fact.par', { seconds: job.parTimeS }))
  return facts.map((fact) => <li key={fact}>{fact}</li>)
}

import { useT } from '../i18n'
import { useStandStore } from '../store/standStore'
import { driveOut } from '../store/travel'

/** The engine is whole and hasn't just blown up. */
export function useCanDrive(): boolean {
  return useStandStore((s) => s.stats !== null && s.stand.failure === null)
}

/** Takes the car out for a ride without a job; says what is missing when it is not ready. */
export function DriveButton({ isJobList = false }: { readonly isJobList?: boolean }) {
  const t = useT()
  const canDrive = useCanDrive()
  return (
    <>
      <button
        type="button"
        className={isJobList ? 'chip drive-button' : 'primary drive-button'}
        disabled={!canDrive}
        onClick={() => driveOut(null)}
      >
        {t(isJobList ? 'ui.freeRide' : 'ui.drive')}
      </button>
      {!canDrive && <p className="muted">{t('ui.needsCompleteEngine')}</p>}
    </>
  )
}

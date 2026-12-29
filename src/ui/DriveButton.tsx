import { useT } from '../i18n'
import { useDriveOut } from './DriveHud'

/** Takes the engine and the car out to the test ground; says what is missing when they are not ready. */
export function DriveButton() {
  const t = useT()
  const { canDrive, driveOut } = useDriveOut()
  return (
    <>
      <button type="button" className="primary drive-button" disabled={!canDrive} onClick={driveOut}>
        {t('ui.drive')}
      </button>
      {!canDrive && <p className="muted">{t('ui.needsCompleteEngine')}</p>}
    </>
  )
}

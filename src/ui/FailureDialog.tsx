import { type TextKey, useT } from '../i18n'
import { useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'

/** Every failure names its cause and the part that gave out. The joke never hides the hint. */
export function FailureDialog() {
  const t = useT()
  const failure = useStandStore((s) => s.stand.failure)
  const clearFailure = useStandStore((s) => s.clearFailure)
  const setGarageView = useGameStore((s) => s.setGarageView)
  if (!failure) return null
  const showBrokenSlot = () => {
    clearFailure()
    setGarageView('engine')
  }

  return (
    <div className="failure" role="alertdialog" aria-labelledby="failure-title">
      <div className="panel failure-card">
        <h2 id="failure-title">{t('ui.failureTitle')}</h2>
        <p className="failure-hint">{t(`failure.${failure.cause}.hint` as TextKey)}</p>
        <p className="muted">
          {t(`slot.${failure.brokenSlot}.name` as TextKey)}: {t('ui.broken')}
        </p>
        <p className="grandpa">{t(`grandpa.${failure.cause}` as TextKey)}</p>
        <button type="button" className="primary" onClick={showBrokenSlot}>
          {t('ui.failureReset')}
        </button>
      </div>
    </div>
  )
}

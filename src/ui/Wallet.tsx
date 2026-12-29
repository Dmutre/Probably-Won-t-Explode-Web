import { useT } from '../i18n'
import { useCareerStore } from '../store/careerStore'

/** The washers in the old man's tin, and the switch to a garage where every part is free. */
export function Wallet() {
  const t = useT()
  const washers = useCareerStore((s) => s.inventory.washers)
  const isFreeGarage = useCareerStore((s) => s.shelved !== null)
  const toggle = useCareerStore((s) => s.toggleFreeGarage)
  return (
    <div className="wallet">
      <strong>{isFreeGarage ? t('shop.everythingFree') : t('unit.washers', { count: washers })}</strong>
      <button
        type="button"
        className={isFreeGarage ? 'chip active' : 'chip'}
        aria-pressed={isFreeGarage}
        title={t('shop.freeGarageHint')}
        onClick={toggle}
      >
        {t('shop.freeGarage')}
      </button>
    </div>
  )
}

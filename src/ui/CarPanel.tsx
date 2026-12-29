import { useT } from '../i18n'
import { CAR_SLOTS, type CarSlot, carParts } from '../sim'
import { useGameStore } from '../store/gameStore'
import { carPartText } from './carText'
import { DriveButton } from './DriveButton'
import { palette } from './palette'

const SLOT_COLORS: Readonly<Record<CarSlot, string>> = {
  gearbox: palette.aluminium,
  drive: palette.boost,
  suspension: palette.danger,
  wheels: palette.chrome,
  tyres: palette.exhaust,
  brakes: palette.gasket,
}

/** Every part of the car; a click flies the camera there and opens its options. */
export function CarPanel() {
  const t = useT()
  const setup = useGameStore((s) => s.vehicle)
  const selected = useGameStore((s) => s.selectedCarSlot)
  const select = useGameStore((s) => s.selectCarSlot)
  const parts = carParts(setup)

  return (
    <nav className="sidebar-section modules" aria-label={t('car.parts')}>
      <h3>{t('car.parts')}</h3>
      <ul>
        {CAR_SLOTS.map((slot) => (
          <li key={slot}>
            <button
              type="button"
              className={slot === selected ? 'module selected' : 'module'}
              onClick={() => select(slot === selected ? null : slot)}
            >
              <span className="module-dot" style={{ background: SLOT_COLORS[slot] }} />
              <span className="module-name">{t(`car.${slot}.name`)}</span>
              <span className="module-part">{t(carPartText(slot, parts[slot]).nameKey)}</span>
            </button>
          </li>
        ))}
      </ul>
      <DriveButton />
    </nav>
  )
}

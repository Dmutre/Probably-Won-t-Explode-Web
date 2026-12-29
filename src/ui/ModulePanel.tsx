import { partText } from '../data'
import { type TextKey, useT } from '../i18n'
import { ENGINE_SLOTS } from '../sim'
import type { EngineSlot } from '../sim/types'
import { useStandStore } from '../store/standStore'
import { useDriveOut } from './DriveHud'
import { palette } from './palette'

// Each module's colour matches its part on the engine, so the list and the model read together.
const SLOT_COLORS: Readonly<Record<EngineSlot, string>> = {
  pistons: palette.pistons,
  cam: palette.cam,
  plugs: palette.plugs,
  fuelSystem: palette.fuelSystem,
  boost: palette.boost,
  exhaust: palette.exhaustStraight,
  cooling: palette.cooling,
}

/** Every engine module with its part; a click flies the camera there. View modes show what is hidden. */
export function ModulePanel() {
  const t = useT()
  const build = useStandStore((s) => s.build)
  const selectedSlot = useStandStore((s) => s.selectedSlot)
  const selectSlot = useStandStore((s) => s.selectSlot)
  const isXray = useStandStore((s) => s.isXray)
  const isExploded = useStandStore((s) => s.isExploded)
  const toggleXray = useStandStore((s) => s.toggleXray)
  const toggleExploded = useStandStore((s) => s.toggleExploded)
  const { canDrive, driveOut } = useDriveOut()

  return (
    <nav className="sidebar-section modules" aria-label={t('ui.modules')}>
      <h3>{t('ui.modules')}</h3>
      <ul>
        {ENGINE_SLOTS.map((slot) => {
          const part = build[slot]
          const isSelected = slot === selectedSlot
          return (
            <li key={slot}>
              <button
                type="button"
                className={isSelected ? 'module selected' : 'module'}
                onClick={() => selectSlot(isSelected ? null : slot)}
              >
                <span className="module-dot" style={{ background: SLOT_COLORS[slot] }} />
                <span className="module-name">{t(`slot.${slot}.name` as TextKey)}</span>
                <span className={part === null ? 'module-part empty' : 'module-part'}>
                  {part === null ? t('ui.emptySlot') : t(partText(slot, part).nameKey)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="view-modes">
        <button
          type="button"
          className={isXray ? 'chip active' : 'chip'}
          aria-pressed={isXray}
          onClick={toggleXray}
        >
          {t('ui.xray')}
        </button>
        <button
          type="button"
          className={isExploded ? 'chip active' : 'chip'}
          aria-pressed={isExploded}
          onClick={toggleExploded}
        >
          {t('ui.exploded')}
        </button>
      </div>
      <button type="button" className="primary drive-button" disabled={!canDrive} onClick={driveOut}>
        {t('ui.drive')}
      </button>
      {!canDrive && <p className="muted">{t('ui.needsCompleteEngine')}</p>}
    </nav>
  )
}

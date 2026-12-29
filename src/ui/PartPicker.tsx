import { useEffect } from 'react'
import { gameData, partText } from '../data'
import { type TextKey, useT } from '../i18n'
import { engineItem } from '../quests/shop'
import {
  completeBuild,
  type EngineStats,
  engineStats,
  partOptions,
  type SlotPartId,
  type StandBuild,
  withPart,
} from '../sim'
import type { EngineSlot } from '../sim/types'
import { useCareerStore } from '../store/careerStore'
import { useStandStore } from '../store/standStore'
import { signed, whole } from './format'
import { PriceTag, useOffer } from './PriceTag'

/** The 2–4 parts that fit the selected socket, each with the exact change it would make. */
export function PartPicker() {
  const t = useT()
  const slot = useStandStore((s) => s.selectedSlot)
  const build = useStandStore((s) => s.build)
  const selectSlot = useStandStore((s) => s.selectSlot)

  useEffect(() => {
    if (slot === null) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') selectSlot(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [slot, selectSlot])

  if (slot === null) return null

  const options = partOptions(slot, build.block, gameData)
  return (
    <aside className="panel picker">
      <header className="picker-header">
        <h2>{t(`slot.${slot}.name` as TextKey)}</h2>
        <button type="button" className="ghost" onClick={() => selectSlot(null)}>
          {t('ui.close')}
        </button>
      </header>
      {build[slot] === null && <p className="muted">{t('ui.pickPart')}</p>}
      <ul className="options">
        {options.map((part) => (
          <li key={part}>
            <PartOption slot={slot} part={part} />
          </li>
        ))}
      </ul>
    </aside>
  )
}

type PartOptionProps<S extends EngineSlot> = { readonly slot: S; readonly part: SlotPartId[S] }

function PartOption<S extends EngineSlot>({ slot, part }: PartOptionProps<S>) {
  const t = useT()
  const build = useStandStore((s) => s.build)
  const stats = useStandStore((s) => s.stats)
  const isLocked = useStandStore((s) => s.stand.failure !== null)
  const fitPart = useCareerStore((s) => s.fitEnginePart)
  const item = engineItem(slot, part)
  const { missing } = useOffer(item)
  const text = partText(slot, part)
  const isInstalled = build[slot] === part
  return (
    <button
      type="button"
      className={isInstalled ? 'option installed' : 'option'}
      disabled={isLocked || missing > 0}
      onClick={() => fitPart(slot, part)}
    >
      <span className="option-name">
        {t(text.nameKey)}
        {isInstalled ? <span className="tag">{t('ui.installed')}</span> : <PriceTag item={item} />}
      </span>
      <span className="option-desc">{t(text.descKey)}</span>
      <StatChange build={build} slot={slot} part={part} current={stats} />
    </button>
  )
}

type StatChangeProps<S extends EngineSlot> = {
  readonly build: StandBuild
  readonly slot: S
  readonly part: SlotPartId[S]
  readonly current: EngineStats | null
}

function StatChange<S extends EngineSlot>({ build, slot, part, current }: StatChangeProps<S>) {
  const t = useT()
  const candidate = completeBuild(withPart(build, slot, part))
  if (!candidate) return null
  const next = engineStats(candidate, gameData, gameData.environment)

  const rows: readonly [string, number, number | null, string][] = [
    [t('ui.torque'), next.peakTorqueNm, current?.peakTorqueNm ?? null, t('unit.torque')],
    [t('ui.power'), next.peakPowerKw, current?.peakPowerKw ?? null, t('unit.power')],
    [t('ui.reliability'), next.reliability, current?.reliability ?? null, ''],
  ]
  return (
    <span className="option-stats">
      {rows.map(([label, value, before, unit]) => {
        const change = before === null ? null : value - before
        const tone = change === null || Math.round(change) === 0 ? '' : change > 0 ? 'up' : 'down'
        return (
          <span key={label} className={`stat ${tone}`}>
            {label} {change === null ? whole(value) : signed(change)}
            {unit && ` ${unit}`}
          </span>
        )
      })}
    </span>
  )
}

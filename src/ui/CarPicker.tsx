import { useEffect } from 'react'
import { gameData, vehicleData } from '../data'
import { useT } from '../i18n'
import { carItem } from '../quests/shop'
import {
  CAR_PARTS,
  type CarNumbers,
  type CarParts,
  type CarSlot,
  carNumbers,
  carParts,
  type EngineStats,
  type VehicleSetup,
  withCarPart,
} from '../sim'
import { useCareerStore } from '../store/careerStore'
import { useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { carPartText } from './carText'
import { signed } from './format'
import { PriceTag, useOffer } from './PriceTag'

/** The options for the selected car slot, each with what it would change on the chosen ground. */
export function CarPicker() {
  const t = useT()
  const slot = useGameStore((s) => s.selectedCarSlot)
  const select = useGameStore((s) => s.selectCarSlot)

  useEffect(() => {
    if (slot === null) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') select(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [slot, select])

  if (slot === null) return null
  return (
    <aside className="panel picker">
      <header className="picker-header">
        <h2>{t(`car.${slot}.name`)}</h2>
        <button type="button" className="ghost" onClick={() => select(null)}>
          {t('ui.close')}
        </button>
      </header>
      <Options slot={slot} />
    </aside>
  )
}

function Options<S extends CarSlot>({ slot }: { readonly slot: S }) {
  const options: readonly CarParts[S][] = CAR_PARTS[slot]
  return (
    <ul className="options">
      {options.map((part) => (
        <li key={part}>
          <CarPartOption slot={slot} part={part} />
        </li>
      ))}
    </ul>
  )
}

type CarPartOptionProps<S extends CarSlot> = { readonly slot: S; readonly part: CarParts[S] }

function CarPartOption<S extends CarSlot>({ slot, part }: CarPartOptionProps<S>) {
  const t = useT()
  const setup = useGameStore((s) => s.vehicle)
  const stats = useStandStore((s) => s.stats)
  const fitPart = useCareerStore((s) => s.fitCarPart)
  const item = carItem(slot, part)
  const { missing } = useOffer(item)
  const text = carPartText(slot, part)
  const isInstalled = part === carParts(setup)[slot]
  return (
    <button
      type="button"
      className={isInstalled ? 'option installed' : 'option'}
      disabled={missing > 0}
      onClick={() => fitPart(slot, part)}
    >
      <span className="option-name">
        {t(text.nameKey)}
        {isInstalled ? <span className="tag">{t('ui.installed')}</span> : <PriceTag item={item} />}
      </span>
      <span className="option-desc">{t(text.descKey)}</span>
      {stats && !isInstalled && (
        <Changes slot={slot} engine={stats} from={setup} to={withCarPart(setup, slot, part)} />
      )}
    </button>
  )
}

type Row = {
  readonly label: string
  readonly unit: string
  readonly value: (numbers: CarNumbers) => number | null
  readonly isLowerBetter?: boolean
  readonly digits?: number
}

type ChangesProps = {
  readonly slot: CarSlot
  readonly engine: EngineStats
  readonly from: VehicleSetup
  readonly to: VehicleSetup
}

/** Only what this kind of part changes: brakes say nothing about top speed. */
function useRows(slot: CarSlot): readonly Row[] {
  const t = useT()
  if (slot === 'brakes')
    return [
      { label: t('car.stopping'), unit: t('unit.metres'), value: (n) => n.stoppingM, isLowerBetter: true },
      { label: t('car.brakeHeat'), unit: '°C', value: (n) => n.brakePeakC, isLowerBetter: true },
    ]
  const clearance: Row = {
    label: t('car.clearance'),
    unit: t('unit.centimetres'),
    value: (n) => n.clearanceM * 100,
  }
  if (slot === 'suspension') return [clearance]
  const pace: readonly Row[] = [
    { label: t('car.topSpeed'), unit: t('unit.kmh'), value: (n) => n.topSpeedKmh },
    {
      label: t('hud.zeroTo60'),
      unit: t('unit.seconds'),
      value: (n) => n.zeroTo60S,
      isLowerBetter: true,
      digits: 1,
    },
    { label: t('car.climb'), unit: '%', value: (n) => n.maxGradePercent },
  ]
  if (slot === 'wheels') return [...pace, clearance]
  if (slot === 'tyres')
    return [
      { label: t('car.grip'), unit: '%', value: (n) => n.grip * 100 },
      { label: t('car.stopping'), unit: t('unit.metres'), value: (n) => n.stoppingM, isLowerBetter: true },
      ...pace.slice(1),
    ]
  return pace
}

function Changes({ slot, engine, from, to }: ChangesProps) {
  const t = useT()
  const ground = useGameStore((s) => s.garageGround)
  const rows = useRows(slot)
  const { airTempC } = gameData.environment
  const before = carNumbers(engine, from, ground, airTempC, vehicleData)
  const after = carNumbers(engine, to, ground, airTempC, vehicleData)
  return (
    <span className="option-stats">
      {rows.map(({ label, unit, value, isLowerBetter = false, digits = 0 }) => {
        const was = value(before)
        const will = value(after)
        if (was === null && will === null) return null
        // Never reaching 60 is the worst time there is.
        const change = (will ?? Number.POSITIVE_INFINITY) - (was ?? Number.POSITIVE_INFINITY)
        const isSame = Math.abs(change) < 0.5 * 10 ** -digits
        const tone = isSame ? '' : change > 0 !== isLowerBetter ? 'up' : 'down'
        const shown =
          will === null
            ? t('car.never')
            : was === null
              ? `${will.toFixed(digits)} ${unit}`
              : `${signed(change, digits)} ${unit}`
        return (
          <span key={label} className={`stat ${tone}`}>
            {label} {shown}
          </span>
        )
      })}
    </span>
  )
}

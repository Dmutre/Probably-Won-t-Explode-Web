import { gameData, vehicleData } from '../data'
import { type TextKey, useT } from '../i18n'
import { carNumbers, carWarnings, type SurfaceId } from '../sim'
import { useGameStore } from '../store/gameStore'
import { jobById, useJobStore } from '../store/jobStore'
import { useStandStore } from '../store/standStore'
import { whole } from './format'

const GROUNDS: readonly SurfaceId[] = ['asphalt', 'flatDirt', 'softSand', 'mud']

/** What this car can do on the chosen ground, and what to worry about before driving out. */
export function CarNumbersPanel() {
  const t = useT()
  const engine = useStandStore((s) => s.stats)
  const vehicle = useGameStore((s) => s.vehicle)
  // With a job in view the numbers are for the car with that load on the roof.
  const job = jobById(useJobStore((s) => s.selected))
  const setup = { ...vehicle, cargoKg: job?.cargoKg ?? 0 }
  const ground = useGameStore((s) => s.garageGround)
  const setGround = useGameStore((s) => s.setGarageGround)
  if (!engine) return null

  const { airTempC } = gameData.environment
  const numbers = carNumbers(engine, setup, ground, airTempC, vehicleData)
  const warnings = carWarnings(engine, setup, ground, airTempC, vehicleData)
  const { fadeTempC, failTempC } = vehicleData.brakes[setup.brakes]
  const brakeTone = numbers.brakePeakC > failTempC ? 'danger' : numbers.brakePeakC > fadeTempC ? 'warn' : ''
  const zeroTo60 =
    numbers.zeroTo60S === null ? t('car.never') : `${numbers.zeroTo60S.toFixed(1)} ${t('unit.seconds')}`
  const cells: readonly [TextKey, string, string][] = [
    ['car.topSpeed', `${whole(numbers.topSpeedKmh)} ${t('unit.kmh')}`, ''],
    ['hud.zeroTo60', zeroTo60, ''],
    ['car.climb', `${whole(Math.max(0, numbers.maxGradePercent))}%`, ''],
    ['car.grip', `${whole(numbers.grip * 100)}%`, ''],
    ['car.stopping', `${whole(numbers.stoppingM)} ${t('unit.metres')}`, ''],
    ['car.brakeHeat', `${whole(numbers.brakePeakC)} °C`, brakeTone],
    ['car.clearance', `${whole(numbers.clearanceM * 100)} ${t('unit.centimetres')}`, ''],
    ['car.mass', `${whole(numbers.massKg)} ${t('unit.kilograms')}`, ''],
  ]

  return (
    <section className="panel car-numbers">
      <fieldset className="grounds">
        <legend className="sr-only">{t('car.ground')}</legend>
        <span className="muted" aria-hidden="true">
          {t('car.ground')}
        </span>
        {GROUNDS.map((id) => (
          <button
            key={id}
            type="button"
            className={id === ground ? 'chip active' : 'chip'}
            aria-pressed={id === ground}
            onClick={() => setGround(id)}
          >
            {t(`surface.${id}` as TextKey)}
          </button>
        ))}
        {setup.cargoKg > 0 && <span className="muted">{t('job.fact.cargo', { kg: setup.cargoKg })}</span>}
      </fieldset>
      <div className="gauges">
        {cells.map(([label, value, tone]) => (
          <div key={label} className={`gauge ${tone}`}>
            <span className="gauge-label">{t(label)}</span>
            <span className="gauge-value">{value}</span>
          </div>
        ))}
      </div>
      {warnings.length > 0 && (
        <ul className="warnings">
          {warnings.map((warning) => (
            <li key={warning}>{t(`car.warning.${warning}`)}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

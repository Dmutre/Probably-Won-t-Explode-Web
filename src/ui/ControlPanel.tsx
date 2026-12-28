import { gameData } from '../data'
import { type TextKey, useT } from '../i18n'
import { escalationOf, FAILURE_CAUSES, isCranking } from '../sim'
import { useStandStore } from '../store/standStore'
import { percent, whole } from './format'

// Gauges turn amber a little before the stand's own limits so the player sees trouble coming.
const COOLANT_AMBER_C = 95
const CYLINDER_LOAD_AMBER = 0.85

/** Start/stop, throttle and dyno sliders, live gauges and warnings. */
export function ControlPanel() {
  const t = useT()
  const hasStats = useStandStore((s) => s.stats !== null)
  const isRunning = useStandStore((s) => s.stand.isRunning)
  const hasFailed = useStandStore((s) => s.stand.failure !== null)
  const input = useStandStore((s) => s.input)
  const isStarting = useStandStore((s) => isCranking(s.stand))
  const start = useStandStore((s) => s.start)
  const stop = useStandStore((s) => s.stop)
  const setThrottle = useStandStore((s) => s.setThrottle)
  const setDynoLoad = useStandStore((s) => s.setDynoLoad)

  return (
    <section className="panel controls">
      <div className="control-row">
        <button
          type="button"
          className={isRunning ? 'primary stop' : 'primary'}
          disabled={!hasStats || hasFailed}
          onClick={isRunning ? stop : start}
        >
          {isRunning ? t('ui.stop') : t('ui.start')}
        </button>
        <Slider
          label={t('ui.throttle')}
          value={input.throttle}
          onChange={setThrottle}
          disabled={!isRunning}
        />
        <Slider label={t('ui.dynoLoad')} value={input.dynoLoad} onChange={setDynoLoad} />
      </div>
      {!hasStats && <p className="muted">{t('ui.fillEverySlot')}</p>}
      {isStarting && <p className="muted">{t('ui.cranking')}</p>}
      <Gauges />
      <Warnings />
    </section>
  )
}

type SliderProps = {
  readonly label: string
  readonly value: number
  readonly onChange: (value: number) => void
  readonly disabled?: boolean
}

function Slider({ label, value, onChange, disabled = false }: SliderProps) {
  return (
    <label className="slider">
      <span>
        {label} <strong>{percent(value)}</strong>
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function Gauges() {
  const t = useT()
  const stand = useStandStore((s) => s.stand)
  const stats = useStandStore((s) => s.stats)
  const { standModel } = gameData

  const tempTone =
    stand.coolantTempC >= standModel.warningTempC
      ? 'danger'
      : stand.coolantTempC >= COOLANT_AMBER_C
        ? 'warn'
        : ''
  const loadTone =
    stand.cylinderLoad >= 1 ? 'danger' : stand.cylinderLoad >= CYLINDER_LOAD_AMBER ? 'warn' : ''
  const isAtLimiter = stats !== null && stand.rpm >= stats.redlineRpm * standModel.overrevShareOfRedline

  return (
    <div className="gauges">
      <Gauge label={t('ui.rpm')} value={whole(stand.rpm)} tone={isAtLimiter ? 'danger' : ''} />
      <Gauge label={t('ui.torque')} value={`${whole(stand.torqueNm)} ${t('unit.torque')}`} />
      <Gauge label={t('ui.power')} value={`${whole(stand.powerKw)} ${t('unit.power')}`} />
      <Gauge label={t('ui.coolant')} value={`${whole(stand.coolantTempC)} °C`} tone={tempTone} />
      <Gauge label={t('ui.cylinderLoad')} value={percent(stand.cylinderLoad)} tone={loadTone} />
      <Gauge label={t('ui.fuel')} value={`${stand.fuelLph.toFixed(1)} ${t('unit.fuelRate')}`} />
      <Gauge label={t('ui.noise')} value={`${whole(stand.noiseDb)} ${t('unit.decibel')}`} />
      <Gauge label={t('ui.reliability')} value={stats ? whole(stats.reliability) : '—'} />
    </div>
  )
}

type GaugeProps = { readonly label: string; readonly value: string; readonly tone?: string }

function Gauge({ label, value, tone = '' }: GaugeProps) {
  return (
    <div className={`gauge ${tone}`}>
      <span className="gauge-label">{label}</span>
      <span className="gauge-value">{value}</span>
    </div>
  )
}

function Warnings() {
  const t = useT()
  const stress = useStandStore((s) => s.stand.stress)
  const isRunning = useStandStore((s) => s.stand.isRunning)
  if (!isRunning) return null

  const active = FAILURE_CAUSES.filter((cause) => escalationOf(stress[cause], gameData.standModel) !== 'ok')
  if (active.length === 0) return null
  return (
    <ul className="warnings">
      {active.map((cause) => (
        <li key={cause} className={escalationOf(stress[cause], gameData.standModel)}>
          {t(`warning.${cause}` as TextKey)}
        </li>
      ))}
    </ul>
  )
}

import { gameData, vehicleData } from '../data'
import { type TextKey, useT } from '../i18n'
import { useDriveStore, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { whole } from './format'

// The tachometer reads up to a little past the redline, so the red band and the limiter show.
const TACHO_OVER_REDLINE_SHARE = 1.1

/** The key hints show while the car stands; on the move they would only cover the road. */
const HINTS_BELOW_KMH = 5

/** The dashboard while driving: rpm and gear first (the feel of the engine), then what the quests ask about. */
export function DriveHud() {
  const t = useT()
  const readout = useDriveStore()
  const brakes = useGameStore((s) => s.vehicle.brakes)
  const transmission = useGameStore((s) => s.transmission)
  const setMode = useGameStore((s) => s.setMode)
  const { fadeTempC, failTempC } = vehicleData.brakes[brakes]
  const brakeTone = readout.brakeTempC >= failTempC ? 'danger' : readout.brakeTempC >= fadeTempC ? 'warn' : ''
  const gear =
    readout.gear < 0 ? t('hud.reverse') : readout.gear === 0 ? t('hud.neutral') : String(readout.gear)
  const tachoMax = readout.redlineRpm * TACHO_OVER_REDLINE_SHARE

  return (
    <>
      <section className="panel drive-hud">
        <div className="speedo">
          <span className="speedo-value">{whole(readout.speedKmh)}</span>
          <span className="speedo-unit">{t('unit.kmh')}</span>
        </div>
        <div className="drive-main">
          <div className="tacho-row">
            <span className={readout.isAtLimiter ? 'gear-display limiter' : 'gear-display'}>{gear}</span>
            {/* The bar is decorative: the rpm is written out next to it. */}
            <div className="tacho" aria-hidden="true">
              <div className="tacho-red" style={{ left: `${(readout.redlineRpm / tachoMax) * 100}%` }} />
              <div
                className={readout.isAtLimiter ? 'tacho-fill limiter' : 'tacho-fill'}
                style={{ width: `${Math.min(100, (readout.rpm / tachoMax) * 100)}%` }}
              />
            </div>
            <span className="tacho-value">
              {whole(readout.rpm)} {t('hud.rpm')}
            </span>
            <span className="chip transmission">
              {transmission === 'manual' ? t('hud.manual') : t('hud.automatic')}
            </span>
          </div>
          <div className="gauges drive-gauges">
            <Readout label={t('hud.brakes')} value={`${whole(readout.brakeTempC)} °C`} tone={brakeTone} />
            <Readout label={t('hud.grade')} value={`${whole(readout.gradePercent)}%`} />
            <Readout label={t('hud.best')} value={`${whole(readout.bestSpeedKmh)} ${t('unit.kmh')}`} />
            <Readout
              label={t('hud.zeroTo60')}
              value={
                readout.zeroTo60S === null ? '—' : `${readout.zeroTo60S.toFixed(1)} ${t('unit.seconds')}`
              }
            />
          </div>
        </div>
        <p className="muted">
          {t(`surface.${readout.surface}` as TextKey)}
          {readout.speedKmh < HINTS_BELOW_KMH &&
            ` · ${t(transmission === 'manual' ? 'hud.controls' : 'hud.autoControls')}`}
        </p>
      </section>
      <div className="panel drive-actions">
        {readout.isOnGaragePad && <p className="garage-prompt">{t('hud.garagePrompt')}</p>}
        <button type="button" className="chip" onClick={() => useDriveStore.getState().requestReset()}>
          {t('ui.resetCar')}
        </button>
        <button type="button" className="chip" onClick={() => setMode('garage')}>
          {t('ui.backToGarage')}
        </button>
      </div>
    </>
  )
}

type ReadoutProps = { readonly label: string; readonly value: string; readonly tone?: string }

function Readout({ label, value, tone = '' }: ReadoutProps) {
  return (
    <div className={`gauge ${tone}`}>
      <span className="gauge-label">{label}</span>
      <span className="gauge-value">{value}</span>
    </div>
  )
}

/** The GDD's "drive out" step: takes the stand's engine into the car and switches to the road. */
export function useDriveOut() {
  const stats = useStandStore((s) => s.stats)
  const hasFailed = useStandStore((s) => s.stand.failure !== null)
  const canDrive = stats !== null && !hasFailed
  const driveOut = () => {
    if (!canDrive) return
    useStandStore.getState().stop()
    useDriveStore.setState({ bestSpeedKmh: 0, zeroTo60S: null })
    useGameStore.getState().setMode('drive')
  }
  return { canDrive, driveOut, idleRpm: gameData.standModel.idleRpm }
}

import { gameData, vehicleData } from '../data'
import { type TextKey, useT } from '../i18n'
import { useDriveStore, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { whole } from './format'

/** The dashboard while driving: speed and gear first, then what the GDD's quests ask about. */
export function DriveHud() {
  const t = useT()
  const readout = useDriveStore()
  const brakes = useGameStore((s) => s.vehicle.brakes)
  const setMode = useGameStore((s) => s.setMode)
  const { fadeTempC, failTempC } = vehicleData.brakes[brakes]
  const brakeTone = readout.brakeTempC >= failTempC ? 'danger' : readout.brakeTempC >= fadeTempC ? 'warn' : ''
  const gear = readout.gear < 0 ? t('hud.reverse') : String(readout.gear)

  return (
    <>
      <section className="panel drive-hud">
        <div className="speedo">
          <span className="speedo-value">{whole(readout.speedKmh)}</span>
          <span className="speedo-unit">{t('unit.kmh')}</span>
        </div>
        <div className="gauges drive-gauges">
          <Readout label={t('hud.gear')} value={gear} />
          <Readout label={t('hud.rpm')} value={whole(readout.rpm)} />
          <Readout label={t('hud.brakes')} value={`${whole(readout.brakeTempC)} °C`} tone={brakeTone} />
          <Readout label={t('hud.grade')} value={`${whole(readout.gradePercent)}%`} />
          <Readout label={t('hud.best')} value={`${whole(readout.bestSpeedKmh)} ${t('unit.kmh')}`} />
          <Readout
            label={t('hud.zeroTo60')}
            value={readout.zeroTo60S === null ? '—' : `${readout.zeroTo60S.toFixed(1)} ${t('unit.seconds')}`}
          />
        </div>
        <p className="muted">
          {t(`surface.${readout.surface}` as TextKey)} · {t('hud.controls')}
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

/** Fills the GDD's "drive out" step: starts the stand's engine in the car and switches to the road. */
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

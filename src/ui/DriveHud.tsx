import { useEffect, useState } from 'react'
import { gameData, vehicleData } from '../data'
import { type TextKey, useT } from '../i18n'
import { clutchEngagement, type EngineFailure, type Escalation, type FailureCause } from '../sim'
import { useDriveStore, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { goToGarage } from '../store/travel'
import { ControlsCard } from './ControlsCard'
import { whole } from './format'
import { JobHud } from './JobHud'

// The tachometer reads up to a little past the redline, so the red band and the limiter show.
const TACHO_OVER_REDLINE_SHARE = 1.1

/** The controls fold away once the car is under way; on the move they would only cover the road. */
const UNDER_WAY_KMH = 12

/** The dashboard while driving: rpm and gear first (the feel of the engine), then what the quests ask about. */
export function DriveHud() {
  const t = useT()
  const readout = useDriveStore()
  const brakes = useGameStore((s) => s.vehicle.brakes)
  const transmission = useGameStore((s) => s.transmission)
  const [isHelpOpen, setIsHelpOpen] = useControlsHelp()
  const { fadeTempC, failTempC } = vehicleData.brakes[brakes]
  const brakeTone = readout.brakeTempC >= failTempC ? 'danger' : readout.brakeTempC >= fadeTempC ? 'warn' : ''
  const gear =
    readout.gear < 0 ? t('hud.reverse') : readout.gear === 0 ? t('hud.neutral') : String(readout.gear)
  const tachoMax = readout.redlineRpm * TACHO_OVER_REDLINE_SHARE

  return (
    <>
      <EngineNotice />
      <JobHud />
      {isHelpOpen && <ControlsCard onClose={() => setIsHelpOpen(false)} />}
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
          <div className={transmission === 'manual' ? 'gauges drive-gauges manual' : 'gauges drive-gauges'}>
            {transmission === 'manual' && <ClutchGauge />}
            <Readout
              label={t('ui.coolant')}
              value={`${whole(readout.coolantTempC)} °C`}
              tone={coolantTone(readout.coolantTempC)}
            />
            <Readout label={t('hud.brakes')} value={`${whole(readout.brakeTempC)} °C`} tone={brakeTone} />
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
          {t(`surface.${readout.surface}` as TextKey)} · {t('hud.grade')} {whole(readout.gradePercent)}%
          {!isHelpOpen && ` · ${t('keys.show')}`}
        </p>
      </section>
      <div className="panel drive-actions">
        {readout.isOnGaragePad && <p className="garage-prompt">{t('hud.garagePrompt')}</p>}
        <button type="button" className="chip" onClick={() => useDriveStore.getState().requestReset()}>
          {t('ui.resetCar')}
        </button>
        <button type="button" className="chip" onClick={() => goToGarage()}>
          {t('ui.backToGarage')}
        </button>
      </div>
    </>
  )
}

/** Open at the start until the car first gets going; H brings it back. */
function useControlsHelp() {
  const [isOpen, setIsOpen] = useState(true)
  useEffect(() => {
    let hasLeft = false
    const unsubscribe = useDriveStore.subscribe(({ speedKmh }) => {
      if (hasLeft || speedKmh < UNDER_WAY_KMH) return
      hasLeft = true
      setIsOpen(false)
    })
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'KeyH' && !event.repeat) setIsOpen((open) => !open)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      unsubscribe()
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  return [isOpen, setIsOpen] as const
}

/** How far the clutch is let up: the bar fills as the plates close. */
function ClutchGauge() {
  const t = useT()
  const pedal = useDriveStore((s) => s.clutchPedal)
  const engagedShare = clutchEngagement(pedal, vehicleData.driving.clutch)
  const isSlipping = engagedShare > 0 && engagedShare < 1
  return (
    <div className={isSlipping ? 'gauge warn' : 'gauge'}>
      <span className="gauge-label">{t('hud.clutch')}</span>
      <span className="clutch-bar" aria-hidden="true">
        <span style={{ width: `${engagedShare * 100}%` }} />
      </span>
    </div>
  )
}

function coolantTone(tempC: number): string {
  const { warningTempC, boilTempC } = gameData.standModel
  if (tempC >= (warningTempC + boilTempC) / 2) return 'danger'
  return tempC >= warningTempC ? 'warn' : ''
}

/** A part gave out on the road: what, why, and the way home. */
function BreakdownNotice({ failure }: { readonly failure: EngineFailure }) {
  const t = useT()
  const towHome = () => {
    useStandStore.getState().clearFailure()
    // To the engine, wherever the player drove out from: that is where the broken part's slot is.
    goToGarage('engine')
  }
  return (
    <div className="panel drive-notice" role="alert">
      <strong>{t('ui.failureTitle')}</strong>
      <span>{t(`breakdown.${failure.cause}` as TextKey)}</span>
      <span>
        {t(`slot.${failure.brokenSlot}.name` as TextKey)}: {t('ui.broken')}
      </span>
      <span className="grandpa">{t(`grandpa.${failure.cause}` as TextKey)}</span>
      <button type="button" className="primary" onClick={towHome}>
        {t('ui.towHome')}
      </button>
    </div>
  )
}

/** The engine is suffering: what it is and what to do about it. */
function StrainNotice({ cause, level }: { readonly cause: FailureCause; readonly level: Escalation }) {
  const t = useT()
  return (
    <output className="panel drive-notice">
      <strong className={level === 'warning' ? 'notice-warning' : 'notice-alert'}>
        {t(`warning.${cause}` as TextKey)}
      </strong>
      <span>{t(`strain.${cause}` as TextKey)}</span>
      {level === 'powerLoss' && <span className="notice-alert">{t('notice.powerLoss')}</span>}
    </output>
  )
}

function HotBrakesNotice() {
  const t = useT()
  return (
    <output className="panel drive-notice">
      <strong className="notice-warning">{t('warning.brakes')}</strong>
      <span>{t('strain.brakes')}</span>
    </output>
  )
}

/** Why the engine died and how to start it again, or what the gearbox did not like. */
function EngineNotice() {
  const t = useT()
  const isEngineRunning = useDriveStore((s) => s.isEngineRunning)
  const isCranking = useDriveStore((s) => s.isCranking)
  const cause = useDriveStore((s) => s.stallCause)
  const notice = useDriveStore((s) => s.notice)
  const strain = useDriveStore((s) => s.strain)
  const brakes = useGameStore((s) => s.vehicle.brakes)
  const areBrakesHot = useDriveStore((s) => s.brakeTempC >= vehicleData.brakes[brakes].fadeTempC)
  const failure = useStandStore((s) => s.stand.failure)
  if (failure) return <BreakdownNotice failure={failure} />
  if (isEngineRunning && strain) return <StrainNotice {...strain} />
  if (isEngineRunning && notice !== 'gearGrind') return areBrakesHot ? <HotBrakesNotice /> : null
  if (isEngineRunning) {
    return (
      <output className="panel drive-notice">
        <strong>{t('notice.gearGrind')}</strong>
        <span>{t('notice.gearGrindHint')}</span>
      </output>
    )
  }
  return (
    <output className="panel drive-notice">
      <strong>{isCranking ? t('ui.cranking') : t('notice.stalled')}</strong>
      {!isCranking && cause && <span>{t(`stall.${cause}`)}</span>}
      {!isCranking && (
        <span className={notice === 'starterBlocked' ? 'notice-alert' : ''}>{t('notice.restart')}</span>
      )}
    </output>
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

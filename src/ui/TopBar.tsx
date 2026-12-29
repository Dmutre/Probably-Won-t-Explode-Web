import { useAudioSettings } from '../audio/engineAudio'
import { gameData } from '../data'
import { type TextKey, useLocale, useT } from '../i18n'
import type { BlockId } from '../sim/types'
import { type GarageView, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'

/** Title, sound and language, the engine and car tabs, and the block choice. */
export function TopBar() {
  const t = useT()
  const view = useGameStore((s) => s.garageView)
  const locale = useLocale((s) => s.locale)
  const setLocale = useLocale((s) => s.setLocale)
  const isMuted = useAudioSettings((s) => s.isMuted)
  const toggleMute = useAudioSettings((s) => s.toggleMute)

  return (
    <header className="sidebar-section">
      <div className="topbar-row">
        <h1>{t('app.title')}</h1>
        <div className="topbar-actions">
          <button type="button" className="ghost" onClick={toggleMute}>
            {isMuted ? t('ui.soundOff') : t('ui.sound')}
          </button>
          <button type="button" className="ghost" onClick={() => setLocale(locale === 'en' ? 'uk' : 'en')}>
            {t('ui.language')}
          </button>
        </div>
      </div>
      <GarageTabs />
      {view === 'engine' && <BlockChoice />}
    </header>
  )
}

const VIEWS: readonly GarageView[] = ['engine', 'car']

/** Switches between the engine on its stand and the car it goes into. */
function GarageTabs() {
  const t = useT()
  const view = useGameStore((s) => s.garageView)
  const setView = useGameStore((s) => s.setGarageView)
  const stopEngine = useStandStore((s) => s.stop)
  const selectSlot = useStandStore((s) => s.selectSlot)
  const show = (next: GarageView) => {
    stopEngine()
    selectSlot(null)
    setView(next)
  }
  return (
    <div className="garage-tabs">
      {VIEWS.map((id) => (
        <button
          key={id}
          type="button"
          className={id === view ? 'chip active' : 'chip'}
          aria-pressed={id === view}
          onClick={() => show(id)}
        >
          {t(`garage.${id}`)}
        </button>
      ))}
    </div>
  )
}

function BlockChoice() {
  const t = useT()
  const block = useStandStore((s) => s.build.block)
  const isLocked = useStandStore((s) => s.stand.failure !== null)
  const selectBlock = useStandStore((s) => s.selectBlock)
  const blocks = Object.keys(gameData.blocks) as BlockId[]
  return (
    <fieldset className="blocks">
      <legend className="sr-only">{t('ui.block')}</legend>
      {blocks.map((id) => (
        <button
          key={id}
          type="button"
          className={id === block ? 'chip active' : 'chip'}
          disabled={isLocked}
          onClick={() => selectBlock(id)}
        >
          {t(`block.${id}.name` as TextKey)}
        </button>
      ))}
    </fieldset>
  )
}

import { useAudioSettings } from '../audio/engineAudio'
import { gameData } from '../data'
import { useLocale, useT } from '../i18n'
import { blockItem } from '../quests/shop'
import type { BlockId } from '../sim/types'
import { useCareerStore } from '../store/careerStore'
import { type GarageView, useGameStore } from '../store/gameStore'
import { useJobStore } from '../store/jobStore'
import { useStandStore } from '../store/standStore'
import { useOffer } from './PriceTag'
import { Wallet } from './Wallet'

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
      <Wallet />
      <GarageTabs />
      {view === 'engine' && <BlockChoice />}
    </header>
  )
}

const VIEWS: readonly GarageView[] = ['engine', 'car', 'jobs']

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
    useJobStore.getState().select(null)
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
  const blocks = Object.keys(gameData.blocks) as BlockId[]
  return (
    <fieldset className="blocks">
      <legend className="sr-only">{t('ui.block')}</legend>
      {blocks.map((id) => (
        <BlockButton key={id} block={id} />
      ))}
    </fieldset>
  )
}

function BlockButton({ block }: { readonly block: BlockId }) {
  const t = useT()
  const isInstalled = useStandStore((s) => s.build.block === block)
  const isLocked = useStandStore((s) => s.stand.failure !== null)
  const fitBlock = useCareerStore((s) => s.fitBlock)
  const { cost, missing } = useOffer(blockItem(block))
  return (
    <button
      type="button"
      className={isInstalled ? 'chip active' : 'chip'}
      disabled={isLocked || missing > 0}
      title={missing > 0 ? t('shop.missing', { count: missing }) : undefined}
      onClick={() => fitBlock(block)}
    >
      {t(`block.${block}.name`)}
      {cost > 0 && <span className="price"> {cost}</span>}
    </button>
  )
}

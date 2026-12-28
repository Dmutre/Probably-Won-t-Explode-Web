import { useAudioSettings } from '../audio/engineAudio'
import { gameData } from '../data'
import { type TextKey, useLocale, useT } from '../i18n'
import type { BlockId } from '../sim/types'
import { useStandStore } from '../store/standStore'

/** Title, block choice and language switch. */
export function TopBar() {
  const t = useT()
  const block = useStandStore((s) => s.build.block)
  const isLocked = useStandStore((s) => s.stand.failure !== null)
  const selectBlock = useStandStore((s) => s.selectBlock)
  const locale = useLocale((s) => s.locale)
  const setLocale = useLocale((s) => s.setLocale)
  const isMuted = useAudioSettings((s) => s.isMuted)
  const toggleMute = useAudioSettings((s) => s.toggleMute)
  const blocks = Object.keys(gameData.blocks) as BlockId[]

  return (
    <header className="panel topbar">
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
      <p className="muted hint">{t('ui.hint')}</p>
    </header>
  )
}

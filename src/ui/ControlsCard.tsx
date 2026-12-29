import { type TextKey, useT } from '../i18n'
import { useGameStore } from '../store/gameStore'

type Row = readonly [keys: readonly string[], text: TextKey]

const COMMON: readonly Row[] = [
  [['A', 'D'], 'keys.steer'],
  [['Space'], 'keys.handbrake'],
  [['R'], 'keys.reset'],
  [['M'], 'keys.transmission'],
]
const MANUAL: readonly Row[] = [
  [['W'], 'keys.gas'],
  [['S'], 'keys.brake'],
  [['Shift'], 'keys.clutch'],
  [['E', 'Q'], 'keys.gears'],
  [['F'], 'keys.starter'],
  ...COMMON,
]
const AUTOMATIC: readonly Row[] = [[['W'], 'keys.gas'], [['S'], 'keys.brakeReverse'], ...COMMON]

/** Every key and how to pull away: up while the car waits at the start, and again on H. */
export function ControlsCard({ onClose }: { readonly onClose: () => void }) {
  const t = useT()
  const isManual = useGameStore((s) => s.transmission === 'manual')
  return (
    <aside className="panel controls-card">
      <header className="picker-header">
        <h2>{t('keys.title')}</h2>
        <button type="button" className="ghost" onClick={onClose}>
          {t('keys.hide')}
        </button>
      </header>
      {isManual ? (
        <ol className="pull-away">
          <li>{t('keys.step1')}</li>
          <li>{t('keys.step2')}</li>
          <li>{t('keys.step3')}</li>
        </ol>
      ) : (
        <p className="muted">{t('keys.automatic')}</p>
      )}
      <dl className="keys">
        {(isManual ? MANUAL : AUTOMATIC).map(([keys, text]) => (
          <div key={text}>
            <dt>
              {keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </dt>
            <dd>{t(text)}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">{t('keys.mouse')}</p>
    </aside>
  )
}

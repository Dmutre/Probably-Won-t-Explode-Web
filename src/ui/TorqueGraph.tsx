import { useT } from '../i18n'
import { type EngineStats, powerKwAt, torqueAt } from '../sim'
import { useStandStore } from '../store/standStore'
import { palette } from './palette'

const WIDTH = 320
const HEIGHT = 170
const PAD = { left: 34, right: 34, top: 12, bottom: 22 }
const SAMPLE_START_RPM = 500
const SAMPLE_STEP_RPM = 100
const RPM_GRID_STEP = 1000
const RPM_LABEL_STEP = 2000

type Scale = { readonly maxRpm: number; readonly maxTorqueNm: number; readonly maxPowerKw: number }

/** Dyno chart: torque and power over rpm, the previous build dashed, a dot where the engine runs now. */
export function TorqueGraph() {
  const t = useT()
  const stats = useStandStore((s) => s.stats)
  const previous = useStandStore((s) => s.previousStats)
  const rpm = useStandStore((s) => s.stand.rpm)
  const isRunning = useStandStore((s) => s.stand.isRunning)

  const shown = [stats, previous].filter((s): s is EngineStats => s !== null)
  if (shown.length === 0) return null

  const scale: Scale = {
    maxRpm: roundUp(Math.max(...shown.map((s) => s.redlineRpm)), RPM_GRID_STEP),
    maxTorqueNm: roundUp(Math.max(...shown.map((s) => s.peakTorqueNm)) * 1.1, 50),
    maxPowerKw: roundUp(Math.max(...shown.map((s) => s.peakPowerKw)) * 1.1, 20),
  }
  const gridRpms = Array.from({ length: scale.maxRpm / RPM_GRID_STEP + 1 }, (_, i) => i * RPM_GRID_STEP)

  return (
    <section className="panel graph">
      <h3>{t('ui.graphTitle')}</h3>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t('ui.graphTitle')}>
        {gridRpms.map((r) => (
          <g key={r}>
            <line x1={x(r, scale)} x2={x(r, scale)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="grid" />
            {r % RPM_LABEL_STEP === 0 && (
              <text x={x(r, scale)} y={HEIGHT - 6} className="axis" textAnchor="middle">
                {r / 1000}k
              </text>
            )}
          </g>
        ))}
        <text x={4} y={PAD.top + 8} className="axis" fill={palette.graphTorque}>
          {scale.maxTorqueNm} {t('unit.torque')}
        </text>
        <text x={WIDTH - 4} y={PAD.top + 8} className="axis" textAnchor="end" fill={palette.graphPower}>
          {scale.maxPowerKw} {t('unit.power')}
        </text>
        {previous && <Curves stats={previous} scale={scale} isDashed />}
        {stats && <Curves stats={stats} scale={scale} isDashed={false} />}
        {stats && isRunning && (
          <circle
            cx={x(rpm, scale)}
            cy={yTorque(torqueAt(stats.curve, rpm), scale)}
            r={4}
            fill={palette.graphTorque}
          />
        )}
      </svg>
      {previous && <p className="legend">- - - {t('ui.graphPrevious')}</p>}
    </section>
  )
}

type CurvesProps = { readonly stats: EngineStats; readonly scale: Scale; readonly isDashed: boolean }

function Curves({ stats, scale, isDashed }: CurvesProps) {
  const rpms: number[] = []
  for (let rpm = SAMPLE_START_RPM; rpm <= stats.redlineRpm; rpm += SAMPLE_STEP_RPM) rpms.push(rpm)
  const torque = rpms.map((r) => `${x(r, scale)},${yTorque(torqueAt(stats.curve, r), scale)}`).join(' ')
  const power = rpms.map((r) => `${x(r, scale)},${yPower(powerKwAt(stats.curve, r), scale)}`).join(' ')
  const dash = isDashed ? '5 4' : undefined
  return (
    <g opacity={isDashed ? 0.55 : 1}>
      <polyline
        points={torque}
        fill="none"
        stroke={palette.graphTorque}
        strokeWidth={2}
        strokeDasharray={dash}
      />
      <polyline
        points={power}
        fill="none"
        stroke={palette.graphPower}
        strokeWidth={2}
        strokeDasharray={dash}
      />
    </g>
  )
}

function x(rpm: number, scale: Scale): number {
  return PAD.left + (rpm / scale.maxRpm) * (WIDTH - PAD.left - PAD.right)
}

function yTorque(torqueNm: number, scale: Scale): number {
  return HEIGHT - PAD.bottom - (torqueNm / scale.maxTorqueNm) * (HEIGHT - PAD.top - PAD.bottom)
}

function yPower(powerKw: number, scale: Scale): number {
  return HEIGHT - PAD.bottom - (powerKw / scale.maxPowerKw) * (HEIGHT - PAD.top - PAD.bottom)
}

function roundUp(value: number, step: number): number {
  return Math.max(step, Math.ceil(value / step) * step)
}

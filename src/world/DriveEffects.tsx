import { FailureEffects } from '../garage/Effects'
import type { Emit, ParticleInit } from '../garage/ParticleField'
import { ParticleField } from '../garage/ParticleField'
import type { SurfaceId } from '../sim'
import { useStandStore } from '../store/standStore'
import { palette } from '../ui/palette'
import { carMotion, type WheelContact } from './carMotion'
import { SkidMarks, skidStrength } from './SkidMarks'

// What the tyres throw up: dust on loose ground, clods in the mud, smoke from tyres sliding on tarmac.
// Visual only, so plain randomness is fine here.

const GRAVITY_M_PER_S2 = 9.81
const DUST_FULL_MS = 22
/** The stand's effects are built at stand scale; the car carries a smaller engine. */
const BURST_SCALE = 0.6
const DUSTY: readonly SurfaceId[] = ['flatDirt', 'brokenRoad', 'steepDirt', 'softSand']

function jitter(spread: number): number {
  return (Math.random() - 0.5) * spread
}

type Puff = Omit<ParticleInit, 'position'>

/** Emits up to `perS` puffs a second under every wheel, scaled by what `strength` says about it. */
function wheelSource(perS: number, strength: (wheel: WheelContact) => number, puff: (s: number) => Puff) {
  return (dtS: number, emit: Emit) => {
    for (const wheel of carMotion.wheels) {
      if (!wheel.isInContact) continue
      const share = strength(wheel)
      if (share <= 0.05) continue
      // The fraction left over becomes a chance, so a slow screen shows as much dust as a fast one.
      const count = Math.floor(perS * share * dtS + Math.random())
      for (let n = 0; n < count; n++)
        emit({ position: [wheel.x + jitter(0.25), wheel.y + 0.1, wheel.z + jitter(0.25)], ...puff(share) })
    }
  }
}

const speedShare = () => Math.min(1, Math.abs(carMotion.speedMs) / DUST_FULL_MS)

const dust = wheelSource(
  45,
  (wheel) =>
    DUSTY.includes(wheel.surface) ? Math.min(1, speedShare() * 0.55 + skidStrength(wheel) * 0.7) : 0,
  (share) => ({
    velocity: [jitter(1.2), 0.5 + Math.random() * 0.9, jitter(1.2)],
    lifeS: 0.8 + Math.random() * 0.9,
    sizeM: 0.1,
    growthMPerS: 0.45 + share * 0.5,
  }),
)

const mud = wheelSource(
  55,
  (wheel) => (wheel.surface === 'mud' ? Math.min(1, speedShare() + skidStrength(wheel)) : 0),
  () => ({
    velocity: [jitter(2.5), 2 + Math.random() * 2.5, jitter(2.5)],
    lifeS: 0.9,
    sizeM: 0.04 + Math.random() * 0.05,
    growthMPerS: 0,
  }),
)

const smoke = wheelSource(
  50,
  (wheel) => (wheel.surface === 'asphalt' ? skidStrength(wheel) - 0.2 : 0),
  () => ({
    velocity: [jitter(0.8), 0.4 + Math.random() * 0.6, jitter(0.8)],
    lifeS: 0.7 + Math.random() * 0.8,
    sizeM: 0.1,
    growthMPerS: 0.7,
  }),
)

/** Warning puffs start here and thicken to a plume. */
const VISIBLE_STRESS = 0.05
const ENGINE_PUFFS_PER_S = 34

/** Steam from the radiator or smoke from the block, trailing behind the moving car. */
function engineSource(kind: 'steam' | 'smoke') {
  return (dtS: number, emit: Emit) => {
    const { x, y, z, [kind]: strength } = carMotion.engine
    if (strength < VISIBLE_STRESS) return
    const count = Math.floor(ENGINE_PUFFS_PER_S * strength * dtS + Math.random())
    for (let n = 0; n < count; n++)
      emit({
        position: [x + jitter(0.3), y, z + jitter(0.3)],
        velocity: [jitter(0.5), 1 + Math.random() * (1 + strength), jitter(0.5)],
        lifeS: 1.1 + Math.random() * 0.9,
        sizeM: 0.07,
        growthMPerS: 0.25 + 0.35 * strength,
      })
  }
}

const engineSteam = engineSource('steam')
const engineSmoke = engineSource('smoke')

/** The burst of the failure itself, where the car was at that moment. */
function EngineBurst() {
  const failureCount = useStandStore((s) => s.failureCount)
  const hasFailed = useStandStore((s) => s.stand.failure !== null)
  if (!hasFailed) return null
  const { x, y, z } = carMotion.engine
  return (
    <group key={failureCount} position={[x, y - 0.3, z]} scale={BURST_SCALE}>
      <FailureEffects />
    </group>
  )
}

export function DriveEffects() {
  return (
    <>
      <EngineBurst />
      <ParticleField
        color={palette.steam}
        shape="sphere"
        maxCount={90}
        gravityMPerS2={-0.3}
        source={engineSteam}
        opacity={0.5}
      />
      <ParticleField
        color={palette.smoke}
        shape="sphere"
        maxCount={90}
        gravityMPerS2={-0.2}
        source={engineSmoke}
        opacity={0.5}
      />
      <SkidMarks />
      <ParticleField
        color={palette.dust}
        shape="sphere"
        maxCount={220}
        gravityMPerS2={-0.2}
        source={dust}
        opacity={0.35}
      />
      <ParticleField
        color={palette.tyreSmoke}
        shape="sphere"
        maxCount={160}
        gravityMPerS2={-0.4}
        source={smoke}
        opacity={0.3}
      />
      <ParticleField
        color={palette.mud}
        shape="box"
        maxCount={160}
        gravityMPerS2={GRAVITY_M_PER_S2}
        source={mud}
        opacity={1}
      />
    </>
  )
}

import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import { playLanding, updateRoadSound } from '../audio/engineAudio'
import { carMotion } from './carMotion'
import { skidStrength } from './SkidMarks'

/** Change of vertical speed in one step that is worth a thud, and the one that is as loud as it gets. */
const THUD_FROM_MS = 0.45
const THUD_FULL_MS = 2

/** Feeds what the tyres are doing to the road sound every frame. */
export function RoadNoise() {
  useEffect(() => () => updateRoadSound(null), [])
  useFrame(() => {
    const touching = carMotion.wheels.filter((wheel) => wheel.isInContact)
    const onTarmac = touching.filter((wheel) => wheel.surface === 'asphalt')
    const onLoose = touching.filter((wheel) => wheel.surface !== 'asphalt')
    updateRoadSound({
      speedMs: touching.length > 0 ? carMotion.speedMs : 0,
      looseShare: onLoose.length / Math.max(1, touching.length),
      squeal: Math.max(0, ...onTarmac.map((wheel) => skidStrength(wheel) - 0.15)),
      scrape: Math.max(0, ...onLoose.map(skidStrength)),
    })
    if (carMotion.bumpMs > THUD_FROM_MS)
      playLanding(Math.min(1, (carMotion.bumpMs - THUD_FROM_MS) / (THUD_FULL_MS - THUD_FROM_MS)))
    carMotion.bumpMs = 0
  })
  return null
}

import { useFrame } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import type { Group } from 'three'
import { playClunk } from '../audio/engineAudio'

const DROP_HEIGHT_M = 0.6
const DROP_DURATION_S = 0.45
const START_SCALE = 0.75

/** Bounces like something heavy settling: three shrinking hops. */
function easeOutBounce(t: number): number {
  const n = 7.5625
  const d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75
  if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375
  return n * (t - 2.625 / d) ** 2 + 0.984375
}

/**
 * Drops a freshly installed part into its socket. Key it on the part id so a new part plays it again.
 * One click, one satisfying clunk: the GDD's "part goes in with a short animation".
 */
export function DropIn({ children }: { readonly children: ReactNode }) {
  const group = useRef<Group>(null)
  const ageS = useRef(0)
  const hasLanded = useRef(false)

  useFrame((_, frameS) => {
    const g = group.current
    if (!g || hasLanded.current) return
    ageS.current += frameS
    const t = Math.min(1, ageS.current / DROP_DURATION_S)
    const settled = easeOutBounce(t)
    g.position.y = (1 - settled) * DROP_HEIGHT_M
    g.scale.setScalar(START_SCALE + (1 - START_SCALE) * Math.min(1, t * 2))
    if (t >= 1) {
      hasLanded.current = true
      playClunk()
    }
  })

  return (
    <group ref={group} position={[0, DROP_HEIGHT_M, 0]} scale={START_SCALE}>
      {children}
    </group>
  )
}

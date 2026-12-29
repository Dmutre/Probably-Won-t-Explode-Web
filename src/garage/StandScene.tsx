import { OrbitControls } from '@react-three/drei'
import { useMemo } from 'react'
import { Vector3 } from 'three'
import { gameData } from '../data'
import { useStandStore } from '../store/standStore'
import { CameraRig } from './CameraRig'
import { FailureEffects, WarningEffects } from './Effects'
import { Engine } from './Engine'
import { GarageRoom } from './GarageRoom'
import { engineLayout } from './layout'

const OVERVIEW_CAMERA = new Vector3(2.4, 1.9, 2.8)
const OVERVIEW_TARGET = new Vector3(0, 0.6, 0)
// The camera backs off further from bigger blocks so the whole socket area stays in view.
const FOCUS_DISTANCE_M = 1.4
const PISTON_VIEW = new Vector3(1, 0.3, 0.55).normalize()

export function StandScene() {
  return (
    <>
      <GarageRoom hasStand />
      <Engine />
      <WarningEffects />
      <FailureEffects />
      <StandCamera />
      <OrbitControls makeDefault minDistance={0.8} maxDistance={6} maxPolarAngle={Math.PI / 2.1} />
    </>
  )
}

/**
 * Looks at a socket from its own side of the engine, a little above and to the front, never from
 * straight overhead.
 */
function sideView(x: number, z: number): Vector3 {
  const horizontal = new Vector3(x, 0, z)
  if (horizontal.lengthSq() < 1e-4) horizontal.set(1, 0, 1)
  horizontal.normalize()
  return new Vector3(horizontal.x + 0.3, 0.55, horizontal.z + 0.4).normalize()
}

/** Looks at the selected socket, or at the whole engine when nothing is selected. */
function StandCamera() {
  const selectedSlot = useStandStore((s) => s.selectedSlot)
  const block = useStandStore((s) => s.build.block)
  const goal = useMemo(() => {
    if (selectedSlot === null) return { target: OVERVIEW_TARGET, position: OVERVIEW_CAMERA }
    const layout = engineLayout(gameData.blocks[block])
    const [x, y, z] = layout.sockets[selectedSlot]
    const target = new Vector3(x, y, z)
    // Pistons are seen through the side of the block; everything else from outside its own socket.
    const outward = selectedSlot === 'pistons' ? PISTON_VIEW : sideView(x, z)
    const distanceM = FOCUS_DISTANCE_M + layout.bankLengthM * 0.8
    return { target, position: target.clone().addScaledVector(outward, distanceM) }
  }, [selectedSlot, block])

  return <CameraRig goal={goal} />
}

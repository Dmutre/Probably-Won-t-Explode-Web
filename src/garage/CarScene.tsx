import { OrbitControls } from '@react-three/drei'
import { useMemo } from 'react'
import { Vector3 } from 'three'
import { vehicleData } from '../data'
import { type CarSlot, restingSpringLengthM, wheelRadiusM } from '../sim'
import { useGameStore } from '../store/gameStore'
import { BuggyBody } from '../world/BuggyModel'
import { MOUNT_Y_M } from '../world/chassisLayout'
import { Wheels } from '../world/Wheels'
import { type CameraGoal, CameraRig } from './CameraRig'
import { GarageRoom } from './GarageRoom'

// The car on the garage floor, standing on its own springs: every part the player picks is on it.

const OVERVIEW: CameraGoal = {
  target: new Vector3(0, 0.45, 0.1),
  position: new Vector3(2.9, 1.5, 3.3),
}
const FRONT_WHEEL: CameraGoal = {
  target: new Vector3(0.75, 0.35, 1.15),
  position: new Vector3(2.5, 0.75, 1.95),
}
/** Low from the side, between the wheels: the gearbox hangs under the floor. */
const UNDER_THE_FLOOR: CameraGoal = {
  target: new Vector3(0, 0.3, -0.4),
  position: new Vector3(1.9, 0.4, 0.3),
}
const VIEWS: Readonly<Record<CarSlot, CameraGoal>> = {
  gearbox: UNDER_THE_FLOOR,
  drive: { target: new Vector3(0, 0.3, 0.1), position: new Vector3(3.1, 0.25, 0.9) },
  suspension: { target: new Vector3(0.45, 0.45, 1.15), position: new Vector3(1.3, 0.85, 3) },
  wheels: FRONT_WHEEL,
  tyres: { ...FRONT_WHEEL, position: new Vector3(1.9, 0.6, 2.9) },
  brakes: { ...FRONT_WHEEL, position: new Vector3(2.1, 0.45, 1.35) },
}

const onSprings = () => null

export function CarScene() {
  const setup = useGameStore((s) => s.vehicle)
  const selectedSlot = useGameStore((s) => s.selectedCarSlot)
  const goal = selectedSlot === null ? OVERVIEW : VIEWS[selectedSlot]
  const rideHeightM = useMemo(
    () =>
      wheelRadiusM(setup.chassis, vehicleData) +
      restingSpringLengthM(setup.suspension, vehicleData) -
      MOUNT_Y_M,
    [setup],
  )
  return (
    <>
      <GarageRoom hasStand={false} />
      <group position={[0, rideHeightM, 0]}>
        <BuggyBody setup={setup} />
        <Wheels setup={setup} springLengthM={onSprings} />
      </group>
      <CameraRig goal={goal} />
      <OrbitControls makeDefault minDistance={1} maxDistance={6} maxPolarAngle={Math.PI / 2.05} />
    </>
  )
}

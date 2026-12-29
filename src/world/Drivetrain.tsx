import { Metal } from '../garage/models/primitives'
import type { DriveId, GearboxId } from '../sim'
import { palette } from '../ui/palette'
import { AXLE_Z_M } from './chassisLayout'

// Gearbox, differentials and the shaft to the front axle: what the player picked under "gearbox" and "drive".

/** The shafts turn at this height in the chassis frame, under the floor. */
export const DRIVELINE_Y_M = -0.2
export const DIFF_HALF_M = 0.09
const GEARBOX_Z_M = -0.42
/** A pulling box carries bigger gears, a short one fewer of them. */
const GEARBOX: Readonly<Record<GearboxId, { size: [number, number, number]; ribs: number; color: string }>> =
  {
    road: { size: [0.2, 0.2, 0.36], ribs: 5, color: palette.aluminium },
    short: { size: [0.18, 0.18, 0.26], ribs: 4, color: palette.fuelSystem },
    low: { size: [0.28, 0.26, 0.42], ribs: 5, color: palette.standSteel },
  }

export function isDrivenWheel(drive: DriveId, isFront: boolean): boolean {
  return drive === 'fourByFour' || !isFront
}

type DrivetrainProps = { readonly gearbox: GearboxId; readonly drive: DriveId }

export function Drivetrain({ gearbox, drive }: DrivetrainProps) {
  const { size, ribs, color } = GEARBOX[gearbox]
  const [widthM, heightM, lengthM] = size
  const shaftLengthM = AXLE_Z_M.front - GEARBOX_Z_M
  return (
    <group position={[0, DRIVELINE_Y_M, 0]}>
      <group position={[0, 0.06, GEARBOX_Z_M]}>
        <mesh castShadow>
          <boxGeometry args={size} />
          <Metal color={color} metalness={0.4} />
        </mesh>
        {Array.from({ length: ribs }, (_, i) => ((i + 0.5) / ribs - 0.5) * lengthM).map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <boxGeometry args={[widthM + 0.03, heightM + 0.03, 0.018]} />
            <Metal color={palette.castIron} metalness={0.4} />
          </mesh>
        ))}
      </group>
      <Differential z={AXLE_Z_M.rear} />
      {drive === 'fourByFour' && (
        <>
          <Differential z={AXLE_Z_M.front} />
          <mesh position={[0, 0, GEARBOX_Z_M + shaftLengthM / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, shaftLengthM, 8]} />
            <Metal color={palette.boost} metalness={0.4} />
          </mesh>
        </>
      )}
    </group>
  )
}

function Differential({ z }: { readonly z: number }) {
  return (
    <mesh position={[0, 0, z]} castShadow>
      <icosahedronGeometry args={[0.11, 1]} />
      <Metal color={palette.castIron} metalness={0.5} />
    </mesh>
  )
}

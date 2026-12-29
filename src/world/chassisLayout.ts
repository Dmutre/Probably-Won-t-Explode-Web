// Where things sit in the chassis frame: x across (+x is the car's left), y up, z forward.

export const TRACK_HALF_M = 0.78
export const AXLE_Z_M = { front: 1.15, rear: -1.05 }
export const WHEELBASE_M = AXLE_Z_M.front - AXLE_Z_M.rear
export const MOUNT_Y_M = -0.05
/** The engine behind the seat puts 55% of the weight on the rear axle, as in vehicle.json (twoWheel). */
export const CENTER_OF_MASS = { x: 0, y: -0.08, z: -0.06 }

export type WheelMount = { readonly x: number; readonly z: number; readonly isFront: boolean }

export const WHEELS: readonly WheelMount[] = [
  { x: TRACK_HALF_M, z: AXLE_Z_M.front, isFront: true },
  { x: -TRACK_HALF_M, z: AXLE_Z_M.front, isFront: true },
  { x: TRACK_HALF_M, z: AXLE_Z_M.rear, isFront: false },
  { x: -TRACK_HALF_M, z: AXLE_Z_M.rear, isFront: false },
]

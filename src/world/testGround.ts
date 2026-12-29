import groundJson from '../data/testGround.json'
import type { SurfaceId } from '../sim/vehicle'

// The test ground (stage 2): a runway, three ramps, sand and mud, a braking zone and the garage pad.
// Layout lives in src/data/testGround.json; this module answers questions about it.

export type Zone = {
  readonly name: string
  readonly surface: SurfaceId
  readonly minX: number
  readonly maxX: number
  readonly minZ: number
  readonly maxZ: number
}

export type Ramp = {
  readonly gradePercent: number
  /** Centre line of the ramp across x, and where its up-slope starts along z. */
  readonly x: number
  readonly z: number
  readonly widthM: number
  /** Length of the up-slope along the ground. */
  readonly lengthM: number
  readonly plateauM: number
}

export const testGround = groundJson as {
  readonly size: { readonly widthM: number; readonly lengthM: number }
  readonly baseSurface: SurfaceId
  readonly spawn: { readonly x: number; readonly z: number; readonly headingRad: number }
  readonly garagePad: { readonly x: number; readonly z: number; readonly sizeM: number }
  readonly zones: readonly Zone[]
  readonly ramps: readonly Ramp[]
  readonly brakeZone: {
    readonly startZ: number
    readonly endZ: number
    readonly coneSpacingM: number
    readonly laneHalfWidthM: number
  }
}

/** Rise of a ramp: grade is rise over run, so the slope angle is atan(grade). */
export function rampAngleRad(ramp: Ramp): number {
  return Math.atan(ramp.gradePercent / 100)
}

export function rampHeightM(ramp: Ramp): number {
  return ramp.lengthM * (ramp.gradePercent / 100)
}

function isOnRamp(ramp: Ramp, x: number, z: number): boolean {
  const end = ramp.z + ramp.lengthM + ramp.plateauM + ramp.lengthM
  return Math.abs(x - ramp.x) <= ramp.widthM / 2 && z >= ramp.z && z <= end
}

/** The surface under a point: ramps are paved, zones override the ground, anywhere else is dirt. */
export function surfaceAt(x: number, z: number): SurfaceId {
  if (testGround.ramps.some((ramp) => isOnRamp(ramp, x, z))) return 'asphalt'
  const zone = testGround.zones.find((z0) => x >= z0.minX && x <= z0.maxX && z >= z0.minZ && z <= z0.maxZ)
  return zone?.surface ?? testGround.baseSurface
}

/** The ramp under a point, for the HUD ("Ramp 15%"). */
export function rampAt(x: number, z: number): Ramp | undefined {
  return testGround.ramps.find((ramp) => isOnRamp(ramp, x, z))
}

export function isOnGaragePad(x: number, z: number): boolean {
  const pad = testGround.garagePad
  return Math.abs(x - pad.x) <= pad.sizeM / 2 && Math.abs(z - pad.z) <= pad.sizeM / 2
}

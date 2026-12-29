import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import type { RapierRigidBody } from '@react-three/rapier'
import { Quaternion, Vector3 } from 'three'
import { vehicleData } from '../data'
import {
  type Car,
  type DriveOutput,
  type SurfaceId,
  type SuspensionSpec,
  springDamping,
  steerAngleRad,
  steerLockRad,
  type TyreForce,
  tyreForce,
  tyreGrip,
} from '../sim'
import { G_M_PER_S2 } from '../sim/constants'
import { carMotion, type WheelContact } from './carMotion'
import { AXLE_Z_M, CENTER_OF_MASS, MOUNT_Y_M, WHEELBASE_M, WHEELS, type WheelMount } from './chassisLayout'
import { surfaceAt } from './testGround'
import type { Pedals } from './useDriveKeys'

// Carries forces between the simulation and Rapier: measures how the body and each wheel move, asks
// src/sim/handling.ts for the tyre forces and pushes the body with them at the contact points. Rapier's
// ray-cast vehicle only does the springs; its own friction is switched off.

const quaternion = new Quaternion()
const along = new Vector3()
const right = new Vector3()
const normal = new Vector3()
const point = new Vector3()

export const CHASSIS_HALF_EXTENTS: [number, number, number] = [0.7, 0.22, 1.4]
const FORWARD_AXIS_Z = 2
const WHEEL_DIRECTION = { x: 0, y: -1, z: 0 }
const WHEEL_AXLE = { x: -1, y: 0, z: 0 }
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 }
/** Engine force over traction, past 1, at which the wheels visibly spin as fast as they can. */
const SPIN_AT_USE = 1.2

/** I = m·k²: a tube frame with its weight in the engine and wheels, not an even box. */
export function chassisMassProperties(massKg: number) {
  const { pitch, yaw, roll } = vehicleData.handling.gyrationRadiusM
  return {
    mass: massKg,
    centerOfMass: CENTER_OF_MASS,
    principalAngularInertia: { x: massKg * pitch ** 2, y: massKg * yaw ** 2, z: massKg * roll ** 2 },
    angularInertiaLocalFrame: NO_ROTATION,
  }
}

export function addWheels(
  vehicle: DynamicRayCastVehicleController,
  suspension: SuspensionSpec,
  radiusM: number,
  massKg: number,
): void {
  // Rapier's controller assumes the chassis drives along x; this car's nose points along +z.
  vehicle.setIndexForwardAxis = FORWARD_AXIS_Z
  const { compressionDamping, reboundDamping } = vehicleData.handling
  WHEELS.forEach((wheel, i) => {
    vehicle.addWheel(
      { x: wheel.x, y: MOUNT_Y_M, z: wheel.z },
      WHEEL_DIRECTION,
      WHEEL_AXLE,
      suspension.travelM,
      radiusM,
    )
    vehicle.setWheelSuspensionStiffness(i, suspension.stiffness)
    vehicle.setWheelSuspensionCompression(i, springDamping(suspension.stiffness, compressionDamping))
    vehicle.setWheelSuspensionRelaxation(i, springDamping(suspension.stiffness, reboundDamping))
    vehicle.setWheelMaxSuspensionTravel(i, suspension.travelM)
    vehicle.setWheelMaxSuspensionForce(i, massKg * G_M_PER_S2 * 4)
    // Tyre forces are ours, so Rapier's own friction is off.
    vehicle.setWheelFrictionSlip(i, 0)
    vehicle.setWheelSideFrictionStiffness(i, 0)
  })
}

export type BodyMotion = {
  readonly forward: Vector3
  readonly right: Vector3
  forwardMs: number
  /** Sideways speed of the rear axle, to the right. */
  rearSideMs: number
}

export function createBodyMotion(): BodyMotion {
  return { forward: new Vector3(), right: new Vector3(), forwardMs: 0, rearSideMs: 0 }
}

export function measureBody(chassis: RapierRigidBody, motion: BodyMotion): void {
  const r = chassis.rotation()
  quaternion.set(r.x, r.y, r.z, r.w)
  motion.forward.set(0, 0, 1).applyQuaternion(quaternion)
  motion.right.set(-1, 0, 0).applyQuaternion(quaternion)
  const v = chassis.linvel()
  motion.forwardMs = motion.forward.dot(point.set(v.x, v.y, v.z))
  const p = chassis.translation()
  point.set(p.x, p.y, p.z).addScaledVector(motion.forward, AXLE_Z_M.rear)
  const rear = chassis.velocityAtPoint(point)
  motion.rearSideMs = motion.right.dot(point.set(rear.x, rear.y, rear.z))
}

export type TyreStep = {
  readonly car: Car
  readonly massKg: number
  readonly output: DriveOutput
  readonly pedals: Pedals
  readonly surfaceId: SurfaceId
  readonly dtS: number
}

type Push = { readonly impulse: Vector3; readonly at: { x: number; y: number; z: number } }

/** Pushes the body with the tyre forces of all four wheels and reports each wheel in `carMotion`. */
export function applyTyreForces(
  vehicle: DynamicRayCastVehicleController,
  chassis: RapierRigidBody,
  body: BodyMotion,
  step: TyreStep,
): void {
  const { car, output, pedals } = step
  const { handling, surfaces } = vehicleData
  const bodySurface = { cargoKg: car.cargoKg, ...surfaces[step.surfaceId] }
  const bodyGrip = tyreGrip(car.chassis, bodySurface, vehicleData)
  const lockRad = steerLockRad(body.forwardMs, WHEELBASE_M, bodyGrip, bodySurface.ground, handling)
  carMotion.steerRad = steerAngleRad(
    pedals.steer,
    lockRad,
    body.forwardMs,
    body.rearSideMs,
    bodySurface.ground,
    handling,
  )

  const loads = WHEELS.map((_, i) =>
    vehicle.wheelIsInContact(i) ? (vehicle.wheelSuspensionForce(i) ?? 0) : 0,
  )
  const support: Support = {
    totalLoadN: loads.reduce((sum, loadN) => sum + loadN, 0),
    touching: loads.filter((loadN) => loadN > 0).length,
  }
  const pushes: Push[] = []
  WHEELS.forEach((mount, i) => {
    const wheel = carMotion.wheels[i]
    if (!wheel) return
    const loadN = loads[i] ?? 0
    const isDriven = car.chassis.drive === 'fourByFour' || !mount.isFront
    wheel.isInContact = loadN > 0
    wheel.isLocked = pedals.isHandbrake && !mount.isFront
    const overTraction = isDriven && !wheel.isLocked ? output.tractionUse - 1 : 0
    // Letting the clutch up in too low a gear drags the wheels instead of spinning them.
    const isEngineBraking = output.driveForceN * body.forwardMs < 0
    wheel.wheelspin = Math.min(1, Math.max(0, overTraction) / SPIN_AT_USE) * (isEngineBraking ? -1 : 1)
    wheel.slipShare = 0
    const contact = vehicle.wheelContactPoint(i)
    const contactNormal = vehicle.wheelContactNormal(i)
    if (loadN <= 0 || !contact || !contactNormal) return

    normal.set(contactNormal.x, contactNormal.y, contactNormal.z)
    aimWheel(body, mount.isFront ? carMotion.steerRad : 0)
    Object.assign(wheel, { x: contact.x, y: contact.y, z: contact.z })
    wheel.surface = surfaceAt(contact.x, contact.z)
    const force = wheelForce(chassis, mount, wheel, isDriven, loadN, support, step)
    wheel.slipShare = force.slipShare
    const impulse = along.clone().multiplyScalar(force.alongN).addScaledVector(right, force.sideN)
    pushes.push({ impulse: impulse.multiplyScalar(step.dtS), at: contact })
  })
  // All together, after every wheel is measured: one by one, the first wheel's push would change what the
  // others feel, and the car would slowly pull to one side.
  for (const { impulse, at } of pushes) chassis.applyImpulseAtPoint(impulse, at, true)
}

/** Sets `along` and `right` to the wheel's own directions, laid flat on the ground under it (`normal`). */
function aimWheel(body: BodyMotion, angleRad: number): void {
  along.copy(body.forward).multiplyScalar(Math.cos(angleRad)).addScaledVector(body.right, Math.sin(angleRad))
  along.addScaledVector(normal, -along.dot(normal)).normalize()
  right.crossVectors(along, normal)
}

type Support = { readonly totalLoadN: number; readonly touching: number }

function wheelForce(
  chassis: RapierRigidBody,
  mount: WheelMount,
  wheel: WheelContact,
  isDriven: boolean,
  loadN: number,
  support: Support,
  step: TyreStep,
): TyreForce {
  const { car, output, massKg } = step
  const v = chassis.velocityAtPoint(wheel)
  const massShareKg = massKg / support.touching
  // On the handbrake alone, the two rear wheels hold the whole car on a slope.
  const holdingKg = wheel.isLocked ? massKg / (WHEELS.length / 2) : massShareKg
  const drivenCount = car.chassis.drive === 'fourByFour' ? WHEELS.length : WHEELS.length / 2
  const conditions = { cargoKg: car.cargoKg, ...vehicleData.surfaces[wheel.surface] }
  return tyreForce(
    {
      alongMs: v.x * along.x + v.y * along.y + v.z * along.z,
      sideMs: v.x * right.x + v.y * right.y + v.z * right.z,
      loadN,
      massShareKg,
      slopeAlongN: -holdingKg * G_M_PER_S2 * along.y,
      slopeSideN: -massShareKg * G_M_PER_S2 * right.y,
    },
    {
      driveForceN: isDriven ? output.driveForceN / drivenCount : 0,
      // Ideal brake balance: each wheel brakes by the weight it carries.
      brakeForceN: (output.brakeForceN * loadN) / support.totalLoadN,
      isLocked: wheel.isLocked,
      isRear: !mount.isFront,
    },
    tyreGrip(car.chassis, conditions, vehicleData),
    conditions.ground,
    step.dtS,
    vehicleData.handling,
  )
}

/** Rolling resistance and drag act against the motion: F = c_rr·m·g + ½ρ·CdA·v². */
export function applyResistance(chassis: RapierRigidBody, resistanceN: number, dtS: number) {
  const v = chassis.linvel()
  const speedMs = Math.hypot(v.x, v.y, v.z)
  if (speedMs < 0.05) return
  // Never more than stops the car: in deep sand resistance would otherwise push it backwards.
  const impulse = Math.min(resistanceN * dtS, chassis.mass() * speedMs * 0.5)
  const scale = -impulse / speedMs
  chassis.applyImpulse({ x: v.x * scale, y: v.y * scale, z: v.z * scale }, true)
}

/** Slope of the ground along the car, percent, from what the wheels stand on (not from the body's pitch). */
export function groundGradePercent(vehicle: DynamicRayCastVehicleController, body: BodyMotion): number {
  normal.set(0, 0, 0)
  WHEELS.forEach((_, i) => {
    const n = vehicle.wheelIsInContact(i) ? vehicle.wheelContactNormal(i) : null
    if (n) normal.add(point.set(n.x, n.y, n.z))
  })
  if (normal.lengthSq() === 0) return 0
  normal.normalize()
  along.copy(body.forward).addScaledVector(normal, -body.forward.dot(normal)).normalize()
  return (Math.abs(along.y) / Math.max(1e-3, Math.hypot(along.x, along.z))) * 100
}

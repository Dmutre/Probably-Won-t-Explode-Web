import RAPIER from '@dimforge/rapier3d-compat'
import { gameData, vehicleData } from '../../src/data'
import {
  type Car,
  type DrivetrainState,
  driveEnvironment,
  engineStats,
  type SurfaceId,
  startDrivetrain,
  stepDrivetrain,
  type VehicleSetup,
  vehicleMassKg,
  wheelRadiusM,
} from '../../src/sim'
import { G_M_PER_S2, msToKmh } from '../../src/sim/constants'
import { PEDALS_AT_REST, type Pedals, smoothSteer } from '../../src/world/useDriveKeys'
import {
  addWheels,
  applyResistance,
  applyTyreForces,
  CHASSIS_HALF_EXTENTS,
  chassisMassProperties,
  createBodyMotion,
  measureBody,
} from '../../src/world/vehiclePhysics'
import { type ReferenceEngineBuild, referenceBuild } from '../sim/referenceBuild'

// The same car, tyres and springs as in the game, in a bare Rapier world: one endless plane, no browser.

const STEP_S = 1 / 60

export type Sample = {
  readonly timeS: number
  readonly speedKmh: number
  /** Angle between where the car points and where it goes; positive when it slides to its right. */
  readonly slideDeg: number
  readonly yawRateDegS: number
  readonly headingDeg: number
  readonly heightM: number
  readonly rollDeg: number
  readonly x: number
  readonly z: number
}

export const STARTER_CAR: VehicleSetup = {
  chassis: { body: 'buggy', gearbox: 'road', drive: 'twoWheel', wheels: 'std', tyres: 'allTerrain' },
  brakes: 'disc',
  suspension: 'offRoad',
  cargoKg: 0,
}

export async function createTestDrive(
  surfaceId: SurfaceId,
  slopePercent = 0,
  setup = STARTER_CAR,
  build: ReferenceEngineBuild = { block: 'inline4' },
) {
  await RAPIER.init()
  const slopeRad = Math.atan(slopePercent / 100)
  const world = new RAPIER.World({ x: 0, y: -G_M_PER_S2, z: 0 })
  world.timestep = STEP_S
  // Nose up: a turn of −angle about x lifts +z.
  const uphill = { x: -Math.sin(slopeRad / 2), y: 0, z: 0, w: Math.cos(slopeRad / 2) }
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(4000, 1, 4000)
      .setTranslation(0, -Math.cos(slopeRad), Math.sin(slopeRad))
      .setRotation(uphill),
  )

  const car: Car = {
    engine: engineStats(referenceBuild(build), gameData, gameData.environment),
    chassis: setup.chassis,
    brakes: setup.brakes,
    cargoKg: setup.cargoKg,
  }
  const massKg = vehicleMassKg(car.engine, car.chassis, setup.cargoKg, vehicleData)
  const chassis = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 0.62, 0)
      .setRotation(uphill)
      .setAngularDamping(vehicleData.handling.angularDampingPerS)
      .setCanSleep(false),
  )
  const p = chassisMassProperties(massKg)
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(...CHASSIS_HALF_EXTENTS).setMassProperties(
      p.mass,
      p.centerOfMass,
      p.principalAngularInertia,
      p.angularInertiaLocalFrame,
    ),
    chassis,
  )
  const vehicle = world.createVehicleController(chassis)
  addWheels(
    vehicle,
    vehicleData.suspensions[setup.suspension],
    wheelRadiusM(car.chassis, vehicleData),
    massKg,
  )

  const { idleRpm } = gameData.standModel
  const { airTempC } = gameData.environment
  let state: DrivetrainState = startDrivetrain(airTempC, idleRpm)
  const motion = createBodyMotion()
  let timeS = 0
  let pedals = PEDALS_AT_REST

  const sample = (): Sample => {
    measureBody(chassis, motion)
    const v = chassis.linvel()
    const sideMs = v.x * motion.right.x + v.z * motion.right.z
    const at = chassis.translation()
    return {
      timeS,
      speedKmh: msToKmh(Math.hypot(v.x, v.z)),
      slideDeg: (Math.atan2(sideMs, Math.abs(motion.forwardMs)) * 180) / Math.PI,
      yawRateDegS: (-chassis.angvel().y * 180) / Math.PI,
      headingDeg: (Math.atan2(-motion.forward.x, motion.forward.z) * 180) / Math.PI,
      heightM: at.y,
      rollDeg: (Math.asin(motion.right.y) * 180) / Math.PI,
      x: at.x,
      z: at.z,
    }
  }

  /** Holds the pedals for a while and returns a sample per step. */
  const drive = (held: Partial<Pedals>, seconds: number): Sample[] => {
    const samples: Sample[] = []
    for (let step = 0; step < seconds / STEP_S; step++) {
      // Steering ramps in as it does from the keyboard.
      const steer = smoothSteer(pedals.steer, held.steer ?? 0, STEP_S)
      pedals = { ...PEDALS_AT_REST, ...held, steer }
      vehicle.updateVehicle(STEP_S, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC)
      measureBody(chassis, motion)
      const result = stepDrivetrain(
        state,
        { throttle: pedals.throttle, brake: pedals.brake, shift: 0, clutch: 0, isStarting: false },
        motion.forwardMs,
        STEP_S,
        car,
        { cargoKg: setup.cargoKg, ...vehicleData.surfaces[surfaceId] },
        driveEnvironment(car.engine, gameData, 'automatic'),
        vehicleData,
        vehicleData.driving,
      )
      state = result.state
      applyTyreForces(vehicle, chassis, motion, {
        car,
        massKg,
        output: result.output,
        pedals,
        surfaceId,
        dtS: STEP_S,
      })
      applyResistance(chassis, result.output.resistanceN, STEP_S)
      world.step()
      timeS += STEP_S
      samples.push(sample())
    }
    return samples
  }

  /** Accelerates in a straight line to a speed. */
  const reach = (speedKmh: number) => {
    for (let tries = 0; tries < 600 && sample().speedKmh < speedKmh; tries++) drive({ throttle: 1 }, 0.1)
  }

  return { drive, reach, sample }
}

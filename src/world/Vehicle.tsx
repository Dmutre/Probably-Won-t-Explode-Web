import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import { useFrame } from '@react-three/fiber'
import {
  CuboidCollider,
  type RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
} from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { type Group, Quaternion, Vector3 } from 'three'
import { gameData, vehicleData } from '../data'
import { engineTelemetry } from '../garage/motion'
import {
  type Car,
  type DrivetrainState,
  startDrivetrain,
  stepDrivetrain,
  torqueAt,
  tyreGrip,
  vehicleMassKg,
  wheelRadiusM,
} from '../sim'
import { msToKmh, TORQUE_RPM_PER_KW } from '../sim/constants'
import { useDriveStore, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { BuggyBody, WheelModel } from './BuggyModel'
import { isOnGaragePad, rampAt, surfaceAt, testGround } from './testGround'
import { readControls, smoothSteer, useHeldKeys } from './useDriveKeys'

// The buggy on the test ground. Rapier's ray-cast vehicle handles wheels, springs and contact; every force
// comes from our drivetrain (src/sim/driving.ts): engine torque through the gears, traction, brakes, drag.

/** Wheel mount points in the chassis frame: x across, z forward (+z is the front). */
const TRACK_HALF_M = 0.78
const AXLE_Z_M = { front: 1.15, rear: -1.05 }
const MOUNT_Y_M = -0.05
const CHASSIS_HALF_EXTENTS: [number, number, number] = [0.7, 0.22, 1.4]
const FORWARD_AXIS_Z = 2
const WHEEL_DIRECTION = { x: 0, y: -1, z: 0 }
const WHEEL_AXLE = { x: -1, y: 0, z: 0 }
/** Rapier's friction slip is a tyre's grip multiplier; arcade-leaning lateral grip keeps it drivable. */
const LATERAL_GRIP_BOOST = 1.6
const SPAWN_HEIGHT_M = 1.2
const ZERO_TO_60_KMH = 60

type WheelMount = { readonly x: number; readonly z: number; readonly isFront: boolean }
const WHEELS: readonly WheelMount[] = [
  { x: TRACK_HALF_M, z: AXLE_Z_M.front, isFront: true },
  { x: -TRACK_HALF_M, z: AXLE_Z_M.front, isFront: true },
  { x: TRACK_HALF_M, z: AXLE_Z_M.rear, isFront: false },
  { x: -TRACK_HALF_M, z: AXLE_Z_M.rear, isFront: false },
]

export function Vehicle() {
  const stats = useStandStore((s) => s.stats)
  const setup = useGameStore((s) => s.vehicle)
  const resetCount = useDriveStore((s) => s.resetCount)
  const body = useRef<RapierRigidBody>(null)
  const controller = useRef<DynamicRayCastVehicleController | null>(null)
  const wheelGroups = useRef<(Group | null)[]>([])
  const keys = useHeldKeys()
  const { world } = useRapier()

  const car: Car | null = useMemo(
    () =>
      stats ? { engine: stats, chassis: setup.chassis, brakes: setup.brakes, cargoKg: setup.cargoKg } : null,
    [stats, setup],
  )
  const massKg = car ? vehicleMassKg(car.engine, car.chassis, car.cargoKg, vehicleData) : 1000
  const radiusM = wheelRadiusM(setup.chassis, vehicleData)
  const suspension = vehicleData.suspensions[setup.suspension]
  const { idleRpm } = gameData.standModel
  const airTempC = gameData.environment.airTempC

  const drive = useRef<DriveMemory>({
    state: startDrivetrain(airTempC, idleRpm),
    steer: 0,
    runStartS: 0,
    isTiming: false,
    timeS: 0,
  })

  useEffect(() => {
    const chassis = body.current
    if (!chassis) return
    const vehicle = world.createVehicleController(chassis)
    // Rapier's controller assumes the chassis drives along x; this car's nose points along +z.
    vehicle.setIndexForwardAxis = FORWARD_AXIS_Z
    for (const wheel of WHEELS) {
      vehicle.addWheel(
        { x: wheel.x, y: MOUNT_Y_M, z: wheel.z },
        WHEEL_DIRECTION,
        WHEEL_AXLE,
        suspension.travelM,
        radiusM,
      )
    }
    WHEELS.forEach((_, i) => {
      vehicle.setWheelSuspensionStiffness(i, suspension.stiffness)
      vehicle.setWheelMaxSuspensionTravel(i, suspension.travelM)
      vehicle.setWheelMaxSuspensionForce(i, massKg * 9.81 * 4)
      vehicle.setWheelSideFrictionStiffness(i, 1)
    })
    controller.current = vehicle
    return () => {
      world.removeVehicleController(vehicle)
      controller.current = null
    }
  }, [world, radiusM, suspension, massKg])

  // R (or the HUD button) puts the car back on the start line.
  useEffect(() => {
    if (resetCount === 0) return
    const chassis = body.current
    if (!chassis) return
    const { spawn } = testGround
    chassis.setTranslation({ x: spawn.x, y: SPAWN_HEIGHT_M, z: spawn.z }, true)
    chassis.setRotation(
      { x: 0, y: Math.sin(spawn.headingRad / 2), z: 0, w: Math.cos(spawn.headingRad / 2) },
      true,
    )
    chassis.setLinvel({ x: 0, y: 0, z: 0 }, true)
    chassis.setAngvel({ x: 0, y: 0, z: 0 }, true)
    drive.current.state = startDrivetrain(airTempC, idleRpm)
  }, [resetCount, airTempC, idleRpm])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'KeyR') useDriveStore.getState().requestReset()
      if (event.code === 'KeyG' && useDriveStore.getState().isOnGaragePad)
        useGameStore.getState().setMode('garage')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useBeforePhysicsStep((physics) => {
    const vehicle = controller.current
    const chassis = body.current
    if (!vehicle || !chassis || !car) return
    const dtS = physics.timestep
    const position = chassis.translation()
    const surfaceId = surfaceAt(position.x, position.z)
    const conditions = { cargoKg: car.cargoKg, ...vehicleData.surfaces[surfaceId] }
    const controls = readControls(keys.current)
    const d = drive.current
    d.steer = smoothSteer(d.steer, controls.steerTarget, dtS)
    const speedMs = vehicle.currentVehicleSpeed()

    const step = stepDrivetrain(
      d.state,
      { throttle: controls.throttle, brake: controls.brake, steer: d.steer },
      speedMs,
      dtS,
      car,
      conditions,
      idleRpm,
      airTempC,
      vehicleData,
      vehicleData.driving,
    )
    d.state = step.state
    const { driveForceN, brakeForceN, resistanceN, steerRad } = step.output
    const isFourByFour = car.chassis.drive === 'fourByFour'
    const driven = WHEELS.filter((w) => isFourByFour || !w.isFront).length

    WHEELS.forEach((wheel, i) => {
      const isDriven = isFourByFour || !wheel.isFront
      vehicle.setWheelEngineForce(i, isDriven ? driveForceN / driven : 0)
      // Rapier's brake is an impulse per step: force × dt, shared over four wheels.
      vehicle.setWheelBrake(i, (brakeForceN / WHEELS.length) * dtS)
      vehicle.setWheelSteering(i, wheel.isFront ? -steerRad : 0)
      const contact = vehicle.wheelContactPoint(i)
      const wheelSurface = contact ? surfaceAt(contact.x, contact.z) : surfaceId
      const wheelConditions = { ...conditions, ...vehicleData.surfaces[wheelSurface] }
      vehicle.setWheelFrictionSlip(
        i,
        tyreGrip(car.chassis, wheelConditions, vehicleData) * LATERAL_GRIP_BOOST,
      )
    })

    // Rolling resistance and drag act against the motion: F = c_rr·m·g + ½ρ·CdA·v².
    const velocity = chassis.linvel()
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z)
    chassis.resetForces(true)
    if (speed > 0.05) {
      const scale = -resistanceN / speed
      chassis.addForce({ x: velocity.x * scale, y: velocity.y * scale, z: velocity.z * scale }, true)
    }
    vehicle.updateVehicle(dtS)

    publish(d, speedMs, controls.throttle, car, position.x, position.z, chassis, dtS)
  })

  // Wheels: spring travel, steering and spin from the controller, drawn in the chassis frame.
  useFrame(() => {
    const vehicle = controller.current
    if (!vehicle) return
    WHEELS.forEach((wheel, i) => {
      const group = wheelGroups.current[i]
      if (!group) return
      const suspensionLength = vehicle.wheelSuspensionLength(i) ?? suspension.travelM
      group.position.set(wheel.x, MOUNT_Y_M - suspensionLength, wheel.z)
      group.rotation.set(vehicle.wheelRotation(i) ?? 0, vehicle.wheelSteering(i) ?? 0, 0, 'YXZ')
    })
  })

  if (!car) return null
  const { spawn } = testGround
  return (
    <>
      <ChaseCamera body={body} />
      <RigidBody
        ref={body}
        colliders={false}
        position={[spawn.x, SPAWN_HEIGHT_M, spawn.z]}
        rotation={[0, spawn.headingRad, 0]}
        ccd
        canSleep={false}
        angularDamping={0.6}
      >
        {/* Mass sits low (engine, frame), so the collider centre is a little below the body's middle. */}
        <CuboidCollider args={CHASSIS_HALF_EXTENTS} mass={massKg} position={[0, -0.05, 0]} />
        <BuggyBody />
        {WHEELS.map((wheel, i) => (
          <group
            key={`${wheel.x}:${wheel.z}`}
            ref={(group) => {
              wheelGroups.current[i] = group
            }}
          >
            <WheelModel radiusM={radiusM} side={Math.sign(wheel.x)} />
          </group>
        ))}
      </RigidBody>
    </>
  )
}

const CAMERA_BEHIND_M = 6.5
const CAMERA_ABOVE_M = 2.6
const LOOK_ABOVE_M = 0.8
// Stiff enough to keep up at 150 km/h, soft enough to smooth out bumps.
const CAMERA_FOLLOW_PER_S = 10
const cameraGoal = new Vector3()
const cameraLook = new Vector3()

/** Follows behind the car, easing so bumps and turns don't jerk the view. */
function ChaseCamera({ body }: { readonly body: React.RefObject<RapierRigidBody | null> }) {
  useFrame(({ camera }, frameS) => {
    const chassis = body.current
    if (!chassis) return
    const p = chassis.translation()
    const r = chassis.rotation()
    scratchQuat.set(r.x, r.y, r.z, r.w)
    // Only the heading: pitch and roll would throw the camera about on ramps.
    scratchForward.copy(FORWARD).applyQuaternion(scratchQuat).setY(0).normalize()
    cameraGoal.set(
      p.x - scratchForward.x * CAMERA_BEHIND_M,
      p.y + CAMERA_ABOVE_M,
      p.z - scratchForward.z * CAMERA_BEHIND_M,
    )
    camera.position.lerp(cameraGoal, 1 - Math.exp(-CAMERA_FOLLOW_PER_S * frameS))
    cameraLook.set(p.x, p.y + LOOK_ABOVE_M, p.z)
    camera.lookAt(cameraLook)
  })
  return null
}

const UP = new Vector3(0, 1, 0)
const FORWARD = new Vector3(0, 0, 1)
const scratchQuat = new Quaternion()
const scratchForward = new Vector3()

type DriveMemory = {
  state: DrivetrainState
  steer: number
  runStartS: number
  isTiming: boolean
  timeS: number
}

/** Telemetry for the engine model and sound, and the dashboard: speed, gear, 0–60 timer, grade. */
function publish(
  d: DriveMemory,
  speedMs: number,
  throttle: number,
  car: Car,
  x: number,
  z: number,
  chassis: RapierRigidBody,
  dtS: number,
) {
  d.timeS += dtS
  const speedKmh = msToKmh(Math.abs(speedMs))
  const torqueNm = throttle * torqueAt(car.engine.curve, d.state.engineRpm)
  Object.assign(engineTelemetry, {
    rpm: d.state.engineRpm,
    throttle,
    powerKw: (torqueNm * d.state.engineRpm) / TORQUE_RPM_PER_KW,
    isRunning: true,
    isCranking: false,
    stress: 0,
  })

  if (speedKmh < 1) {
    d.isTiming = true
    d.runStartS = d.timeS
  }
  const store = useDriveStore.getState()
  let zeroTo60S = store.zeroTo60S
  if (d.isTiming && speedKmh >= ZERO_TO_60_KMH) {
    zeroTo60S = d.timeS - d.runStartS
    d.isTiming = false
  }

  const rotation = chassis.rotation()
  scratchQuat.set(rotation.x, rotation.y, rotation.z, rotation.w)
  scratchForward.copy(FORWARD).applyQuaternion(scratchQuat)
  // Grade under the car from its pitch: rise over run, in percent.
  const rise = scratchForward.dot(UP)
  const run = Math.sqrt(Math.max(1e-6, 1 - rise * rise))
  const ramp = rampAt(x, z)

  useDriveStore.setState({
    speedKmh,
    gear: d.state.gear,
    rpm: d.state.engineRpm,
    brakeTempC: d.state.brakeTempC,
    surface: ramp ? `ramp${ramp.gradePercent}` : surfaceAt(x, z),
    gradePercent: Math.abs(rise / run) * 100,
    bestSpeedKmh: Math.max(store.bestSpeedKmh, speedKmh),
    zeroTo60S,
    isOnGaragePad: isOnGaragePad(x, z),
  })
}

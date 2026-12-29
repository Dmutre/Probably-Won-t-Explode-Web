import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import {
  CuboidCollider,
  type RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
} from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { gameData, vehicleData } from '../data'
import { engineTelemetry } from '../garage/motion'
import {
  type Car,
  type DrivetrainState,
  startDrivetrain,
  stepDrivetrain,
  vehicleMassKg,
  wheelRadiusM,
} from '../sim'
import { msToKmh, TORQUE_RPM_PER_KW } from '../sim/constants'
import { useDriveStore, useGameStore } from '../store/gameStore'
import { useStandStore } from '../store/standStore'
import { BuggyBody } from './BuggyModel'
import { ChaseCamera } from './ChaseCamera'
import { carMotion } from './carMotion'
import { readGamepad } from './gamepad'
import { Sunlight } from './Sunlight'
import { isOnGaragePad, rampAt, surfaceAt, testGround } from './testGround'
import { PEDALS_AT_REST, type Pedals, stepPedals, useHeldKeys, useShiftRequests } from './useDriveKeys'
import {
  addWheels,
  applyResistance,
  applyTyreForces,
  CHASSIS_HALF_EXTENTS,
  chassisMassProperties,
  createBodyMotion,
  groundGradePercent,
  measureBody,
} from './vehiclePhysics'
import { Wheels } from './Wheels'

// The buggy on the test ground. Rapier's ray-cast vehicle handles the springs and contact; every other force
// comes from src/sim: engine torque through the gears (driving.ts) and what the tyres make of it (handling.ts).

const SPAWN_HEIGHT_M = 0.62
/** Below the map: the car got over the hills, put it back. */
const LOST_BELOW_M = -10
const ZERO_TO_60_KMH = 60
const ACCELERATION_SMOOTHING_PER_S = 6

export function Vehicle() {
  const stats = useStandStore((s) => s.stats)
  const setup = useGameStore((s) => s.vehicle)
  const resetCount = useDriveStore((s) => s.resetCount)
  const body = useRef<RapierRigidBody>(null)
  const model = useRef<Group>(null)
  const controller = useRef<DynamicRayCastVehicleController | null>(null)
  const keys = useHeldKeys()
  const shifts = useShiftRequests()
  const { world, rapier } = useRapier()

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

  const bodyMotion = useRef(createBodyMotion())
  const drive = useRef<DriveMemory>({
    state: startDrivetrain(airTempC, idleRpm),
    pedals: PEDALS_AT_REST,
    padButtons: { isShiftUp: false, isShiftDown: false, isReset: false },
    lastVelocity: { forwardMs: 0, verticalMs: 0 },
    runStartS: 0,
    isTiming: false,
    timeS: 0,
  })

  const massProperties = useMemo(() => chassisMassProperties(massKg), [massKg])

  useEffect(() => {
    const chassis = body.current
    if (!chassis) return
    const vehicle = world.createVehicleController(chassis)
    addWheels(vehicle, suspension, radiusM, massKg)
    controller.current = vehicle
    return () => {
      world.removeVehicleController(vehicle)
      controller.current = null
    }
  }, [world, radiusM, suspension, massKg])

  // Dev only: lets a headless browser put the car anywhere on the map.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { carBody: body, carMotion })
  }, [])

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
    drive.current.pedals = PEDALS_AT_REST
    drive.current.lastVelocity = { forwardMs: 0, verticalMs: 0 }
  }, [resetCount, airTempC, idleRpm])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (event.code === 'KeyR') useDriveStore.getState().requestReset()
      if (event.code === 'KeyM') useGameStore.getState().toggleTransmission()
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
    const d = drive.current
    const position = chassis.translation()
    if (position.y < LOST_BELOW_M) useDriveStore.getState().requestReset()

    // Springs first: they decide how much weight each tyre carries. Loose cones are not ground.
    vehicle.updateVehicle(dtS, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC)
    const motion = bodyMotion.current
    measureBody(chassis, motion)

    const pad = readGamepad()
    const padShift = padShiftRequest(d, pad)
    d.pedals = stepPedals(d.pedals, keys.current, pad, dtS)
    const surfaceId = surfaceAt(position.x, position.z)
    const { engineBrakeNmPerLitre, frictionNmPerLitrePerKrpm } = gameData.standModel
    const { transmission } = useGameStore.getState()
    const step = stepDrivetrain(
      d.state,
      { throttle: d.pedals.throttle, brake: d.pedals.brake, shift: padShift || shifts.current.take() },
      motion.forwardMs,
      dtS,
      car,
      { cargoKg: car.cargoKg, ...vehicleData.surfaces[surfaceId] },
      { idleRpm, airTempC, engineBrakeNmPerLitre, frictionNmPerLitrePerKrpm, transmission },
      vehicleData,
      vehicleData.driving,
    )
    d.state = step.state
    applyTyreForces(vehicle, chassis, motion, {
      car,
      massKg,
      output: step.output,
      pedals: d.pedals,
      surfaceId,
      dtS,
    })
    applyResistance(chassis, step.output.resistanceN, dtS)

    // An automatic in reverse brakes with the throttle pedal.
    const isReversing = transmission === 'automatic' && d.state.gear < 0
    carMotion.isBraking = (isReversing ? d.pedals.throttle : d.pedals.brake) > 0.05
    publishMotion(d, motion.forwardMs, chassis.linvel().y, chassis.angvel().y, dtS)
    publishDashboard(
      d,
      motion.forwardMs,
      car,
      position.x,
      position.z,
      groundGradePercent(vehicle, motion),
      dtS,
    )
  })

  if (!car) return null
  const { spawn } = testGround
  return (
    <>
      <RigidBody
        ref={body}
        colliders={false}
        position={[spawn.x, SPAWN_HEIGHT_M, spawn.z]}
        rotation={[0, spawn.headingRad, 0]}
        ccd
        canSleep={false}
        angularDamping={vehicleData.handling.angularDampingPerS}
      >
        <CuboidCollider args={CHASSIS_HALF_EXTENTS} massProperties={massProperties} friction={0.4} />
        <group ref={model}>
          <BuggyBody />
          <Wheels controller={controller} radiusM={radiusM} restLengthM={suspension.travelM} />
        </group>
      </RigidBody>
      <ChaseCamera target={model} />
      <Sunlight target={model} />
    </>
  )
}

type DriveMemory = {
  state: DrivetrainState
  pedals: Pedals
  padButtons: { isShiftUp: boolean; isShiftDown: boolean; isReset: boolean }
  lastVelocity: { forwardMs: number; verticalMs: number }
  runStartS: number
  isTiming: boolean
  timeS: number
}

/** One shift per press of a gamepad's bumper; also handles its reset button. */
function padShiftRequest(d: DriveMemory, pad: ReturnType<typeof readGamepad>): -1 | 0 | 1 {
  const before = d.padButtons
  const { isShiftUp = false, isShiftDown = false, isReset = false } = pad ?? {}
  d.padButtons = { isShiftUp, isShiftDown, isReset }
  if (isReset && !before.isReset) useDriveStore.getState().requestReset()
  if (isShiftUp && !before.isShiftUp) return 1
  if (isShiftDown && !before.isShiftDown) return -1
  return 0
}

/** Speeds and accelerations for the camera, the driver and the sound. */
function publishMotion(
  d: DriveMemory,
  forwardMs: number,
  verticalMs: number,
  yawRadPerS: number,
  dtS: number,
) {
  const ease = 1 - Math.exp(-ACCELERATION_SMOOTHING_PER_S * dtS)
  const accelerationMs2 = (forwardMs - d.lastVelocity.forwardMs) / dtS
  carMotion.speedMs = forwardMs
  carMotion.accelerationMs2 += (accelerationMs2 - carMotion.accelerationMs2) * ease
  // Turning right is a negative yaw rate, and pulls the car to the right: a = v·ω.
  carMotion.sideAccelerationMs2 += (-forwardMs * yawRadPerS - carMotion.sideAccelerationMs2) * ease
  carMotion.bumpMs = Math.max(carMotion.bumpMs, verticalMs - d.lastVelocity.verticalMs)
  d.lastVelocity = { forwardMs, verticalMs }
}

/** Telemetry for the engine model and sound, and the dashboard: speed, gear, 0–60 timer, grade. */
function publishDashboard(
  d: DriveMemory,
  speedMs: number,
  car: Car,
  x: number,
  z: number,
  gradePercent: number,
  dtS: number,
) {
  d.timeS += dtS
  const { throttle } = d.pedals
  const speedKmh = msToKmh(Math.abs(speedMs))
  const torqueNm = Math.max(0, d.state.engineTorqueNm)
  Object.assign(engineTelemetry, {
    rpm: d.state.engineRpm,
    // A limiter bounce or a shift unloads the sound, like the real engine.
    throttle: d.state.isAtLimiter || d.state.shiftingS > 0 ? throttle * 0.3 : throttle,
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
  const ramp = rampAt(x, z)

  useDriveStore.setState({
    speedKmh,
    gear: d.state.gear,
    rpm: d.state.engineRpm,
    brakeTempC: d.state.brakeTempC,
    surface: ramp ? `ramp${ramp.gradePercent}` : surfaceAt(x, z),
    gradePercent,
    bestSpeedKmh: Math.max(store.bestSpeedKmh, speedKmh),
    zeroTo60S,
    isOnGaragePad: isOnGaragePad(x, z),
    redlineRpm: car.engine.redlineRpm,
    isAtLimiter: d.state.isAtLimiter,
  })
}

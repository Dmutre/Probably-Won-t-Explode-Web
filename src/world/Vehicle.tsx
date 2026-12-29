import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import {
  CuboidCollider,
  type RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
} from '@react-three/rapier'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { playBackfire, playGearGrind, playStall } from '../audio/engineAudio'
import { gameData, vehicleData } from '../data'
import { engineTelemetry } from '../garage/motion'
import { engineItem } from '../quests/shop'
import {
  type Car,
  type DriveEvent,
  type DrivetrainState,
  driveEnvironment,
  type EngineFailure,
  escalationOf,
  FAILURE_CAUSES,
  type FailureCause,
  startDrivetrain,
  stepDrivetrain,
  type Transmission,
  vehicleMassKg,
  wheelRadiusM,
} from '../sim'
import { msToKmh, TORQUE_RPM_PER_KW } from '../sim/constants'
import { useCareerStore } from '../store/careerStore'
import { type DriveNotice, useDriveStore, useGameStore } from '../store/gameStore'
import { useJobStore } from '../store/jobStore'
import { useStandStore } from '../store/standStore'
import { goToGarage } from '../store/travel'
import { BuggyBody } from './BuggyModel'
import { ChaseCamera } from './ChaseCamera'
import { carMotion, parkCar } from './carMotion'
import { readGamepad } from './gamepad'
import { Sunlight } from './Sunlight'
import { isOnGaragePad, rampAt, surfaceAt, testGround } from './testGround'
import { PEDALS_AT_REST, type Pedals, stepPedals, useHeldKeys, useKeyRequests } from './useDriveKeys'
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
const STANDSTILL_MS = 0.5
const NOTICE_S = 2.5
/** The engine bay, behind the seat. */
const ENGINE_AT_Z_M = -0.85
const ENGINE_ABOVE_M = 0.3

export function Vehicle() {
  const stats = useStandStore((s) => s.stats)
  const setup = useGameStore((s) => s.vehicle)
  const resetCount = useDriveStore((s) => s.resetCount)
  const body = useRef<RapierRigidBody>(null)
  const model = useRef<Group>(null)
  const controller = useRef<DynamicRayCastVehicleController | null>(null)
  const keys = useHeldKeys()
  const requests = useKeyRequests()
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
    transmission: useGameStore.getState().transmission,
    notice: null,
    heardMisfires: 0,
    noticeUntilS: 0,
    lastVelocity: { forwardMs: 0, verticalMs: 0 },
    runStartS: 0,
    isTiming: false,
    timeS: 0,
  })

  const springLengthM = useCallback((i: number) => controller.current?.wheelSuspensionLength(i) ?? null, [])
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

  useEffect(() => parkCar, [])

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
    useJobStore.getState().restart()
    // A broken engine stays broken: only the garage mends it.
    const { health } = drive.current.state
    const fresh = startDrivetrain(airTempC, idleRpm)
    drive.current.state = health.failure ? { ...fresh, health, isRunning: false, engineRpm: 0 } : fresh
    drive.current.pedals = PEDALS_AT_REST
    drive.current.lastVelocity = { forwardMs: 0, verticalMs: 0 }
  }, [resetCount, airTempC, idleRpm])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (event.code === 'KeyR') useDriveStore.getState().requestReset()
      if (event.code === 'KeyM') useGameStore.getState().toggleTransmission()
      if (event.code === 'KeyG' && useDriveStore.getState().isOnGaragePad) goToGarage('car')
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
    const { transmission } = useGameStore.getState()
    takeOverGearbox(d, transmission, motion.forwardMs)
    const step = stepDrivetrain(
      d.state,
      {
        throttle: d.pedals.throttle,
        brake: d.pedals.brake,
        clutch: d.pedals.clutch,
        isStarting: requests.current.takeStart() || d.pedals.isStarting,
        shift: padShift || requests.current.takeShift(),
      },
      motion.forwardMs,
      dtS,
      car,
      { cargoKg: car.cargoKg, ...vehicleData.surfaces[surfaceId] },
      driveEnvironment(car.engine, gameData, transmission),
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
    publishEngineHealth(d, chassis.translation(), motion.forward)
    carMotion.brakeTempC = d.state.brakeTempC
    carMotion.lugging = step.output.lugging
    if (step.output.event) announce(d, step.output.event)
    const hasStalled = step.output.event === 'stalled'

    // An automatic in reverse brakes with the throttle pedal.
    const isReversing = transmission === 'automatic' && d.state.gear < 0
    carMotion.isBraking = (isReversing ? d.pedals.throttle : d.pedals.brake) > 0.05
    publishMotion(d, motion.forwardMs, chassis.linvel().y, chassis.angvel().y, dtS)
    useJobStore.getState().advance(
      {
        x: position.x,
        z: position.z,
        speedKmh: msToKmh(Math.abs(motion.forwardMs)),
        accelerationMs2: Math.hypot(carMotion.accelerationMs2, carMotion.sideAccelerationMs2),
        joltMs: carMotion.joltMs,
        isManual: transmission === 'manual',
        hasStalled,
        hasBrokenDown: d.state.health.failure !== null,
      },
      motion.forward,
      dtS,
    )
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
          <BuggyBody setup={setup} />
          <Wheels setup={setup} springLengthM={springLengthM} />
        </group>
      </RigidBody>
      <ChaseCamera target={model} />
      <Sunlight target={model} />
    </>
  )
}

type Point = { readonly x: number; readonly y: number; readonly z: number }

type DriveMemory = {
  heardMisfires: number
  state: DrivetrainState
  pedals: Pedals
  padButtons: { isShiftUp: boolean; isShiftDown: boolean; isReset: boolean }
  transmission: Transmission
  /** A short hint on the dashboard: ground gears, a blocked starter. */
  notice: DriveNotice | null
  noticeUntilS: number
  lastVelocity: { forwardMs: number; verticalMs: number }
  runStartS: number
  isTiming: boolean
  timeS: number
}

/** From the automatic back to the clutch at a stop: into neutral, or the engine would die at once. */
function takeOverGearbox(d: DriveMemory, transmission: Transmission, speedMs: number) {
  const isTakingOver = transmission === 'manual' && d.transmission === 'automatic'
  if (isTakingOver && Math.abs(speedMs) < STANDSTILL_MS) d.state = { ...d.state, gear: 0 }
  d.transmission = transmission
}

/** The part that gave out stays broken: the garage mends it for a share of its price. */
function breakEngine(failure: EngineFailure) {
  const { build, failOnRoad } = useStandStore.getState()
  const part = build[failure.brokenSlot]
  if (part) useCareerStore.getState().breakPart(engineItem(failure.brokenSlot, part))
  failOnRoad(failure)
}

/** The sound and the hint for what just happened in the drivetrain. */
function announce(d: DriveMemory, event: DriveEvent) {
  switch (event) {
    case 'failed':
      if (d.state.health.failure) breakEngine(d.state.health.failure)
      return
    case 'stalled':
      playStall()
      return
    case 'caught': // the starter's own sound ends with the engine catching
      return
    case 'gearGrind':
    case 'starterBlocked':
      if (event === 'gearGrind') playGearGrind()
      d.notice = event
      d.noticeUntilS = d.timeS + NOTICE_S
      return
    default:
      event satisfies never
  }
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

/** Steam, smoke and backfires: what the engine's condition looks and sounds like. */
function publishEngineHealth(d: DriveMemory, at: Point, forward: Point) {
  const { stress, misfires, failure } = d.state.health
  Object.assign(carMotion.engine, {
    x: at.x + forward.x * ENGINE_AT_Z_M,
    y: at.y + forward.y * ENGINE_AT_Z_M + ENGINE_ABOVE_M,
    z: at.z + forward.z * ENGINE_AT_Z_M,
    steam: stress.overheat,
    smoke: failure ? 1 : Math.max(stress.overpressure, stress.overrev, stress.misfire),
  })
  if (Math.floor(misfires) > d.heardMisfires) playBackfire()
  d.heardMisfires = Math.floor(misfires)
}

/** The cause that has escalated furthest, or null while the engine is fine. */
function worstStrain(stress: Readonly<Record<FailureCause, number>>) {
  const cause = FAILURE_CAUSES.reduce((worst, next) => (stress[next] > stress[worst] ? next : worst))
  const level = escalationOf(stress[cause], gameData.standModel)
  return level === 'ok' ? null : { cause, level }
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
  carMotion.joltMs = verticalMs - d.lastVelocity.verticalMs
  carMotion.bumpMs = Math.max(carMotion.bumpMs, carMotion.joltMs)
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
    rpm: Math.abs(d.state.engineRpm),
    // A limiter bounce or a shift unloads the sound, like the real engine.
    throttle: d.state.limiterCutS > 0 || d.state.shiftingS > 0 ? throttle * 0.3 : throttle,
    powerKw: (torqueNm * d.state.engineRpm) / TORQUE_RPM_PER_KW,
    isRunning: d.state.isRunning || d.state.crankingS > 0,
    isCranking: d.state.crankingS > 0,
    stress: carMotion.lugging,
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
    rpm: Math.abs(d.state.engineRpm),
    brakeTempC: d.state.brakeTempC,
    surface: ramp ? `ramp${ramp.gradePercent}` : surfaceAt(x, z),
    gradePercent,
    bestSpeedKmh: Math.max(store.bestSpeedKmh, speedKmh),
    zeroTo60S,
    isOnGaragePad: isOnGaragePad(x, z),
    redlineRpm: car.engine.redlineRpm,
    isAtLimiter: d.state.isAtLimiter,
    isEngineRunning: d.state.isRunning,
    isCranking: d.state.crankingS > 0,
    stallCause: d.state.stallCause,
    clutchPedal: d.pedals.clutch,
    coolantTempC: d.state.health.coolantTempC,
    strain: worstStrain(d.state.health.stress),
    notice: d.timeS < d.noticeUntilS ? d.notice : null,
  })
}

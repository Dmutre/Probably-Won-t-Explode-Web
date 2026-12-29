import { Physics } from '@react-three/rapier'
import { EngineAudio } from '../garage/EngineAudio'
import { RenderInfo } from '../garage/GarageRoom'
import { palette } from '../ui/palette'
import { DriveEffects } from './DriveEffects'
import { Ground } from './Ground'
import { JobStops } from './JobStops'
import { Ramps } from './Ramps'
import { RoadDetails } from './RoadDetails'
import { RoadNoise } from './RoadNoise'
import { Scenery } from './Scenery'
import { Sky } from './Sky'
import { Vehicle } from './Vehicle'

const FOG_FROM_M = 90
const FOG_TO_M = 900

export function DriveScene() {
  return (
    <>
      <fog attach="fog" args={[palette.skyHorizon, FOG_FROM_M, FOG_TO_M]} />
      <Sky />
      <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60}>
        <Ground />
        <Ramps />
        <RoadDetails />
        <Scenery />
        <Vehicle />
      </Physics>
      <JobStops />
      <DriveEffects />
      <EngineAudio />
      <RoadNoise />
      {import.meta.env.DEV && <RenderInfo />}
    </>
  )
}

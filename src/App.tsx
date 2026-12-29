import { Canvas } from '@react-three/fiber'
import { lazy, Suspense } from 'react'
import { CarScene } from './garage/CarScene'
import { StandScene } from './garage/StandScene'
import { useGameStore } from './store/gameStore'
import { CarNumbersPanel } from './ui/CarNumbersPanel'
import { CarPanel } from './ui/CarPanel'
import { CarPicker } from './ui/CarPicker'
import { ControlPanel } from './ui/ControlPanel'
import { DriveHud } from './ui/DriveHud'
import { FailureDialog } from './ui/FailureDialog'
import { JobOffer } from './ui/JobOffer'
import { JobsPanel } from './ui/JobsPanel'
import { ModulePanel } from './ui/ModulePanel'
import { PartPicker } from './ui/PartPicker'
import { TopBar } from './ui/TopBar'
import { TorqueGraph } from './ui/TorqueGraph'

// Driving pulls in the physics engine (Rapier, WebAssembly); the garage loads without it.
const DriveScene = lazy(() => import('./world/DriveScene').then((m) => ({ default: m.DriveScene })))

const GARAGE_CAMERA = { position: [2.2, 1.8, 2.6], fov: 45 } as const

export function App() {
  const mode = useGameStore((s) => s.mode)
  return mode === 'drive' ? <Drive /> : <Garage />
}

function Garage() {
  const view = useGameStore((s) => s.garageView)
  // The jobs are chosen next to the car that will do them.
  const isCar = view !== 'engine'
  return (
    <>
      <Canvas key={isCar ? 'car' : 'engine'} camera={GARAGE_CAMERA} shadows dpr={[1, 2]}>
        {isCar ? <CarScene /> : <StandScene />}
      </Canvas>
      <aside className="panel sidebar">
        <TopBar />
        {view === 'engine' && <ModulePanel />}
        {view === 'car' && <CarPanel />}
        {view === 'jobs' && <JobsPanel />}
      </aside>
      {view === 'engine' && <PartPicker />}
      {view === 'car' && <CarPicker />}
      {view === 'jobs' && <JobOffer />}
      <div className="bottom">
        {isCar ? (
          <CarNumbersPanel />
        ) : (
          <>
            <ControlPanel />
            <TorqueGraph />
          </>
        )}
      </div>
      <FailureDialog />
    </>
  )
}

function Drive() {
  return (
    <>
      <Canvas camera={{ position: [0, 4, -28], fov: 60, far: 1200 }} shadows dpr={[1, 2]}>
        <Suspense fallback={null}>
          <DriveScene />
        </Suspense>
      </Canvas>
      <DriveHud />
    </>
  )
}

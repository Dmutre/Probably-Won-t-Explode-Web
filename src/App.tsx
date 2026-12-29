import { Canvas } from '@react-three/fiber'
import { lazy, Suspense } from 'react'
import { StandScene } from './garage/StandScene'
import { useGameStore } from './store/gameStore'
import { ControlPanel } from './ui/ControlPanel'
import { DriveHud } from './ui/DriveHud'
import { FailureDialog } from './ui/FailureDialog'
import { ModulePanel } from './ui/ModulePanel'
import { PartPicker } from './ui/PartPicker'
import { TopBar } from './ui/TopBar'
import { TorqueGraph } from './ui/TorqueGraph'

// Driving pulls in the physics engine (Rapier, WebAssembly); the garage loads without it.
const DriveScene = lazy(() => import('./world/DriveScene').then((m) => ({ default: m.DriveScene })))

export function App() {
  const mode = useGameStore((s) => s.mode)
  return mode === 'drive' ? <Drive /> : <Garage />
}

function Garage() {
  return (
    <>
      <Canvas camera={{ position: [2.2, 1.8, 2.6], fov: 45 }} shadows dpr={[1, 2]}>
        <StandScene />
      </Canvas>
      <aside className="panel sidebar">
        <TopBar />
        <ModulePanel />
      </aside>
      <PartPicker />
      <div className="bottom">
        <ControlPanel />
        <TorqueGraph />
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

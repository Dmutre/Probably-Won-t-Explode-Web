import { Canvas } from '@react-three/fiber'
import { StandScene } from './garage/StandScene'
import { ControlPanel } from './ui/ControlPanel'
import { FailureDialog } from './ui/FailureDialog'
import { ModulePanel } from './ui/ModulePanel'
import { PartPicker } from './ui/PartPicker'
import { TopBar } from './ui/TopBar'
import { TorqueGraph } from './ui/TorqueGraph'

export function App() {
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

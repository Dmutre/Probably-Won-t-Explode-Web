import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useT } from './i18n'
import { palette } from './ui/palette'

// Placeholder scene until the stage 1 test stand lands (docs/stages/stage-1.md, task 1.6).
export function App() {
  const t = useT()
  return (
    <>
      <Canvas camera={{ position: [3, 2.5, 4], fov: 45 }} shadows>
        <color attach="background" args={[palette.sky]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[4, 6, 3]} intensity={1.4} castShadow />
        <mesh position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[1.2, 1, 0.8]} />
          <meshStandardMaterial color={palette.engineBlock} flatShading />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10, 10]} />
          <meshStandardMaterial color={palette.floor} />
        </mesh>
        <OrbitControls makeDefault />
      </Canvas>
      <div className="hud">{t('app.title')}</div>
    </>
  )
}

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { unlockAudio } from './audio/engineAudio'
import { startSaving } from './store/saveGame'
import { palette } from './ui/palette'
import './ui/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// CSS reads the same palette as the 3D materials.
for (const [name, color] of Object.entries(palette)) {
  document.documentElement.style.setProperty(`--${name}`, color)
}

// Browsers allow sound only after a gesture; the first click anywhere turns the engine audio on.
window.addEventListener('pointerdown', unlockAudio, { once: true })

const reactRoot = createRoot(root)
// The saved car first, so the garage never flashes the starting one.
startSaving().finally(() =>
  reactRoot.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)

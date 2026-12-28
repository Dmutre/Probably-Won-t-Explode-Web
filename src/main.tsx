import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { palette } from './ui/palette'
import './ui/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// CSS reads the same palette as the 3D materials.
for (const [name, color] of Object.entries(palette)) {
  document.documentElement.style.setProperty(`--${name}`, color)
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

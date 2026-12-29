/// <reference types="vitest/config" />

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `base: './'` keeps the static build portable for GitHub Pages and itch.io.
export default defineConfig({
  base: './',
  plugins: [react()],
  // three.js alone is ~700 kB, and the drive chunk carries Rapier with its WebAssembly inlined (~2.3 MB,
  // loaded only when the player drives). The real budget is the GDD's 30 MB first load.
  build: { chunkSizeWarningLimit: 2500 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})

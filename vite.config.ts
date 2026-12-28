/// <reference types="vitest/config" />

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `base: './'` keeps the static build portable for GitHub Pages and itch.io.
export default defineConfig({
  base: './',
  plugins: [react()],
  // three.js alone is ~700 kB; the real budget is the 30 MB first load from the GDD.
  build: { chunkSizeWarningLimit: 2000 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})

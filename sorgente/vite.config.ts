import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// base relativa: il sito viene pubblicato in una sottocartella
export default defineConfig({ base: './', plugins: [react()], build: { chunkSizeWarningLimit: 2500 } })

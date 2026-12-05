import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
// @ts-expect-error plain JavaScript, shared with server/start.mjs
import { api, prepare } from './server/api.mjs'

export default defineConfig({
  plugins: [react(), { name: 'booklet-reader', configureServer(server) { if (!process.env.VITEST) prepare(); server.middlewares.use(api) } }],
  server: { port: 5180, host: true },
  build: { chunkSizeWarningLimit: 1600 },
  worker: { format: 'es' }, // the map library starts its worker as a module
  test: { include: ['tests/**/*.test.ts', 'local/**/*.test.ts'] },
})

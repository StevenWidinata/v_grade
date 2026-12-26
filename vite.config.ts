import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Serves private/scores.json (git-ignored) to the local dev server only.
 * It has no build hook, so personal scores can never end up in dist/.
 */
function privateScores(): Plugin {
  const file = resolve(import.meta.dirname, 'private/scores.json')
  return {
    name: 'vgrade-private-scores',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__private/scores.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(existsSync(file) ? readFileSync(file) : '{}')
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), privateScores()],
  test: { include: ['tests/**/*.test.ts'] },
})

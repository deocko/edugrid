import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { execSync } from 'node:child_process'

// En Vercel (VERCEL=1 al compilar) o con el servidor Node (npm run build:servidor)
// la app vive en la raíz del dominio y usa la API /api con la base de datos.
// En GitHub Pages se publica bajo /edugrid/ y guarda los datos demo en el navegador.
const conApi = Boolean(process.env.VERCEL || process.env.EDUGRID_CON_API)
if (conApi && process.env.VITE_EDUGRID_API === undefined) process.env.VITE_EDUGRID_API = '/api'

// Mensaje 30: identificador de esta compilación. Vercel y GitHub dan el commit; si no, git o la hora.
function versionDeCompilacion(): string {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA
  if (commit) return commit.slice(0, 12)
  try {
    return `${execSync('git rev-parse --short=12 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()}-${Date.now().toString(36)}`
  } catch {
    return `local-${Date.now().toString(36)}`
  }
}
const VERSION = process.env.EDUGRID_VERSION || versionDeCompilacion()

export default defineConfig({
  base: conApi ? '/' : '/edugrid/',
  define: { __EDUGRID_VERSION__: JSON.stringify(VERSION) },
  plugins: [
    react(),
    tailwindcss(),
    // version.json: la app lo compara con su propia versión para avisar que hay una nueva.
    { name: 'edugrid-version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: VERSION }) }) } },
  ],
  build: {
    chunkSizeWarningLimit: 900,
  },
})

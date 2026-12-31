import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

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
  // Mensaje 117: el JSX de la app pasa por su propio runtime, que traduce al inglés cuando ese es el idioma elegido.
  resolve: {
    alias: {
      'edugrid-jsx/jsx-dev-runtime': fileURLToPath(new URL('./src/lib/traductor/jsx-dev-runtime.ts', import.meta.url)),
      'edugrid-jsx/jsx-runtime': fileURLToPath(new URL('./src/lib/traductor/jsx-runtime.ts', import.meta.url)),
    },
  },
  plugins: [
    react({ jsxImportSource: 'edugrid-jsx' }),
    tailwindcss(),
    // Mensaje 96: dirección de la API para public/tema.js, que pide los datos antes de que llegue el código de la app.
    { name: 'edugrid-api', transformIndexHtml: () => (process.env.VITE_EDUGRID_API ? [{ tag: 'meta', attrs: { name: 'edugrid-api', content: process.env.VITE_EDUGRID_API.replace(/\/+$/, '') }, injectTo: 'head-prepend' as const }] : []) },
    // version.json: la app lo compara con su propia versión para avisar que hay una nueva.
    { name: 'edugrid-version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: VERSION }) }) } },
  ],
  build: {
    chunkSizeWarningLimit: 900,
    // Mensaje 96: React y el enrutador van en su propio archivo. Casi nunca cambian: al publicar una versión nueva, el
    // teléfono que ya los tiene no los vuelve a bajar (son más de la mitad del código inicial).
    rollupOptions: { output: { manualChunks: (id) => (/\/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id) ? 'react' : undefined) } },
  },
})

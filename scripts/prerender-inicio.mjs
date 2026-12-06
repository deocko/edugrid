// Mensaje 46: después de `vite build`, escribe dentro de <div id="root"> de dist/index.html el HTML del
// inicio público (titular, tarjetas de módulos, enlaces y pie) para que Google lo lea sin ejecutar
// JavaScript. Usa el propio Vite (compilación SSR) y el React del repo: sin dependencias nuevas.
// En el navegador, createRoot() reemplaza este contenido al arrancar; el router (HashRouter) no cambia.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const salida = `${raiz}node_modules/.tmp/prerender`
const indice = `${raiz}dist/index.html`

await build({
  root: raiz,
  logLevel: 'warn',
  build: { ssr: 'src/prerender/inicio.tsx', outDir: salida, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: 'inicio.mjs' } } },
})
const { render } = await import(pathToFileURL(`${salida}/inicio.mjs`).href)
const estatico = render()
rmSync(salida, { recursive: true, force: true })

const html = readFileSync(indice, 'utf8')
const vacio = '<div id="root"></div>'
if (!html.includes(vacio)) throw new Error('dist/index.html no trae <div id="root"></div> vacío; ¿ya se prerenderizó?')
writeFileSync(indice, html.replace(vacio, `<div id="root">${estatico}</div>`))
const kb = (Buffer.byteLength(estatico) / 1024).toFixed(1)
console.log(`Inicio público prerenderizado en dist/index.html (${kb} KB de HTML).`)

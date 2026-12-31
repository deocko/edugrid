// Mensaje 82: superficies con textos corregidos, a 390 px, en claro y oscuro, español e inglés: contraste ≥ 4.5:1 en todo
// texto e ícono del contenido, sin texto cortado ni encimado y sin desplazamiento horizontal; sin el nombre personal.
// Uso (la app en la raíz del dominio, como en Vercel):
//   VERCEL=1 npm run build && VERCEL=1 npx vite preview --port 4182
//   QA_URL=http://localhost:4182/ node scripts/e2e-mensaje-82.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m82).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4182/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m82'
mkdirSync(SALIDA, { recursive: true })
const fail = (m) => {
  throw new Error(m)
}
const NOMBRE = /(?<![\p{L}\p{N}_])(diego|d[aá]vila|ju[aá]rez)(?![\p{L}\p{N}_])/iu
const RUTAS = {
  '/': ['Puesta en marcha', 'Getting started'],
  '/quienes-somos': ['Quiénes somos', 'elementary school'],
  '/precios': ['Opciones y beneficios', 'Options and benefits'],
  '/preguntas-frecuentes': ['Solo entran las personas que la propia escuela da de alta.', 'Only people the school itself registers can sign in.'],
  '/modulo/academico': ['Académico', 'Academics'],
  '/modulo/alumnos': ['Alumnado', 'Students'],
  '/modulo/asistencia': ['asistencia escolar del alumnado en tiempo real.', 'recording of student attendance.'],
  '/modulo/administracion': ['los recursos y los procesos administrativos', 'Administration'],
  '/modulo/academico/tareas': ['entregan en línea', 'submit online'],
  '/modulo/administracion/recursos': ['las aulas y los espacios', 'classrooms and spaces'],
  '/modulo/administracion/reportes': ['la cobranza y los adeudos', 'overdue balances'],
}

const navegador = await chromium.launch()
for (const tema of ['claro', 'oscuro'])
  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme: tema === 'claro' ? 'light' : 'dark', deviceScaleFactor: 2 })
    await ctx.addInitScript((i) => localStorage.setItem('edugrid.idioma', i), idioma)
    const p = await ctx.newPage()
    for (const [ruta, textos] of Object.entries(RUTAS)) {
      const caso = `${ruta} ${tema} ${idioma}`
      await p.goto('about:blank')
      await p.goto(`${BASE}#${ruta}`)
      await p.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-inicio-estatico]'))
      await p.locator('main', { hasText: textos[idioma === 'es' ? 0 : 1] }).waitFor()
      await p.waitForLoadState('networkidle')
      const r = await p.evaluate(() => {
        const problemas = []
        const ancho = window.innerWidth
        if (document.documentElement.scrollWidth > ancho) problemas.push(`desplazamiento horizontal de ${document.documentElement.scrollWidth - ancho}px`)
        const cajas = []
        for (const e of document.querySelectorAll('main h1, main h2, main h3, main p, main dt, main dd, main th, main td, main button, main a, main li > span, footer a, footer span')) {
          if (e.closest('.sr-only, [aria-hidden="true"], [hidden], [data-barra-funciones], [data-carrusel-diapositiva]')) continue
          if (![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue
          const c = e.getBoundingClientRect()
          if (!c.width || !c.height) continue
          const t = e.textContent.trim().slice(0, 40)
          if (c.left < -0.5 || c.right > ancho + 0.5) problemas.push(`fuera de pantalla: ${t}`)
          const cs = getComputedStyle(e)
          if (cs.display !== 'inline' && cs.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) problemas.push(`cortado: ${t}`)
          else if (cs.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) problemas.push(`se sale de su caja: ${t}`)
          cajas.push([e, c, t])
        }
        cajas.forEach(([a, x, ta], i) =>
          cajas.slice(i + 1).forEach(([b, y, tb]) => {
            if (a.contains(b) || b.contains(a)) return
            if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) problemas.push(`encimados: ${ta} / ${tb}`)
          }),
        )
        return { problemas, oscuro: document.documentElement.classList.contains('dark'), html: document.documentElement.outerHTML, revisados: cajas.length }
      })
      if (r.oscuro !== (tema === 'oscuro')) fail(`${caso}: el tema no se aplicó`)
      if (r.problemas.length) fail(`${caso}: ${r.problemas.join('; ')}`)
      if (NOMBRE.test(r.html)) fail(`${caso}: trae el nombre personal`)
      if (/24\s*\/\s*7/.test(r.html)) fail(`${caso}: trae «24/7»`)
      const malos = await medir(p, { estricto: 'main, footer' })
      if (malos.length) fail(`${caso}: contraste insuficiente ${JSON.stringify(malos)}`)
      await p.screenshot({ path: `${SALIDA}/${ruta.slice(1).replaceAll('/', '-') || 'inicio'}-390-${tema}-${idioma}.png`, fullPage: true })
      console.log(`✓ ${caso}: ${r.revisados} textos, contraste ≥ 4.5:1, sin cortes, encimados ni desplazamiento horizontal`)
    }
    await ctx.close()
  }
await navegador.close()

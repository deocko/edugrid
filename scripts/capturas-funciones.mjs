// Capturas de la demo para las páginas de función de /modulo/:id/:funcion (Mensaje 36, seguimiento).
// Uso: con la app servida en QA_URL (por defecto vite preview), node scripts/capturas-funciones.mjs
// Guarda public/funciones/<modulo>-<funcion>.jpg (1600×1000, modo claro) con datos ficticios de la demo.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const B = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const OUT = 'public/funciones'
mkdirSync(OUT, { recursive: true })
const S = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
  docente: { role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' },
  regina: { role: 'alumno', personId: 'al1', name: 'Regina Méndez Ortega' },
}
const L = [
  ['academico-planeacion', 'admin', '/admin/calendario'],
  ['academico-tareas', 'docente', '/docente/tareas'],
  ['academico-calificaciones', 'docente', '/docente/calificaciones', 'trimestre1'],
  ['academico-seguimiento', 'admin', '/alumnos/al1'],
  ['alumnos-horario', 'regina', '/alumno/horario'],
  ['alumnos-tareas', 'regina', '/alumno/tareas'],
  ['alumnos-calificaciones', 'regina', '/alumno/calificaciones'],
  ['alumnos-credencial-qr', 'regina', '/alumno/qr'],
  ['asistencia-registro', 'docente', '/docente/asistencia'],
  ['asistencia-reportes', 'admin', '/admin/entradas'],
  ['asistencia-alertas', 'familia', '/notificaciones'],
  ['asistencia-bitacora', 'admin', '/admin/bitacora'],
  ['administracion-usuarios', 'admin', '/admin/permisos'],
  ['administracion-procesos', 'admin', '/pagos'],
  // Mensaje 62: la captura de Recursos muestra las aulas sin el aviso de grupos sin aula (es un estado de la demo, no la función).
  ['administracion-recursos', 'admin', '/admin/aulas', 'sinAvisoAulas'],
  ['administracion-reportes', 'admin', '/admin'],
]
const br = await chromium.launch()
const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', deviceScaleFactor: 1.25 })
const p = await ctx.newPage()
await p.goto(B)
// Mensaje 62: SOLO=administracion-recursos (separadas por coma) vuelve a tomar solo esas capturas.
const SOLO = (process.env.SOLO ?? '').split(',').filter(Boolean)
let v = 0
for (const [name, who, ruta, accion] of L) {
  if (SOLO.length && !SOLO.includes(name)) continue
  await p.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(S[who]))
  await p.goto(`${B}?v=${++v}#${ruta}`)
  await p.waitForLoadState('networkidle')
  await p.waitForTimeout(600)
  if (accion === 'trimestre1') {
    for (const s of await p.$$('main select')) {
      const ops = await s.$$eval('option', (o) => o.map((x) => [x.value, x.textContent ?? '']))
      const t1 = ops.find(([, t]) => /^1/.test(t.trim()) && /trimestre/i.test(t))
      if (t1) await s.selectOption(t1[0])
    }
    await p.waitForTimeout(400)
  }
  if (accion === 'sinAvisoAulas') {
    await p.evaluate(() => {
      for (const n of document.querySelectorAll('main [role="status"], main p, main div')) if (/aula asignada/.test(n.textContent ?? '') && n.children.length <= 2 && n.closest('main > div, main')) { n.closest('.mb-4')?.remove() }
    })
    if (await p.getByText(/aula asignada/).count()) throw new Error('El aviso de grupos sin aula sigue en la captura')
  }
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 })
  console.log('✓', name)
}
await br.close()

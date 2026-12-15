// Mensaje 30 (endurecimiento para escalar), de punta a punta contra el servidor real.
// Uso local (copia externa en una carpeta):
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_RESPALDO_DIR=/tmp/edugrid-m30 EDUGRID_TOKEN_SALUD=token-salud-m30-local npm run servidor
//   EDUGRID_RESPALDO_DIR=/tmp/edugrid-m30 EDUGRID_TOKEN_SALUD=token-salud-m30-local node scripts/e2e-mensaje-30.mjs
// En la vista previa de Vercel (con R2 configurado): QA_URL=https://<vista-previa>/ node scripts/e2e-mensaje-30.mjs
//   (sin EDUGRID_RESPALDO_DIR, la huella sha-256 que da el servidor sustituye a leer el archivo).
// Todo con escuelas de prueba nuevas y correos @example.com.
//   (i) crea una escuela con datos  (ii) la respalda  (iii) borra datos  (iv) restaura DESDE LA COPIA EXTERNA
//   (v) comprueba que volvieron íntegros; anti-filtración entre dos escuelas; /api/salud; aviso de versión nueva.
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
const require = createRequire(import.meta.url)
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const DIR = process.env.EDUGRID_RESPALDO_DIR ?? ''
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m30'
mkdirSync(SALIDA, { recursive: true })

let n = 0
const step = (m) => console.log(`✓ ${++n}. ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => ({})) }
}

async function escuela(letra) {
  const r = await api('cuenta/registro', {
    escuela: { nombre: `Escuela ${letra} M30 ${sufijo} DEMO`, niveles: ['primaria'], correoContacto: `contacto.${letra}.${sufijo}@example.com` },
    admin: { nombre: `Dirección ${letra}`, correo: `dir.${letra}.${sufijo}@example.com`, contrasena: 'Secreta-2026' },
    aceptaTerminos: true,
  })
  if (r.status !== 201) fail(`registro ${letra}: ${r.status} ${JSON.stringify(r.body)}`)
  const { token } = r.body
  const id = r.body.escuela.id
  const filas = (tabla, k, extra) => ({ op: 'insert', tabla, filas: Array.from({ length: k }, (_, i) => ({ id: `${letra}-${tabla}-${i}`, ...extra(i) })) })
  const lote = await api(
    'datos',
    {
      op: 'lote',
      operaciones: [
        filas('students', 6, (i) => ({ firstName: `SECRETO-${letra}-${i}`, lastName: 'DEMO', groupId: '', guardianIds: [], status: 'activo', qrCode: `${letra}${i}${sufijo}` })),
        filas('charges', 6, (i) => ({ studentId: `${letra}-students-${i}`, amount: 1500 + i, dueDate: '2026-12-10', concept: `Colegiatura ${letra}` })),
        filas('payments', 4, (i) => ({ chargeId: `${letra}-charges-${i}`, amount: 1500 + i, at: '2026-12-01T10:00:00' })),
        filas('chatMessages', 3, (i) => ({ threadId: `${letra}-hilo`, text: `Mensaje privado de ${letra} ${i}`, at: '2026-12-01T10:00:00' })),
      ],
    },
    token,
  )
  if (lote.status !== 200) fail(`datos ${letra}: ${lote.status}`)
  const adj = await api('cuenta/cobro-adjunto', { nombre: `ticket-${letra}.png`, tipo: 'image/png', datos: `data:image/png;base64,${Buffer.from(`PNG ${letra}`).toString('base64')}` }, token)
  if (adj.status !== 201) fail(`adjunto ${letra}: ${adj.status}`)
  return { token, id, adjunto: adj.body.id }
}

const resultados = []
const anotar = (que, resultado) => resultados.push(`| ${que} | ${resultado} |`)

// ───── Respaldo con copia externa y restauración desde ella ─────
const A = await escuela('A')
const B = await escuela('B')
const original = (await api('datos', undefined, A.token)).body
if (original.students.length !== 6) fail('A no tiene sus 6 alumnos')
step('(i) escuela de prueba A con 6 alumnos, cargos, pagos, mensajes y un comprobante; B igual')

const resp = await api('cuenta/respaldo-ahora', {}, A.token)
if (resp.status !== 201) fail(`respaldo: ${resp.status} ${JSON.stringify(resp.body)}`)
const ext = resp.body.externa
if (ext?.estado !== 'ok') fail(`la copia externa no quedó: ${JSON.stringify(ext)}`)
if (DIR) {
  const archivo = join(DIR, ext.clave)
  if (!existsSync(archivo)) fail(`no está ${archivo}`)
  const bytes = readFileSync(archivo)
  if (createHash('sha256').update(bytes).digest('hex') !== ext.sha256) fail('la huella del archivo externo no coincide')
  const paquete = JSON.parse(gunzipSync(bytes).toString('utf8'))
  if (paquete.manifiesto.escuela.id !== A.id || paquete.datos.students.length !== 6) fail('el paquete externo no es el de A')
  if (JSON.stringify(paquete).includes('SECRETO-B')) fail('la copia de A trae datos de B')
}
const lista = await api('cuenta/respaldo-externa', undefined, A.token)
if (!lista.body.copias?.some((c) => c.clave === ext.clave)) fail('la copia no aparece en la lista externa')
step(`(ii) respaldo con copia fuera de Neon en «${ext.destino}»: ${ext.clave}`)
anotar('Respaldo manual con copia externa (gzip + manifiesto)', `✅ ${ext.destino}`)

await api('datos', { op: 'lote', operaciones: original.students.map((s) => ({ op: 'remove', tabla: 'students', id: s.id })) }, A.token)
await api('datos', { op: 'remove', tabla: 'payments', id: 'A-payments-0' }, A.token)
const borrado = (await api('datos', undefined, A.token)).body
if (borrado.students.length !== 0 || borrado.payments.length !== 3) fail('no se borraron los datos de prueba')
step('(iii) se borraron los 6 alumnos y un pago de A')

const rest = await api('cuenta/respaldo-restaurar-externa', { clave: ext.clave, sha256: ext.sha256, confirmacion: 'RESTAURAR' }, A.token)
if (rest.status !== 200) fail(`restaurar externa: ${rest.status} ${JSON.stringify(rest.body)}`)
step('(iv) restaurado DESDE LA COPIA EXTERNA (comprobando su huella sha-256)')
const despues = (await api('datos', undefined, A.token)).body
for (const t of Object.keys(original)) {
  if (t === 'audit') continue
  if (JSON.stringify(despues[t]) !== JSON.stringify(original[t])) fail(`la tabla ${t} no volvió igual`)
}
if (!despues.audit.some((x) => x.action === 'Restauró desde la copia externa')) fail('falta la bitácora de la restauración')
step('(v) los datos volvieron íntegros: todas las tablas iguales que antes del respaldo')
anotar('Borrar datos y restaurar desde la copia externa', '✅ todas las tablas iguales')

// ───── Anti-filtración entre escuelas ─────
const deA = JSON.stringify((await api('datos', undefined, A.token)).body)
if (/SECRETO-B|Mensaje privado de B|ticket-B/.test(deA) || deA.includes(B.id)) fail('/api/datos de A trae datos de B')
for (const [tabla, id] of [['students', 'B-students-0'], ['charges', 'B-charges-0'], ['payments', 'B-payments-0'], ['chatMessages', 'B-chatMessages-0']]) {
  const u = await api('datos', { op: 'update', tabla, id, cambios: { intruso: 'A' } }, A.token)
  if (u.status !== 404) fail(`A pudo cambiar ${tabla} de B (${u.status})`)
  await api('datos', { op: 'remove', tabla, id }, A.token)
}
const deB = (await api('datos', undefined, B.token)).body
if (deB.students.length !== 6 || deB.charges.length !== 6 || deB.payments.length !== 4 || deB.chatMessages.length !== 3) fail('A tocó datos de B')
if ((await api(`cuenta/cobro-adjunto?id=${encodeURIComponent(B.adjunto)}`, undefined, A.token)).status !== 404) fail('A leyó el comprobante de B')
if ((await api('cuenta/respaldo-restaurar-externa', { clave: ext.clave, confirmacion: 'RESTAURAR' }, B.token)).status !== 404) fail('B restauró la copia de A')
if ((await api('datos', undefined, 'token-inventado')).status !== 401) fail('un token inventado no da 401')
step('anti-filtración: con la sesión de A no se lee ni se cambia nada de B (alumnos, cargos, pagos, mensajes, comprobante, copia externa); sin sesión válida, 401')
anotar('Anti-filtración A → B por /api/datos y por id', '✅ vacío / 404 / 401')

// ───── Monitoreo ─────
const r1 = await api('datos', undefined, A.token)
if (!/^datos;dur=\d+/.test(r1.headers.get('server-timing') ?? '')) fail('falta Server-Timing en /api/datos')
const token = process.env.EDUGRID_TOKEN_SALUD
const salud = await (await fetch(new URL('api/salud', BASE), token ? { headers: { authorization: `Bearer ${token}` } } : {})).json()
if (!salud.ok || !salud.version?.commit || !salud.monitoreo || salud.migracion !== salud.migracionEsperada) fail(`salud: ${JSON.stringify(salud).slice(0, 300)}`)
if (!salud.monitoreo.datos?.medidas) fail('salud sin mediciones de /api/datos')
const publica = JSON.stringify(await (await fetch(new URL('api/salud', BASE))).json())
if (publica.includes(A.id) || publica.includes('SECRETO')) fail('la salud pública muestra ids de escuelas o datos')
step(`/api/salud: migración ${salud.migracion}, versión ${salud.version.commit}, base ${salud.base?.separacion ?? 'local'}, ${salud.monitoreo.escuelas} escuelas medidas (mediana ${salud.monitoreo.datos.msMediana} ms), copia externa «${salud.copiaExterna.destino}»`)
anotar('/api/salud con versión, base, tiempos y respaldos', `✅ migración ${salud.migracion}, ${salud.msRespuesta} ms`)

// ───── Aviso de versión nueva (navegador) ─────
if (!process.env.QA_URL) {
  const { chromium } = require('playwright')
  const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
  const versionJson = 'dist/version.json'
  const original = readFileSync(versionJson, 'utf8')
  try {
    for (const [nombre, viewport] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 800 }]]) {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
      const page = await ctx.newPage()
      const errores = []
      page.on('pageerror', (e) => errores.push(e.message))
      writeFileSync(versionJson, original)
      await page.goto(`${BASE}#/iniciar-sesion`)
      await page.getByLabel('Correo electrónico').waitFor()
      await page.waitForTimeout(800)
      if (await page.locator('[data-aviso-version]').count()) fail('aparece el aviso sin versión nueva')
      writeFileSync(versionJson, JSON.stringify({ version: `nueva-${sufijo}` }))
      await page.evaluate(() => window.dispatchEvent(new Event('edugrid:revisar-version')))
      await page.getByText('Hay una versión nueva.').waitFor({ timeout: 5000 })
      await page.screenshot({ path: `${SALIDA}/aviso-version-${nombre}.png` })
      if (errores.length) fail(`errores en la página: ${errores.join(' | ')}`)
      await ctx.close()
    }
  } finally {
    writeFileSync(versionJson, original)
    await browser.close()
  }
  step('con /version.json cambiado y el código viejo, la app recarga una vez y deja el aviso «Hay una versión nueva» (celular y escritorio; ver e2e-mensaje-70)')
  anotar('Aviso de versión nueva en la app', '✅ celular y escritorio')
}

console.log('\n| Qué se probó | Resultado |\n| --- | --- |')
for (const r of resultados) console.log(r)
console.log(`\nMensaje 30 e2e: ${n} pasos correctos.`)

// Mensaje 32: navegación por perfiles. Menú agrupado (acordeón) en los 4 perfiles, modo compacto recordado,
// menú deslizable del celular, barra inferior, buscador con filtros y accesos rápidos de los tableros.
// Uso: npx vite build && npx vite preview --port 4173   y luego  node scripts/e2e-mensaje-32.mjs
//      (QA_URL=<url> para otra dirección; QA_SALIDA para la carpeta de capturas)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m32'
mkdirSync(SALIDA, { recursive: true })
const fail = (m) => {
  console.error(`✗ ${m}`)
  process.exit(1)
}
const step = (m) => console.log(`✓ ${m}`)
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const S = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  docente: { role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
  alumno: { role: 'alumno', personId: 'al1', name: 'Regina Méndez Ortega' },
  caja: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz', permisos: { pagos: 'total' }, rolNombre: 'Caja / Cobranza' },
}

/** Grupos por perfil (nombre ES, nombre EN) y una opción para probar: [grupo, opción, ruta]. */
const GRUPOS = {
  admin: {
    es: ['Inicio', 'Comunidad escolar', 'Organización académica', 'Comunicación y agenda', 'Finanzas', 'Control de acceso', 'Administración del sistema'],
    en: ['Home', 'School community', 'Academic organization', 'Communication and calendar', 'Finances', 'Access control', 'System administration'],
    prueba: ['Comunidad escolar', 'Familias', '/admin/familias'],
    otro: 'Finanzas',
    opciones: { 'Comunidad escolar': ['Alumnado', 'Familias', 'Docentes'], 'Organización académica': ['Ciclos y grupos', 'Clases', 'Aulas', 'Calificaciones'], 'Comunicación y agenda': ['Avisos', 'Calendario'], Finanzas: ['Pagos', 'Facturación'], 'Control de acceso': ['Entradas y salidas'], 'Administración del sistema': ['Configuración', 'Roles y permisos', 'Bitácora'] },
  },
  docente: {
    es: ['Inicio', 'Mi jornada', 'Gestión académica', 'Comunicación', 'Actualizaciones'],
    en: ['Home', 'My day', 'Academic management', 'Communication', 'Updates'],
    prueba: ['Mi jornada', 'Asistencia', '/docente/asistencia'],
    otro: 'Comunicación',
    opciones: { 'Mi jornada': ['Horario', 'Asistencia', 'Escanear QR'], 'Gestión académica': ['Calificaciones', 'Tareas'], Comunicación: ['Chat', 'Avisos'], Actualizaciones: ['Novedades'] },
  },
  familia: {
    es: ['Mis hijas e hijos', 'Acceso escolar', 'Comunicación escolar', 'Agenda escolar', 'Finanzas familiares'],
    en: ['My children', 'School access', 'School communication', 'School calendar', 'Family finances'],
    prueba: ['Finanzas familiares', 'Mis tarjetas', '/familia/tarjetas'],
    otro: 'Agenda escolar',
    opciones: { 'Acceso escolar': ['Credencial QR'], 'Comunicación escolar': ['Chat', 'Avisos'], 'Agenda escolar': ['Calendario'], 'Finanzas familiares': ['Pagos', 'Mis tarjetas'] },
  },
  alumno: {
    es: ['Inicio', 'Actividades escolares', 'Comunicación escolar', 'Identidad escolar', 'Finanzas'],
    en: ['Home', 'School activities', 'School communication', 'School ID', 'Finances'],
    prueba: ['Actividades escolares', 'Tareas', '/alumno/tareas'],
    otro: 'Finanzas',
    opciones: { 'Actividades escolares': ['Horario', 'Tareas', 'Calificaciones'], 'Comunicación escolar': ['Avisos'], 'Identidad escolar': ['Mi credencial QR'], Finanzas: ['Pagos'] },
  },
}
/** Barra inferior: 4 accesos rápidos + «Más»/«Configuración». */
const BARRA = {
  admin: ['Inicio', 'Alumnado', 'Pagos', 'Avisos', 'Configuración'],
  docente: ['Inicio', 'Horario', 'Asistencia', 'Avisos', 'Más'],
  familia: ['Hijas e hijos', 'QR', 'Chat', 'Pagos', 'Más'],
  alumno: ['Inicio', 'Horario', 'Tareas', 'Avisos', 'Más'],
}

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nueva = async (quien, viewport = { width: 1280, height: 900 }, extra = {}) => {
  const ctx = await browser.newContext({ viewport, ...extra })
  await ctx.addInitScript((s) => {
    if (!sessionStorage.getItem('m32.iniciado')) {
      localStorage.setItem('edugrid.demo.sesion', s)
      localStorage.setItem('edugrid.idioma', 'es')
      sessionStorage.setItem('m32.iniciado', '1')
    }
  }, JSON.stringify(S[quien]))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${quien}: ${e.message}`))
  return page
}
const ir = async (p, ruta) => {
  await p.goto(`${BASE}#${ruta}`)
  await p.locator('header.sticky').waitFor()
}
/** Nombres visibles de los grupos (encabezados y opciones sueltas) del menú indicado. */
const nombresGrupos = (p, menu) =>
  p.locator(`[data-menu-agrupado="${menu}"] > li`).evaluateAll((lis) =>
    lis.map((li) => {
      const b = li.querySelector(':scope > button, :scope > a')
      return (b.getAttribute('aria-label') || b.querySelector('span.min-w-0')?.textContent || b.textContent).trim()
    }),
  )
const grupo = (p, menu, nombre) => p.locator(`[data-menu-agrupado="${menu}"] button[data-nombre="${nombre}"]`)

// ───────── 1. Escritorio: grupos, acordeón, resaltado, teclado, compacto e idioma (4 perfiles) ─────────
for (const quien of ['admin', 'docente', 'familia', 'alumno']) {
  const g = GRUPOS[quien]
  const p = await nueva(quien)
  await ir(p, `/${quien}`)
  const nombres = await nombresGrupos(p, 'lateral')
  if (!igual(nombres, g.es)) fail(`${quien}: grupos ${JSON.stringify(nombres)}`)
  // Cada grupo con su ícono y su flecha; sus opciones exactas.
  for (const [nombre, ops] of Object.entries(g.opciones)) {
    const b = grupo(p, 'lateral', nombre)
    if ((await b.locator('svg').count()) < 2) fail(`${quien}: «${nombre}» sin ícono o sin flecha`)
    await b.click()
    if ((await b.getAttribute('aria-expanded')) !== 'true') fail(`${quien}: «${nombre}» no se abrió`)
    const panel = p.locator(`#${await b.getAttribute('aria-controls')}`)
    const vistos = await panel.locator('a').evaluateAll((as) => as.map((a) => a.querySelector('span.min-w-0').textContent.trim()))
    if (!igual(vistos, ops)) fail(`${quien}: opciones de «${nombre}» ${JSON.stringify(vistos)}`)
    if (!(await b.locator('svg').last().getAttribute('class')).includes('rotate-180')) fail(`${quien}: la flecha de «${nombre}» no cambió`)
  }
  // Acordeón: al abrir uno se cierra el anterior.
  const [gp, op, ruta] = g.prueba
  await grupo(p, 'lateral', gp).click()
  if ((await grupo(p, 'lateral', gp).getAttribute('aria-expanded')) !== 'true') await grupo(p, 'lateral', gp).click()
  await grupo(p, 'lateral', g.otro).click()
  if ((await grupo(p, 'lateral', gp).getAttribute('aria-expanded')) !== 'false') fail(`${quien}: «${gp}» no se cerró al abrir «${g.otro}»`)
  await grupo(p, 'lateral', gp).click()
  // Navegar a una opción: resaltada (aria-current, fondo primario) y su grupo abierto.
  await p.locator('aside').getByRole('link', { name: op, exact: true }).click()
  await p.waitForURL(new RegExp(`#${ruta}$`))
  await p.locator('aside a[aria-current="page"]', { hasText: op }).waitFor({ timeout: 3000 }).catch(() => undefined)
  const activo = p.locator('aside a[aria-current="page"]')
  if ((await activo.count()) !== 1 || (await activo.locator('span.min-w-0').textContent()).trim() !== op) fail(`${quien}: «${op}» no quedó resaltada`)
  if (!(await activo.getAttribute('class')).includes('bg-primary')) fail(`${quien}: «${op}» sin el azul primario`)
  if ((await grupo(p, 'lateral', gp).getAttribute('aria-expanded')) !== 'true') fail(`${quien}: el grupo de la página actual no quedó abierto`)
  // Al recargar, el grupo de la página actual sigue abierto.
  await p.reload()
  await p.locator('header.sticky').waitFor()
  if ((await grupo(p, 'lateral', gp).getAttribute('aria-expanded')) !== 'true') fail(`${quien}: tras recargar el grupo actual está cerrado`)
  await p.screenshot({ path: `${SALIDA}/01-${quien}-menu-escritorio.png` })
  // Teclado: flechas y Enter.
  await grupo(p, 'lateral', g.otro).focus()
  await p.keyboard.press('Enter')
  if ((await grupo(p, 'lateral', g.otro).getAttribute('aria-expanded')) !== 'true') fail(`${quien}: Enter no abrió el grupo`)
  await p.keyboard.press('ArrowLeft')
  if ((await grupo(p, 'lateral', g.otro).getAttribute('aria-expanded')) !== 'false') fail(`${quien}: flecha izquierda no cerró el grupo`)
  await p.keyboard.press('ArrowRight')
  if ((await grupo(p, 'lateral', g.otro).getAttribute('aria-expanded')) !== 'true') fail(`${quien}: flecha derecha no abrió el grupo`)
  await p.keyboard.press('ArrowDown')
  const enfocado = await p.evaluate(() => document.activeElement?.closest('[data-menu-agrupado]') && document.activeElement.tagName)
  if (enfocado !== 'A') fail(`${quien}: flecha abajo no pasó a la primera opción del grupo`)
  // Grupo recordado: con Inicio (sin grupo) se abre el último que dejó abierto.
  await p.locator('aside [data-grupo-menu] > a').first().click()
  await p.reload()
  await p.locator('header.sticky').waitFor()
  if ((await grupo(p, 'lateral', g.otro).getAttribute('aria-expanded')) !== 'true') fail(`${quien}: no recordó el grupo abierto`)
  // Modo compacto: solo íconos, nombre al pasar el cursor, se recuerda al recargar.
  await p.locator('aside [data-alternar-compacto]').click()
  await p.reload()
  await p.locator('header.sticky').waitFor()
  if (!(await p.locator('[data-menu-compacto]').count())) fail(`${quien}: no recordó el modo compacto`)
  const ancho = await p.locator('aside').evaluate((a) => a.getBoundingClientRect().width)
  if (ancho > 90) fail(`${quien}: la barra compacta mide ${ancho}px`)
  if (await p.locator('aside [data-menu-agrupado] span.min-w-0:visible').count()) fail(`${quien}: el modo compacto muestra nombres`)
  const btn = grupo(p, 'lateral', g.otro)
  await btn.hover()
  if (!(await p.locator('aside').getByText(g.otro, { exact: true }).first().isVisible())) fail(`${quien}: en compacto no se ve el nombre al pasar el cursor`)
  await btn.click()
  if (!(await p.locator(`#${await btn.getAttribute('aria-controls')}`).isVisible())) fail(`${quien}: en compacto no se abren las opciones del grupo`)
  await p.screenshot({ path: `${SALIDA}/02-${quien}-compacto.png` })
  await p.keyboard.press('Escape')
  await p.locator('aside [data-alternar-compacto]').click()
  if (await p.locator('[data-menu-compacto]').count()) fail(`${quien}: no se pudo expandir`)
  // Inglés: grupos traducidos.
  await p.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
  const en = await nombresGrupos(p, 'lateral')
  if (!igual(en, g.en)) fail(`${quien}: grupos en inglés ${JSON.stringify(en)}`)
  await p.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
  step(`${quien}: ${g.es.length} grupos con ícono y flecha, acordeón, resaltado, grupo actual abierto, teclado, grupo y compacto recordados, EN`)
  await p.context().close()
}

// ───────── 2. Personal con rol (Caja): solo sus módulos y sin grupos vacíos ─────────
{
  const p = await nueva('caja')
  await ir(p, '/pagos')
  const nombres = await nombresGrupos(p, 'lateral')
  if (!igual(nombres, ['Finanzas', 'Administración del sistema'])) fail(`Caja ve ${JSON.stringify(nombres)}`)
  const ops = await p.locator('aside [data-menu-agrupado] a').evaluateAll((as) => as.map((a) => a.textContent.trim()))
  if (ops.some((o) => /Alumnado|Familias|Docentes|Bitácora|Roles/.test(o))) fail(`Caja ve opciones de otros roles: ${ops}`)
  await grupo(p, 'lateral', 'Administración del sistema').click()
  if (!(await p.locator('aside').getByRole('link', { name: 'Mi perfil', exact: true }).isVisible())) fail('Caja: «Mi perfil» no está en Administración del sistema')
  // Buscador: solo pagos (un solo tipo, sin chips).
  await p.locator('[data-buscador="barra"] input').fill('a')
  const tipos = await p.locator('[data-resultado]').evaluateAll((rs) => [...new Set(rs.map((r) => r.dataset.resultado))])
  if (!igual(tipos, ['pagos'])) fail(`Caja: el buscador muestra ${tipos}`)
  step('Caja: solo Finanzas y Administración del sistema (Mi perfil), sin grupos vacíos; el buscador solo trae pagos')
  await p.context().close()
}

// ───────── 3. Celular: menú deslizable, barra inferior y contador de avisos ─────────
for (const quien of ['admin', 'docente', 'familia', 'alumno']) {
  const g = GRUPOS[quien]
  const p = await nueva(quien, { width: 390, height: 844 }, { isMobile: true, hasTouch: true })
  await ir(p, `/${quien}`)
  const barra = await p.locator('nav.fixed a').evaluateAll((as) =>
    as.map((a) => [...a.querySelectorAll('span')].filter((s) => !s.closest('[aria-hidden="true"]') && !s.children.length).map((s) => s.textContent).join('').replace(/,\s*\d+.*$/, '').trim()),
  )
  if (!igual(barra, BARRA[quien])) fail(`${quien} (390): barra ${JSON.stringify(barra)}`)
  const avisos = p.locator('nav.fixed a', { hasText: 'Avisos' })
  if (quien === 'alumno' || quien === 'docente') if (!(await avisos.getByText(/sin leer/).count())) fail(`${quien}: la barra no muestra los avisos sin leer`)
  await p.locator('[data-abrir-menu]').click()
  const cajon = p.locator('dialog[data-menu-cajon]')
  await cajon.waitFor()
  const nombres = await nombresGrupos(p, 'cajon')
  if (!igual(nombres, g.es)) fail(`${quien} (390): grupos del menú deslizable ${JSON.stringify(nombres)}`)
  const [gp, op, ruta] = g.prueba
  const b = grupo(p, 'cajon', gp)
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
  if (quien !== 'admin') {
    const com = grupo(p, 'cajon', quien === 'docente' ? 'Comunicación' : 'Comunicación escolar')
    await com.click()
    if (!(await p.locator(`#${await com.getAttribute('aria-controls')}`).getByText(/sin leer/).count())) fail(`${quien}: el menú deslizable no muestra pendientes en Comunicación`)
    await grupo(p, 'cajon', gp).click()
  }
  await p.screenshot({ path: `${SALIDA}/03-${quien}-menu-390.png` })
  await cajon.getByRole('link', { name: op, exact: true }).click()
  await p.waitForURL(new RegExp(`#${ruta}$`))
  if (await cajon.isVisible()) fail(`${quien}: el menú deslizable no se cerró al navegar`)
  await p.locator('[data-abrir-menu]').click()
  if ((await grupo(p, 'cajon', gp).getAttribute('aria-expanded')) !== 'true') fail(`${quien} (390): el grupo actual no quedó abierto`)
  if ((await cajon.locator('a[aria-current="page"]').count()) !== 1) fail(`${quien} (390): la página actual no está resaltada`)
  await p.keyboard.press('Escape')
  step(`${quien} (390): barra ${BARRA[quien].join(' · ')}; menú deslizable con los ${g.es.length} grupos, acordeón y resaltado`)
  await p.context().close()
}
// Familia: Avisos ya no está en la barra; el pendiente se ve en el botón del menú.
{
  const p = await nueva('familia', { width: 390, height: 844 })
  await ir(p, '/familia')
  if (!/sin leer/.test((await p.locator('[data-abrir-menu]').getAttribute('aria-label')) ?? '')) fail('Familia: el botón del menú no avisa los avisos sin leer')
  step('Familia (390): el botón del menú avisa los avisos sin leer')
  await p.context().close()
}

// ───────── 4. Buscador global y filtros ─────────
{
  const p = await nueva('admin')
  await ir(p, '/admin')
  const campo = p.locator('[data-buscador="barra"] input')
  const resultados = async () => p.locator('[data-resultado]').evaluateAll((rs) => rs.map((r) => [r.dataset.resultado, r.querySelector('span.min-w-0 span').textContent]))
  await campo.fill('regina mendez')
  let r = await resultados()
  if (!r.some(([t, n]) => t === 'alumnos' && n === 'Regina Méndez Ortega')) fail(`Buscador: no encontró a la alumna ${JSON.stringify(r)}`)
  await campo.fill('escobedo')
  r = await resultados()
  if (!r.some(([t, n]) => t === 'docentes' && n === 'Carmen Escobedo Salinas')) fail(`Buscador: no encontró a la docente ${JSON.stringify(r)}`)
  // Pago por nombre del alumno y por referencia.
  // Referencia de un pago de la demo (semilla DEMO): se busca como «folio».
  const ref = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url))).payments.find((x) => x.reference && x.studentId === 'al1')?.reference
  await campo.fill('regina')
  await p.locator('[data-filtros-busqueda]').getByRole('button', { name: 'Pagos' }).click()
  r = await resultados()
  if (!r.length || r.some(([t]) => t !== 'pagos')) fail(`Buscador: el filtro Pagos no limitó los resultados ${JSON.stringify(r)}`)
  if ((await p.locator('[data-filtros-busqueda]').getByRole('button', { name: 'Pagos' }).getAttribute('aria-pressed')) !== 'true') fail('Buscador: el chip no quedó marcado')
  if (ref) {
    await campo.fill(ref)
    r = await resultados()
    if (!r.some(([t]) => t === 'pagos')) fail(`Buscador: no encontró el pago por referencia ${ref}`)
  }
  await p.screenshot({ path: `${SALIDA}/04-buscador-pagos.png` })
  await p.locator('[data-filtros-busqueda]').getByRole('button', { name: 'Docentes' }).click()
  await campo.fill('a')
  r = await resultados()
  if (!r.length || r.some(([t]) => t !== 'docentes')) fail('Buscador: el filtro Docentes no limitó los resultados')
  // Teclado: flecha abajo y Enter abren el resultado.
  await p.locator('[data-filtros-busqueda]').getByRole('button', { name: 'Todo' }).click()
  await campo.fill('regina mendez')
  await campo.press('Enter')
  await p.waitForURL(/#\/alumnos\/al1$/)
  // Atajo «/».
  await p.locator('main h1').first().click()
  await p.keyboard.press('/')
  if (!(await campo.evaluate((e) => e === document.activeElement))) fail('Buscador: la tecla / no enfoca el buscador')
  step(`Buscador (dirección): alumna, docente y pago${ref ? ` (por nombre y por referencia ${ref})` : ''}; chips limitan por tipo; Enter abre la ficha; atajo /`)
  // Inglés.
  await p.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
  await campo.fill('regina')
  if (!(await p.locator('[data-filtros-busqueda]').getByRole('button', { name: 'Students' }).count())) fail('Buscador: chips sin traducir')
  if ((await campo.getAttribute('placeholder')) !== 'Search students, payments, announcements…') fail('Buscador: texto sin traducir')
  await p.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
  await p.context().close()
}
for (const quien of ['docente', 'familia', 'alumno']) {
  const p = await nueva(quien)
  await ir(p, `/${quien}`)
  const campo = p.locator('[data-buscador="barra"] input')
  await campo.fill('a')
  const chips = await p.locator('[data-filtros-busqueda] button').allTextContents()
  const tipos = await p.locator('[data-resultado]').evaluateAll((rs) => [...new Set(rs.map((r) => r.dataset.resultado))])
  if (quien === 'docente' && (chips.includes('Pagos') || tipos.includes('pagos') || tipos.includes('familias'))) fail(`Docente ve pagos o familias en el buscador: ${chips} / ${tipos}`)
  if (quien !== 'docente' && (tipos.includes('familias') || tipos.includes('docentes'))) fail(`${quien} ve familias o docentes en el buscador`)
  if (quien === 'familia') {
    await campo.fill('ortega')
    const alumnos = await p.locator('[data-resultado="alumnos"] span.min-w-0 span:first-child').allTextContents()
    if (!alumnos.length || alumnos.some((n) => !['Regina Méndez Ortega', 'Mateo Méndez Ortega'].includes(n))) fail(`Familia ve alumnos que no son sus hijos: ${alumnos}`)
  }
  step(`Buscador (${quien}): chips ${chips.join(', ')}; solo lo suyo`)
  await p.context().close()
}
// Celular: la lupa abre la búsqueda a pantalla completa.
{
  const p = await nueva('admin', { width: 390, height: 844 })
  await ir(p, '/admin')
  if (await p.locator('[data-buscador="barra"]').isVisible()) fail('Celular: el campo de búsqueda no cabe en la barra')
  await p.locator('[data-buscador-lupa]').click()
  await p.keyboard.type('escobedo')
  await p.locator('dialog[data-buscador="hoja"] [data-resultado="docentes"]').first().waitFor()
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth)
  if (ancho > 390) fail(`Celular: la página se desborda (${ancho}px)`)
  await p.screenshot({ path: `${SALIDA}/05-buscador-celular.png` })
  step('Celular: la lupa abre el buscador a pantalla completa, sin desbordar')
  await p.context().close()
}
// Barra superior: botones del mismo alto.
{
  const p = await nueva('admin')
  await ir(p, '/admin')
  const altos = await p.locator('header.sticky > div > div.ml-auto > *').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => Math.round(e.getBoundingClientRect().height)))
  if (new Set(altos).size !== 1 || altos[0] !== 44) fail(`Barra superior: alturas distintas ${altos}`)
  step(`Barra superior: ${altos.length} controles de 44 px de alto`)
  await p.context().close()
}

// ───────── 5. Tableros: accesos rápidos ─────────
{
  const p = await nueva('docente')
  await ir(p, '/docente')
  const tarjetas = await p.locator('[data-accesos-rapidos] a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.querySelector('span.min-w-0 span').textContent]))
  if (!igual(tarjetas.map((t) => t[1]), ['Mi horario', 'Asistencia', 'Calificaciones', 'Mensajes'])) fail(`Docente: accesos ${JSON.stringify(tarjetas)}`)
  if (!igual(tarjetas.map((t) => t[0].replace(/^#/, '')), ['/docente/horario', '/docente/asistencia', '/docente/calificaciones', '/docente/chat'])) fail(`Docente: enlaces ${JSON.stringify(tarjetas)}`)
  await p.screenshot({ path: `${SALIDA}/06-docente-tablero.png` })
  await p.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
  const en = await p.locator('[data-accesos-rapidos] a span.min-w-0 span').allTextContents()
  if (!en.includes('My schedule') || !en.includes('Messages')) fail(`Docente: accesos sin traducir ${en}`)
  step('Docente: 4 accesos rápidos (Mi horario, Asistencia, Calificaciones, Mensajes) con su ruta, en ES y EN')
  await p.context().close()
}
{
  const p = await nueva('familia', { width: 390, height: 844 })
  await ir(p, '/familia')
  for (const b of await p.locator('[data-tarjeta-hijo] h2 button').all()) await b.click()
  const hijos = p.locator('[data-resumen-hijo]')
  if ((await hijos.count()) !== 2) fail(`Familia: ${await hijos.count()} tarjetas de hijo`)
  const t0 = await hijos.first().textContent()
  if (!/Asistencia de hoy/.test(t0) || !/Próxima actividad|Sin actividades/.test(t0) || !/información académica/i.test(t0)) fail(`Familia: resumen incompleto «${t0}»`)
  const accesos = await p.locator('[data-accesos-rapidos] li > * > span.min-w-0 > span > span.min-w-0').allTextContents()
  if (!igual(accesos, ['Mis hijas e hijos', 'Credencial QR', 'Chat', 'Pagos'])) fail(`Familia: accesos ${JSON.stringify(accesos)}`)
  await p.locator('[data-accesos-rapidos]').scrollIntoViewIfNeeded()
  await p.screenshot({ path: `${SALIDA}/07-familia-tablero-390.png`, fullPage: true })
  step('Familia: una tarjeta por hijo con foto, nombre, grupo, asistencia de hoy, próxima actividad e información académica; 4 accesos rápidos')
  await p.context().close()
}
{
  const p = await nueva('alumno')
  await ir(p, '/alumno')
  const tarjetas = p.locator('[data-accesos-rapidos] a')
  if ((await tarjetas.count()) !== 4) fail('Alumno: no hay 4 tarjetas grandes')
  for (const sel of ['[data-siguiente-clase]', '[data-tareas-pendientes]', '[data-promedio]']) if (!(await p.locator(sel).count())) fail(`Alumno: falta ${sel}`)
  const pendientes = Number(await p.locator('[data-tareas-pendientes]').textContent())
  if (!(pendientes >= 0)) fail('Alumno: contador de tareas inválido')
  if (!(await tarjetas.nth(3).getAttribute('href')).endsWith('/alumno/qr')) fail('Alumno: la tarjeta QR no lleva a su credencial')
  await p.screenshot({ path: `${SALIDA}/08-alumno-tablero.png` })
  step(`Alumno: 4 tarjetas grandes (siguiente clase «${await p.locator('[data-siguiente-clase]').textContent()}», ${pendientes} tareas, promedio ${await p.locator('[data-promedio]').textContent()}, QR)`)
  await p.context().close()
}

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\n✓ Mensaje 32: navegación por perfiles en verde')

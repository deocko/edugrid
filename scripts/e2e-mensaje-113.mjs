// Mensaje 113 — chat de ayuda con el logo. En el sitio público y con los cuatro perfiles de la demo, vista completa y modo
// sencillo, claro y oscuro, a 360, 390, 768, 1024 y 1280 px, comprueba que:
//   (a) en reposo se ve media insignia pegada a la orilla derecha, abajo; no ensancha la página ni tapa el menú de abajo,
//       el botón de accesibilidad, un texto o un ícono, arriba y al final de la pantalla;
//   (b) con el cursor sale completa y con un clic abre el panel, completo dentro de la pantalla y sin tapar el menú;
//   (c) responde al momento, dice cuando no sabe, y todo texto e ícono contrasta 4.5:1 o más;
//   (d) se cierra con Escape, con la X y con «atrás», y vuelve a la mitad con el foco en el botón;
//   (e) respeta «reducir movimiento» y el contraste alto.
// Con QA_SERVIDOR=1 (servidor con EDUGRID_ADMINS_PLATAFORMA=plataforma.m113@example.com) prueba solo lo que se guarda:
//   (f) quien no encuentra respuesta deja sus datos y aparecen en «Contactos» de /plataforma; a estudiantes no se les piden.
// Uso: npm run build && npx vite preview --port 4186 &   y   QA_URL=http://localhost:4186/edugrid/ npm run prueba:chat
//      (QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m113; QA_SOLO=alumno recorre solo eso)
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const BASE = process.env.QA_URL ?? 'http://localhost:4186/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m113'
const FOTOS = process.env.QA_FOTOS === '1'
if (FOTOS) mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const ANCHOS = [360, 390, 768, 1024, 1280]
const ROLES = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const cuadros = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))
const foto = (page, n) => FOTOS && page.screenshot({ path: `${SALIDA}/${n.replaceAll(/[ /]+/g, '-')}.png` })

async function contexto(tema, { movimiento = 'reduce', a11y = null, instalar = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: FOTOS ? 2 : 1, reducedMotion: movimiento, serviceWorkers: 'block', ...(instalar ? { isMobile: true, hasTouch: true } : {}) })
  await ctx.addInitScript(([t, a, i]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    if (a) localStorage.setItem('edugrid.accesibilidad', JSON.stringify(a))
    if (!i) localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, [tema, a11y, instalar])
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  return { ctx, page }
}

/** Dónde está el botón y qué texto, ícono o botón ajeno queda debajo de la parte que se ve. */
const enReposo = (page) =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth
    const b = document.querySelector('[data-boton-chat]').getBoundingClientRect()
    const v = { left: b.left, right: W, top: b.top, bottom: b.bottom }
    const encima = (r) => Math.min(r.right, v.right) - Math.max(r.left, v.left) > 1 && Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) > 1
    const tapados = []
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('[data-chat-ayuda], .sr-only, [data-inicio-estatico], [inert], dialog:not([open]), noscript, script, style')) continue
      const c = getComputedStyle(e)
      if (c.visibility === 'hidden' || !e.getClientRects().length) continue
      // Los dibujos de adorno de las tarjetas (aria-hidden, grandes) llegan a la orilla a propósito.
      if (e.matches('svg') && e.getBoundingClientRect().width <= 32 && encima(e.getBoundingClientRect())) tapados.push(`ícono en «${(e.parentElement.closest('a, button, section, div').textContent ?? '').trim().slice(0, 30)}»`)
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.data.trim()) continue
        const g = document.createRange()
        g.selectNodeContents(n)
        if ([...g.getClientRects()].some(encima)) tapados.push(`«${n.data.trim().slice(0, 40)}»`)
      }
    }
    for (const s of ['[data-barra-inferior] ul', '[data-boton-accesibilidad=flotante]']) {
      const r = document.querySelector(s)?.getBoundingClientRect()
      if (r?.width && encima(r)) tapados.push(s)
    }
    return { W, H: innerHeight, centro: (b.left + b.right) / 2, lado: b.width, top: b.top, bottom: b.bottom, sobra: document.documentElement.scrollWidth - W, tapados }
  })

async function mitad(page, et, { sencillo, contenido = true } = {}) {
  const m = await enReposo(page)
  if (Math.abs(m.centro - m.W) > 1) falla(`${et}: no asoma a la mitad (centro en ${m.centro} de ${m.W} px)`)
  if (m.lado < (sencillo ? 64 : 56)) falla(`${et}: el botón mide ${m.lado} px`)
  if (m.top < m.H / 2 || m.bottom > m.H) falla(`${et}: el botón no está abajo (${m.top} a ${m.bottom} de ${m.H} px)`)
  if (m.sobra > 0) falla(`${et}: la página se desborda ${m.sobra} px`)
  if (contenido) for (const t of m.tapados) falla(`${et}: el botón tapa ${t}`)
}

async function abrirYcerrar(page, et, { ancho, sencillo, completo, como }) {
  const boton = page.locator('[data-boton-chat]')
  const panel = page.locator('[data-panel-chat]')
  if (ancho >= 1024) {
    await boton.hover({ position: { x: 10, y: 28 } })
    await cuadros(page)
    const r = await boton.boundingBox()
    if (r.x + r.width > ancho) falla(`${et}: con el cursor no se ve completo`)
  }
  await boton.click({ position: { x: 10, y: 28 } })
  await panel.waitFor()
  await cuadros(page)
  const p = await panel.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const barra = document.querySelector('[data-barra-inferior] ul')?.getBoundingClientRect()
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, alto: r.height, tope: barra?.height ? barra.top : innerHeight, W: document.documentElement.clientWidth, foco: e.contains(document.activeElement), sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  if (p.left < 0 || p.right > p.W || p.top < 0 || p.bottom > p.tope || p.alto < 320 || p.sobra > 0) falla(`${et}: el panel no cabe completo (${JSON.stringify(p)})`)
  if (!p.foco) falla(`${et}: el foco no entra al panel`)
  if (completo) {
    // La conversación sigue ahí al volver a abrir: una pregunta ya hecha no se vuelve a ofrecer, pero se puede escribir.
    if (await page.locator('[data-frecuente=precios]').count()) await page.locator('[data-frecuente=precios]').click()
    else {
      await page.locator('[data-pregunta]').fill('¿Cuánto cuesta?')
      await page.keyboard.press('Enter')
    }
    const precios = await page.locator('[data-respuesta=precios]').last().innerText()
    if (!['$19.90', '$14.00', '$10.00', '$7.00', '$5.00', '$3.50', 'IVA incluido'].every((x) => precios.includes(x))) falla(`${et}: precios incompletos: ${precios}`)
    await page.locator('[data-pregunta]').fill('Somos 300 alumnos')
    await page.keyboard.press('Enter')
    await page.locator('[data-respuesta=cotizacion]', { hasText: '$3,895.00 al mes' }).last().waitFor()
    await page.locator('[data-pregunta]').fill('¿Tienen transporte?')
    await page.keyboard.press('Enter')
    await page.locator('[data-respuesta=sin-respuesta]').last().waitFor()
    await page.locator('[data-pregunta]').fill('Otra')
    await cuadros(page)
    const cortado = await panel.evaluate((e) => [...e.querySelectorAll('*')].filter((x) => !x.closest('.sr-only, svg') && !x.matches('input') && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').length)
    if (cortado) falla(`${et}: hay texto que no cabe en el panel`)
    const chicos = await panel.evaluate((e, min) => [...e.querySelectorAll('a, button, input')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().height < min).map((x) => x.textContent || x.ariaLabel), sencillo ? 56 : 44)
    if (chicos.length) falla(`${et}: botones chicos: ${chicos.join(', ')}`)
    for (const x of await medir(page, { estricto: '[data-chat-ayuda]' })) falla(`${et}: contraste ${x.contraste}:1 en ${x.tipo} «${x.texto}»`)
    await foto(page, `${et} panel`)
  }
  if (como === 'x') await page.locator('[data-cerrar-chat]').click()
  else if (como === 'atras') await page.evaluate(() => history.back())
  else await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' }).catch(async () => {
    throw new Error(`no se cierra (${como}) a ${ancho} px en ${await page.evaluate(() => `${location.hash} ${JSON.stringify(history.state)}`)}`)
  })
  await page.waitForFunction(() => document.activeElement === document.querySelector('[data-boton-chat]')).catch(() => falla(`${et}: al cerrar (${como}) el foco no regresa al botón`))
  await page.mouse.move(5, 5)
  await cuadros(page)
  await mitad(page, `${et} al cerrar (${como})`, { sencillo, contenido: false })
}

const intentar = async (et, fn) => {
  if (SOLO && !et.includes(SOLO)) return
  const t = Date.now()
  try {
    await fn()
    console.log(`✓ ${et} (${((Date.now() - t) / 1000).toFixed(1)} s)`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-113\.mjs:\d+/)?.[0] ?? ''}`)
  }
}
const alFinal = async (page) => {
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await cuadros(page)
}
const arriba = (page) => page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))

const tareas = []
const SOLO = process.env.QA_SOLO // «alumno», «público»… recorre solo eso
if (process.env.QA_SERVIDOR !== '1') {
  for (const tema of ['claro', 'oscuro']) {
    for (const ruta of ['/', '/precios', '/iniciar-sesion', '/demo', '/registro-escuela'])
      tareas.push(() =>
        intentar(`público ${ruta} ${tema}`, async () => {
          const { ctx, page } = await contexto(tema)
          await page.goto(`${BASE}#${ruta}`)
          await page.locator('[data-boton-chat]').waitFor()
          for (const ancho of ANCHOS) {
            const et = `público ${ruta} ${ancho} ${tema}`
            await page.setViewportSize({ width: ancho, height: 800 })
            await arriba(page)
            await cuadros(page)
            await mitad(page, et, { contenido: false })
            await foto(page, et)
            await alFinal(page)
            await mitad(page, `${et} al final`)
            await arriba(page)
            if (ruta === '/' || ancho === 390) await abrirYcerrar(page, et, { ancho, completo: ancho === 360 || ancho === 1280, como: ancho === 390 ? 'x' : 'escape' })
          }
          await ctx.close()
        }),
      )
    for (const role of Object.keys(ROLES))
      for (const sencillo of [false, true])
        tareas.push(() =>
          intentar(`${role} ${sencillo ? 'sencillo' : 'completa'} ${tema}`, async () => {
            const { ctx, page } = await contexto(tema)
            await page.goto(`${BASE}#/demo`)
            await page.getByRole('button', { name: ROLES[role] }).click()
            await page.locator('#contenido [data-tarjeta-principal]').waitFor()
            if (sencillo) {
              await page.evaluate((r) => (location.hash = r === 'admin' ? '/admin/ajustes' : '/mas'), role)
              await page.locator('[data-interruptor-sencillo] [role=switch]').click()
              await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
              await page.evaluate((r) => (location.hash = `/${r}`), role)
              await page.locator('[data-inicio-sencillo]').waitFor()
            }
            // Una pantalla antes, para que «atrás» tenga a dónde ir.
            // Se espera a que cada una se dibuje: el historial de la app se numera al dibujar, no al cambiar la dirección.
            for (const ruta of ['/avisos', `/${role}`]) {
              await page.evaluate((r) => {
                document.querySelector('#contenido').dataset.anterior = ''
                location.hash = r
              }, ruta)
              await page.waitForFunction(() => document.querySelector('#contenido:not([data-anterior]) :is([data-tarjeta-principal], [data-inicio-sencillo])'))
              await cuadros(page)
            }
            for (const ancho of ANCHOS) {
              const et = `${role} ${ancho} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
              await page.setViewportSize({ width: ancho, height: 800 })
              await arriba(page)
              await cuadros(page)
              await mitad(page, et, { sencillo })
              await foto(page, et)
              await alFinal(page)
              await mitad(page, `${et} al final`, { sencillo })
              await abrirYcerrar(page, et, { ancho, sencillo, completo: ancho === 360 || ancho === 1280, como: { 360: 'escape', 390: 'x', 768: 'atras' }[ancho] ?? 'escape' })
              if (!page.url().endsWith(`#/${role}`)) falla(`${et}: cerrar el chat cambió de pantalla`)
            }
            await ctx.close()
          }),
        )
  }
  // (e) movimiento, contraste alto con la letra más grande y burbuja de instalación.
  tareas.push(() =>
    intentar('movimiento y contraste alto', async () => {
      const duracion = (p) => p.locator('[data-boton-chat]').evaluate((b) => parseFloat(getComputedStyle(b).transitionDuration))
      for (const [et, o, quieto] of [['con movimiento', { movimiento: 'no-preference' }, false], ['reducir movimiento del sistema', {}, true], ['reducir movimiento de la app', { movimiento: 'no-preference', a11y: { sinMovimiento: true, contraste: true, letra: 'muy-grande' } }, true]]) {
        const { ctx, page } = await contexto('claro', o)
        await page.setViewportSize({ width: 360, height: 740 })
        await page.goto(`${BASE}#/`)
        await page.locator('[data-boton-chat]').waitFor()
        if ((await duracion(page)) < 0.01 !== quieto) falla(`${et}: la transición dura ${await duracion(page)} s`)
        if (o.a11y) await abrirYcerrar(page, 'contraste alto y letra muy grande 360', { ancho: 360, completo: true, como: 'escape' })
        await ctx.close()
      }
      // La burbuja crece con la letra: el botón siempre queda encima de ella.
      for (const a11y of [undefined, { letra: 'muy-grande' }]) {
        const { ctx, page } = await contexto('claro', { instalar: true, a11y })
        await page.setViewportSize({ width: 390, height: 800 })
        await page.goto(`${BASE}#/demo`)
        await page.getByRole('button', { name: ROLES.familia }).click()
        const burbuja = page.locator('[data-instalar-app]')
        await burbuja.waitFor()
        await cuadros(page)
        const [a, b] = [await burbuja.boundingBox(), await page.locator('[data-boton-chat]').boundingBox()]
        const aire = a.y - b.y - b.height
        if (aire < 4 || aire > 40) falla(`el botón queda a ${Math.round(aire)} px de la burbuja de instalar${a11y ? ' con letra muy grande' : ''} (burbuja de ${Math.round(a.height)} px)`)
        await page.locator('[data-boton-chat]').tap({ position: { x: 10, y: 28 } })
        await page.locator('[data-panel-chat]').waitFor()
        await ctx.close()
      }
    }),
  )
} else {
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const totp = (secreto) => {
    const bits = [...secreto.replace(/[^A-Z2-7]/g, '')].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
    const contador = Buffer.alloc(8)
    contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
    const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)))).update(contador).digest()
    return String((h.readUInt32BE(h.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
  }
  tareas.push(() =>
    intentar('contacto de punta a punta', async () => {
      const { ctx, page } = await contexto('claro')
      await page.setViewportSize({ width: 390, height: 800 })
      const nombre = `Persona ${Date.now().toString(36)}`
      await page.goto(`${BASE}#/precios`)
      await page.locator('[data-boton-chat]').click({ position: { x: 10, y: 28 } })
      await page.locator('[data-pregunta]').fill('¿Tienen transporte?')
      await page.keyboard.press('Enter')
      await page.locator('[data-dejar-datos]').click()
      const forma = page.locator('[data-contacto]')
      await forma.locator('[data-aviso-menores]').waitFor()
      if ((await forma.locator('a[href="#/aviso-privacidad"]').count()) !== 1) falla('el formulario no lleva al aviso de privacidad')
      if ((await forma.getByLabel('¿Qué necesitas?').inputValue()) !== '¿Tienen transporte?') falla('la pregunta no pasa al formulario')
      await forma.getByLabel('Tu nombre').fill(nombre)
      await forma.getByLabel('Tu escuela').fill('Colegio de prueba')
      await forma.getByRole('button', { name: 'Enviar mis datos' }).click()
      await forma.getByRole('alert').filter({ hasText: 'correo o tu teléfono' }).waitFor()
      for (const x of await medir(page, { estricto: '[data-chat-ayuda]' })) falla(`formulario: contraste ${x.contraste}:1 en «${x.texto}»`)
      await foto(page, 'formulario 390')
      await forma.getByLabel('Correo', { exact: true }).fill('persona.m113@example.com')
      await forma.getByRole('button', { name: 'Enviar mis datos' }).click()
      await page.getByText('Guardamos tus datos').waitFor()
      await ctx.close()

      const { ctx: c2, page: p2 } = await contexto('claro')
      await p2.goto(`${BASE}#/demo`)
      await p2.getByRole('button', { name: ROLES.alumno }).click()
      await p2.locator('#contenido [data-tarjeta-principal]').waitFor()
      await p2.locator('[data-boton-chat]').click({ position: { x: 10, y: 28 } })
      await p2.locator('[data-pregunta]').fill('¿Tienen transporte?')
      await p2.keyboard.press('Enter')
      await p2.locator('[data-respuesta=sin-respuesta]').waitFor()
      if (await p2.locator('[data-dejar-datos]').count()) falla('a estudiantes se les piden datos')
      await c2.close()

      const correo = 'plataforma.m113@example.com'
      const contrasena = 'Ayuda-2026-ok'
      const alta = await fetch(new URL('api/cuenta/registro', BASE), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ aceptaTerminos: true, escuela: { nombre: 'Colegio M113 (prueba)', niveles: ['primaria'], correoContacto: correo }, admin: { nombre: 'Dirección (prueba)', correo, contrasena } }) })
      if (alta.status !== 201) throw new Error(`alta: ${alta.status} ${await alta.text()}`)
      const { ctx: c3, page: p3 } = await contexto('claro')
      await p3.goto(`${BASE}#/iniciar-sesion`)
      await p3.getByLabel('Correo electrónico').fill(correo)
      await p3.locator('input[type=password]').fill(contrasena)
      await p3.getByRole('button', { name: 'Entrar', exact: true }).click()
      await p3.waitForURL(/#\/admin/)
      await p3.goto(`${BASE}#/plataforma`)
      await p3.getByRole('button', { name: 'Generar código QR' }).click()
      const secreto = await p3.locator('[data-secreto-2fa]').innerText()
      if (await p3.locator('[data-boton-chat]').isVisible()) falla('el chat sale en el panel de la plataforma')
      await p3.getByLabel('Código de 6 dígitos').fill(totp(secreto))
      await p3.getByRole('button', { name: 'Activar' }).click()
      await p3.getByRole('button', { name: /Ya los guardé/ }).click()
      await p3.getByRole('tab', { name: 'Contactos' }).click()
      const fila = p3.locator('[data-contacto-id]', { hasText: nombre })
      await fila.getByText('¿Tienen transporte?').waitFor()
      await foto(p3, 'plataforma contactos')
      await fila.getByRole('button', { name: 'Marcar atendido' }).click()
      await fila.getByText('Atendido', { exact: true }).waitFor()
      await fila.getByRole('button', { name: 'Borrar' }).click()
      await p3.getByRole('button', { name: 'Borrar contacto' }).click()
      await fila.waitFor({ state: 'detached' })
      await c3.close()
    }),
  )
}

const t0 = Date.now()
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t()
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 113: el chat de ayuda se asoma a la mitad, abre completo y no estorba')

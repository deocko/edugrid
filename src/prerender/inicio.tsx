// Mensaje 46: HTML estático del inicio público para los buscadores. Solo se usa al compilar
// (scripts/prerender-inicio.mjs); en el navegador la app monta igual que siempre sobre #root.
import { StrictMode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createPath, Route, Router, Routes, type Navigator } from 'react-router'
import { Accesibilidad } from '../pages/Accesibilidad'
import { AvisoPrivacidad } from '../pages/AvisoPrivacidad'
import { Inicio } from '../pages/Inicio'
import { Modulo } from '../pages/Modulo'
import { Precios } from '../pages/Precios'
import { PreguntasFrecuentesPagina } from '../pages/PreguntasFrecuentesPagina'
import { QuienesSomos } from '../pages/QuienesSomos'
import { Cotizador } from '../pages/publico/Cotizador'
import { AcuerdoTratamiento, LicenciaUso, Terminos } from '../pages/Terminos'
import { StoreContext, type StoreValue } from '../state/context'

/** El inicio público solo usa el tema del almacén (interruptor claro/oscuro); sin sesión ni datos. */
const almacenSinSesion = { theme: 'sistema', setTheme: () => {} } as unknown as StoreValue

/**
 * La app usa HashRouter: los enlaces del HTML estático deben quedar como `#/registro-escuela`, igual que en el
 * navegador (con MemoryRouter saldrían `/registro-escuela`, que en el servidor no existe).
 */
const navegadorConHash: Navigator = {
  createHref: (to) => `#${typeof to === 'string' ? to : createPath(to)}`,
  go: () => {},
  push: () => {},
  replace: () => {},
}

/** Marca del contenedor estático: public/tema.js lo oculta cuando la dirección no abre el inicio público. */
export const ATRIBUTO = 'data-inicio-estatico'

/** HTML estático de una página pública: el inicio ('/') o una de PAGINAS_PUBLICAS (Mensaje 71). */
export function render(ruta = '/'): string {
  const html = renderToStaticMarkup(
    <StrictMode>
      <StoreContext.Provider value={almacenSinSesion}>
        <Router location={ruta} navigator={navegadorConHash}>
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/precios" element={<Precios />} />
            <Route path="/cotizador" element={<Cotizador />} />
            <Route path="/preguntas-frecuentes" element={<PreguntasFrecuentesPagina />} />
            <Route path="/quienes-somos" element={<QuienesSomos />} />
            <Route path="/modulo/:id" element={<Modulo />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="/aviso-privacidad" element={<AvisoPrivacidad />} />
            <Route path="/acuerdo-tratamiento-datos" element={<AcuerdoTratamiento />} />
            <Route path="/licencia-uso" element={<LicenciaUso />} />
            <Route path="/accesibilidad" element={<Accesibilidad />} />
          </Routes>
        </Router>
      </StoreContext.Provider>
    </StrictMode>,
  )
  if (!html) throw new Error(`No se pudo prerenderizar ${ruta}`)
  return `<div ${ATRIBUTO}>${html}</div>`
}

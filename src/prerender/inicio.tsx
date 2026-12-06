// Mensaje 46: HTML estático del inicio público para los buscadores. Solo se usa al compilar
// (scripts/prerender-inicio.mjs); en el navegador la app monta igual que siempre sobre #root.
import { StrictMode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createPath, Router, type Navigator } from 'react-router'
import { Inicio } from '../pages/Inicio'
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

export function render(): string {
  const html = renderToStaticMarkup(
    <StrictMode>
      <StoreContext.Provider value={almacenSinSesion}>
        <Router location="/" navigator={navegadorConHash}>
          <Inicio />
        </Router>
      </StoreContext.Provider>
    </StrictMode>,
  )
  return `<div ${ATRIBUTO}>${html}</div>`
}

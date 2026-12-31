// Mensaje 117 — runtime de JSX de la app (vite.config.ts). Es el de React; solo con el idioma en inglés traduce los
// textos de las etiquetas HTML y sus nombres accesibles. Un archivo que no debe traducirse (documentos legales) usa el
// de React con «@jsxImportSource react», y una etiqueta con translate="no" deja su texto como lo escribió la escuela.
import { Fragment, jsx as jsxReact, jsxs as jsxsReact } from 'react/jsx-runtime'
import { traducePropiedades } from './propiedades'

export { Fragment }
export type { JSX } from 'react/jsx-runtime'
export const jsx: typeof jsxReact = (tipo, props, llave) => jsxReact(tipo, traducePropiedades(tipo, props), llave)
export const jsxs: typeof jsxsReact = (tipo, props, llave) => jsxsReact(tipo, traducePropiedades(tipo, props), llave)

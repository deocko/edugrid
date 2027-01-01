// Mensaje 117 — igual que jsx-runtime.ts, para `npm run dev`.
import { Fragment, jsxDEV as jsxDEVReact } from 'react/jsx-dev-runtime'
import { traducePropiedades } from './propiedades'

export { Fragment }
export type { JSX } from 'react/jsx-dev-runtime'
type Jsx = (tipo: unknown, props: Record<string, unknown>, ...resto: unknown[]) => unknown
export const jsxDEV: Jsx = (tipo, props, ...resto) => (jsxDEVReact as Jsx)(tipo, traducePropiedades(tipo, props), ...resto)

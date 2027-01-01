import { Fragment } from 'react'
import { Link, NavLink } from 'react-router'
import type { Traduce } from '../ingles/traduce'
import { traductorActivo } from '.'

/** Atributos que se leen o se ven. `value` no va: es lo que la persona escribe. */
const ATRIBUTOS = ['aria-label', 'title', 'placeholder', 'alt', 'label', 'aria-valuetext', 'aria-description', 'aria-roledescription'] as const
const SIN_TEXTO = new Set(['style', 'script', 'code', 'pre'])

type Pieza = string | number
const esPieza = (x: unknown): x is Pieza => typeof x === 'string' || typeof x === 'number'
const vacio = (x: unknown) => x === null || x === undefined || typeof x === 'boolean' || x === ''

/**
 * Textos seguidos de una etiqueta: para React son varios hijos («Pagar », «$500»), para quien lee es una sola frase.
 * La frase traducida va en el lugar del primero y los demás quedan vacíos, así ningún hijo cambia de posición.
 */
function traduceTramo(t: Traduce, hijos: unknown[], ini: number, fin: number) {
  const de = (a: number, b: number) => {
    const lista: string[] = []
    for (let k = a; k < b; k++) if (esPieza(hijos[k])) lista.push(String(hijos[k]))
    return lista
  }
  const pon = (a: number, b: number, texto: string) => {
    let puesto = false
    for (let k = a; k < b; k++)
      if (esPieza(hijos[k])) {
        hijos[k] = puesto ? '' : texto
        puesto = true
      }
  }
  // El trozo más largo que se conozca, de izquierda a derecha.
  for (let a = ini; a < fin; ) {
    let b = fin
    for (; b > a; b--) {
      if (b < fin && vacio(hijos[b - 1])) continue
      const lista = de(a, b)
      if (!lista.length) continue
      const junto = lista.join('')
      const r = t(junto, lista.filter((x) => x.trim()))
      if (r !== junto) {
        pon(a, b, r)
        break
      }
    }
    a = b > a ? b : a + 1
  }
}

function traduceHijos(t: Traduce, hijos: unknown): unknown {
  if (typeof hijos === 'string') return t(hijos)
  if (!Array.isArray(hijos)) return hijos
  let copia: unknown[] | null = null
  let ini = -1
  for (let i = 0; i <= hijos.length; i++) {
    const h: unknown = hijos[i]
    const dentro = i < hijos.length && (esPieza(h) || vacio(h))
    if (dentro) {
      if (ini < 0) ini = i
      continue
    }
    if (ini >= 0) {
      copia ??= [...hijos]
      traduceTramo(t, copia, ini, i)
      ini = -1
    }
    if (Array.isArray(h) && h.some(esPieza)) {
      copia ??= [...hijos]
      copia[i] = traduceHijos(t, h)
    }
  }
  return copia ?? hijos
}

const textoDe = (hijos: unknown): string => (Array.isArray(hijos) ? hijos.map(textoDe).join('') : esPieza(hijos) ? String(hijos) : '')

export function traducePropiedades<P>(tipo: unknown, props: P): P {
  const t = traductorActivo()
  if (!t || !props) return props
  const etiqueta = typeof tipo === 'string'
  if (!etiqueta && tipo !== Fragment && tipo !== Link && tipo !== NavLink) return props
  const p = props as Record<string, unknown>
  if (etiqueta && SIN_TEXTO.has(tipo)) return props
  const sale: Record<string, unknown> = { ...p }
  for (const a of ATRIBUTOS) if (typeof p[a] === 'string') sale[a] = t(p[a])
  if (p.translate !== 'no' && tipo !== 'textarea' && p.children !== undefined) {
    // <option>Primaria</option>: su valor es el texto en español, no el que se ve.
    if (tipo === 'option' && p.value === undefined) sale.value = textoDe(p.children)
    sale.children = traduceHijos(t, p.children)
  }
  return sale as P
}

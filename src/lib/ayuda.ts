// Mensaje 113 — respuestas del chat de ayuda. Son fijas: salen de lo que el sitio ya publica (diccionario de idioma,
// escalera de planes.ts y campus de productos.ts). No hay inteligencia artificial ni sale nada del navegador. Lo que no
// está aquí no se contesta a medias: el chat lo dice y ofrece dejar los datos.
import { DESCUENTO_FUNDADOR, MESES_CONGELADO_FUNDADOR, TRAMOS } from './planes'
import { cotizarProducto, TARIFA_CAMPUS_CENTAVOS } from './productos'
import type { Role } from '../data/types'
import type { Idioma, Textos } from './idioma'
import { ayudaDe } from './idiomaAyuda'

export type Tema = 'precios' | 'prueba' | 'campus' | 'registro' | 'fundador' | 'anual' | 'excel' | 'niveles' | 'que-es' | 'escuela' | 'saludo' | 'gracias'
/** Los cuatro que se ofrecen siempre. */
export const FRECUENTES: Tema[] = ['precios', 'prueba', 'campus', 'registro']

export interface Respuesta {
  tema: Tema | 'cotizacion' | null
  texto: string
  lista?: string[]
  nota?: string
  enlaces?: { a: string; texto: string }[]
}

export const dinero = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)
const sinAcentos = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Temas en los que el chat no opina aunque la pregunta traiga una palabra conocida. */
const FUERA = /inteligencia artificial|\bia\b|\bai\b|artificial intelligence|validez|\bsep\b|\brvoe\b|incorporad|oficial|official|\bsegur[oa]s?\b|seguridad|hacke|\bsafe|\bsecur/

/** De lo más específico a lo más general: gana el primero que coincide. */
const PALABRAS: [Tema, RegExp][] = [
  ['fundador', /fundador|founding|\bpiloto\b/],
  ['campus', /campus|aula virtual|en linea los cursos|virtual classroom/],
  ['excel', /\bexcel\b|migra(r|cion|tion|te)|import(ar|acion|ing)?\b|mis listas/],
  ['anual', /\banual|\bannual|por ano\b|al ano\b|per year|yearly/],
  ['precios', /preci|cuesta|\bcosto|\bcostar|cuanto (sale|vale|cobra|es\b|pag)|tarifa|mensualidad|\bplan(es)?\b|\biva\b|cotiza|price|pricing|\bcosts?\b|how much|\bfees?\b/],
  ['prueba', /prueba|probar|gratis|\bdemo|30 dias|\btrial|\bfree\b|\btry\b/],
  ['registro', /registr|inscribir mi escuela|dar de alta (a )?mi escuela|empez|empiezo|comenz|contratar|sign up|register|get started|\bstart/],
  ['niveles', /nivel|kinder|preescolar|primaria|secundaria|prepa|universidad|maternal|publica|privada|\blevels?\b|high school|elementary|university/],
  ['que-es', /que es edugrid|quienes son|para que sirve|que hace|what is edugrid|what does/],
  ['gracias', /^(muchas )?(gracias|thanks|thank you)/],
  ['saludo', /^(hola|buen[oa]s|que tal|hello|hi|hey)\b/],
]
const DE_LA_ESCUELA = /califica|boleta|tarea|asistencia|falta|colegiatura|adeudo|recibo|horario|maestr|docente|profesor|mi hij|credencial|\bqr\b|aviso|contrasena|grade|homework|tuition|attendance|teacher|schedule|password|\bmy (son|daughter|child)/

/** Número de alumnos escrito en la pregunta («somos 300», «1,200 alumnos», «300»), o null. */
export function alumnosEn(pregunta: string): number | null {
  const p = sinAcentos(pregunta)
  const m =
    /(\d[\d,. ]*)\s*(?:alumn|estudiant|nin[oa]s|student|kids)/.exec(p) ??
    /(?:somos|tengo|tenemos|para|we have|we are|for)\s+(\d[\d,.]*)\s*[?.!]*$/.exec(p) ??
    /^\s*(\d[\d,.]*)\s*[?.!]*$/.exec(p)
  const n = m ? Number(m[1]!.replace(/\D/g, '')) : 0
  return n >= 1 && n <= 100_000 ? n : null
}

/** Tema de una pregunta escrita; null si no está entre lo que el chat sabe. `rol`: null en el sitio público. */
export function temaDe(pregunta: string, rol: Role | null): Tema | null {
  const p = sinAcentos(pregunta).trim()
  if (FUERA.test(p)) return null
  const tema = PALABRAS.find(([, r]) => r.test(p))?.[0] ?? null
  // Dentro de la app, lo del día a día es de la escuela, no de EDUGRID (salvo que nombre algo de EDUGRID).
  if (rol && DE_LA_ESCUELA.test(p) && tema !== 'campus' && !/edugrid/.test(p)) return 'escuela'
  return tema
}

export function respuestaDe(tema: Tema, t: Textos, idioma: Idioma, rol: Role | null): Respuesta {
  const A = ayudaDe(idioma)
  const P = t.precios
  const irPrecios = { a: '/precios', texto: A.verPrecios }
  // Con sesión, el registro y la demostración regresan al inicio de cada quien: ahí no se ofrecen.
  const irRegistro = rol ? [] : [{ a: '/registro-escuela', texto: A.registrar }]
  const irDemo = rol ? [] : [{ a: '/demo', texto: P.demo }]
  const r = (texto: string, extra: Partial<Respuesta> = {}): Respuesta => ({ tema, texto, ...extra })
  switch (tema) {
    case 'precios':
      return r(A.precios, {
        lista: TRAMOS.map((x) => `${P.tramo(x.desde, Number.isFinite(x.hasta) ? x.hasta : null)}: ${dinero(x.tarifaCentavos / 100)}`),
        nota: A.preciosNota,
        enlaces: [irPrecios],
      })
    case 'anual':
      return r(A.anual, { enlaces: [irPrecios] })
    case 'fundador':
      return r(P.fundadorTexto(DESCUENTO_FUNDADOR * 100, MESES_CONGELADO_FUNDADOR), { enlaces: [irPrecios] })
    case 'prueba':
      return r(A.prueba, { enlaces: [...irRegistro, ...irDemo] })
    case 'campus':
      return r(A.campus(dinero(TARIFA_CAMPUS_CENTAVOS / 100)), { enlaces: [irPrecios] })
    case 'registro':
      return r(A.registro, { enlaces: irRegistro })
    case 'excel':
      return r(`${P.migracionTexto} ${A.excel}`)
    case 'niveles':
      return r(t.inicio.preguntas[1]!.respuesta)
    case 'que-es':
      return r(t.inicio.preguntas[0]!.respuesta, { enlaces: [{ a: '/quienes-somos', texto: t.inicio.pieQuienes }] })
    case 'escuela':
      return r(rol === 'admin' ? A.escuelaAdmin : A.escuela, rol === 'familia' ? { enlaces: [{ a: '/familia/chat', texto: A.irChat }] } : {})
    case 'gracias':
      return r(A.gracias)
    case 'saludo':
      return r(A.saludo)
  }
}

/** Responde una pregunta escrita. `tema: null` = no está aquí: el chat ofrece dejar los datos. */
export function responder(pregunta: string, t: Textos, idioma: Idioma, rol: Role | null): Respuesta {
  const A = ayudaDe(idioma)
  const p = sinAcentos(pregunta)
  const tema = temaDe(pregunta, rol)
  const n = tema === 'escuela' || FUERA.test(p) ? null : alumnosEn(pregunta)
  if (n !== null) {
    const base = cotizarProducto(n, 'mensual', 'base')
    const anual = cotizarProducto(n, 'anual', 'base')
    const ambos = cotizarProducto(n, 'mensual', 'ambos')
    return { tema: 'cotizacion', texto: A.cotizacion(n, dinero(base.total), dinero(anual.total), dinero(ambos.total)), nota: t.precios.notaMontos, enlaces: [{ a: '/precios', texto: A.verPrecios }] }
  }
  return tema ? respuestaDe(tema, t, idioma, rol) : { tema: null, texto: A.sinRespuesta }
}

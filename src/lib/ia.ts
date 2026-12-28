// Mensaje 99 — «IA del campus», etapas 0 y 1: reglas que comparten el navegador y el servidor.
//   - Apagada por escuela mientras la administración no la encienda, y sin rastro en pantalla si el servidor no tiene
//     configurada la llave del proveedor.
//   - La IA solo propone borradores a la persona docente; nada existe para el alumnado hasta que los aprueba.
//   - Al proveedor solo viajan el tema, el nivel y el texto que escribe la persona docente (ver `datosPersonales`).
import type { FormatoEntrega, Student } from '../data/types'

export type TipoIA = 'tarea' | 'rubrica' | 'retroalimentacion'
export const TIPOS_IA: TipoIA[] = ['tarea', 'rubrica', 'retroalimentacion']
export const NOMBRE_TIPO_IA: Record<TipoIA, string> = { tarea: 'Tarea', rubrica: 'Rúbrica', retroalimentacion: 'Retroalimentación' }

export const MAX_TEMA_IA = 200
export const MAX_NIVEL_IA = 80
export const MAX_TEXTO_IA = 1500
export const MAX_TITULO_IA = 160
/** La retroalimentación se usa como comentario de una entrega, que admite 1,000 caracteres. */
export const MAX_CONTENIDO_IA: Record<TipoIA, number> = { tarea: 5000, rubrica: 5000, retroalimentacion: 1000 }

/** Tope mensual en pesos, por escuela. */
export const TOPE_IA = { inicial: 200, minimo: 20, maximo: 20_000 }

export interface PeticionIA {
  tipo: TipoIA
  tema: string
  nivel: string
  texto: string
}

export interface BorradorIA {
  id: string
  cursoId: string
  tipo: TipoIA
  tema: string
  nivel: string
  titulo: string
  contenido: string
  estado: 'propuesta' | 'aprobada' | 'descartada'
  generadoPor: string
  generadoAt: string
  editadoPor?: string
  editadoAt?: string
  aprobadoPor?: string
  aprobadoAt?: string
}

/** Lo que cada perfil sabe de la IA. `disponible: false` = no se muestra nada. */
export interface EstadoIA {
  disponible: boolean
  activa: boolean
  /** Solo para la administración de la escuela. */
  admin?: { mes: string; gasto: number; tope: number; apagadaPorTope: boolean; peticiones: number }
}
export const IA_NO_DISPONIBLE: EstadoIA = { disponible: false, activa: false }

/** Registro para la administración: quién generó, editó y aprobó, sin el contenido de los borradores. */
export interface RegistroIA {
  id: string
  tipo: TipoIA
  estado: BorradorIA['estado']
  generadoPor: string
  generadoAt: string
  editadoPor?: string
  editadoAt?: string
  aprobadoPor?: string
  aprobadoAt?: string
  descartadoPor?: string
  descartadoAt?: string
}

export interface AprobacionIA {
  id: string
  titulo: string
  contenido: string
  /** Solo tareas. */
  fecha?: string
  formatos?: FormatoEntrega[]
}

export const MENSAJE_IA_FALLA = 'La IA no respondió esta vez. Lo que escribiste sigue aquí: intenta de nuevo en un momento o continúa a mano, como siempre.'

/** Motivo por el que una petición no se puede mandar, o null. */
export function revisarPeticionIA(p: PeticionIA): string | null {
  if (!TIPOS_IA.includes(p.tipo)) return 'Elige qué quieres preparar.'
  if (!p.tema.trim()) return 'Escribe el tema.'
  if (!p.nivel.trim()) return 'Escribe el nivel o grado.'
  if (p.tema.length > MAX_TEMA_IA || p.nivel.length > MAX_NIVEL_IA || p.texto.length > MAX_TEXTO_IA) return 'El texto es demasiado largo.'
  return null
}

// ───────────── Ningún dato del alumnado sale al proveedor ─────────────

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Nombres que también son palabras comunes: solo cuentan si van con mayúscula. */
const COMUNES = new Set(['luz', 'sol', 'victoria', 'rosa', 'flor', 'angel', 'leon', 'cruz', 'mar', 'abril', 'julio', 'esperanza', 'dolores', 'paz', 'gloria', 'perla', 'estrella', 'alma', 'nieves', 'consuelo', 'socorro', 'mercedes', 'milagros', 'fe', 'violeta', 'jazmin', 'azucena', 'blanca', 'alba', 'aurora', 'america', 'francia', 'europa', 'israel', 'romeo', 'celeste', 'linda', 'santos', 'domingo', 'concepcion', 'marina', 'iris', 'luna', 'ambar', 'gema', 'mora', 'salvador', 'patricio', 'clemente', 'guadalupe'])
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
const palabras = (t: string) => plano(t).split(/[^a-z0-9]+/).filter((p) => p && !PARTICULAS.has(p))

type Alumnado = Pick<Student, 'firstName' | 'lastName' | 'groupId' | 'curp' | 'enrollmentId'>

/**
 * ¿El texto trae datos de una alumna o un alumno? Devuelve el motivo para la persona docente, o null.
 * Revisa CURP, correo, teléfono, matrícula, nombre con apellido de cualquier alumna o alumno de la escuela, y el nombre
 * de pila de quienes están en el grupo del curso. Un personaje («Benito Juárez») se acepta aunque alguien del grupo se
 * llame Benito, porque el apellido que sigue no es el suyo.
 */
export function datosPersonales(texto: string, alumnado: Alumnado[], grupoId: string): string | null {
  if (/\b[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d\b/i.test(texto)) return 'una CURP'
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(texto)) return 'un correo'
  if (/(?:\d[\s().-]{0,2}){10,}/.test(texto)) return 'un teléfono o número de identificación'
  const enTexto = [...texto.matchAll(/[\p{L}\p{M}\d]+/gu)].map((m) => ({ p: plano(m[0]), mayuscula: /^\p{Lu}/u.test(m[0]), fin: m.index + m[0].length, inicio: m.index }))
  const lista = enTexto.filter((x) => !PARTICULAS.has(x.p))
  const corrido = ` ${lista.map((x) => x.p).join(' ')} `
  const normal = plano(texto)
  for (const a of alumnado) {
    const matricula = plano(a.enrollmentId ?? '').trim()
    if (matricula.length >= 4 && /\d/.test(matricula) && new RegExp(`(^|[^a-z0-9])${matricula.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(normal)) return 'una matrícula'
    const nombres = palabras(a.firstName)
    const apellidos = palabras(a.lastName)
    if (!nombres.length) continue
    // Nombre con su primer apellido, en cualquiera de los dos órdenes.
    if (apellidos[0]) {
      const completo = nombres.join(' ')
      for (const n of new Set([completo, ...nombres])) if (corrido.includes(` ${n} ${apellidos[0]} `) || corrido.includes(` ${apellidos.join(' ')} ${n} `)) return 'el nombre de una alumna o un alumno'
    }
    if (a.groupId !== grupoId) continue
    if (apellidos.length > 1 && corrido.includes(` ${apellidos.join(' ')} `)) return 'los apellidos de una alumna o un alumno'
    const propios = new Set([...nombres, ...apellidos])
    for (let i = 0; i < lista.length; i++) {
      const x = lista[i]!
      if (x.p !== nombres[0] || x.p.length < 3) continue
      if (COMUNES.has(x.p) && !x.mayuscula) continue
      const sig = lista[i + 1]
      // «Benito Juárez»: le sigue otro nombre propio, pegado solo por espacios o partículas, que no es de esta persona.
      const pegado = !!sig && /^[\s\p{L}]*$/u.test(texto.slice(x.fin, sig.inicio))
      if (x.mayuscula && sig?.mayuscula && pegado && !propios.has(sig.p)) continue
      return 'el nombre de una alumna o un alumno'
    }
  }
  return null
}

export const mensajeDatosPersonales = (motivo: string) =>
  `Parece que escribiste ${motivo}. Para cuidar al alumnado, a la IA solo se le manda el tema y tus indicaciones: quita ese dato y vuelve a intentarlo.`

// ───────────── Demo ─────────────

/** En la demo la respuesta es fija, está marcada y no se llama a ningún proveedor. */
export const EJEMPLO_IA: Record<TipoIA, { titulo: string; contenido: string }> = {
  tarea: {
    titulo: 'Fracciones en la cocina (DEMO)',
    contenido: 'Ejemplo de muestra (DEMO).\n\n1. Elige una receta sencilla de tu casa y copia tres ingredientes con su cantidad.\n2. Escribe cada cantidad como fracción y represéntala con un dibujo.\n3. Calcula cuánto necesitarías de cada ingrediente para hacer el doble de la receta.\n4. Explica con tus palabras cómo lo calculaste.',
  },
  rubrica: {
    titulo: 'Rúbrica: exposición oral (DEMO)',
    contenido: 'Ejemplo de muestra (DEMO).\n\nContenido\n- Excelente: explica el tema completo con ejemplos propios.\n- Bien: explica las ideas principales.\n- En proceso: faltan ideas importantes.\n\nClaridad\n- Excelente: habla con orden y se entiende todo.\n- Bien: se entiende la mayor parte.\n- En proceso: cuesta trabajo seguir la explicación.',
  },
  retroalimentacion: {
    titulo: 'Retroalimentación: procedimiento incompleto (DEMO)',
    contenido: 'Ejemplo de muestra (DEMO). Tu respuesta va por buen camino y se nota que entendiste la idea principal. Para la próxima, escribe también los pasos que seguiste: así podrás revisar dónde cambió el resultado. Intenta resolver de nuevo el segundo ejercicio mostrando cada operación.',
  },
}

// Mensaje 125 — el vocabulario de cada giro. Las pantallas siguen escritas en escolar; con otro giro, cada texto de la
// interfaz pasa por aquí justo antes de verse (pantalla, PDF, correo y aviso al celular). No toca lo que se guarda.
// No guarda estado: lo usan el traductor (src/lib/traductor), el servidor (correos y avisos) y las pruebas.
import type { Giro } from './giro.js'

/** [singular, plural] en femenino y masculino. */
interface Persona {
  f: [string, string]
  m: [string, string]
}
interface Cosa {
  s: string
  p: string
  femenino?: boolean
}
interface Lexico {
  persona: Persona
  profe: Persona
  grupo: Cosa
  grado: Cosa
  materia?: Cosa
  /** El nivel educativo (primaria, secundaria…), solo donde «nivel» ya nombra al grupo. */
  nivel?: Cosa
  /** «Personal docente»: siempre masculino singular. */
  personal: string
  /** En deporte «titular» es quien juega de inicio: el grupo va «a cargo» de alguien. */
  responsable?: boolean
  en: { persona: string; profe: string; grupo: string; grado: string; materia?: string; nivel?: string }
}

const persona = (f: string, fs: string, m: string, ms: string): Persona => ({ f: [f, fs], m: [m, ms] })
const ESTUDIANTE = persona('estudiante', 'estudiantes', 'estudiante', 'estudiantes')
const INSTRUCTOR = persona('instructora', 'instructoras', 'instructor', 'instructores')

const EQUIPOS: Lexico = {
  persona: persona('jugadora', 'jugadoras', 'jugador', 'jugadores'),
  profe: persona('entrenadora', 'entrenadoras', 'entrenador', 'entrenadores'),
  grupo: { s: 'equipo', p: 'equipos' },
  grado: { s: 'categoría', p: 'categorías', femenino: true },
  materia: { s: 'disciplina', p: 'disciplinas', femenino: true },
  personal: 'cuerpo técnico',
  responsable: true,
  en: { persona: 'player', profe: 'coach', grupo: 'team', grado: 'category', materia: 'discipline' },
}

export function lexicoDe(g: Giro): Lexico | null {
  if (g.tipo === 'deporte')
    return g.subtipo === 'natacion'
      ? {
          ...EQUIPOS,
          persona: persona('nadadora', 'nadadoras', 'nadador', 'nadadores'),
          profe: INSTRUCTOR,
          personal: 'equipo de instructores',
          en: { ...EQUIPOS.en, persona: 'swimmer', profe: 'instructor' },
        }
      : EQUIPOS
  if (g.tipo === 'idiomas')
    return {
      persona: ESTUDIANTE,
      profe: persona('maestra', 'maestras', 'maestro', 'maestros'),
      grupo: { s: 'nivel', p: 'niveles' },
      grado: { s: 'etapa', p: 'etapas', femenino: true },
      nivel: { s: 'programa', p: 'programas' },
      personal: 'equipo de maestros',
      en: { persona: 'student', profe: 'teacher', grupo: 'level', grado: 'stage', nivel: 'program' },
    }
  if (g.tipo === 'talleres')
    return {
      persona: ESTUDIANTE,
      profe: INSTRUCTOR,
      grupo: { s: 'taller', p: 'talleres' },
      grado: { s: 'etapa', p: 'etapas', femenino: true },
      personal: 'equipo de instructores',
      en: { persona: 'student', profe: 'instructor', grupo: 'workshop', grado: 'stage' },
    }
  return null
}

const AL_PLURAL: Record<string, string> = { el: 'los', 'del': 'de los', al: 'a los', tu: 'tus', su: 'sus', mi: 'mis', todo: 'todos', este: 'estos', ese: 'esos', nuestro: 'nuestros', un: 'unos' }
const A_FEMENINO: Record<string, string> = {
  el: 'la', los: 'las', del: 'de la', al: 'a la', un: 'una', unos: 'unas', otro: 'otra', otros: 'otras', este: 'esta', estos: 'estas', ese: 'esa', esos: 'esas',
  todo: 'toda', todos: 'todas', nuevo: 'nueva', nuevos: 'nuevas', primer: 'primera', ningún: 'ninguna', algún: 'alguna', mismo: 'misma', mismos: 'mismas', varios: 'varias', cuántos: 'cuántas', ambos: 'ambas',
}
/** Lo que puede ir después y concuerda. */
const ADJETIVO_FEMENINO: Record<string, string> = {
  completo: 'completa', completos: 'completas', activo: 'activa', activos: 'activas', asignado: 'asignada', asignados: 'asignadas', registrado: 'registrada', registrados: 'registradas', creado: 'creada', borrado: 'borrada', vacío: 'vacía', educativo: 'educativa',
}
/** Lo que sigue a «alumnado» y concuerda en singular: «el alumnado inscrito», «el alumnado de 3° A solo consulta». */
const SIGUE_PLURAL: Record<string, string> = {
  activo: 'activos', inscrito: 'inscritos', vinculado: 'vinculados', ajeno: 'ajenos', nuevo: 'nuevos', registrado: 'registrados', completo: 'completos', asignado: 'asignados', importado: 'importados', total: 'en total',
  puede: 'pueden', debe: 'deben', ve: 'ven', paga: 'pagan', tiene: 'tienen', entra: 'entran', recibe: 'reciben', entrega: 'entregan', está: 'están', es: 'son', queda: 'quedan', aparece: 'aparecen', usa: 'usan', consulta: 'consultan', abre: 'abren', necesita: 'necesitan', encuentra: 'encuentran', sube: 'suben', hace: 'hacen', podrá: 'podrán', verá: 'verán', recibirá: 'recibirán', sigue: 'siguen', escribe: 'escriben', pertenece: 'pertenecen',
}

const conMayuscula = (modelo: string, s: string) => {
  const letras = modelo.replace(/[^\p{L}]/gu, '')
  if (letras.length > 3 && letras === letras.toUpperCase()) return s.toUpperCase()
  return /^\p{Lu}/u.test(modelo) ? s.charAt(0).toUpperCase() + s.slice(1) : s
}
const pasa = (tabla: Record<string, string>, palabras: string | undefined) => (palabras ?? '').replace(/[\p{L}]+/gu, (p) => (tabla[p.toLowerCase()] ? conMayuscula(p, tabla[p.toLowerCase()]!) : p))

type Regla = [RegExp, (m: string[]) => string | null]
/** Palabra completa: \b no conoce los acentos. */
const re = (cuerpo: string) => new RegExp(`(?<![\\p{L}\\d_@/.-])(?:${cuerpo})(?![\\p{L}\\d_@]|\\.\\p{L}|/\\p{Ll})`, 'giu')
const claves = (t: Record<string, string>) => Object.keys(t).sort((a, b) => b.length - a.length).join('|')

/** Reglas de una persona: `raiz` distingue si la palabra escolar trae género. */
function reglasDePersona(p: Persona, fem: string, masc: string, neutro: string): Regla[] {
  const junto = p.f[0] === p.m[0]
  const dos = (n: 0 | 1, union: string, df = '', dm = '') => {
    const u = union.toLowerCase() === 'y' && /^i/.test(dm || p.m[n]) ? 'e' : union
    if (!junto) return `${df}${p.f[n]} ${u} ${dm}${p.m[n]}`
    return df ? `${df.trim()} ${u} ${dm}${p.m[n]}` : p.m[n]
  }
  const det = '(?:(las?|los|el|unas?|un|otras?|otros?|del?(?: las?| los)?|al?(?: las?| los)?) )?'
  const d = (x: string | undefined) => (x ? `${x} ` : '')
  return [
    // «la alumna o el alumno», «alumnas y alumnos», «una alumna o un alumno».
    ...(junto
      ? ([
          [re(`(tu primera|esta|ninguna|otra) (?:${fem}) (?:o|u) (?:${masc})`), (m) => `${({ 'tu primera': 'tu primer', esta: 'este', ninguna: 'ningún', otra: 'otro' } as Record<string, string>)[m[1]!.toLowerCase()]} ${p.m[0]}`],
          [re(`((?:de |a )?la) (?:${fem}) o (?:${masc})`), (m) => `${m[1]} o el ${p.m[0]}`],
          [re(`(?:${fem})s ni (?:${masc})s`), () => p.m[1]],
        ] as Regla[])
      : []),
    [re(`${det}(?:${fem})(s?) (o|y|e|u) ${det}(?:${masc})(s?)`), (m) => dos(m[2] ? 1 : 0, m[3]!, d(m[1]), d(m[4]))],
    [re(`${det}(?:${masc})(s?) (o|y|e|u) ${det}(?:${fem})(s?)`), (m) => (junto ? `${d(m[1])}${p.m[m[2] ? 1 : 0]}` : `${d(m[1])}${p.m[m[2] ? 1 : 0]} ${m[3]} ${d(m[4])}${p.f[m[2] ? 1 : 0]}`)],
    [re(`(?:${fem})/(?:${masc})`), () => dos(0, 'o')],
    // «la o el docente», «las y los estudiantes».
    [re(`((?:a |de )?)(la|las|una) (o|y) (el|los|un) (?:${neutro})(s?)`), (m) => `${m[1]}${dos(m[5] ? 1 : 0, m[3]!, `${m[2]} `, `${m[4]} `)}`],
    [re(`(las?|una|esta|otra) (?:${neutro})(s?)`), (m) => `${m[1]} ${p.f[m[2] ? 1 : 0]}`],
    [re(`(?:${fem})(s?)`), (m) => p.f[m[1] ? 1 : 0]],
    [re(`(?:${masc}|${neutro})(s?)`), (m) => p.m[m[1] ? 1 : 0]],
  ]
}

function reglasDeCosa(palabra: string, plural: string, c: Cosa): Regla[] {
  const fin = (x: string | undefined) => (x ? c.p : c.s)
  if (!c.femenino) return [[re(`${palabra}(${plural})?`), (m) => fin(m[1])]]
  const antes = claves(A_FEMENINO)
  return [[re(`((?:(?:${antes}) )*)${palabra}(${plural})?((?: (?:${claves(ADJETIVO_FEMENINO)}))*)`), (m) => `${pasa(A_FEMENINO, m[1])}${fin(m[2])}${pasa(ADJETIVO_FEMENINO, m[3])}`]]
}

function reglasEs(l: Lexico): Regla[] {
  const p = l.persona.m[1]
  const det = claves(AL_PLURAL)
  const fijas: Regla[] = [
    // Lo que no es de la escuela: tarjeta, banco y facturación.
    [re('(?:nombre del|el|la|persona) titular de (?:la|tu|una) (?:tarjeta|cuenta)|nombre (?:del|de la persona) titular|grupos? de sociedades|a nivel|nivel(?:es)? de (?:logro|desempeño|acceso|avance)|nivel (?:actual|siguiente)|siguiente nivel'), () => null],
    // Las columnas de la plantilla de Excel se llaman igual en todos los giros.
    [/«(?:materias?|grupos?|grado|nivel)»|(?<!\p{L})columna (?:materia|grupos?|grado|nivel)(?!\p{L})/giu, () => null],
    // El alumnado → los jugadores.
    [re(`((?:(?:${det}) )*)alumnado((?:(?: de [^.,;:()]{1,60}?)?(?: (?:solo|ya|no|la|las|lo|los|se|también|siempre|nunca))* (?:${claves(SIGUE_PLURAL)}))*)`), (m) => `${pasa(AL_PLURAL, m[1])}${p}${pasa(SIGUE_PLURAL, m[2])}`],
    [re('personal docente|planta docente'), () => l.personal],
    [re('(personas?) docente(s?)'), (m) => `${m[1]} ${l.profe.f[m[2] ? 1 : 0]}`],
    [re('docente-familia'), () => `${l.profe.m[0]}-familia`],
  ]
  if (l.responsable)
    fijas.push(
      [re('(persona|del|el|al|la) titular'), (m) => `${m[1]} responsable`],
      [re('titular(?= de(?:l)? (?:grupo|primaria|kínder|maternal))'), () => 'responsable'],
      [re('sin titular'), () => 'sin responsable'],
      [re('titular(?=:|$|\\))'), () => 'a cargo'],
      [re('titular(es)?'), (m) => (m[1] ? 'responsables' : 'responsable')],
    )
  return [
    ...fijas,
    ...reglasDePersona(l.persona, 'alumna', 'alumno', 'estudiante'),
    ...reglasDePersona(l.profe, 'maestra|profesora', 'maestro|profesor', 'docente'),
    ...reglasDeCosa('grupo', 's', l.grupo),
    ...reglasDeCosa('grado', 's', l.grado),
    ...(l.materia ? ([[re('materia(s)?'), (m) => (m[1] ? l.materia!.p : l.materia!.s)]] as Regla[]) : []),
    ...(l.nivel ? reglasDeCosa('nivel', 'es', l.nivel) : []),
  ]
}

const pluralEn = (s: string) => (s.endsWith('y') ? `${s.slice(0, -1)}ies` : /(ch|s|x)$/.test(s) ? `${s}es` : `${s}s`)
function reglasEn(l: Lexico, conGrado: boolean): Regla[] {
  const cosa = (ingles: string, sale: string): Regla[] =>
    ingles === sale ? [] : [[re(`(?:(an?) )?${ingles}(s|’s|s’)?`), (m) => {
      const w = m[2] === 's' ? pluralEn(sale) : m[2] === 's’' ? `${pluralEn(sale)}’` : sale + (m[2] ?? '')
      return m[1] ? `${/^[aeio]/.test(sale) ? 'an' : 'a'} ${w}` : w
    }]]
  return [
    [re('(?:achievement|access|progress) levels?|current level|next level|(?:e-?mail|tax|corporate) groups?|groups? of companies'), () => null],
    ...(l.responsable ? ([[re('homeroom(?: teachers?)?'), () => `head ${l.en.profe}`]] as Regla[]) : []),
    ...cosa('student', l.en.persona),
    ...cosa('teacher', l.en.profe),
    ...cosa('group', l.en.grupo),
    ...(l.en.materia ? cosa('subject', l.en.materia) : []),
    ...(conGrado ? cosa('grade', l.en.grado) : []),
    ...(l.en.nivel ? cosa('level', l.en.nivel) : []),
  ]
}

const OBJETIVO = /alumn|docente|maestr|profesor|estudiante|grupo|grado|materia|titular|nivel/i
const MARCA = /\uE000(\d+)\uE001/g
const escapa = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const compacta = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Los niveles educativos como edades, para escuelas que no usan los grados escolares de fábrica. */
export const EDADES: Record<string, string> = { Maternal: 'Primera infancia', Kínder: 'Iniciación', Primaria: 'Infantil', Secundaria: 'Juvenil', Preparatoria: 'Juvenil mayor', Universidad: 'Adultos' }
const AGES: Record<string, string> = { Nursery: 'Early childhood', Kindergarten: 'Starters', 'Elementary school': 'Children', 'Middle school': 'Youth', 'High school': 'Older youth', University: 'Adults' }
/** «Primaria», «Nivel: Primaria», «Ana · Primaria»: solo si es la parte completa. */
const porPartes = (tabla: Record<string, string>) => (s: string) => s.replace(/(^|· |: |, |\()([^·:,()]+?)(?=$| ·|,|\))/g, (todo, a: string, b: string) => (Object.hasOwn(tabla, b) ? a + tabla[b] : todo))

export interface Vocabulario {
  /** Un texto en español, en las palabras del giro. */
  es: (texto: string) => string
  /** Un texto ya en inglés; `original` es el español del que salió («grade» es calificación o grado). */
  en: (texto: string, original?: string) => string
}

/** `propios`: lo que escribió la escuela o una persona (nombres, avisos, mensajes): se queda igual, también dentro de otra frase. */
export function creaVocabulario(g: Giro, propios: Iterable<string> = [], porEdades = false): Vocabulario | null {
  const l = lexicoDe(g)
  if (!l) return null
  const suyos = [...new Set([...propios].map(compacta).filter((s) => OBJETIVO.test(s)))].sort((a, b) => b.length - a.length)
  const exactos = new Set(suyos)
  const dentro = suyos.length ? new RegExp(`(?<![\\p{L}\\d])(?:${suyos.map(escapa).join('|')})(?![\\p{L}\\d])`, 'gu') : null
  const aplica = (reglas: Regla[], edades: (s: string) => string) => {
    const cache = new Map<string, string>()
    return (texto: string): string => {
      const ya = cache.get(texto)
      if (ya !== undefined) return ya
      let r = texto
      const limpio = compacta(texto)
      if (limpio && !exactos.has(limpio) && !(limpio.length > 24 && suyos.some((s) => s.startsWith(limpio.replace(/(…|\.\.\.)$/, '').trim())))) {
        const guardado: string[] = []
        const guarda = (s: string) => `\uE000${guardado.push(s) - 1}\uE001`
        if (dentro) r = r.replace(dentro, guarda)
        // Direcciones y correos no son palabras.
        r = r.replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+/g, guarda)
        // «Ana Maestro», «Luis Grado»: un apellido. Con «·» o «:» antes ya no es un nombre.
        r = r.replace(/(?<=\p{Lu}\p{Ll}+ )(?:Maestr[oa]|Grado|Alumno|Docente)(?=$|[ ,.·)])/gu, guarda)
        if (porEdades) r = edades(r)
        for (const [patron, pon] of reglas)
          r = r.replace(patron, (...a: unknown[]) => {
            const grupos = a.slice(0, a.findIndex((x) => typeof x === 'number')) as string[]
            const sale = pon(grupos)
            return guarda(sale === null ? grupos[0]! : conMayuscula(grupos[0]!, sale))
          })
        // «maestras e instructores»: la y antes de i.
        r = r.replace(/(\s)y(\s)(?=\uE000(\d+)\uE001)/g, (todo, a: string, b: string, n: string) => (/^i/i.test(guardado[Number(n)]!) ? `${a}e${b}` : todo))
        while (MARCA.test(r)) r = r.replace(MARCA, (_, n: string) => guardado[Number(n)]!)
      }
      if (cache.size > 6000) cache.clear()
      cache.set(texto, r)
      return r
    }
  }
  const es = aplica(reglasEs(l), porPartes(EDADES))
  const [en, enGrado] = [aplica(reglasEn(l, false), porPartes(AGES)), aplica(reglasEn(l, true), porPartes(AGES))]
  return { es, en: (texto, original = '') => (/(?<!\p{L})grados?(?!\p{L})/iu.test(original) ? enGrado : en)(texto) }
}

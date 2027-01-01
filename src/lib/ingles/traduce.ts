// Mensaje 117 — reglas para pasar al inglés un texto de la interfaz. No guarda estado ni toca la pantalla: lo usan el
// traductor (src/lib/traductor) y las pruebas. El diccionario (diccionario.json) va de español a inglés y «{0}», «{1}»…
// son los valores. Lo que no está en el diccionario se devuelve igual: nombres, grupos y textos que escribe la escuela.

export type Traduce = (texto: string, piezas?: readonly string[]) => string

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MES = `(${MESES.join('|')}|ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\\.?`
const HORA = '(?:,?\\s+(?:a las\\s+)?(\\d{1,2}:\\d{2}(?::\\d{2})?)(?:\\s*([ap])\\.?\\s*m\\.?)?(?:\\s*h(?:rs)?\\.?)?)?'
const FECHA = new RegExp(`^(?:(${DIAS.join('|')}|lun|mié|jue|vie|sáb|dom|mar)\\.?,?\\s+)?(\\d{1,2})\\s+(?:de\\s+)?${MES}(?:,?\\s+(?:de\\s+)?(\\d{4}))?${HORA}$`, 'i')
const MES_Y_ANIO = new RegExp(`^(${MESES.join('|')})(?:\\s+de)?\\s+(\\d{4})$`, 'i')
const HORA_SOLA = /^(\d{1,2}:\d{2})\s*([ap])\.\s*m\.$/i

/** Fecha escrita por src/lib/format.ts (o por el navegador en es-MX), en inglés; null si no es una fecha. */
export function fechaEnIngles(s: string): string | null {
  const m = FECHA.exec(s)
  if (m) {
    const [, dia, num, mes = '', anio, hora, ap] = m
    const i = MESES.findIndex((x) => x.startsWith(mes.toLowerCase().slice(0, 3)))
    const largo = mes.length > 4 || mes.toLowerCase() === 'mayo'
    const d = dia ? DAYS[DIAS.findIndex((x) => x.startsWith(dia.toLowerCase().slice(0, 3)))]! : ''
    return `${d ? `${dia!.length > 3 ? d : d.slice(0, 3)}, ` : ''}${largo ? MONTHS[i] : MONTHS[i]!.slice(0, 3)} ${num}${anio ? `, ${anio}` : ''}${hora ? `, ${hora}${ap ? ` ${ap.toUpperCase()}M` : ''}` : ''}`
  }
  if (s === s.toLowerCase()) {
    const mes = MESES.indexOf(s)
    if (mes >= 0) return MONTHS[mes]!
    const dia = DIAS.indexOf(s)
    if (dia >= 0) return DAYS[dia]!
  }
  const my = MES_Y_ANIO.exec(s)
  if (my) return `${MONTHS[MESES.indexOf(my[1]!.toLowerCase())]} ${my[2]}`
  const dh = /^(\p{L}+) (\d{1,2}:\d{2})$/u.exec(s)
  if (dh && DIAS.includes(dh[1]!.toLowerCase())) return `${DAYS[DIAS.indexOf(dh[1]!.toLowerCase())]} ${dh[2]}`
  const h = HORA_SOLA.exec(s)
  return h ? `${h[1]} ${h[2]!.toUpperCase()}M` : null
}

interface Patron {
  re: RegExp
  /** El mismo, con los primeros valores lo más largos posible: «Quitar Exploración del mundo del Lunes». */
  largo: RegExp | null
  /** El tramo fijo más largo: si el texto no lo trae, ni se prueba. */
  clave: string
  /** Letras fijas: con muy pocas («de {0}») el texto podría ser de la escuela. */
  letras: number
  fijos: string[]
  marcas: number[]
  ingles: string
}

const compacta = (s: string) => s.replace(/\s+/g, ' ').trim()
const escapa = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const TIENE_LETRA = /\p{L}/u

function patron(es: string, ingles: string): Patron {
  const partes = es.split(/\{(\d+)\}/)
  const fijos = partes.filter((_, i) => i % 2 === 0)
  const re = (v: string) => new RegExp(`^${partes.map((p, i) => (i % 2 ? v : escapa(p))).join('')}$`, 'su')
  return {
    re: re('(.*?)'),
    largo: partes.length > 3 ? re('(.*)') : null,
    clave: fijos.reduce((a, b) => (b.length > a.length ? b : a), ''),
    letras: fijos.join('').replace(/[^\p{L}]/gu, '').length,
    fijos: fijos.map((f) => f.trim()).filter((f) => TIENE_LETRA.test(f)),
    marcas: partes.filter((_, i) => i % 2).map(Number),
    ingles,
  }
}

/**
 * Con menos letras fijas que esto («Entrega {0}»), un patrón solo vale si el código armó el texto por piezas o si sus
 * valores parecen valores: textos conocidos, cifras o nombres. Si no, sería una frase de la escuela («Entrega de libros»).
 */
const POCAS_LETRAS = 12
/** Con tan pocas letras («{0} de {1}») ni un nombre basta. */
const CASI_NINGUNA = 3
/** «Laura Ortega Salinas», «Mtra. Patricia Ruiz», «María del Carmen Ríos». */
const NOMBRE = /^\p{Lu}[\p{L}.'’-]*(?: (?:(?:de|del|la|las|los|y) )*\p{Lu}[\p{L}.'’-]*){0,6}$/u
const CIFRA = /^(?=.*\d)\S{1,40}$|^[\d\s.,:$%/°-]+$/u
/** «4° de primaria A», «Maternal B»: el grado se traduce y el grupo queda como lo puso la escuela. */
const GRADO_Y_GRUPO = /^([^·]*\d[^·]*|Maternal) ([\p{Lu}\d]{1,3})$/u

/** `colores`: nombres de color; solo se traducen después de dos puntos («Rosa» también es un nombre).
 *  `protege`: textos que escribió la escuela (nombres, avisos, tareas, mensajes); se dejan como están aunque coincidan. */
export function creaTraductor(diccionario: Record<string, string>, protege: (texto: string) => boolean = () => false, colores: Record<string, string> = {}): Traduce {
  const exactos = new Map<string, string>()
  const patrones: Patron[] = []
  for (const [es, en] of Object.entries(diccionario)) {
    if (/\{\d+\}/.test(es)) patrones.push(patron(es, en))
    else exactos.set(es, en)
  }
  patrones.sort((a, b) => b.letras - a.letras || a.marcas.length - b.marcas.length)
  const minimos = patrones.filter((p) => p.letras < CASI_NINGUNA)
  patrones.splice(patrones.length - minimos.length)
  const cache = new Map<string, string | null>()

  const exacto = (s: string): string | null => {
    const e = exactos.get(s)
    if (e !== undefined) return e
    const f = fechaEnIngles(s)
    if (f) return f
    // La misma palabra con otra mayúscula inicial («…en primaria», «Tarea» al empezar).
    const c = s.charAt(0)
    const otra = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()
    if (otra === c) return null
    const g = exactos.get(otra + s.slice(1))
    if (g === undefined) return null
    return (otra === c.toUpperCase() ? g.charAt(0).toLowerCase() : g.charAt(0).toUpperCase()) + g.slice(1)
  }

  /** Traducción de un texto completo, o null si no es de la interfaz. */
  const busca = (s: string, compuesto: boolean, piezas: readonly string[], prof = 0): string | null => {
    if (!TIENE_LETRA.test(s) || protege(s)) return s
    const llave = `${compuesto ? '+' : '-'}${s}`
    const ya = cache.get(llave)
    if (ya !== undefined) return ya
    let r = exacto(s)
    const gg = r === null && prof < 4 ? GRADO_Y_GRUPO.exec(s) : null
    if (gg) {
      const grado = busca(gg[1]!, false, [], prof + 1)
      if (grado && grado !== gg[1]) r = `${grado} ${gg[2]}`
    }
    // «Español: Rosa», «Tarjetas: Vino (Rojo)».
    const co = r === null && prof < 4 ? /^([^:]+): ([^:()]+?)(?: \(([^()]+)\))?$/.exec(s) : null
    if (co && colores[co[2]!]) {
      const a = busca(co[1]!, false, [], prof + 1)
      if (a !== null) r = `${a}: ${colores[co[2]!]}${co[3] ? ` (${colores[co[3]] ?? co[3]})` : ''}`
    }
    const conPatron = (lista: Patron[]) => {
      for (const p of lista) {
        if (!s.includes(p.clave)) continue
        const m = p.re.exec(s)
        if (!m) continue
        const lee = (x: RegExpExecArray) => x.slice(1).map((v) => {
          const t = busca(compacta(v), false, [], prof + 1)
          return t === null ? { t: v, sabido: CIFRA.test(v.trim()) || (p.letras >= CASI_NINGUNA && NOMBRE.test(v.trim())) } : { t: v.replace(compacta(v), () => t), sabido: true }
        })
        let valores = lee(m)
        const m2 = p.largo && !valores.every((v) => v.sabido) ? p.largo.exec(s) : null
        if (m2) {
          const otros = lee(m2)
          if (otros.filter((v) => v.sabido).length > valores.filter((v) => v.sabido).length) valores = otros
        }
        // «Salón · Planta baja»: eso es otra parte de la lista, no el valor de «Salón {0}».
        if (p.letras < POCAS_LETRAS && m.slice(1).some((v) => v.trimStart().startsWith('·'))) continue
        if (p.letras < POCAS_LETRAS && !valores.every((v) => v.sabido)) {
          if (!compuesto || !p.fijos.some((f) => piezas.some((x) => x === f || x.startsWith(`${f} `) || x.endsWith(` ${f}`)))) continue
        }
        const porMarca = new Map(p.marcas.map((n, i) => [n, valores[i]!.t]))
        r = p.ingles.replace(/\{(\d+)\}/g, (_, n: string) => porMarca.get(Number(n)) ?? '')
        return
      }
    }
    if (r === null && prof < 4) conPatron(patrones)
    // «Inglés (Primaria)», «Patricia Aguilar (Inglés)».
    const pa = r === null && prof < 4 ? /^([^()]+) \(([^()]+)\)$/.exec(s) : null
    if (pa) {
      const [a, b] = [busca(pa[1]!, false, [], prof + 1), busca(pa[2]!, false, [], prof + 1)]
      if (b !== null && (a !== null || NOMBRE.test(pa[1]!))) r = `${a ?? pa[1]} (${b})`
    }
    // «Primaria · 3° A · Matrícula 12»: cada parte por separado.
    if (r === null && prof < 4)
      for (const sep of [' · ', ': ', ', ', ' – ', ' y '] as const) {
        if (!s.includes(sep)) continue
        const partes = s.split(sep)
        const t = partes.map((x) => busca(x, compuesto, piezas, prof + 1) ?? (sep === ' y ' && x.includes(' ') && NOMBRE.test(x) ? x : null))
        // Con comas o dos puntos podría ser una frase de la escuela: solo si se conocen todas las partes.
        if (sep === ' · ' ? t.some((x) => x !== null) : t.every((x) => x !== null)) {
          r = t.map((x, i) => x ?? partes[i]).join(sep === ' y ' ? ' and ' : sep)
          break
        }
      }
    // Al final los de casi ninguna letra («{0} de {1}»): partirían mal «2° de kínder A · Lenguaje».
    if (r === null && prof < 4) conPatron(minimos)
    // «madre de Laura Ortega» en medio de otra frase: se busca como «Madre de {0}».
    if (r === null && prof < 4 && /^\p{Ll}/u.test(s)) {
      const g = busca(s.charAt(0).toUpperCase() + s.slice(1), compuesto, piezas, prof + 1)
      if (g !== null && !g.startsWith(s.charAt(0).toUpperCase() + s.slice(1, 4))) r = s.includes(g.split(/[\s’]/)[0]!) ? g : g.charAt(0).toLowerCase() + g.slice(1)
    }
    if (cache.size > 6000) cache.clear()
    cache.set(llave, r)
    return r
  }

  return (texto, piezas = []) => {
    const limpio = compacta(texto)
    if (!limpio || !TIENE_LETRA.test(limpio)) return texto
    const r = busca(limpio, piezas.length > 1, piezas.map(compacta))
    if (r === null || r === limpio) return texto
    const antes = /^\s*/.exec(texto)![0]
    const despues = /\s*$/.exec(texto)![0]
    return antes + r + despues
  }
}

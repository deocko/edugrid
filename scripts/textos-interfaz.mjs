// Mensaje 117 — saca del código todos los textos de interfaz en español, tal como los ve el traductor en
// ejecución (src/lib/traductor.ts): lo que va entre dos etiquetas es un solo texto y cada valor es {0}, {1}…
// Lo usan scripts/prueba-mensaje-117.ts (falla si a alguno le falta inglés) y, a mano,
//   node scripts/textos-interfaz.mjs            → lista los textos sin traducción
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
/** Archivos que no se traducen aquí: traen sus propios textos en los dos idiomas, son textos legales o hacen documentos. */
export const FUERA = [
  /^src\/lib\/idioma\w*\.ts$/, /^src\/lib\/ingles\//, /^src\/lib\/traductor/, /^src\/lib\/vocabulario\.ts$/, /^src\/data\/legal\//, /^src\/pages\/legal\//, /^src\/lib\/legal\.ts$/, /^src\/pages\/(Terminos|AvisoPrivacidad|Privacy)\.tsx$/,
  /^src\/lib\/tareasMuestra/, /^src\/prerender\//, /^src\/cfdi\/(pdf|numberToWords|xml)\.ts$/, /^src\/lib\/(licenciaPdf|reciboPdf|pdfBrand)\.ts$/, /^src\/lib\/paginasPublicas\.ts$/, /\.d\.ts$/,
]
const ATRIBUTOS_FUERA = /^(className|class|key|id|htmlFor|to|href|src|type|d|viewBox|role|rel|target|style|autoComplete|inputMode|accept|variant|size|tone|icon|name|rubro|tipo|medida|pattern|method|enterKeyHint|as|data-.*|aria-(labelledby|describedby|controls|current|live|haspopup|hidden))$/
const LLAMADAS_FUERA = /(^|\.)(getItem|setItem|removeItem|getElementById|querySelector|querySelectorAll|closest|matches|addEventListener|removeEventListener|matchMedia|startsWith|endsWith|includes|split|join|replace|replaceAll|localeCompare|toLocaleDateString|toLocaleString|toLocaleTimeString|DateTimeFormat|NumberFormat|createElement|getContext|setAttribute|getAttribute|import|warn|error|log|info|test|exec|padStart|append|get|has|set|consulta|Set|uid|indexOf|classList\.\w+|perezosa)$/

/** Los nombres de color tienen su propio diccionario: «Rosa» también es un nombre. */
const COLORES = new Set(Object.keys(JSON.parse(readFileSync(join(RAIZ, 'src/lib/ingles/colores.json'), 'utf8'))))

const archivos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []))
export const compacta = (s) => s.replace(/\s+/g, ' ').trim()
const LETRA = /\p{L}/u

/** Estilos, medidas, trazos de íconos, XML y cabeceras: llevan letras, pero no son para leerse. */
const NO_TEXTO = /^(a\[href|inset\(|cubic-bezier|0 0 0 |<|:root|:is\(|linear-gradient|var\(|calc\(|inset 0|bg-\[|\[&|\((min|max)-width|M\{?\d*\}?[ {\d]|Bearer|showErrorMessage=)|\{ --r|\.webp /

/** ¿Un literal suelto (fuera de JSX) es un texto para personas? */
function esTexto(s) {
  const t = s.trim()
  if (NO_TEXTO.test(t)) return false
  if (t.length < 2 || !/\p{L}{2}/u.test(t)) return false
  if (/^(https?:|\/|#|\.|@|--|data:|image\/|application\/|[\w.-]+@)/.test(t) || /[;{}<>]=|=>|\bselect\b.*\bfrom\b|insert into|::|\$\d/i.test(t)) return false
  if (/[áéíóúñü¿¡Á-Ú]/.test(t)) return true
  if (/^\p{Lu}\p{Ll}+(\(\p{Ll}+\))?[,.:!]?$/u.test(t)) return true
  if (/^(Ej|E\.g)\./.test(t)) return true
  if (!/\s/.test(t)) return false
  // clases de Tailwind, selectores y listas de códigos
  if (/(^|\s)(-?[a-z]+(-[\w.[\]/%()]+)+|[a-z-]+:[\w-]+|flex|grid|block|hidden|inline)(\s|$)/.test(t) && !/[.,:;¿?¡!]\s|[A-Z]/.test(t)) return false
  return /\p{Ll}{2}/u.test(t)
}

/** Variantes de una expresión: textos posibles; {} es un valor. */
function variantes(n, prof = 0) {
  if (!n || prof > 6) return ['{}']
  if (ts.isStringLiteralLike(n)) return [n.text]
  if (ts.isNumericLiteral(n)) return ['{}']
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) return variantes(n.expression, prof + 1)
  if (ts.isTemplateExpression(n)) return n.templateSpans.reduce((acc, s) => cruza(cruza(acc, variantes(s.expression, prof + 1)), [s.literal.text]), [n.head.text])
  if (ts.isConditionalExpression(n)) return une([...variantes(n.whenTrue, prof + 1), ...variantes(n.whenFalse, prof + 1)])
  if (ts.isBinaryExpression(n)) {
    const op = n.operatorToken.kind
    if (op === ts.SyntaxKind.PlusToken) return cruza(variantes(n.left, prof + 1), variantes(n.right, prof + 1))
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return une(['', ...variantes(n.right, prof + 1)])
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) return une([...variantes(n.left, prof + 1), ...variantes(n.right, prof + 1)])
  }
  if (ts.isCallExpression(n) && n.expression.getText() === 'plural' && n.arguments.length === 3) return une([...cruza(['{} '], variantes(n.arguments[1], prof + 1)), ...cruza(['{} '], variantes(n.arguments[2], prof + 1))])
  if (n.kind === ts.SyntaxKind.NullKeyword || n.kind === ts.SyntaxKind.FalseKeyword || (ts.isIdentifier(n) && n.text === 'undefined')) return ['']
  return ['{}']
}
const une = (a) => [...new Set(a)].slice(0, 24)
const cruza = (a, b) => une(a.flatMap((x) => b.map((y) => x + y)))
const numera = (s) => {
  let i = 0
  return compacta(s).replace(/\{\}/g, () => `{${i++}}`)
}
/** Texto de JSX con las reglas de React: los saltos de línea con sangría no cuentan. */
const textoJsx = (n) => {
  const ls = n.text.split(/\r?\n/)
  return ls.map((l, i) => (i > 0 ? l.replace(/^[ \t]+/, '') : l)).map((l, i) => (i < ls.length - 1 ? l.replace(/[ \t]+$/, '') : l)).filter(Boolean).join(' ')
}
const ENTIDADES = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>' }

export function textosDeArchivo(ruta, codigo = readFileSync(ruta, 'utf8')) {
  const sf = ts.createSourceFile(ruta, codigo, ts.ScriptTarget.Latest, true, ruta.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const salen = new Set()
  const agrega = (s, seguro) => {
    const k = numera(s.replace(/&\w+;/g, (e) => ENTIDADES[e] ?? e))
    const fijo = k.replace(/\{\d+\}/g, '')
    if (COLORES.has(k)) return
    if (LETRA.test(fijo) && /\p{L}{2}|\b[aoyeu]\b/u.test(fijo) && (seguro || esTexto(fijo))) salen.add(k)
  }
  const hijos = (n) => {
    let tramo = ['']
    let piezas = 0
    const cierra = () => {
      if (piezas) for (const v of tramo) agrega(v, true)
      tramo = ['']
      piezas = 0
    }
    for (const h of n.children) {
      if (ts.isJsxText(h)) {
        const t = textoJsx(h)
        if (t) (tramo = cruza(tramo, [t])), piezas++
      } else if (ts.isJsxExpression(h)) {
        if (!h.expression) continue
        if (contieneJsx(h.expression)) cierra()
        else (tramo = cruza(tramo, variantes(h.expression))), piezas++
      } else cierra()
    }
    cierra()
  }
  const contieneJsx = (n) => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n) || Boolean(ts.forEachChild(n, (c) => contieneJsx(c) || undefined))
  const visita = (n) => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) hijos(n)
    if (ts.isJsxAttribute(n)) {
      const a = n.name.getText()
      if (ATRIBUTOS_FUERA.test(a) && !(a === 'name' && false)) {
        // Dentro puede haber componentes, pero no textos.
        if (n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression && contieneJsx(n.initializer.expression)) visita(n.initializer.expression)
        return
      }
    }
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      if (LLAMADAS_FUERA.test(n.expression.getText())) {
        visita(n.expression)
        for (const a of n.arguments ?? []) if (!ts.isStringLiteralLike(a) && !ts.isTemplateExpression(a)) visita(a)
        return
      }
    }
    if (ts.isBinaryExpression(n) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(n.operatorToken.kind)) {
      for (const l of [n.left, n.right]) if (!ts.isStringLiteralLike(l)) visita(l)
      return
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const v = variantes(n)
      if (v.some((x) => LETRA.test(x.replace(/\{\}/g, '')))) return v.forEach((x) => agrega(x, false))
    }
    if (ts.isPropertyAssignment(n) || ts.isElementAccessExpression(n)) {
      if (ts.isPropertyAssignment(n)) return visita(n.initializer)
    }
    if (ts.isStringLiteralLike(n)) return agrega(n.text, false)
    if (ts.isTemplateExpression(n)) {
      variantes(n).forEach((x) => agrega(x, false))
      n.templateSpans.forEach((s) => visita(s.expression))
      return
    }
    ts.forEachChild(n, visita)
  }
  visita(sf)
  return [...salen]
}

/** Errores del servidor que llegan a la pantalla: new ErrorCuenta(…), Invalida(…), NoEncontrado(…) y respuestas { error }. */
export function errores(ruta) {
  const sf = ts.createSourceFile(ruta, readFileSync(ruta, 'utf8'), ts.ScriptTarget.Latest, true)
  const salen = new Set()
  const v = (n) => {
    const toma = (x) => variantes(x).forEach((t) => esTexto(t.replace(/\{\}/g, '')) && salen.add(numera(t)))
    if (ts.isNewExpression(n) && /^(ErrorCuenta|Invalida|NoEncontrado|FaltaConfiguracion|Error\w+)$/.test(n.expression.getText())) (n.arguments ?? []).forEach((a) => (ts.isStringLiteralLike(a) || ts.isTemplateExpression(a) || ts.isConditionalExpression(a) || ts.isBinaryExpression(a)) && toma(a))
    if (ts.isPropertyAssignment(n) && /^(error|aviso|mensaje|motivo)$/.test(n.name.getText())) toma(n.initializer)
    ts.forEachChild(n, v)
  }
  v(sf)
  return [...salen]
}

export function textosDeInterfaz() {
  const m = new Map()
  const mete = (r, l) => l.forEach((t) => m.set(t, [...(m.get(t) ?? []), r]))
  for (const f of archivos(join(RAIZ, 'src'))) {
    const r = relative(RAIZ, f)
    if (!FUERA.some((x) => x.test(r))) mete(r, textosDeArchivo(f))
  }
  for (const f of archivos(join(RAIZ, 'api'))) mete(relative(RAIZ, f), errores(f))
  return m
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { default: en } = await import(pathToFileURL(join(RAIZ, 'src/lib/ingles/diccionario.json')).href, { with: { type: 'json' } }).catch(() => ({ default: {} }))
  const faltan = [...textosDeInterfaz()].filter(([k]) => !(k in en))
  for (const [k, r] of faltan) console.log(`${JSON.stringify(k)}  · ${r[0]}`)
  console.error(`${faltan.length} textos sin traducción`)
}

// Mensaje 109: las funciones de /api arrancan en Node tal como las publica Vercel.
//
// Vercel compila cada .ts por separado y NO junta los archivos: Node resuelve cada import tal como está escrito, y en ESM un
// import relativo necesita su extensión («./color.js»). tsc (moduleResolution bundler), Vite y las demás pruebas (esbuild con
// --bundle) aceptan «./color», así que un import sin extensión pasa todo en verde y tira la API completa en producción con
// FUNCTION_INVOCATION_FAILED. Eso pasó el 30 dic 2026 con el PR #108. Aquí se compila igual que Vercel y se carga cada función.
//
// Uso: npm run prueba:arranque
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const RAIZ = process.cwd()
const SALIDA = join(RAIZ, 'node_modules/.tmp/arranque-api')
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

/** Las funciones que publica Vercel: todo .ts de api/ salvo lo que empieza con «_». */
function funciones(carpeta) {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('_') || e.name.startsWith('.')) return []
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return funciones(ruta)
    return e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') ? [ruta] : []
  })
}

const errores = []
const vistos = new Set()

/** Compila un archivo suelto y sigue sus imports relativos reales (los de solo tipos ya desaparecieron), también los dinámicos. */
function compilar(ts_) {
  if (vistos.has(ts_)) return
  vistos.add(ts_)
  const nombre = relative(RAIZ, ts_)
  const { outputText } = ts.transpileModule(readFileSync(ts_, 'utf8'), {
    fileName: ts_,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true, jsx: ts.JsxEmit.ReactJSX },
  })
  const destino = join(SALIDA, nombre.replace(/\.tsx?$/, '.js'))
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, outputText)
  for (const { fileName: pedido } of ts.preProcessFile(outputText, true, true).importedFiles) {
    if (!pedido.startsWith('.')) continue
    const base = resolve(dirname(ts_), pedido)
    if (/\.js$/.test(pedido)) {
      const fuente = [base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx')].find(existsSync)
      if (fuente) compilar(fuente)
      else errores.push(`${nombre}: importa «${pedido}» y ese archivo no existe.`)
    } else {
      errores.push(`${nombre}: importa «${pedido}» sin «.js». En Vercel la función no arranca; escribe «${pedido}.js».`)
    }
  }
}

rmSync(SALIDA, { recursive: true, force: true })
mkdirSync(SALIDA, { recursive: true })
writeFileSync(join(SALIDA, 'package.json'), '{"type":"module"}')
const lista = funciones(join(RAIZ, 'api'))
if (lista.length === 0) errores.push('No se encontró ninguna función en api/.')
for (const f of lista) compilar(f)

// Además del repaso de imports, cada función se carga de verdad en su propio proceso, sin variables de entorno del proyecto.
for (const f of lista) {
  const nombre = relative(RAIZ, f)
  const url = pathToFileURL(join(SALIDA, nombre.replace(/\.ts$/, '.js'))).href
  const codigo = `const m = await import(${JSON.stringify(url)}); const n = ${JSON.stringify(METODOS)}.filter((k) => typeof m[k] === 'function'); if (!n.length && typeof m.default !== 'function') throw new Error('No exporta ningún método HTTP'); console.log(n.join(' ')); process.exit(0)`
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', codigo], {
    cwd: RAIZ,
    encoding: 'utf8',
    timeout: 60_000,
    env: { PATH: process.env.PATH, VERCEL: '1', VERCEL_ENV: 'production', NODE_ENV: 'production' },
  })
  if (r.status === 0) console.log(`✓ ${nombre} arranca (${r.stdout.trim()})`)
  else {
    const motivo = r.stderr.split('\n').find((l) => /Error/.test(l)) ?? r.error?.message ?? r.stderr.slice(0, 300)
    errores.push(`${nombre} no arranca: ${motivo.trim()}`)
  }
}

if (errores.length) {
  for (const e of errores) console.error(`✗ ${e}`)
  console.error(`\n${errores.length} errores: así, la API respondería 500 en producción.`)
  process.exit(1)
}
console.log(`\n${lista.length} funciones arrancan como en Vercel (${vistos.size} archivos revisados).`)

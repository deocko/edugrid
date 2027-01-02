import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { categoria, categoriasDe, detalleGiro, NOMBRE_MODALIDAD, NOMBRE_PALABRAS, NOMBRE_SERVICIO, TEXTOS_CATALOGO, validarGiro } from '../lib/catalogoGiros'
import { giroPermite, leerGiro, MAX_PROPIAS, MAX_TEXTO_GIRO, mismoGiro, MODALIDADES, PALABRAS_A_ELEGIR, palabrasDelGiro, partesDe, SERVICIOS, type Giro, type Palabras, type TipoGiro } from '../lib/giro'
import { enPalabrasDe, fijarCatalogo, prepararGiro } from '../lib/traductor'
import { ElegirGiro, Ficha, TarjetaOpcion } from './ElegirGiro'
import { Button, Field, Input, Notice, Select, Switch } from './ui'

const PASOS = ['Giro principal', 'Giros complementarios', 'Especialidades y servicios', 'Niveles y modalidades', 'Revisar y guardar'] as const
const AYUDA = [
  'Elige uno: define las palabras y los módulos que ve tu comunidad.',
  'Opcional. Lo que también ofreces, además de tu giro principal. Puedes elegir varios.',
  'Opcional. Disciplinas, cursos, programas y servicios que ofreces.',
  'A quién atiendes y cómo das las clases. Es aparte del giro.',
  'Así queda tu institución. Nada cambia hasta que guardes.',
] as const
/** Estos textos hablan del catálogo: se leen igual con cualquier giro puesto. */
fijarCatalogo([...TEXTOS_CATALOGO, ...PASOS, ...AYUDA, 'Niveles educativos', 'Niveles o edades', 'Modalidades'])

const PALABRAS: [que: string, texto: string][] = [['Quienes aprenden', 'Alumnado'], ['Quienes enseñan', 'Docentes'], ['Grupos', 'Grupos'], ['Grados', 'Grados'], ['Materias', 'Materias']]
const alterna = <T,>(lista: T[] | undefined, x: T): T[] => (lista?.includes(x) ? lista.filter((y) => y !== x) : [...(lista ?? []), x])

interface Props {
  inicial: Giro
  /** Devuelve una promesa si tarda; el botón espera. */
  onGuardar: (g: Giro) => Promise<void> | void
  guardar: string
  /** Lo que va en «Niveles»: en el registro se eligen; en Configuración se muestran los que ya tiene. */
  niveles: ReactNode
  /** En el registro se puede guardar sin cambiar nada y no hay un «antes». */
  nueva?: boolean
}

/** Mensaje 126: el giro de la institución, en cinco pasos. Lo usan el registro y Configuración → Giro. */
export function GiroGuiado({ inicial, onGuardar, guardar, niveles, nueva = false }: Props) {
  const [paso, setPaso] = useState(0)
  const [g, setG] = useState<Giro>(inicial)
  const [propia, setPropia] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [listo, setListo] = useState(false)
  const grupo = useId()
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let vivo = true
    // Las palabras de cada giro se descargan aparte; hacen falta para enseñarlas antes de guardar.
    void Promise.resolve(prepararGiro({ meta: { giro: { tipo: 'deporte' } } })).then(() => vivo && setListo(true))
    return () => {
      vivo = false
    }
  }, [])
  const cambia = (x: Partial<Giro>) => setG({ ...g, ...x })
  const principal = categoria(g.tipo)
  const refs = g.complementarios ?? []
  const elegir = (tipo: TipoGiro, subtipo?: string) => {
    const resto = { ...g, tipo, subtipo, v: 2 as const }
    setG(tipo === g.tipo ? resto : { ...resto, nombre: undefined, palabras: undefined })
  }
  const alternaCategoria = (tipo: TipoGiro, subtipo?: string) => {
    if (subtipo) return alternaSub(tipo, subtipo)
    const hay = refs.some((r) => partesDe(r)![0] === tipo)
    cambia({ complementarios: hay ? refs.filter((r) => partesDe(r)![0] !== tipo) : [...refs, tipo] })
  }
  const alternaSub = (tipo: TipoGiro, sub: string) => {
    const nuevas = alterna(refs, `${tipo}.${sub}`).filter((r) => r !== tipo)
    // Al quitar el último subgiro queda la categoría, que sigue elegida.
    const queda = tipo === g.tipo || nuevas.some((r) => partesDe(r)![0] === tipo)
    cambia({ complementarios: queda ? nuevas : [...nuevas, tipo] })
  }
  const agregaPropia = () => {
    const t = propia.replace(/\s+/g, ' ').trim()
    if (t && !(g.propias ?? []).includes(t)) cambia({ propias: [...(g.propias ?? []), t] })
    setPropia('')
  }
  const limpio = useMemo(() => validarGiro(g), [g])
  const falta = limpio ? '' : 'Escribe cómo se llama tu giro (al menos 3 letras).'
  const igual = !!limpio && mismoGiro(limpio, inicial)
  // Las especialidades ya elegidas se siguen viendo aunque su giro ya no esté: nada se quita solo.
  const conEspecialidades = [...new Set([...categoriasDe(leerGiro(g) ?? inicial), ...(g.especialidades ?? []).map((e) => partesDe(e)![0])])]
  const seguir = async () => {
    if (!limpio) return setPaso(0)
    setOcupado(true)
    try {
      await onGuardar(limpio)
    } finally {
      setOcupado(false)
    }
  }
  const ir = (n: number) => {
    setPaso(falta && n > 0 ? 0 : n)
    // Cada paso empieza desde arriba, debajo del encabezado fijo.
    const y = caja.current!.getBoundingClientRect().top - 88
    if (y < 0) scrollBy({ top: y })
  }

  return (
    <div ref={caja} className="grid gap-5" data-giro-guiado={paso + 1} data-giro={g.tipo}>
      <ol className="flex gap-1 sm:gap-2" aria-label="Pasos">
        {PASOS.map((nombre, i) => (
          <li key={nombre} className="min-w-0 flex-1">
            <button type="button" onClick={() => ir(i)} aria-current={i === paso ? 'step' : undefined} aria-label={nombre} data-paso={i + 1} className="flex min-h-11 w-full flex-col items-center gap-1 rounded-xl px-1 py-1 text-center">
              <span aria-hidden="true" className={`inline-flex size-8 items-center justify-center rounded-full border-2 text-sm font-bold ${i === paso ? 'border-transparent bg-primary text-on-primary' : i < paso ? 'border-trazo bg-info-bg text-heading' : 'border-line text-muted'}`}>{i + 1}</span>
              <span aria-hidden="true" className={`hidden text-xs leading-tight sm:block ${i === paso ? 'font-bold text-heading' : 'text-muted'}`}>{nombre}</span>
            </button>
          </li>
        ))}
      </ol>
      <div>
        <p className="text-sm text-muted">{`Paso ${paso + 1} de ${PASOS.length}`}</p>
        <h3 className="text-lg font-bold text-heading" aria-live="polite">{PASOS[paso]}</h3>
        <p className="mt-1 text-sm text-muted">{AYUDA[paso]}</p>
      </div>

      {paso === 0 && (
        <>
          <ElegirGiro leyenda={PASOS[0]} elegidos={[g.subtipo ? `${g.tipo}.${g.subtipo}` : g.tipo]} onElegir={(h) => elegir(h.tipo, h.subtipo)} />
          <div className="grid gap-4 rounded-2xl border border-line bg-surface-2 p-4" data-principal>
            <p className="text-sm text-muted">Tu giro principal</p>
            <p className="-mt-3 font-bold text-heading">{principal.nombre}</p>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold text-heading">¿En qué se enfoca? (opcional)</legend>
              <div className="flex flex-wrap gap-2">
                <Ficha tipo="radio" grupo={grupo} elegida={!g.subtipo} onChange={() => elegir(g.tipo)} dato="ninguno">Varios</Ficha>
                {principal.subgiros.map(([id, nombre]) => <Ficha key={id} tipo="radio" grupo={grupo} elegida={g.subtipo === id} onChange={() => elegir(g.tipo, id)} dato={id}>{nombre}</Ficha>)}
              </div>
            </fieldset>
            {g.tipo === 'otros' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={g.subtipo === 'personalizado' ? 'Nombre de tu giro' : 'Nombre de tu giro (opcional)'}>{(id) => <Input id={id} value={g.nombre ?? ''} maxLength={MAX_TEXTO_GIRO} onChange={(e) => cambia({ nombre: e.target.value })} data-nombre-giro />}</Field>
                <Field label="Palabras que usa la app">
                  {(id) => (
                    <Select id={id} value={g.palabras ?? 'escolar'} onChange={(e) => cambia({ palabras: e.target.value as Palabras })} data-palabras>
                      {PALABRAS_A_ELEGIR.map((p) => <option key={p} value={p}>{NOMBRE_PALABRAS[p]}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
            )}
          </div>
        </>
      )}

      {paso === 1 && (
        <>
          <ElegirGiro varios leyenda={PASOS[1]} elegidos={refs} sin={g.tipo} onElegir={(h) => alternaCategoria(h.tipo, h.subtipo)} />
          <div className="grid gap-4 rounded-2xl border border-line bg-surface-2 p-4" data-complementarios={refs.length}>
            {[g.tipo, ...categoriasDe({ ...g, complementarios: refs }).filter((t) => t !== g.tipo)].map((t) => (
              <fieldset key={t} className="min-w-0">
                <legend className="mb-2 text-sm font-semibold text-heading">{categoria(t).nombre}</legend>
                <div className="flex flex-wrap gap-2">
                  {categoria(t).subgiros.filter(([id]) => id !== 'personalizado' && !(t === g.tipo && id === g.subtipo)).map(([id, nombre]) => <Ficha key={id} elegida={refs.includes(`${t}.${id}`)} onChange={() => alternaSub(t, id)} dato={`${t}.${id}`}>{nombre}</Ficha>)}
                </div>
              </fieldset>
            ))}
          </div>
        </>
      )}

      {paso === 2 && (
        <div className="grid gap-5">
          {conEspecialidades.map((t) => (
            <fieldset key={t} className="min-w-0" data-especialidades={t}>
              <legend className="mb-2 text-sm font-semibold text-heading">{categoria(t).nombre}</legend>
              <div className="flex flex-wrap gap-2">
                {categoria(t).especialidades.map(([id, nombre]) => <Ficha key={id} elegida={!!g.especialidades?.includes(`${t}.${id}`)} onChange={() => cambia({ especialidades: alterna(g.especialidades, `${t}.${id}`) })} dato={`${t}.${id}`}>{nombre}</Ficha>)}
              </div>
            </fieldset>
          ))}
          <div className="grid gap-2">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Agregar otra especialidad">{(id) => <Input id={id} value={propia} maxLength={MAX_TEXTO_GIRO} onChange={(e) => setPropia(e.target.value)} onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  agregaPropia()
                }} data-propia />}</Field>
              </div>
              <Button variant="secundario" icon="mas" disabled={!propia.trim() || (g.propias?.length ?? 0) >= MAX_PROPIAS} onClick={agregaPropia}>Agregar</Button>
            </div>
            {!!g.propias?.length && (
              <div className="flex flex-wrap gap-2">
                {g.propias.map((p) => <Ficha key={p} elegida onChange={() => cambia({ propias: alterna(g.propias, p) })} dato={`propia:${p}`}><span translate="no">{p}</span></Ficha>)}
              </div>
            )}
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-heading">Servicios</legend>
            <div className="flex flex-wrap gap-2">
              {SERVICIOS.map((s) => <Ficha key={s} elegida={!!g.servicios?.includes(s)} onChange={() => cambia({ servicios: alterna(g.servicios, s) })} dato={s}>{NOMBRE_SERVICIO[s]}</Ficha>)}
            </div>
          </fieldset>
        </div>
      )}

      {paso === 3 && (
        <div className="grid gap-5">
          {niveles}
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-heading">Modalidades</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {MODALIDADES.map((m) => <TarjetaOpcion key={m} tipo="checkbox" elegida={!!g.modalidades?.includes(m)} onChange={() => cambia({ modalidades: alterna(g.modalidades, m) })} nombre={NOMBRE_MODALIDAD[m][0]} descripcion={NOMBRE_MODALIDAD[m][1]} dato={m} />)}
            </div>
            <p className="mt-2 text-sm text-muted">Puedes elegir varias.</p>
          </fieldset>
        </div>
      )}

      {paso === 4 && limpio && <Resumen g={limpio} inicial={nueva ? null : inicial} listo={listo} onPalabrasNuevas={() => setG({ ...g, v: g.v === 2 ? undefined : 2 })} inicialSinV={inicial.v !== 2} />}

      {falta && <div role="alert"><Notice tone="peligro">{falta}</Notice></div>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="secundario" disabled={paso === 0} onClick={() => ir(paso - 1)}>Anterior</Button>
        {paso < PASOS.length - 1 ? (
          <Button onClick={() => ir(paso + 1)} data-siguiente>Siguiente</Button>
        ) : (
          <Button icon="check" disabled={ocupado || !limpio || (!nueva && igual)} onClick={() => void seguir()} data-guardar-giro>{ocupado ? 'Guardando…' : guardar}</Button>
        )}
      </div>
      {paso === PASOS.length - 1 && !nueva && igual && <p className="text-sm text-muted">No has cambiado nada.</p>}
    </div>
  )
}

/** Los tres niveles, las modalidades y cómo se verán las palabras de la app, antes y después. */
function Resumen({ g, inicial, listo, onPalabrasNuevas, inicialSinV }: { g: Giro; inicial: Giro | null; listo: boolean; onPalabrasNuevas: () => void; inicialSinV: boolean }) {
  const d = detalleGiro(g)
  // Deporte, Idiomas y Talleres del Mensaje 125 conservan sus palabras hasta que la institución pida las nuevas.
  const puedeRenovar = inicialSinV && inicial?.tipo === g.tipo && palabrasDelGiro({ ...g, v: undefined }) !== palabrasDelGiro({ ...g, v: 2 })
  const filas: [string, string[]][] = [['Giro principal', d.principal], ['Giros complementarios', d.complementarios], ['Especialidades', d.especialidades], ['Servicios', d.servicios], ['Modalidades', d.modalidades]]
  const progreso = giroPermite(g.tipo, '/admin/progreso')
  return (
    <div className="grid gap-5">
      <dl className="grid gap-3 text-sm" data-resumen>
        {filas.map(([que, valores]) => (
          <div key={que}>
            <dt className="text-muted">{que}</dt>
            <dd className="font-semibold text-heading">
              {valores.length ? valores.map((v, i) => <span key={v}>{i > 0 && ' · '}{g.nombre === v || g.propias?.includes(v) ? <span translate="no">{v}</span> : <span>{v}</span>}</span>) : <span className="font-normal text-muted">Sin elegir</span>}
            </dd>
          </div>
        ))}
      </dl>
      {listo && (
        <div className="rounded-2xl border border-line p-4" data-palabras-giro>
          <h4 className="font-bold text-heading">Así hablará la app</h4>
          <dl className="mt-2 grid gap-2 text-sm">
            {PALABRAS.map(([que, texto]) => {
              const [antes, despues] = [inicial && enPalabrasDe(inicial, texto), enPalabrasDe(g, texto)]
              return (
                <div key={que} className="flex flex-wrap justify-between gap-x-4" data-palabra={texto}>
                  <dt className="text-muted" translate="no">{enPalabrasDe({ tipo: 'escolar' }, que)}</dt>
                  <dd className="font-semibold text-heading" translate="no">{antes && antes !== despues ? `${antes} → ${despues}` : despues}</dd>
                </div>
              )
            })}
          </dl>
          <p className="mt-3 text-sm text-muted">{progreso ? 'Incluye el módulo Progreso, para registrar avances por nivel.' : 'No lleva el módulo Progreso.'}</p>
          {puedeRenovar && <div className="mt-3"><Switch checked={g.v === 2} onChange={onPalabrasNuevas} label="Usar las palabras nuevas de este giro" /></div>}
        </div>
      )}
      {inicial && <Notice>Cambian las palabras y los módulos que ven todos los perfiles. Tus datos, los nombres que ya pusiste, los pagos y las entradas se quedan como están.</Notice>}
    </div>
  )
}

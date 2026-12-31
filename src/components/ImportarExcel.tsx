import { BotonCopiar } from './BotonCopiar'
import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { NOMBRE_PERFIL, type ResultadoInvitacion } from '../data/cuentaTipos'
import { cuentaApi } from '../data/cuenta'
import { enviarInvitaciones } from '../lib/invitar'
import { saveFile } from '../lib/env'
import { plural } from '../lib/format'
import { leerExcel, motivoSinCuenta, NOMBRE_TIPO, planear, plantilla, revisar, type FilaRevisada, type TipoImportacion } from '../lib/importar'
import { useApp } from '../state/context'
import { Recortado } from './Recortado'
import { Badge, Button, FilePickButton, Modal, Notice } from './ui'

const ESTADO: Record<ResultadoInvitacion['estado'], { texto: string; tono: 'exito' | 'aviso' | 'peligro' | 'info' }> = {
  enviada: { texto: 'Invitación enviada', tono: 'exito' },
  'no-enviada': { texto: 'Invitación creada', tono: 'aviso' },
  reutilizada: { texto: 'Misma invitación', tono: 'info' },
  'ya-tiene-perfil': { texto: 'Ya tiene cuenta', tono: 'info' },
  error: { texto: 'No se invitó', tono: 'peligro' },
  'sin-cupo': { texto: 'Falta enviarla', tono: 'aviso' },
}

// Correos (y cualquier palabra muy larga, como un correo mal escrito) que no deben partirse entre líneas.
const CORREO_EN_TEXTO = /[^\s«»()<>,;:"']+@[^\s«»()<>,;:"']+\.[^\s«»()<>,;:"']*[^\s«»()<>,;:"'.]|[^\s«»()<>,;:"']{28,}/g

/**
 * Texto que puede llevar correos (errores y avisos de la importación): cada correo va en una sola
 * línea, con «…» si no cabe y completo al pasar el cursor. Nunca se parte a mitad de palabra.
 */
export function TextoConCorreos({ texto }: { texto: string }) {
  const partes: (string | { correo: string })[] = []
  let ultimo = 0
  for (const m of texto.matchAll(CORREO_EN_TEXTO)) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index))
    partes.push({ correo: m[0] })
    ultimo = m.index + m[0].length
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo))
  return (
    <>
      {partes.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <Recortado key={i} texto={p.correo} className="inline-block max-w-full align-bottom" data-correo-truncado />
        ),
      )}
    </>
  )
}

/** Lista de invitaciones con su estado y, en modo demo, la liga para probar. */
export function ListaInvitaciones({ resultados }: { resultados: ResultadoInvitacion[] }) {
  if (resultados.length === 0) return null
  const conLiga = resultados.some((r) => r.liga)
  return (
    <div className="grid min-w-0 gap-2" data-invitaciones>
      <p className="text-sm font-bold text-heading">Invitaciones por correo</p>
      {conLiga && <Notice tone="aviso">Fuera de producción la liga se muestra aquí: ábrela o cópiala para crear la contraseña de esa persona. En producción solo llega por correo.</Notice>}
      <ul className="grid min-w-0 gap-2">
        {resultados.map((r) => (
          // Correos y ligas largas: una sola línea con «…» y completos al pasar el cursor (title); nunca desbordan la tarjeta.
          <li key={`${r.tipo}-${r.referencia}-${r.correo}`} className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface p-3 text-sm" data-invitacion>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <Recortado as="strong" texto={r.nombre || r.correo} className="min-w-0 max-w-full text-heading" />
              <Badge tone={ESTADO[r.estado].tono}>{ESTADO[r.estado].texto}</Badge>
            </span>
            <span className="mt-0.5 flex min-w-0 gap-1 text-muted">
              <span className="shrink-0">{NOMBRE_PERFIL[r.tipo]} ·</span>
              <Recortado texto={r.correo} className="min-w-0" data-correo-truncado />
            </span>
            {r.motivo && r.estado !== 'no-enviada' && <span className="mt-1 block min-w-0 text-xs text-muted"><TextoConCorreos texto={r.motivo} /></span>}
            {r.liga && (
              <span className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
                <Recortado as="a" href={`#${r.liga.split('#')[1] ?? ''}`} texto={r.liga} className="block min-w-0 flex-1 text-xs font-semibold text-link underline" data-liga-invitacion={r.correo} />
                <BotonCopiar valor={r.liga} etiqueta="Copiar liga" nombre={`la liga de ${r.nombre || r.correo}`} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface Reporte {
  importadas: number
  /** Familias que ya existían con ese correo: se reutilizaron, no se duplicaron. */
  reutilizadas?: number
  /** Grupos que se crearon porque no existían (avisados en la vista previa). */
  gruposNuevos?: string[]
  /** Docentes: cuántas materias quedaron asignadas y en cuántos grupos. */
  materiasAsignadas?: number
  gruposConMateria?: number
  /** Docentes: materias que quedaron en la ficha sin grupo (todos sus grupos ya tenían docente). */
  materiasSinGrupo?: number
  docentesSinMateria?: number
  rechazadas: FilaRevisada[]
  sinCorreo: FilaRevisada[]
  invitaciones: ResultadoInvitacion[]
  errorInvitaciones?: string
}

/** Resumen después de importar: cuántas entraron y cuáles se rechazaron con su motivo. */
export function ReporteImportacion({ tipo, reporte }: { tipo: TipoImportacion; reporte: Reporte }) {
  const n = NOMBRE_TIPO[tipo]
  return (
    <div className="grid min-w-0 gap-3" role="status" data-reporte-importacion>
      <Notice tone="exito" icon="check">
        {reporte.importadas === 1 ? 'Entró' : 'Entraron'} {plural(reporte.importadas, n.singular, n.plural)}.{reporte.rechazadas.length === 1 ? ' Se rechazó 1 fila.' : reporte.rechazadas.length ? ` Se rechazaron ${reporte.rechazadas.length} filas.` : ''}
      </Notice>
      {!!reporte.reutilizadas && (
        <Notice tone="info">{plural(reporte.reutilizadas, 'familia ya existía', 'familias ya existían')} con ese correo: se {reporte.reutilizadas === 1 ? 'reutilizó' : 'reutilizaron'} sin duplicarlas y conservan su misma invitación.</Notice>
      )}
      {!!reporte.gruposNuevos?.length && (
        <div data-grupos-sin-docentes>
          <Notice tone="aviso">
            Se {reporte.gruposNuevos.length === 1 ? 'creó el grupo' : 'crearon los grupos'} {reporte.gruposNuevos.join(', ')}. Ya aparece{reporte.gruposNuevos.length === 1 ? '' : 'n'} en Ciclos y grupos y en el conteo del tablero.{' '}
            <strong>{reporte.gruposNuevos.length === 1 ? 'Queda' : 'Quedan'} sin titular ni docentes por materia</strong> hasta que los asignes.{' '}
            <Link to="/admin/escuela" className="font-semibold underline">Asignar docentes en Ciclos y grupos</Link>
          </Notice>
        </div>
      )}
      {!!reporte.materiasAsignadas && (
        <div data-materias-asignadas>
          <Notice tone="info">
            Se {reporte.materiasAsignadas === 1 ? 'asignó 1 materia' : `asignaron ${reporte.materiasAsignadas} materias`} al personal docente importado, en {plural(reporte.gruposConMateria ?? 0, 'grupo', 'grupos')}. Ya aparecen en su ficha, en la lista de Docentes y en Ciclos y grupos → Materias y docentes.
          </Notice>
        </div>
      )}
      {!!reporte.materiasSinGrupo && (
        <div data-materias-sin-grupo>
          <Notice tone="aviso">
            {reporte.materiasSinGrupo === 1 ? '1 materia quedó' : `${reporte.materiasSinGrupo} materias quedaron`} en la ficha del docente sin grupo, porque todos sus grupos ya tienen docente.{' '}
            <Link to="/admin/escuela" className="font-semibold underline">Asignar en Ciclos y grupos</Link>
          </Notice>
        </div>
      )}
      {!!reporte.docentesSinMateria && (
        <div data-docentes-sin-materia>
          <Notice tone="aviso">
            {reporte.docentesSinMateria === 1 ? '1 docente entró' : `${reporte.docentesSinMateria} docentes entraron`} sin materias asignadas porque la columna «Materia» venía vacía, no estaba en el archivo o no coincidía con una materia de la escuela. Asígnalas en su ficha (Docentes → Editar → Materias).
          </Notice>
        </div>
      )}
      {reporte.rechazadas.length > 0 && (
        <div className="min-w-0 rounded-xl border border-danger/40 bg-danger-bg p-3 text-sm text-danger">
          <p className="font-bold">Filas rechazadas</p>
          <ul className="mt-1 list-disc pl-5">
            {reporte.rechazadas.map((f) => (
              <li key={f.numero} className="min-w-0">Fila {f.numero}{f.nombre ? ` (${f.nombre})` : ''}: <TextoConCorreos texto={f.errores.join(' ')} /></li>
            ))}
          </ul>
        </div>
      )}
      {reporte.sinCorreo.length > 0 && (
        <div data-sin-cuenta>
          <Notice tone="info">
            {reporte.sinCorreo.length === 1 ? 'Esta persona quedó' : `Estas ${reporte.sinCorreo.length} personas quedaron`} sin cuenta porque no hay correo a dónde mandar su invitación. Agrégale correo en su ficha e invítala después.
            <ul className="mt-1 list-disc pl-5 text-xs">
              {reporte.sinCorreo.map((f) => <li key={f.numero} className="min-w-0"><TextoConCorreos texto={`${f.nombre}: ${motivoSinCuenta(tipo, f)}`} /></li>)}
            </ul>
          </Notice>
        </div>
      )}
      {reporte.errorInvitaciones && <Notice tone="peligro">No se pudieron crear las invitaciones: {reporte.errorInvitaciones}</Notice>}
      <ListaInvitaciones resultados={reporte.invitaciones} />
    </div>
  )
}

/** Vista previa fila por fila, con los errores marcados ANTES de confirmar. */
export function VistaPrevia({ filas }: { filas: FilaRevisada[] }) {
  const reales = filas.filter((f) => !f.ejemplo)
  const malas = reales.filter((f) => f.errores.length)
  const ejemplos = filas.length - reales.length
  // Grupos (y grados) que todavía no existen: se avisan ANTES de confirmar, nunca se crean en silencio.
  const gruposNuevos = [...new Set(reales.filter((f) => !f.errores.length && f.grupoNuevo).map((f) => f.grupoNuevo!))]
  const sinMateria = reales.length > 0 && reales.every((f) => f.sinColumnaMateria)
  return (
    <div className="grid gap-3">
      {sinMateria && (
        <div data-sin-columna-materia>
          <Notice tone="aviso">
            El archivo no trae la columna <strong>«Materia»</strong>. Sin ella las materias no se asignan, salvo cuando la Especialidad es exactamente una materia de la escuela (por ejemplo «Inglés»).
            Descarga la plantilla nueva y escribe ahí la materia, o asígnala después en la ficha de cada docente.
          </Notice>
        </div>
      )}
      {gruposNuevos.length > 0 && (
        <div data-grupos-nuevos>
          <Notice tone="aviso">
            La importación creará {gruposNuevos.length === 1 ? 'el grupo' : 'los grupos'} <strong>{gruposNuevos.join(', ')}</strong> porque todavía no {gruposNuevos.length === 1 ? 'existe' : 'existen'} en el ciclo actual.
            {gruposNuevos.length === 1 ? ' Quedará' : ' Quedarán'} sin titular ni docentes por materia hasta que los asignes en Ciclos y grupos → Materias y docentes.
            Si es un error, corrige la columna «Grupo» del Excel antes de importar.
          </Notice>
        </div>
      )}
      <p className="text-sm text-muted" data-resumen-vista-previa>
        {plural(reales.length - malas.length, 'fila lista', 'filas listas')} para importar
        {malas.length ? ` · ${plural(malas.length, 'fila con errores', 'filas con errores')} (no se importan)` : ''}
        {ejemplos ? ` · ${plural(ejemplos, 'fila de ejemplo omitida', 'filas de ejemplo omitidas')}` : ''}
      </p>
      <div className="max-h-[50vh] overflow-auto rounded-xl border border-line">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">Vista previa de la importación</caption>
          <thead className="sticky top-0 bg-surface-2">
            <tr>
              <th className="w-12 px-3 py-2 text-left text-xs font-bold text-muted">Fila</th>
              <th className="px-3 py-2 text-left text-xs font-bold text-muted">Nombre</th>
              <th className="w-[38%] px-3 py-2 text-left text-xs font-bold text-muted">Revisión</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.numero} className="border-t border-line align-top" data-fila={f.numero} data-estado={f.ejemplo ? 'ejemplo' : f.errores.length ? 'error' : 'lista'}>
                <td className="px-3 py-2 text-muted">{f.numero}</td>
                <td className="px-3 py-2 text-heading">
                  <Recortado texto={f.nombre || '—'} className="block" data-nombre-vista-previa />
                  {/* Correos sin cortes a mitad de palabra: si no cabe, «…» y completo al pasar el cursor. */}
                  {f.datos.correo && (
                    <Recortado texto={f.datos.correo} className="block text-xs text-muted" data-correo-vista-previa />
                  )}
                  {f.datos.tutorCorreo && (
                    <Recortado texto={`Familia: ${f.datos.tutorCorreo}`} className="block text-xs text-muted" data-correo-vista-previa />
                  )}
                </td>
                <td className="px-3 py-2">
                  {f.ejemplo ? (
                    <Badge>Ejemplo: se omite</Badge>
                  ) : f.errores.length ? (
                    <span className="grid gap-1 text-danger">
                      <Badge tone="peligro">No se importa</Badge>
                      {f.errores.map((e) => <span key={e} className="min-w-0 text-xs"><TextoConCorreos texto={e} /></span>)}
                    </span>
                  ) : (
                    <span className="grid gap-1">
                      <Badge tone="exito">Lista</Badge>
                      {f.aviso && <span className="min-w-0 text-xs text-muted"><TextoConCorreos texto={f.aviso} /></span>}
                      {f.materiaAviso && (
                        <span className={`min-w-0 text-xs font-semibold ${f.materiaAviso.tono === 'exito' ? 'text-success' : 'text-warning'}`} data-materia-aviso={f.materiaAviso.tono}>
                          {f.materiaAviso.texto}
                        </span>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Botón para bajar la plantilla de Excel de ese tipo. */
export function BotonPlantilla({ tipo }: { tipo: TipoImportacion }) {
  const [aviso, setAviso] = useState('')
  return (
    <>
      <Button
        variant="secundario"
        icon="descargar"
        onClick={() => {
          setAviso('')
          void plantilla(tipo)
            .then((b) => saveFile(b, `plantilla-${tipo}-edugrid.xlsx`))
            .then((r) => r === 'no-disponible' && setAviso('Este navegador no permite descargar archivos aquí. Abre EDUGRID en una pestaña normal.'))
        }}
      >
        Descargar plantilla
      </Button>
      {aviso && <Notice tone="aviso">{aviso}</Notice>}
    </>
  )
}

/** «Descargar plantilla» + «Importar Excel» de Alumnos, Docentes, Familias y Grupos (el mismo importador en los 4). */
export function ImportarExcel({ tipo }: { tipo: TipoImportacion }) {
  const { db, act, esDemo, cuenta, repo } = useApp()
  const [filas, setFilas] = useState<FilaRevisada[] | null>(null)
  const [error, setError] = useState('')
  const [consentimiento, setConsentimiento] = useState(false)
  // Mensaje 68: confirmación explícita de la administración antes de escribir (además del botón).
  const [revisado, setRevisado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [reporte, setReporte] = useState<Reporte | null>(null)
  const abierto = filas !== null || reporte !== null || error !== ''
  const n = NOMBRE_TIPO[tipo]
  const validas = filas?.filter((f) => !f.ejemplo && !f.errores.length).length ?? 0

  const cerrar = () => {
    setFilas(null)
    setReporte(null)
    setError('')
    setConsentimiento(false)
    setRevisado(false)
  }

  const abrir = async (archivo: File) => {
    cerrar()
    const lectura = await leerExcel(tipo, archivo)
    if (lectura.errores.length) return setError(lectura.errores.join(' '))
    if (lectura.filas.length === 0) return setError('El archivo no tiene filas con datos.')
    setFilas(revisar(db, tipo, lectura))
  }

  const confirmar = async () => {
    if (!filas) return
    setOcupado(true)
    setError('')
    try {
      const plan = planear(db, tipo, filas, { demo: esDemo })
      if (cuenta && plan.cambios.length) {
        // Mensaje 68: con cuenta real, todo viaja junto y el servidor lo guarda en UNA transacción (todo o nada) y anota
        // la bitácora. Antes, lo pendiente de otras pantallas termina de guardarse; después, se traen los datos nuevos.
        await repo.confirmar?.()
        const reales = filas.filter((f) => !f.ejemplo)
        await cuentaApi.importar(cuenta.token, { tipo, cambios: plan.cambios, filasArchivo: reales.length, filasRechazadas: reales.filter((f) => f.errores.length).length })
        await repo.actualizar?.()
      } else await act(plan.aplicar, { action: `Importó ${n.plural} desde Excel`, detail: plural(plan.importadas, n.singular, n.plural) })
      const validasFilas = filas.filter((f) => !f.ejemplo && !f.errores.length)
      const r: Reporte = {
        importadas: plan.importadas,
        reutilizadas: plan.reutilizadas,
        materiasAsignadas: plan.materiasAsignadas,
        gruposConMateria: plan.gruposConMateria,
        materiasSinGrupo: plan.materiasSinGrupo,
        docentesSinMateria: plan.docentesSinMateria,
        gruposNuevos: [...new Set(validasFilas.filter((f) => f.grupoNuevo).map((f) => f.grupoNuevo!))],
        rechazadas: filas.filter((f) => !f.ejemplo && f.errores.length),
        sinCorreo: plan.sinCorreo,
        invitaciones: [],
      }
      if (cuenta && plan.invitaciones.length) {
        try {
          r.invitaciones = await enviarInvitaciones(cuenta.token, plan.invitaciones)
        } catch (e) {
          r.errorInvitaciones = e instanceof Error ? e.message : 'Error desconocido'
        }
      }
      setFilas(null)
      setReporte(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo importar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <BotonPlantilla tipo={tipo} />
      <FilePickButton icon="subir" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onFile={(f) => void abrir(f)}>
        Importar Excel
      </FilePickButton>
      <Modal open={abierto} onClose={cerrar} title={reporte ? 'Importación terminada' : `Importar ${n.plural} desde Excel`}>
        <div className="grid min-w-0 gap-4">
          {error && <Notice tone="peligro">{error}</Notice>}
          {filas && <VistaPrevia filas={filas} />}
          {filas && tipo === 'alumnos' && validas > 0 && (
            <label className="flex min-h-11 items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 size-4" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} />
              <span>La escuela tiene el consentimiento de las madres, los padres, las tutoras o los tutores para registrar a estos menores (aviso de privacidad).</span>
            </label>
          )}
          {filas && validas > 0 && (
            <label className="flex min-h-11 items-start gap-2 text-sm" data-confirmar-importacion>
              <input type="checkbox" className="mt-1 size-4" checked={revisado} onChange={(e) => setRevisado(e.target.checked)} />
              <span>
                Revisé la vista previa y confirmo que se guarden {plural(validas, `${n.singular}`, `${n.plural}`)}{cuenta ? ` en ${cuenta.escuela.nombre}` : ''}. Las filas con errores no se importan. Si algo falla al guardar, no se guarda nada.
              </span>
            </label>
          )}
          {esDemo && filas && <Notice tone="info">En la demo los datos se importan, pero no se mandan invitaciones.</Notice>}
          {filas && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundario" onClick={cerrar}>Cancelar</Button>
              <Button icon="check" disabled={ocupado || validas === 0 || !revisado || (tipo === 'alumnos' && !consentimiento)} onClick={() => void confirmar()}>
                {ocupado ? 'Importando…' : `Importar ${plural(validas, 'fila válida', 'filas válidas')}`}
              </Button>
            </div>
          )}
          {reporte && (
            <>
              <ReporteImportacion tipo={tipo} reporte={reporte} />
              <div className="flex justify-end">
                <Button onClick={cerrar}>Listo</Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  )
}


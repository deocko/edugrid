import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Badge, Button, Card, EmptyState, Field, Input, LoadingState, Modal, Notice, PageHeader, Select, Switch, Table, TD, TH } from '../../components/ui'
import { cuentaApi, hayServidor } from '../../data/cuenta'
import { saveFile } from '../../lib/env'
import { formatDateTime } from '../../lib/format'
import {
  DESTINOS,
  DIAS_SEMANA,
  ESTADO_RESPALDO,
  fechaHoraMx,
  formatoBytes,
  nombreDestino,
  textoPrograma,
  type DestinoId,
  type EstadoRespaldos,
  type ProgramaRespaldo,
  type RegistroRespaldo,
} from '../../lib/respaldo'
import { useApp } from '../../state/context'

/** El código de vinculación vive solo en la PC que se vinculó (en este navegador). */
const CLAVE_PC = 'edugrid.respaldo.pc'
const leerPc = (escuela: string): { codigo: string; nombre: string } | null => {
  try {
    const raw = localStorage.getItem(`${CLAVE_PC}.${escuela}`)
    return raw ? (JSON.parse(raw) as { codigo: string; nombre: string }) : null
  } catch {
    return null
  }
}
const guardarPc = (escuela: string, v: { codigo: string; nombre: string }) => {
  try {
    localStorage.setItem(`${CLAVE_PC}.${escuela}`, JSON.stringify(v))
  } catch {
    /* sin almacenamiento: la PC tendrá que vincularse otra vez */
  }
}

const TIPO: Record<RegistroRespaldo['tipo'], string> = { manual: 'Manual', automatico: 'Automático', prueba: 'Prueba', 'antes-de-restaurar': 'Antes de restaurar' }
const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar. Intenta de nuevo.')

/**
 * Configuración → Respaldo y almacenamiento (solo administrador). Una COPIA de toda la escuela en un
 * archivo; los datos en vivo siguen en la base de EDUGRID con aislamiento por escuela.
 */
export function RespaldoPage() {
  const { cuenta, repo, act, esDemo } = useApp()
  const token = cuenta?.token
  const escuela = cuenta?.escuela.id ?? 'demo'
  const [estado, setEstado] = useState<EstadoRespaldos | null>(null)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [asistente, setAsistente] = useState(false)
  const [restaurar, setRestaurar] = useState<RegistroRespaldo | null>(null)
  const pc = leerPc(escuela)

  const cargar = useCallback(async () => {
    try {
      setEstado(await cuentaApi.respaldo(token))
    } catch (e) {
      setError(mensaje(e))
    }
  }, [token])
  useEffect(() => {
    if (hayServidor()) void cargar()
  }, [cargar])

  if (!hayServidor())
    return (
      <>
        <PageHeader title="Respaldo y almacenamiento" corto="Respaldo" subtitle="Dónde se guarda la copia de tu escuela." />
        <Notice tone="info" icon="respaldo">Esta versión de demostración guarda todo en este navegador. El respaldo funciona con el servidor de EDUGRID (vista previa o la app de la escuela).</Notice>
      </>
    )
  if (!estado)
    return (
      <>
        <PageHeader title="Respaldo y almacenamiento" corto="Respaldo" subtitle="Dónde se guarda la copia de tu escuela." />
        {error ? <Notice tone="peligro">{error}</Notice> : <LoadingState label="Cargando respaldos…" />}
      </>
    )

  const { config, historial } = estado
  const ultimo = historial.find((r) => r.tipo !== 'prueba' && r.estado !== 'fallo')
  const destino = DESTINOS.find((d) => d.id === config.destino) ?? DESTINOS[0]!
  const puedeSimular = esDemo || !!cuenta?.puedeSimularPrueba
  const esEstaPc = config.destino === 'pc' && !!pc && pc.nombre === config.pc?.nombre

  const correr = async (fn: () => Promise<string | void>) => {
    setError('')
    setOk('')
    setOcupado(true)
    try {
      const m = await fn()
      await cargar()
      if (m) setOk(m)
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }

  const respaldarAhora = () =>
    correr(async () => {
      const r = await cuentaApi.respaldoAhora(token)
      return r.estado === 'en-edugrid' ? `${r.motivo ?? 'El destino falló.'}` : `Respaldo guardado en ${nombreDestino(r.destino)} (${formatoBytes(r.tamano)}).`
    })

  const descargar = (r: RegistroRespaldo) =>
    correr(async () => {
      const paquete = await cuentaApi.respaldoDescargar(token, r.id, esEstaPc ? pc?.codigo : undefined)
      const nombre = `edugrid-respaldo-${paquete.manifiesto.escuela.subdominio || escuela}-${r.at.slice(0, 16).replace(/[:T]/g, '-')}.json`
      const res = await saveFile(new Blob([JSON.stringify(paquete)], { type: 'application/json' }), nombre)
      if (res === 'no-disponible') throw new Error('Este navegador no permite descargar archivos.')
      return res === 'ok' ? `Se descargó ${nombre}.` : undefined
    })

  return (
    <>
      <PageHeader
        title="Respaldo y almacenamiento"
        corto="Respaldo"
        subtitle="Una copia completa de tu escuela, donde tú elijas."
        actions={
          <>
            <Button variant="secundario" icon="nube" onClick={() => setAsistente(true)}>Cambiar destino</Button>
            <Button icon="respaldo" onClick={() => void respaldarAhora()} disabled={ocupado} data-respaldar-ahora>{ocupado ? 'Respaldando…' : 'Respaldar ahora'}</Button>
          </>
        }
      />
      <div className="mb-4 space-y-3">
        <Notice tone="info" icon="candado">
          El respaldo es solo una copia: los datos de la escuela siguen en la base de EDUGRID, separados de las demás escuelas. El archivo lleva solo los datos de tu escuela y nunca contraseñas.
        </Notice>
        {ok && <div role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
      </div>

      <div className="grid gap-4 medio:grid-cols-5">
        <Card title="Destino" className="h-fit medio:col-span-3">
          <div className="flex items-start gap-3" data-destino-actual={config.destino}>
            <span className="rounded-2xl bg-info-bg p-3 text-info"><Icon name={destino.icono} size={28} /></span>
            <div className="min-w-0">
              <p className="text-lg font-bold text-heading">
                {destino.nombre} {destino.id !== 'edugrid' && <Badge tone="aviso">Demo</Badge>}
              </p>
              <p className="text-sm text-muted">{config.destino === 'edugrid' ? 'En el servidor de EDUGRID.' : config.destino === 'pc' ? `PC: ${config.cuenta}` : `Cuenta: ${config.cuenta}`}</p>
              {config.probadoAt && <p className="text-xs text-muted">Probado el {formatDateTime(config.probadoAt)}</p>}
              {config.falla && <p className="mt-1 text-sm font-semibold text-danger">Desconectado (simulado): los respaldos se guardan en EDUGRID.</p>}
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Último respaldo</dt>
              <dd className="font-semibold text-heading" data-ultimo-respaldo>{ultimo ? formatDateTime(ultimo.at) : 'Todavía no hay'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Tamaño</dt>
              <dd className="font-semibold text-heading">{ultimo ? formatoBytes(ultimo.tamano) : '—'}</dd>
            </div>
          </dl>
          {config.destino === 'pc' && (
            <div className="mt-4 rounded-xl border border-line p-3 text-sm" data-pc-local>
              <p className="font-semibold text-heading"><Icon name="pc" size={16} className="mr-1 inline" />{config.pc?.nombre ?? config.cuenta}</p>
              <p className="text-muted">Última descarga: {config.pc?.ultimaDescarga ? formatDateTime(config.pc.ultimaDescarga) : 'todavía ninguna'}</p>
              <p className="mt-1 text-xs text-muted">
                {esEstaPc ? 'Esta es la PC vinculada: «Descargar» guarda el respaldo aquí y queda registrado.' : 'Para descargar en la PC vinculada, abre esta pantalla en esa PC. El programa que descarga solo cada respaldo llegará después.'}
              </p>
            </div>
          )}
          {puedeSimular && config.destino !== 'edugrid' && (
            <div className="mt-4 border-t border-line pt-3">
              <Switch
                checked={!!config.falla}
                onChange={(v) => void correr(async () => void (await cuentaApi.respaldoFalla(token, v)))}
                label="Simular que el destino no responde (solo demo)"
                description="Para ver que el respaldo se guarda en EDUGRID y el historial dice por qué."
              />
            </div>
          )}
        </Card>
        <Programa estado={estado} onGuardar={(p) => correr(async () => {
          setEstado(await cuentaApi.respaldoPrograma(token, p))
          return p.activo ? `Respaldo automático: ${textoPrograma(p).toLowerCase()} (hora del centro de México).` : 'Respaldo automático apagado.'
        })} />
      </div>

      <Card title="Historial" className="mt-4">
        {historial.length === 0 ? (
          <EmptyState icon="historial" title="Todavía no hay respaldos">Usa «Respaldar ahora» o programa el respaldo automático.</EmptyState>
        ) : (
          <Table caption="Historial de respaldos">
            <thead>
              <tr>
                <th className={TH}>Fecha</th>
                <th className={TH}>Destino</th>
                <th className={TH}>Tamaño</th>
                <th className={TH}>Estado</th>
                <th className={TH}><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {historial.map((r) => (
                <tr key={r.id} data-respaldo={r.id} data-respaldo-tipo={r.tipo}>
                  <td className={TD}>
                    <p className="font-semibold text-heading">{formatDateTime(r.at)}</p>
                    <p className="text-xs text-muted">{TIPO[r.tipo]} · {r.por}</p>
                  </td>
                  <td className={TD}>{nombreDestino(r.destino)}{r.destino !== 'edugrid' && r.cuenta ? <span className="block text-xs text-muted">{r.cuenta}</span> : null}</td>
                  <td className={TD}>{formatoBytes(r.tamano)}</td>
                  <td className={TD}>
                    <Badge tone={ESTADO_RESPALDO[r.estado].tono}>{ESTADO_RESPALDO[r.estado].texto}</Badge>
                    {r.motivo && <p className="mt-1 max-w-72 text-xs text-muted" data-motivo>{r.motivo}</p>}
                  </td>
                  <td className={`${TD} text-right`}>
                    {r.disponible ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="secundario" icon="descargar" onClick={() => void descargar(r)} aria-label={`Descargar el respaldo del ${formatDateTime(r.at)}`}>Descargar</Button>
                        <Button variant="peligro" icon="historial" onClick={() => setRestaurar(r)} aria-label={`Restaurar el respaldo del ${formatDateTime(r.at)}`}>Restaurar</Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Depurado (se conservan los últimos {estado.conservar})</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Modal open={asistente} onClose={() => setAsistente(false)} title="Cambiar destino del respaldo">
        {asistente && (
          <Asistente
            actual={config.destino}
            escuela={escuela}
            token={token}
            onListo={(m) => {
              setAsistente(false)
              setOk(m)
              void cargar()
            }}
          />
        )}
      </Modal>
      <Modal open={!!restaurar} onClose={() => setRestaurar(null)} title="Restaurar un respaldo">
        {restaurar && (
          <Restaurar
            registro={restaurar}
            onRestaurar={(confirmacion) =>
              correr(async () => {
                await cuentaApi.respaldoRestaurar(token, restaurar.id, confirmacion)
                setRestaurar(null)
                await repo.actualizar?.()
                await act(async () => undefined)
                return `Se restauró el respaldo del ${formatDateTime(restaurar.at)}. Lo que había antes quedó guardado como un respaldo más en el historial.`
              })
            }
          />
        )}
      </Modal>
    </>
  )
}

function Programa({ estado, onGuardar }: { estado: EstadoRespaldos; onGuardar: (p: ProgramaRespaldo) => Promise<void> }) {
  const [p, setP] = useState<ProgramaRespaldo>(estado.config.programa)
  const cambiado = JSON.stringify(p) !== JSON.stringify(estado.config.programa)
  return (
    <Card title="Respaldo automático" className="h-fit medio:col-span-2">
      <Switch checked={p.activo} onChange={(v) => setP({ ...p, activo: v })} label="Respaldar automáticamente" description="Se guarda en el destino elegido; si no responde, en EDUGRID." />
      {p.activo && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Frecuencia">
            {(id) => (
              <Select id={id} value={p.frecuencia} onChange={(e) => setP({ ...p, frecuencia: e.target.value as ProgramaRespaldo['frecuencia'] })}>
                <option value="diario">Diario</option>
                <option value="semanal">Semanal</option>
              </Select>
            )}
          </Field>
          <Field label="Hora (centro de México)">
            {(id) => (
              <Select id={id} value={p.hora} onChange={(e) => setP({ ...p, hora: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
                ))}
              </Select>
            )}
          </Field>
          {p.frecuencia === 'semanal' && (
            <Field label="Día">
              {(id) => (
                <Select id={id} value={p.dia} onChange={(e) => setP({ ...p, dia: Number(e.target.value) })}>
                  {DIAS_SEMANA.map((d, i) => (
                    <option key={d} value={i}>{d}</option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
      )}
      <p className="mt-3 text-sm text-muted" data-proximo>
        {estado.proximo ? <>Próximo: <strong className="text-heading">{fechaHoraMx(estado.proximo)}</strong> (hora del centro de México)</> : 'Sin respaldo automático.'}
      </p>
      <div className="mt-3 flex justify-end">
        <Button onClick={() => void onGuardar(p)} disabled={!cambiado} icon="check">Guardar horario</Button>
      </div>
    </Card>
  )
}

/** Asistente de 3 pasos: elegir destino, conectar (demo: solo el nombre de la cuenta) y probar. */
function Asistente({ actual, escuela, token, onListo }: { actual: DestinoId; escuela: string; token: string | undefined; onListo: (mensaje: string) => void }) {
  const [paso, setPaso] = useState(1)
  const [destino, setDestino] = useState<DestinoId>(actual)
  const [cuentaNube, setCuentaNube] = useState('')
  const [pcNombre, setPcNombre] = useState('PC de Dirección')
  const [codigo, setCodigo] = useState('')
  const [prueba, setPrueba] = useState<{ ok: boolean; motivo?: string } | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const info = DESTINOS.find((d) => d.id === destino)!

  const conectar = async () => {
    setError('')
    setOcupado(true)
    try {
      const r = await cuentaApi.respaldoDestino(token, { destino, ...(destino === 'pc' ? { pcNombre } : destino === 'edugrid' ? {} : { cuenta: cuentaNube }) })
      if (r.codigoPc) {
        guardarPc(escuela, { codigo: r.codigoPc, nombre: pcNombre.trim() })
        setCodigo(r.codigoPc)
      }
      setPaso(3)
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }
  const probar = async () => {
    setError('')
    setOcupado(true)
    try {
      const r = await cuentaApi.respaldoProbar(token)
      setPrueba({ ok: r.ok, motivo: r.registro.motivo })
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="space-y-4" data-asistente-paso={paso}>
      <ol className="flex gap-2 text-xs font-semibold" aria-label="Pasos">
        {['Destino', 'Conectar', 'Probar'].map((t, i) => (
          <li key={t} className={`flex-1 rounded-full px-3 py-1 text-center ${paso === i + 1 ? 'bg-primary text-on-primary' : paso > i + 1 ? 'bg-success-bg text-success' : 'bg-surface-2 text-muted'}`} aria-current={paso === i + 1 ? 'step' : undefined}>
            {i + 1}. {t}
          </li>
        ))}
      </ol>

      {paso === 1 && (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-heading">¿Dónde se guarda la copia?</legend>
            <div className="grid gap-2">
              {DESTINOS.map((d) => (
                <label key={d.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${destino === d.id ? 'border-primary bg-surface-2' : 'border-line'}`}>
                  <input type="radio" name="destino" value={d.id} checked={destino === d.id} onChange={() => setDestino(d.id)} className="mt-1" />
                  <Icon name={d.icono} size={20} className="mt-0.5 text-info" />
                  <span>
                    <span className="block font-semibold text-heading">{d.nombre}{d.id !== 'edugrid' && <span className="ml-2"><Badge tone="aviso">Demo</Badge></span>}</span>
                    <span className="text-xs text-muted">{d.descripcion}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end">
            <Button onClick={() => setPaso(2)} icon="flecha">Siguiente</Button>
          </div>
        </>
      )}

      {paso === 2 && (
        <>
          {destino === 'edugrid' && <p className="text-sm">EDUGRID guarda los respaldos en su servidor. No hay nada que conectar.</p>}
          {info.nube && (
            <>
              <Notice tone="info" icon="candado">
                En la versión real se abre la ventana de {info.nombre} para que la escuela autorice a EDUGRID. EDUGRID nunca te pide ni guarda tu contraseña. Hoy es una conexión de demostración: solo se guarda el nombre de la cuenta.
              </Notice>
              <Field label={`Cuenta de ${info.nombre}`} hint="Por ejemplo, respaldos@tuescuela.mx">{(id) => <Input id={id} value={cuentaNube} onChange={(e) => setCuentaNube(e.target.value)} autoComplete="off" />}</Field>
            </>
          )}
          {destino === 'pc' && (
            <>
              <Notice tone="aviso" icon="pc">Haz este paso EN la computadora que guardará los respaldos: queda vinculada con un código que solo vive en ella.</Notice>
              <Field label="Nombre de esta PC">{(id) => <Input id={id} value={pcNombre} onChange={(e) => setPcNombre(e.target.value)} autoComplete="off" />}</Field>
            </>
          )}
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          <div className="flex justify-between">
            <Button variant="fantasma" onClick={() => setPaso(1)}>Atrás</Button>
            <Button onClick={() => void conectar()} disabled={ocupado} icon="check">{destino === 'edugrid' ? 'Usar EDUGRID' : destino === 'pc' ? 'Vincular esta PC' : `Conectar ${info.nombre}`}</Button>
          </div>
        </>
      )}

      {paso === 3 && (
        <>
          {codigo && (
            <div className="rounded-xl border border-line p-3 text-sm" data-codigo-pc>
              <p className="font-semibold text-heading">PC vinculada: {pcNombre}</p>
              <p>Código de vinculación: <strong className="font-mono text-lg">{codigo}</strong></p>
              <p className="text-xs text-muted">Quedó guardado en esta PC. Desde aquí se descargan los respaldos.</p>
            </div>
          )}
          <p className="text-sm">Haz un respaldo pequeño de prueba para confirmar que llega a {info.nombre}.</p>
          {prueba && (
            <div role="status" data-prueba-respaldo={prueba.ok ? 'ok' : 'fallo'}>
              <Notice tone={prueba.ok ? 'exito' : 'peligro'} icon={prueba.ok ? 'check' : 'alerta'}>
                {prueba.ok ? `Listo: el respaldo de prueba llegó a ${info.nombre}.` : `No llegó: ${prueba.motivo ?? 'el destino no respondió'}. Los respaldos se guardarán en EDUGRID hasta que se resuelva.`}
              </Notice>
            </div>
          )}
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          <div className="flex justify-between">
            <Button variant="secundario" onClick={() => void probar()} disabled={ocupado} icon="respaldo">{ocupado ? 'Probando…' : 'Hacer respaldo de prueba'}</Button>
            <Button onClick={() => onListo(`Destino: ${info.nombre}${prueba?.ok ? ' (probado)' : ''}.`)} icon="check" disabled={!prueba}>Listo</Button>
          </div>
        </>
      )}
    </div>
  )
}

function Restaurar({ registro, onRestaurar }: { registro: RegistroRespaldo; onRestaurar: (confirmacion: string) => Promise<void> }) {
  const [texto, setTexto] = useState('')
  return (
    <div className="space-y-3">
      <Notice tone="peligro" icon="alerta">
        Todos los datos actuales de la escuela (alumnos, pagos, calificaciones, configuración…) se reemplazan por los del respaldo del <strong>{formatDateTime(registro.at)}</strong>. Antes se guarda automáticamente un respaldo de lo que hay hoy. Las cuentas y contraseñas no cambian.
      </Notice>
      <Field label="Para confirmar, escribe RESTAURAR">{(id) => <Input id={id} value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />}</Field>
      <div className="flex justify-end">
        <Button variant="peligro" icon="historial" disabled={texto.trim() !== 'RESTAURAR'} onClick={() => void onRestaurar(texto.trim())}>Reemplazar los datos actuales</Button>
      </div>
    </div>
  )
}

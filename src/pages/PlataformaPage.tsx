import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo } from '../brand/Logo'
import { ConektaLlaves } from '../components/ConektaLlaves'
import { QrCode } from '../components/QrCode'
import { Badge, Button, Card, Field, Input, LoadingState, Modal, Notice, Select, Stat, TD, TH, Table, Tabs, Textarea, type Tone } from '../components/ui'
import { cuentaApi, ErrorApi, hayServidor } from '../data/cuenta'
import { NOMBRE_PERFIL, PERFIL_DE_ROL } from '../data/cuentaTipos'
import type { ContactoAyuda } from '../lib/contactoAyuda'
import type { ConektaPlataforma } from '../lib/conekta'
import { blobDeArchivo, ETIQUETA_ESTADO_CFDI, MOTIVOS_CANCELACION_SAT, TONO_ESTADO_CFDI, type CfdiPublico, type EstadoFacturacionPublico } from '../lib/facturacion'
import { saveFile } from '../lib/env'
import {
  JUSTIFICACION_MINIMA,
  NOMBRE_CAPA,
  NOMBRE_ESTATUS,
  NOMBRE_SEVERIDAD,
  type AltaSegundoFactor,
  type CapaError,
  type DiagnosticoEmergencia,
  type DiagnosticoPush,
  type EntradaBitacora,
  type EstadoSegundoFactor,
  type EstatusPago,
  type FiltrosLogs,
  type RegistroErrorPublico,
  type ResultadoDispositivo,
  type ResultadoPrueba,
  type SeveridadError,
  type Tablero,
} from '../lib/plataforma'
import { useStore } from '../state/context'
import { SolicitudesPrueba } from './plataforma/SolicitudesPrueba'
import { NOMBRE_ESTADO_ACTIVACION, type EstadoActivacion, type ResumenActivacion } from '../lib/activacion'

/**
 * /plataforma — panel de la plataforma EDUGRID (Mensajes 29 y 49). Solo para las cuentas de
 * EDUGRID_ADMINS_PLATAFORMA y solo con segundo factor (app autenticadora o código de respaldo).
 * Escuelas (metadatos), registro de errores con folio, bitácora del panel, diagnóstico de emergencia
 * con justificación escrita, las llaves de Conekta de EDUGRID y el push (Mensaje 69). Nada de listas de personas.
 */

const CLAVE_PASE = 'edugrid.plataforma.pase'
const leerPase = () => {
  try {
    return sessionStorage.getItem(CLAVE_PASE) ?? ''
  } catch {
    return ''
  }
}
const guardarPase = (p: string) => {
  try {
    if (p) sessionStorage.setItem(CLAVE_PASE, p)
    else sessionStorage.removeItem(CLAVE_PASE)
  } catch {
    /* sin almacenamiento: el pase dura lo que dure la pantalla */
  }
}

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo cargar.')
const pidePase = (e: unknown) => e instanceof ErrorApi && e.datos.segundoFactor === 'requerido'
const fechaHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short' }) : '—')
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium' }) : '—')
const pesos = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })

function MarcoPlataforma({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg" data-marco-plataforma>
      <header className="border-b border-line bg-bg dark:bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo height={32} tone="auto" />
            <div>
              <h1 className="text-lg font-extrabold text-heading sm:text-xl">Panel de la plataforma</h1>
              <p className="text-xs text-muted">Administración de EDUGRID: no es de ninguna escuela.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {acciones}
            <Link to="/" className="font-semibold text-link">Volver a la app</Link>
          </div>
        </div>
      </header>
      <main id="contenido" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  )
}

export function PlataformaPage() {
  const { cuenta } = useStore()
  const token = cuenta?.token ?? ''
  const [factor, setFactor] = useState<EstadoSegundoFactor | null>(null)
  const [pase, setPase] = useState(leerPase)
  const [error, setError] = useState('')
  const [denegado, setDenegado] = useState(false)

  const cargar = useCallback(async (p: string) => {
    try {
      setError('')
      const f = await cuentaApi.plataforma2fa(token, p || undefined)
      if (!f.pase && p) {
        guardarPase('')
        setPase('')
      }
      setFactor(f)
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 403) setDenegado(true)
      else setError(mensajeDe(e))
    }
  }, [token])
  useEffect(() => {
    if (hayServidor() && token) void cargar(leerPase())
  }, [cargar, token])

  const entrar = (p: string) => {
    guardarPase(p)
    setPase(p)
    setFactor((f) => (f ? { ...f, activo: true, pase: true } : f))
  }
  const caduca = () => {
    guardarPase('')
    setPase('')
    void cargar('')
  }
  const salir = async () => {
    if (pase) await cuentaApi.plataformaSalir(token, pase).catch(() => undefined)
    caduca()
  }

  let cuerpo: ReactNode
  if (!hayServidor() || !token)
    cuerpo = <Notice tone="info" icon="candado">Inicia sesión con una cuenta de administración de EDUGRID para ver esta sección.</Notice>
  else if (denegado)
    cuerpo = (
      <div data-plataforma-denegado>
        <Notice tone="peligro" icon="candado">Solo la administración de la plataforma EDUGRID puede ver esta sección. Tu cuenta no está en la lista de administración de la plataforma.</Notice>
      </div>
    )
  else if (!factor) cuerpo = error ? <div role="alert"><Notice tone="peligro">{error}</Notice></div> : <LoadingState label="Cargando…" />
  else if (!factor.pase || !pase) cuerpo = <SegundoFactor token={token} estado={factor} onPase={entrar} />
  else cuerpo = <Panel token={token} pase={pase} onCaduca={caduca} />

  return (
    <MarcoPlataforma acciones={factor?.pase && pase ? <Button variant="secundario" icon="salir" onClick={() => void salir()}>Salir del panel</Button> : undefined}>
      {cuerpo}
    </MarcoPlataforma>
  )
}

// ───────────────────────── Segundo factor ─────────────────────────

function SegundoFactor({ token, estado, onPase }: { token: string; estado: EstadoSegundoFactor; onPase: (pase: string) => void }) {
  const [alta, setAlta] = useState<AltaSegundoFactor | null>(null)
  const [codigo, setCodigo] = useState('')
  const [respaldo, setRespaldo] = useState<{ codigos: string[]; pase: string } | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const correr = async (f: () => Promise<void>) => {
    setOcupado(true)
    setError('')
    try {
      await f()
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setOcupado(false)
    }
  }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void correr(async () => {
      if (alta) {
        const r = await cuentaApi.plataforma2faActivar(token, codigo)
        setRespaldo({ codigos: r.respaldo ?? [], pase: r.pase })
      } else onPase((await cuentaApi.plataforma2faEntrar(token, codigo)).pase)
    })
  }

  if (respaldo)
    return (
      <Card title="Guarda tus códigos de respaldo" className="mx-auto max-w-xl">
        <div className="space-y-4" data-codigos-respaldo>
          <Notice tone="aviso" icon="candado">Se muestran solo esta vez. Cada código sirve una sola vez para entrar si pierdes tu celular. Guárdalos en tu gestor de contraseñas, nunca en un chat ni en un correo.</Notice>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
            {respaldo.codigos.map((c) => (
              <li key={c} className="rounded-lg bg-surface-2 px-3 py-2 text-center" data-codigo-respaldo>{c}</li>
            ))}
          </ul>
          <Button icon="check" onClick={() => onPase(respaldo.pase)}>Ya los guardé, entrar al panel</Button>
        </div>
      </Card>
    )

  return (
    <Card title="Verificación en dos pasos" className="mx-auto max-w-xl">
      <div className="space-y-4" data-segundo-factor={estado.activo ? 'entrar' : 'alta'}>
        {estado.activo ? (
          <p className="text-sm text-ink">Escribe el código de 6 dígitos de tu app autenticadora, o uno de tus códigos de respaldo.</p>
        ) : !alta ? (
          <>
            <Notice tone="info" icon="escudo">Para entrar al panel de la plataforma necesitas un segundo factor: una app autenticadora en tu celular (Google Authenticator, Microsoft Authenticator, 1Password…). Sin él no se entra, aunque tu correo esté en la lista.</Notice>
            <Button icon="qr" disabled={ocupado} onClick={() => void correr(async () => setAlta(await cuentaApi.plataforma2faAlta(token)))}>Generar código QR</Button>
          </>
        ) : (
          <div className="space-y-3" data-alta-2fa>
            <p className="text-sm text-ink">1. Escanea este código con tu app autenticadora.</p>
            <div className="flex justify-center">
              <QrCode value={alta.uri} size={200} label="Código QR para dar de alta la app autenticadora" />
            </div>
            <p className="text-sm text-ink">
              ¿No puedes escanearlo? Escribe esta clave en la app: <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs break-all" data-secreto-2fa>{alta.secreto}</code>
            </p>
            <p className="text-sm text-ink">2. Escribe el código de 6 dígitos que muestra la app para activarla.</p>
          </div>
        )}
        {estado.bloqueadoHasta && <Notice tone="peligro">Demasiados códigos incorrectos. Intenta después de {fechaHora(estado.bloqueadoHasta)}.</Notice>}
        {(estado.activo || alta) && (
          <form onSubmit={enviar} className="space-y-3">
            <Field label={estado.activo ? 'Código de verificación' : 'Código de 6 dígitos'} hint={estado.activo ? `Te quedan ${estado.respaldoRestantes} códigos de respaldo.` : undefined}>
              {(id) => <Input id={id} value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" inputMode={estado.activo ? 'text' : 'numeric'} required maxLength={12} />}
            </Field>
            <Button type="submit" icon="candado" disabled={ocupado || !codigo.trim()}>{estado.activo ? 'Entrar al panel' : 'Activar'}</Button>
          </form>
        )}
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
      </div>
    </Card>
  )
}

// ───────────────────────── Panel ─────────────────────────

type Pestana = 'escuelas' | 'contactos' | 'activacion' | 'errores' | 'bitacora' | 'emergencia' | 'conekta' | 'push' | 'facturas' | 'demo'

function Panel({ token, pase, onCaduca }: { token: string; pase: string; onCaduca: () => void }) {
  const [pestana, setPestana] = useState<Pestana>('escuelas')
  const [tablero, setTablero] = useState<Tablero | null>(null)
  const [error, setError] = useState('')
  const [folioInicial, setFolioInicial] = useState('')
  const fallo = useCallback(
    (e: unknown) => {
      if (pidePase(e)) onCaduca()
      else setError(mensajeDe(e))
    },
    [onCaduca],
  )
  const cargarTablero = useCallback(async () => {
    try {
      setError('')
      setTablero(await cuentaApi.plataformaTablero(token, pase))
    } catch (e) {
      fallo(e)
    }
  }, [token, pase, fallo])
  useEffect(() => {
    void cargarTablero()
  }, [cargarTablero])

  const verFolio = (folio: string) => {
    setFolioInicial(folio)
    setPestana('errores')
  }

  return (
    <div className="space-y-4" data-plataforma>
      <Tabs
        label="Secciones del panel"
        value={pestana}
        onChange={setPestana}
        options={[
          { value: 'escuelas', label: 'Escuelas' },
          { value: 'contactos', label: 'Contactos' },
          { value: 'activacion', label: 'Activación' },
          { value: 'errores', label: 'Registro de errores' },
          { value: 'bitacora', label: 'Bitácora' },
          { value: 'emergencia', label: 'Acceso de emergencia' },
          { value: 'conekta', label: 'Conekta de EDUGRID' },
          { value: 'push', label: 'Notificaciones push' },
          { value: 'facturas', label: 'Facturas (CFDI)' },
          { value: 'demo', label: 'Demo pública' },
        ]}
      />
      {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
      {pestana === 'escuelas' && (tablero ? <TabEscuelas t={tablero} onRecargar={() => void cargarTablero()} onFolio={verFolio} /> : !error && <LoadingState label="Cargando escuelas…" />)}
      {pestana === 'contactos' && (
        <>
          {/* Mensaje 61: las solicitudes del cotizador, junto a los contactos del chat (Mensaje 113). */}
          <SolicitudesPrueba token={token} pase={pase} onFallo={fallo} />
          <TabContactos token={token} pase={pase} onFallo={fallo} />
        </>
      )}
      {pestana === 'activacion' && <TabActivacion token={token} pase={pase} onFallo={fallo} />}
      {pestana === 'errores' && <TabErrores token={token} pase={pase} escuelas={tablero?.escuelas ?? []} folioInicial={folioInicial} onFallo={fallo} />}
      {pestana === 'bitacora' && <TabBitacora token={token} pase={pase} onFallo={fallo} />}
      {pestana === 'emergencia' && <TabEmergencia token={token} pase={pase} escuelas={tablero?.escuelas ?? []} onFallo={fallo} />}
      {pestana === 'conekta' && <TabConekta token={token} pase={pase} onFallo={fallo} />}
      {pestana === 'push' && <TabPush token={token} pase={pase} escuelas={tablero?.escuelas ?? []} onFallo={fallo} />}
      {pestana === 'facturas' && <TabFacturas token={token} pase={pase} onFallo={fallo} />}
      {pestana === 'demo' && <TabDemo token={token} pase={pase} onFallo={fallo} />}
    </div>
  )
}

const TONO_ESTATUS: Record<EstatusPago, Tone> = { al_corriente: 'exito', por_vencer: 'aviso', vencido: 'peligro', prueba: 'info', prueba_vencida: 'neutro', demo: 'neutro' }
const NOMBRE_PRODUCTO = { base: 'Base', campus: 'Campus', ambos: 'Ambos' } as const

function TabEscuelas({ t, onRecargar, onFolio }: { t: Tablero; onRecargar: () => void; onFolio: (folio: string) => void }) {
  return (
    <div className="space-y-4" data-tablero>
      {t.incidentes.length > 0 && (
        <div className="space-y-2" data-incidentes role="alert">
          {t.incidentes.map((i) => (
            <div key={i.escuela ?? 'sin-escuela'} data-incidente={i.escuela ?? 'sin-escuela'}>
              <Notice tone="peligro" icon="alerta">
                <strong>Incidente activo: {i.nombre ?? 'peticiones sin escuela'}.</strong> {i.errores} errores del servidor (5xx) entre {fechaHora(i.desde)} y {fechaHora(i.hasta)}
                {' '}({Object.entries(i.capas).map(([c, n]) => `${NOMBRE_CAPA[c as CapaError]}: ${n}`).join(', ')}).{' '}
                <button type="button" className="font-semibold underline" onClick={() => onFolio(i.ultimoFolio)}>Ver el último folio ({i.ultimoFolio})</button>
              </Notice>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-totales>
        <Stat label="Escuelas activas" value={<span data-total="activas">{t.totales.escuelasActivas}</span>} hint={`de ${t.totales.escuelas} registradas`} icon="estructura" tone="info" />
        <Stat label="Alumnado total" value={<span data-total="alumnos">{t.totales.alumnos.toLocaleString('es-MX')}</span>} hint="Conteo, sin listas" icon="alumnos" tone="exito" />
        <Stat label="Cobro mensual (MRR)" value={<span data-total="mrr">{pesos(t.totales.mrr)}</span>} hint="Pagos reales, IVA incluido" icon="pagos" tone="neutro" />
        <Stat label="MRR en modo de pruebas" value={<span data-total="mrr-pruebas">{pesos(t.totales.mrrPruebas)}</span>} hint="Cobro demo/simulado" icon="tarjeta" tone="aviso" />
      </div>
      <Card title="Escuelas" action={<Button variant="secundario" icon="girar" onClick={onRecargar}>Actualizar</Button>}>
        <p className="mb-3 text-xs text-muted">Solo metadatos: aquí no se abren ni se exportan datos de alumnado, familias ni personal. La alerta de incidente aparece arriba si una escuela junta {t.umbralIncidentes} o más errores 5xx en {t.ventanaIncidentesMin} minutos.</p>
        <Table caption="Escuelas que usan EDUGRID">
          <thead>
            <tr>
              <th className={TH}>Escuela</th>
              <th className={TH}>Derecho</th>
              <th className={`${TH} text-right`}>Alumnado</th>
              <th className={TH}>Estatus de pago</th>
              <th className={TH}>Próximo cobro</th>
              <th className={`${TH} text-right`}>Mensual</th>
              <th className={TH}>Última actividad</th>
              <th className={`${TH} text-right`}>Errores 24 h</th>
            </tr>
          </thead>
          <tbody>
            {t.escuelas.map((e) => (
              <tr key={e.escuela} data-escuela={e.escuela}>
                <td className={TD}>
                  <span className="font-semibold text-heading">{e.nombre}</span>
                  <span className="block text-xs text-muted">{e.subdominio ? `${e.subdominio}.edugrid.mx` : e.escuela}</span>
                </td>
                <td className={TD} data-derecho>{NOMBRE_PRODUCTO[e.producto]}</td>
                <td className={`${TD} text-right tabular-nums`} data-alumnos>{e.alumnos}</td>
                <td className={TD}>
                  <span data-estatus={e.estatus}><Badge tone={TONO_ESTATUS[e.estatus]}>{NOMBRE_ESTATUS[e.estatus]}</Badge></span>
                  {e.detalle && <span className="mt-1 block text-xs text-muted">{e.detalle}</span>}
                </td>
                <td className={TD}>{dia(e.proximoCobro)}{e.plan && <span className="block text-xs text-muted">Plan {e.plan}</span>}</td>
                <td className={`${TD} text-right tabular-nums whitespace-nowrap`}>{e.mensual ? pesos(e.mensual) : '—'}{e.modo === 'pruebas' && <span className="block text-xs text-muted">pruebas</span>}</td>
                <td className={TD}>{fechaHora(e.ultimaActividad)}</td>
                <td className={`${TD} text-right tabular-nums`}>{e.errores24h}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  )
}

const TONO_SEVERIDAD: Record<SeveridadError, Tone> = { aviso: 'aviso', error: 'peligro', critico: 'peligro' }

function TabErrores({ token, pase, escuelas, folioInicial, onFallo }: { token: string; pase: string; escuelas: Tablero['escuelas']; folioInicial: string; onFallo: (e: unknown) => void }) {
  const [f, setF] = useState<FiltrosLogs>({ folio: folioInicial })
  const [lista, setLista] = useState<RegistroErrorPublico[] | null>(null)
  const [detalle, setDetalle] = useState<RegistroErrorPublico | null>(null)
  const [error, setError] = useState('')
  const buscar = useCallback(
    async (filtros: FiltrosLogs) => {
      try {
        setError('')
        setLista((await cuentaApi.plataformaLogs(token, pase, { ...filtros, folio: filtros.folio?.trim().toUpperCase() })).registros)
      } catch (e) {
        if (e instanceof ErrorApi && e.estado === 400) setError(e.message)
        else onFallo(e)
      }
    },
    [token, pase, onFallo],
  )
  useEffect(() => {
    void buscar({ folio: folioInicial })
  }, [buscar, folioInicial])
  const abrir = async (folio: string) => {
    try {
      setDetalle(await cuentaApi.plataformaLog(token, pase, folio))
    } catch (e) {
      onFallo(e)
    }
  }
  const cambia = (k: keyof FiltrosLogs) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  return (
    <div className="space-y-4" data-logs>
      <Card title="Buscar errores">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault()
            void buscar(f)
          }}
        >
          <Field label="Folio">{(id) => <Input id={id} value={f.folio ?? ''} onChange={cambia('folio')} placeholder="E-261213-K7P2QX" data-buscar-folio />}</Field>
          <Field label="Escuela">
            {(id) => (
              <Select id={id} value={f.escuela ?? ''} onChange={cambia('escuela')}>
                <option value="">Todas</option>
                <option value="sin-escuela">Sin escuela (sin sesión)</option>
                {escuelas.map((e) => (
                  <option key={e.escuela} value={e.escuela}>{e.nombre}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Desde">{(id) => <Input id={id} type="date" value={f.desde ?? ''} onChange={cambia('desde')} />}</Field>
          <Field label="Hasta">{(id) => <Input id={id} type="date" value={f.hasta ?? ''} onChange={cambia('hasta')} />}</Field>
          <Field label="Severidad">
            {(id) => (
              <Select id={id} value={f.severidad ?? ''} onChange={cambia('severidad')}>
                <option value="">Todas</option>
                {(Object.keys(NOMBRE_SEVERIDAD) as SeveridadError[]).map((s) => <option key={s} value={s}>{NOMBRE_SEVERIDAD[s]}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Capa">
            {(id) => (
              <Select id={id} value={f.capa ?? ''} onChange={cambia('capa')}>
                <option value="">Todas</option>
                {(Object.keys(NOMBRE_CAPA) as CapaError[]).map((c) => <option key={c} value={c}>{NOMBRE_CAPA[c]}</option>)}
              </Select>
            )}
          </Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-6">
            <Button type="submit" icon="buscar">Buscar</Button>
            <Button
              type="button"
              variant="secundario"
              onClick={() => {
                setF({})
                void buscar({})
              }}
            >
              Limpiar filtros
            </Button>
          </div>
        </form>
        {error && <div role="alert" className="mt-3"><Notice tone="aviso">{error}</Notice></div>}
      </Card>
      {!lista ? (
        <LoadingState label="Buscando…" />
      ) : lista.length === 0 ? (
        <Notice tone="info">No hay errores con esos filtros. Los errores se guardan 90 días.</Notice>
      ) : (
        <Card title={`${lista.length} ${lista.length === 1 ? 'error' : 'errores'}${lista.length === 200 ? ' (los 200 más recientes)' : ''}`}>
          <Table caption="Registro de errores del API">
            <thead>
              <tr>
                <th className={TH}>Fecha</th>
                <th className={TH}>Folio</th>
                <th className={TH}>Escuela</th>
                <th className={TH}>Endpoint</th>
                <th className={TH}>Capa</th>
                <th className={TH}>Diagnóstico</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.folio} data-log={r.folio}>
                  <td className={`${TD} whitespace-nowrap`}>{fechaHora(r.at)}</td>
                  <td className={TD}>
                    <button type="button" className="font-mono text-xs font-semibold text-link underline" onClick={() => void abrir(r.folio)}>{r.folio}</button>
                  </td>
                  <td className={TD}>{r.nombreEscuela ?? <span className="text-muted">Sin escuela</span>}</td>
                  <td className={`${TD} font-mono text-xs`}>{r.metodo} {r.endpoint} <Badge tone={r.estado >= 500 ? 'peligro' : 'aviso'}>{r.estado}</Badge></td>
                  <td className={TD} data-capa={r.capa}><Badge tone={TONO_SEVERIDAD[r.severidad]}>{NOMBRE_CAPA[r.capa]}</Badge></td>
                  <td className={TD}>{r.diagnostico}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
      <Modal open={!!detalle} onClose={() => setDetalle(null)} title={detalle ? `Folio ${detalle.folio}` : ''}>
        {detalle && (
          <dl className="space-y-2 text-sm" data-detalle-log={detalle.folio}>
            {(
              [
                ['Fecha', fechaHora(detalle.at)],
                ['Escuela', detalle.nombreEscuela ? `${detalle.nombreEscuela} (${detalle.escuela})` : 'Sin escuela (sin sesión válida)'],
                ['Endpoint', `${detalle.metodo} ${detalle.endpoint}`],
                ['Código', `${detalle.estado} · ${detalle.codigo ?? '—'}`],
                ['Capa', `${NOMBRE_CAPA[detalle.capa]} · ${NOMBRE_SEVERIDAD[detalle.severidad]}`],
                ['Diagnóstico', detalle.diagnostico],
                ['Mensaje técnico', detalle.mensaje],
                ['Duración', detalle.ms === null ? '—' : `${detalle.ms} ms`],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-bold text-muted uppercase">{k}</dt>
                <dd className="break-words text-ink" data-campo={k}>{v}</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs font-bold text-muted uppercase">Traza técnica</dt>
              <dd>
                {detalle.traza ? <pre className="max-h-64 overflow-auto rounded-lg bg-surface-2 p-2 text-xs break-all whitespace-pre-wrap">{detalle.traza}</pre> : <span className="text-muted">Sin traza (error de usuario o del proveedor).</span>}
              </dd>
            </div>
            <p className="pt-2 text-xs text-muted">Sin datos personales: el registro nunca guarda el cuerpo de la petición. Esta consulta quedó en la bitácora.</p>
          </dl>
        )}
      </Modal>
    </div>
  )
}

/** Mensaje 113: personas que dejaron sus datos en el chat de ayuda. Primero las pendientes. */
function TabContactos({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [r, setR] = useState<{ contactos: ContactoAyuda[]; pendientes: number } | null>(null)
  const [porBorrar, setPorBorrar] = useState<ContactoAyuda | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const cargar = useCallback(() => cuentaApi.plataformaContactos(token, pase).then(setR, onFallo), [token, pase, onFallo])
  useEffect(() => void cargar(), [cargar])
  const cambiar = async (id: string, accion: 'atendido' | 'pendiente' | 'borrar') => {
    setOcupado(true)
    try {
      await cuentaApi.plataformaContacto(token, pase, id, accion)
      setPorBorrar(null)
      await cargar()
    } catch (e) {
      setPorBorrar(null)
      onFallo(e)
    } finally {
      setOcupado(false)
    }
  }
  if (!r) return <LoadingState label="Cargando contactos…" />
  return (
    <Card title={`Contactos del chat de ayuda (${r.pendientes} por atender)`}>
      <p className="mb-3 text-xs text-muted">Personas que pidieron que EDUGRID las contacte. Usa sus datos solo para eso y bórralos cuando ya no hagan falta.</p>
      {r.contactos.length === 0 ? (
        <p className="text-sm text-ink">Todavía nadie ha dejado sus datos.</p>
      ) : (
        <ul className="divide-y divide-line" data-contactos>
          {r.contactos.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between" data-contacto-id={c.id}>
              <div className="min-w-0 text-sm text-ink [overflow-wrap:anywhere]">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-heading">
                  {c.nombre}
                  <Badge tone={c.atendido ? 'exito' : 'aviso'}>{c.atendido ? 'Atendido' : 'Por atender'}</Badge>
                </p>
                <p>{c.escuela}</p>
                <p className="flex flex-wrap gap-x-4">
                  {c.correo && <a href={`mailto:${c.correo}`} className="inline-flex min-h-11 items-center font-semibold text-link underline">{c.correo}</a>}
                  {c.telefono && <a href={`tel:${c.telefono.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-11 items-center font-semibold text-link underline">{c.telefono}</a>}
                </p>
                {c.mensaje && <p className="mt-1">«{c.mensaje}»</p>}
                <p className="mt-1 text-xs text-muted">{fechaHora(c.creado)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button variant="secundario" icon="check" disabled={ocupado} onClick={() => void cambiar(c.id, c.atendido ? 'pendiente' : 'atendido')}>{c.atendido ? 'Marcar por atender' : 'Marcar atendido'}</Button>
                <Button variant="peligro" disabled={ocupado} onClick={() => setPorBorrar(c)}>Borrar</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={porBorrar !== null} onClose={() => setPorBorrar(null)} title="¿Borrar este contacto?">
        <p className="mb-4 text-sm text-ink">Se borran los datos de {porBorrar?.nombre}. No se pueden recuperar.</p>
        <Button variant="peligro" disabled={ocupado} onClick={() => porBorrar && void cambiar(porBorrar.id, 'borrar')}>Borrar contacto</Button>
      </Modal>
    </Card>
  )
}

function TabBitacora({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [entradas, setEntradas] = useState<EntradaBitacora[] | null>(null)
  useEffect(() => {
    cuentaApi.plataformaBitacora(token, pase).then((r) => setEntradas(r.entradas), onFallo)
  }, [token, pase, onFallo])
  if (!entradas) return <LoadingState label="Cargando bitácora…" />
  return (
    <Card title="Bitácora del panel">
      <p className="mb-3 text-xs text-muted">Cada consulta del panel queda aquí: quién, cuándo, qué escuela y qué vio. No se puede editar ni borrar.</p>
      <Table caption="Bitácora del panel de la plataforma">
        <thead>
          <tr>
            <th className={TH}>Fecha</th>
            <th className={TH}>Administración</th>
            <th className={TH}>Acción</th>
            <th className={TH}>Escuela</th>
            <th className={TH}>Detalle</th>
          </tr>
        </thead>
        <tbody data-bitacora>
          {entradas.map((b) => (
            <tr key={b.id} data-accion={b.accion}>
              <td className={`${TD} whitespace-nowrap`}>{fechaHora(b.at)}</td>
              <td className={`${TD} text-xs`}>{b.admin}</td>
              <td className={TD}><Badge tone={b.accion === 'emergencia' || b.accion === 'copia-externa-fallo' || b.accion === 'copia-externa-vencida' || b.accion === 'cfdi-error' || b.accion === 'cfdi-cancelar-error' || b.accion === 'respaldo-automatico-fallo' || b.accion === 'respaldo-automatico-vencido' ? 'peligro' : b.accion.startsWith('2fa-fallo') || b.accion === 'copia-externa-pendiente' ? 'aviso' : b.accion === 'respaldo-automatico-al-dia' ? 'exito' : 'neutro'}>{b.accion}</Badge></td>
              <td className={`${TD} text-xs`}>{b.escuela ?? '—'}</td>
              <td className={TD}>
                {b.detalle}
                {b.justificacion && <span className="mt-1 block text-xs text-muted">Justificación: {b.justificacion}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  )
}

function TabEmergencia({ token, pase, escuelas, onFallo }: { token: string; pase: string; escuelas: Tablero['escuelas']; onFallo: (e: unknown) => void }) {
  const [escuela, setEscuela] = useState('')
  const [justificacion, setJustificacion] = useState('')
  const [d, setD] = useState<DiagnosticoEmergencia | null>(null)
  const [error, setError] = useState('')
  const abrir = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      setD(await cuentaApi.plataformaEmergencia(token, pase, escuela, justificacion))
    } catch (x) {
      if (x instanceof ErrorApi && x.estado === 400) setError(x.message)
      else onFallo(x)
    }
  }
  return (
    <div className="space-y-4" data-emergencia>
      <Card title="Acceso de emergencia para depurar">
        <Notice tone="aviso" icon="candado">Abre el estado técnico interno de UNA escuela (registros por tabla, sesiones abiertas, Conekta, respaldos y sus últimos folios). Nunca muestra datos personales. Exige justificación escrita y queda en la bitácora con tu cuenta. No escribas nombres, CURP ni correos en la justificación.</Notice>
        <form onSubmit={(e) => void abrir(e)} className="mt-4 space-y-3">
          <Field label="Escuela">
            {(id) => (
              <Select id={id} value={escuela} onChange={(e) => setEscuela(e.target.value)} required>
                <option value="">Elige la escuela</option>
                {escuelas.map((e) => <option key={e.escuela} value={e.escuela}>{e.nombre}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Justificación" hint={`Al menos ${JUSTIFICACION_MINIMA} caracteres: qué reportó la escuela (folio) y qué vas a revisar.`}>
            {(id) => <Textarea id={id} rows={3} value={justificacion} onChange={(e) => setJustificacion(e.target.value)} />}
          </Field>
          <Button type="submit" icon="ojo" disabled={!escuela}>Abrir diagnóstico (queda en la bitácora)</Button>
        </form>
        {error && <div role="alert" className="mt-3"><Notice tone="peligro">{error}</Notice></div>}
      </Card>
      {d && (
        <Card title={`Diagnóstico de ${d.nombre}`}>
          <div className="space-y-3 text-sm" data-diagnostico={d.escuela}>
            <p className="text-xs text-muted">Abierto el {fechaHora(d.abiertoAt)}. Derecho: {NOMBRE_PRODUCTO[d.producto]}. Sesiones abiertas: {d.sesionesActivas}. Conekta: {d.conekta}.</p>
            <p>Respaldo: {d.respaldo.destino ?? 'sin destino'} · último {fechaHora(d.respaldo.ultimo)} ({d.respaldo.estado ?? 'sin estado'}). /api/datos: {d.datos ? `${d.datos.ms} ms, ${Math.round(d.datos.bytes / 1024)} KB (${fechaHora(d.datos.at)})` : 'sin medición'}.</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-xs sm:grid-cols-4">
              {Object.entries(d.registros).map(([k, n]) => <span key={k}>{k}: {n}</span>)}
            </div>
            <p className="font-semibold">Últimos folios</p>
            <ul className="space-y-1 text-xs">
              {d.ultimosFolios.length ? d.ultimosFolios.map((f) => <li key={f.folio}><span className="font-mono">{f.folio}</span> · {fechaHora(f.at)} · {f.estado} · {NOMBRE_CAPA[f.capa]} · {f.diagnostico}</li>) : <li>Sin errores registrados.</li>}
            </ul>
          </div>
        </Card>
      )}
    </div>
  )
}

const ESTADO_PUSH: Record<DiagnosticoPush['estado'], { tono: Tone; texto: string }> = {
  activo: { tono: 'exito', texto: 'Activo: el servidor puede mandar notificaciones push.' },
  apagado: { tono: 'aviso', texto: 'Apagado: no hay ninguna llave VAPID en este entorno. La app funciona igual, sin avisos en el celular.' },
  incompleto: { tono: 'peligro', texto: 'Incompleto: hay llaves VAPID, pero falta alguna variable. El push sigue apagado.' },
  invalido: { tono: 'peligro', texto: 'Con un error: alguna variable VAPID no sirve. El push sigue apagado.' },
}
const RESULTADO: Record<ResultadoDispositivo, { tono: Tone; texto: string }> = {
  entregado: { tono: 'exito', texto: 'Entregado' },
  vencida: { tono: 'aviso', texto: 'Suscripción vencida (borrada)' },
  error: { tono: 'peligro', texto: 'Error del servicio' },
}

/**
 * Mensaje 69: diagnóstico de las llaves VAPID y push de prueba a una persona (escuela + correo de su cuenta).
 * El resultado queda en la bitácora sin el correo; aquí solo se ve el tipo de dispositivo y su resultado.
 */
function TabPush({ token, pase, escuelas, onFallo }: { token: string; pase: string; escuelas: Tablero['escuelas']; onFallo: (e: unknown) => void }) {
  const [diag, setDiag] = useState<(DiagnosticoPush & { servicio: string | null }) | null>(null)
  const [escuela, setEscuela] = useState('')
  const [correo, setCorreo] = useState('')
  const [perfil, setPerfil] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [r, setR] = useState<ResultadoPrueba | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    cuentaApi.plataformaPush(token, pase).then(setDiag, onFallo)
  }, [token, pase, onFallo])
  const mandar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setR(null)
    setOcupado(true)
    try {
      setR(await cuentaApi.plataformaPushPrueba(token, pase, { escuela, correo, ...(perfil ? { perfil } : {}) }))
    } catch (x) {
      if (x instanceof ErrorApi && (x.estado === 400 || x.estado === 404)) setError(x.message)
      else onFallo(x)
    } finally {
      setOcupado(false)
    }
  }
  if (!diag) return <LoadingState label="Revisando las llaves…" />
  const est = ESTADO_PUSH[diag.estado]
  return (
    <div className="space-y-4" data-plataforma-push={diag.estado}>
      <Card title="Diagnóstico del push">
        <div className="space-y-3 text-sm">
          <Notice tone={est.tono} icon={diag.configurado ? 'check' : 'alerta'}>{est.texto}</Notice>
          {diag.faltan.length > 0 && (
            <p data-push-faltan>
              <strong className="text-heading">Faltan en este entorno: </strong>
              {diag.faltan.map((f, i) => <span key={f}>{i > 0 && ', '}<code className="font-mono">{f}</code></span>)}
            </p>
          )}
          {diag.invalidas.length > 0 && (
            <ul className="list-disc space-y-1 pl-5" data-push-invalidas>
              {diag.invalidas.map((i) => <li key={i.variable}><code className="font-mono">{i.variable}</code>: {i.motivo}</li>)}
            </ul>
          )}
          {diag.pasos.length > 0 && (
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              {diag.pasos.map((p) => <li key={p}>{p}</li>)}
            </ol>
          )}
          <p className="text-xs text-muted">Nunca se muestra ninguna llave. El mismo diagnóstico está en <code className="font-mono">/api/salud</code> («pushDiagnostico»). Guía completa: docs/PUSH-VAPID.md.</p>
        </div>
      </Card>
      <Card title="Mandar una notificación de prueba">
        <p className="text-sm text-muted">Llega a todos los dispositivos donde esa persona activó «Notificaciones». En la bitácora queda la escuela, el perfil y el resultado, nunca el correo.</p>
        <form onSubmit={(e) => void mandar(e)} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="Escuela">
            {(id) => (
              <Select id={id} value={escuela} onChange={(e) => setEscuela(e.target.value)} required>
                <option value="">Elige la escuela</option>
                {escuelas.map((e) => <option key={e.escuela} value={e.escuela}>{e.nombre}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Correo de su cuenta">
            {(id) => <Input id={id} type="email" autoComplete="off" value={correo} onChange={(e) => setCorreo(e.target.value)} required />}
          </Field>
          <Field label="Perfil">
            {(id) => (
              <Select id={id} value={perfil} onChange={(e) => setPerfil(e.target.value)}>
                <option value="">Todos sus perfiles</option>
                {(['admin', 'docente', 'familia', 'alumno'] as const).map((r) => <option key={r} value={PERFIL_DE_ROL[r]}>{NOMBRE_PERFIL[PERFIL_DE_ROL[r]]}</option>)}
              </Select>
            )}
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" icon="campana" disabled={!escuela || !correo || ocupado}>{ocupado ? 'Mandando…' : 'Mandar prueba'}</Button>
          </div>
        </form>
        {error && <div role="alert" className="mt-3"><Notice tone="peligro">{error}</Notice></div>}
        {r && (
          <div role="status" className="mt-4 space-y-3" data-push-resultado={r.apagado ? 'apagado' : `${r.entregados}/${r.dispositivos.length}`}>
            {r.apagado ? (
              <Notice tone="aviso">No se mandó: el push está apagado en este entorno. Revisa el diagnóstico de arriba.</Notice>
            ) : r.dispositivos.length === 0 ? (
              <Notice tone="info">Esa cuenta no tiene ningún dispositivo con las notificaciones activas. Pídele que entre a Configuración → Notificaciones en su celular y active el interruptor.</Notice>
            ) : (
              <>
                <Notice tone={r.entregados ? 'exito' : 'aviso'} icon={r.entregados ? 'check' : 'alerta'}>
                  {r.entregados} de {r.dispositivos.length} {r.dispositivos.length === 1 ? 'dispositivo recibió' : 'dispositivos recibieron'} la prueba en {r.nombre}.
                  {r.vencidas > 0 && ` ${r.vencidas} ${r.vencidas === 1 ? 'suscripción estaba vencida y se borró' : 'suscripciones estaban vencidas y se borraron'}: esa persona debe volver a activar el interruptor en ese dispositivo.`}
                </Notice>
                <Table>
                  <thead>
                    <tr><th className={TH}>Dispositivo</th><th className={TH}>Perfil</th><th className={TH}>Servicio</th><th className={TH}>Resultado</th></tr>
                  </thead>
                  <tbody>
                    {r.dispositivos.map((d, i) => (
                      <tr key={i}>
                        <td className={TD}>{d.dispositivo}</td>
                        <td className={TD}>{NOMBRE_PERFIL[PERFIL_DE_ROL[d.perfil]]}</td>
                        <td className={`${TD} font-mono text-xs`}>{d.servicio}</td>
                        <td className={TD}><Badge tone={RESULTADO[d.resultado].tono}>{RESULTADO[d.resultado].texto}{d.codigo ? ` (${d.codigo})` : ''}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}

const TONO_ACTIVACION: Record<EstadoActivacion, Tone> = { listo: 'exito', pendiente: 'aviso', 'en-espera': 'info', revisar: 'peligro' }

/**
 * Mensaje 74: estado en vivo de lo que falta activar a mano (correo, copia externa, push, respaldos y base de
 * pruebas), con el paso exacto y la guía del repositorio. Ningún valor de variable, llave ni dirección.
 */
function TabActivacion({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [r, setR] = useState<ResumenActivacion | null>(null)
  const [cargando, setCargando] = useState(false)
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setR(await cuentaApi.plataformaActivacion(token, pase))
    } catch (e) {
      onFallo(e)
    } finally {
      setCargando(false)
    }
  }, [token, pase, onFallo])
  useEffect(() => {
    void cargar()
  }, [cargar])
  if (!r) return <LoadingState label="Revisando la activación…" />
  return (
    <div className="space-y-4" data-activacion={`${r.listos}/${r.total}`}>
      <Card
        title="Activación de la operación"
        action={<Button variant="secundario" icon="girar" onClick={() => void cargar()} disabled={cargando}>{cargando ? 'Revisando…' : 'Revisar de nuevo'}</Button>}
      >
        <div className="space-y-2 text-sm">
          <p className="text-heading">
            <strong className="text-2xl tabular-nums">{r.listos} de {r.total}</strong> listos en <code className="font-mono">{r.entorno}</code>
          </p>
          <p className="text-muted">Revisado: {fechaHora(r.revisadoAt)}</p>
          <p className="text-muted">Cada cambio de estado queda en la Bitácora (acciones «activacion-…»). Nunca se muestra ninguna llave ni dirección.</p>
        </div>
      </Card>
      {r.piezas.map((p) => (
        <Card key={p.id} as="article" title={p.nombre} action={<Badge tone={TONO_ACTIVACION[p.estado]}>{NOMBRE_ESTADO_ACTIVACION[p.estado]}</Badge>}>
          <div className="space-y-3 text-sm" data-activacion-pieza={p.id} data-estado={p.estado}>
            <p>{p.resumen}</p>
            {p.falta && (
              <div className="rounded-xl border border-dashed p-3" data-activacion-falta>
                <p className="font-semibold text-heading">Lo que falta</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  {p.falta.split(' → ').map((paso, i) => <li key={i}>{paso}</li>)}
                </ol>
              </div>
            )}
            {p.datos.length > 0 && (
              <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
                {p.datos.map((d) => (
                  <div key={d.etiqueta} className="contents">
                    <dt className="text-muted">{d.etiqueta}</dt>
                    <dd className="min-w-0 break-words">{d.valor}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p>
              <a className="font-semibold text-link underline underline-offset-2" href={p.guiaUrl} target="_blank" rel="noopener noreferrer">
                Guía paso a paso
              </a>{' '}
              <span className="text-xs text-muted">({p.guia})</span>
            </p>
          </div>
        </Card>
      ))}
    </div>
  )
}

const FUENTE: Record<ConektaPlataforma['fuente'], string> = {
  app: 'Usando llaves guardadas en la app',
  entorno: 'Usando variables de entorno',
  ninguna: 'Sin llaves: ni guardadas en la app ni en las variables de entorno',
}

/** Llaves de la cuenta Conekta de EDUGRID (Mensaje 29): cobra la suscripción a las escuelas, nunca las colegiaturas. */
function TabConekta({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [estado, setEstado] = useState<ConektaPlataforma | null>(null)
  useEffect(() => {
    cuentaApi.plataformaConekta(token, pase).then(setEstado, onFallo)
  }, [token, pase, onFallo])
  const tras = (p: Promise<ConektaPlataforma>) => p.then((e) => (setEstado(e), e))
  if (!estado) return <LoadingState label="Cargando…" />
  return (
    <Card>
      <div className="space-y-4" data-conekta-plataforma>
        <section>
          <h2 className="text-lg font-bold text-heading">Cuenta Conekta de EDUGRID</h2>
          <p className="mt-1 text-sm text-muted">Cobra la suscripción a las escuelas. Las colegiaturas nunca pasan por aquí: cada escuela cobra con su propia cuenta.</p>
        </section>
        <div data-fuente={estado.fuente}>
          <Notice tone={estado.fuente === 'ninguna' ? 'aviso' : 'info'} icon="escudo">
            <strong>{FUENTE[estado.fuente]}.</strong>{' '}
            {estado.fuente === 'app'
              ? estado.hayEntorno
                ? 'Mandan sobre CONEKTA_PRIVATE_KEY y VITE_CONEKTA_PUBLIC_KEY. Si las borras, vuelven a mandar las variables de entorno.'
                : 'No hay variables de entorno de respaldo.'
              : estado.fuente === 'entorno'
                ? 'CONEKTA_PRIVATE_KEY y VITE_CONEKTA_PUBLIC_KEY del servidor. Si guardas llaves aquí, mandan sobre ellas.'
                : 'Guarda las llaves aquí o configúralas en las variables del servidor.'}
          </Notice>
        </div>
        <ConektaLlaves
          estado={estado}
          guardada={estado.fuente !== 'ninguna'}
          onGuardar={(pu, pr) => tras(cuentaApi.plataformaGuardar(token, pu, pr, pase))}
          onProbar={() => tras(cuentaApi.plataformaProbar(token, pase))}
          onBorrar={() => tras(cuentaApi.plataformaBorrar(token, pase))}
          textoBorrar={estado.fuente === 'app' ? 'Borrar llaves guardadas' : 'Borrar'}
          avisoBorrar={estado.hayEntorno ? 'Llaves de la app borradas. Ahora mandan las variables de entorno.' : 'Llaves borradas.'}
        />
        <p className="text-xs text-muted">Aquí solo se configuran las llaves. El cobro de la suscripción es otro paso.</p>
      </div>
    </Card>
  )
}

/**
 * Mensaje 67: comprobantes (CFDI 4.0) de la suscripción de todas las escuelas. Descargar XML/PDF de los timbrados,
 * reintentar los que quedaron en error (nunca un timbrado) y cancelar con motivo del SAT. Todo queda en la bitácora.
 */
function TabFacturas({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [datos, setDatos] = useState<{ estado: EstadoFacturacionPublico; comprobantes: CfdiPublico[] } | null>(null)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState('')
  const [cancelar, setCancelar] = useState<CfdiPublico | null>(null)
  const [motivo, setMotivo] = useState('02')
  const [sustituye, setSustituye] = useState('')
  const cargar = useCallback(() => cuentaApi.plataformaFacturas(token, pase).then(setDatos, onFallo), [token, pase, onFallo])
  useEffect(() => {
    void cargar()
  }, [cargar])
  const hacer = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setOcupado(id)
    setAviso('')
    setError('')
    try {
      await fn()
      setAviso(ok)
      await cargar()
    } catch (e) {
      if (pidePase(e)) onFallo(e)
      else setError(mensajeDe(e))
    } finally {
      setOcupado('')
    }
  }
  const descargar = (c: CfdiPublico, formato: 'xml' | 'pdf') =>
    hacer(c.id, async () => {
      const a = await cuentaApi.plataformaFacturaDescargar(token, pase, c.escuela!.id, c.id, formato)
      await saveFile(blobDeArchivo(a), a.nombre)
    }, `${formato.toUpperCase()} descargado.`)
  if (!datos) return <LoadingState label="Cargando facturas…" />
  const e = datos.estado
  return (
    <Card>
      <section className="grid gap-4" data-plataforma-facturas>
        <h2 className="text-lg font-bold text-heading">Facturas de la suscripción (CFDI 4.0)</h2>
        <Notice tone={e.lista ? (e.modo === 'sandbox' ? 'aviso' : 'exito') : 'info'} icon="escudo">
          <strong>Facturama · {e.modo === 'sandbox' ? 'sandbox (pruebas)' : 'producción'} · {e.lista ? 'lista' : e.configurada ? 'configurada, sin timbrar' : 'sin configurar'}.</strong> {e.aviso ?? ''}
        </Notice>
        {aviso && <div role="status"><Notice tone="exito" icon="check">{aviso}</Notice></div>}
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
        {datos.comprobantes.length ? (
          <Table caption="Comprobantes">
            <thead>
              <tr>
                <th className={TH}>Escuela</th>
                <th className={TH}>Licencia</th>
                <th className={TH}>Estado</th>
                <th className={TH}>UUID</th>
                <th className={TH}>Total</th>
                <th className={TH}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {datos.comprobantes.map((c) => (
                <tr key={c.id} data-cfdi={c.estado}>
                  <td className={TD}>{c.escuela?.nombre}</td>
                  <td className={TD}>{c.licenciaFolio}</td>
                  <td className={TD}>
                    <Badge tone={TONO_ESTADO_CFDI[c.estado]}>{ETIQUETA_ESTADO_CFDI[c.estado]}</Badge> {c.modo === 'sandbox' && <Badge tone="info">Sandbox</Badge>}
                    {c.error && <span className="mt-1 block text-xs text-muted">{c.error.tipo}: {c.error.texto}</span>}
                    {c.cancelacion && <span className="mt-1 block text-xs text-muted">Motivo {c.cancelacion.motivo} · {c.cancelacion.estado}</span>}
                    <span className="block text-xs text-muted">Intentos: {c.intentos}</span>
                  </td>
                  <td className={`${TD} font-mono text-xs`}>{c.uuid ?? '—'}</td>
                  <td className={TD}>${c.total.toFixed(2)}</td>
                  <td className={TD}>
                    <div className="flex flex-wrap gap-2">
                      {c.descargable && (
                        <>
                          <Button variant="secundario" disabled={ocupado === c.id} onClick={() => void descargar(c, 'pdf')}>PDF</Button>
                          <Button variant="secundario" disabled={ocupado === c.id} onClick={() => void descargar(c, 'xml')}>XML</Button>
                        </>
                      )}
                      {(c.estado === 'error' || c.estado === 'sin-datos' || c.estado === 'no-configurado') && (
                        <Button variant="secundario" disabled={ocupado === c.id} onClick={() => void hacer(c.id, () => cuentaApi.plataformaFacturaReintentar(token, pase, c.escuela!.id, c.id), 'Reintento hecho.')} data-reintentar-cfdi>
                          Reintentar timbrado
                        </Button>
                      )}
                      {(c.estado === 'timbrado' || c.estado === 'cancelacion-en-proceso') && (
                        <Button variant="peligro" disabled={ocupado === c.id} onClick={() => { setMotivo('02'); setSustituye(''); setCancelar(c) }} data-cancelar-cfdi>Cancelar</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="text-sm text-muted">Todavía no hay comprobantes.</p>
        )}
      </section>
      <Modal open={Boolean(cancelar)} onClose={() => setCancelar(null)} title="Cancelar CFDI">
        <div className="grid gap-3">
          <p className="text-sm">La cancelación se manda al SAT por medio de Facturama y queda en la bitácora. No se puede deshacer.</p>
          <Field label="Motivo del SAT">
            {(id) => (
              <Select id={id} value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                {Object.entries(MOTIVOS_CANCELACION_SAT).map(([k, n]) => (
                  <option key={k} value={k}>{k} · {n}</option>
                ))}
              </Select>
            )}
          </Field>
          {motivo === '01' && <Field label="UUID del comprobante que lo sustituye">{(id) => <Input id={id} value={sustituye} onChange={(e) => setSustituye(e.target.value)} />}</Field>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="peligro"
              disabled={!cancelar || ocupado === cancelar.id}
              onClick={() => {
                const c = cancelar!
                setCancelar(null)
                void hacer(c.id, () => cuentaApi.plataformaFacturaCancelar(token, pase, c.escuela!.id, c.id, motivo, sustituye), 'Cancelación enviada.')
              }}
            >
              Sí, cancelar
            </Button>
            <Button variant="secundario" onClick={() => setCancelar(null)}>No</Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}

/**
 * Mensaje 62: la demo pública es de solo lectura para visitantes; solo aquí, con el segundo factor, se vuelve a
 * cargar su semilla (por ejemplo, después de una actualización de los datos de ejemplo). Queda en la bitácora.
 */
function TabDemo({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [confirmar, setConfirmar] = useState(false)
  const [estado, setEstado] = useState<'' | 'ocupado' | 'listo'>('')
  const [error, setError] = useState('')
  const restablecer = async () => {
    setEstado('ocupado')
    setError('')
    try {
      await cuentaApi.plataformaDemoRestablecer(token, pase)
      setEstado('listo')
      setConfirmar(false)
    } catch (e) {
      setEstado('')
      if (pidePase(e)) onFallo(e)
      else setError(mensajeDe(e))
    }
  }
  return (
    <Card>
      <section className="grid gap-3" aria-labelledby="demo-publica" data-plataforma-demo>
        <h2 id="demo-publica" className="text-lg font-bold text-heading">Demo pública</h2>
        <p className="text-sm text-muted">Las personas que visitan la demo solo pueden consultar: el servidor no guarda sus cambios. Aquí puedes volver a cargar los datos de ejemplo del Colegio Demo.</p>
        {estado === 'listo' && <div role="status"><Notice tone="exito" icon="check">Listo: el Colegio Demo volvió a sus datos de ejemplo.</Notice></div>}
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
        {confirmar ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar">
            <span className="text-sm font-semibold text-heading">Se borran los datos actuales de la demo. ¿Continuar?</span>
            <Button variant="secundario" onClick={() => setConfirmar(false)}>Cancelar</Button>
            <Button variant="peligro" disabled={estado === 'ocupado'} onClick={() => void restablecer()}>{estado === 'ocupado' ? 'Restableciendo…' : 'Sí, restablecer'}</Button>
          </div>
        ) : (
          <Button variant="secundario" className="w-fit" onClick={() => { setEstado(''); setConfirmar(true) }}>Restablecer datos de la demo</Button>
        )}
      </section>
    </Card>
  )
}

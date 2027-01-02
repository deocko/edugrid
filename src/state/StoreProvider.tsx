import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { contrasteAlto, suscribirAccesibilidad } from '../lib/accesibilidad'
import { ApiRepository, apiUrl } from '../data/apiAdapter'
import { anotarPorCerrar } from '../data/llaveSesion'
import { cerrarPendientes, cuentaApi, ErrorApi, guardarSesion, leerSesionGuardada, SESION_TERMINADA } from '../data/cuenta'
import { ROL_DE_PERFIL, type SesionPublica } from '../data/cuentaTipos'
import { LocalStorageRepository } from '../data/localAdapter'
import type { EdugridRepository } from '../data/repository'
import type { Database, Session } from '../data/types'
import { nowISO, uid, usarFechaReal } from '../lib/format'
import { apagarAlSalir, EVENTO_RENOVAR, sincronizarPush } from '../lib/push'
import { userKey } from '../lib/scope'
import { PRODUCTO_PREDETERMINADO } from '../lib/productos'
import { bloqueoTotal } from '../lib/campusPrueba'
import type { muestraDeGiro } from '../lib/giroDemo'
import { guardarIADemo } from '../lib/iaDemo'
import { datosDemo, guardarCampusDemo, leerCampusDemo, productoDemo, type SemillaDemo } from '../lib/demoCampus'
import { cargarSemillaDemo } from '../data/semilla'
import { StoreContext, type AuditInput, type StoreValue, type ThemeChoice } from './context'
import { giroDe, guardarGiroDemo, leerGiroDemo, type Giro } from '../lib/giro'
import { avisaGiro, fijarEscuela, prepararGiro } from '../lib/traductor'

const SESSION_KEY = 'edugrid.demo.sesion'
const THEME_KEY = 'edugrid.tema'

const readSession = (): Session | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

const writeDemoSession = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* sin almacenamiento */
  }
}

const readTheme = (): ThemeChoice => {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === 'claro' || t === 'oscuro' ? t : 'sistema'
  } catch {
    return 'sistema'
  }
}

/** La sesión de la app (rol + ficha) que corresponde al perfil elegido de una cuenta real. */
const sesionDeCuenta = (c: SesionPublica | null): Session | null =>
  c?.perfil
    ? {
        role: ROL_DE_PERFIL[c.perfil.tipo],
        personId: c.perfil.referencia,
        name: c.perfil.nombre || c.usuario.nombre,
        // Mensaje 47: con cuenta de la escuela existe el campus virtual (en la demo pública, no).
        conCuenta: true,
        // Personal con rol (Mensaje 22): el menú y las rutas se limitan a sus áreas.
        ...(c.rol ? { permisos: c.rol.permisos, rolNombre: c.rol.nombre } : {}),
        // Mensaje 48: qué contrató la escuela decide el menú, la pestaña Campus y las rutas que se abren.
        producto: c.escuela.producto ?? PRODUCTO_PREDETERMINADO,
      }
    : null

export function StoreProvider({ children, repository }: { children: ReactNode; repository?: EdugridRepository }) {
  /** Cuenta real (correo y contraseña). Si no hay, la app es el Colegio Demo. */
  const [cuenta, setCuenta] = useState<SesionPublica | null>(() => (repository ? null : leerSesionGuardada()))
  const [demoSession, setDemoSession] = useState<Session | null>(readSession)
  /** La pantalla «Ver demo» pide los datos demo aunque todavía no haya sesión. */
  const [demoPedida, setDemoPedida] = useState(false)
  const sesionCuenta = useMemo(() => sesionDeCuenta(cuenta), [cuenta])
  // Mensaje 48: el Colegio Demo es solo gestión. Mensaje 53: salvo que se prenda el interruptor «Campus virtual»,
  // que cambia solo el producto de esta sesión demo (base ↔ ambos) en este navegador; nada se guarda en la base.
  const [campusDemo, setCampusDemo] = useState(leerCampusDemo)
  const sesionDemo = useMemo<Session | null>(
    () => (demoSession ? { ...demoSession, producto: productoDemo(campusDemo), ...(campusDemo ? { campusDemo: true } : {}) } : null),
    [demoSession, campusDemo],
  )
  const session = cuenta ? sesionCuenta : sesionDemo
  const necesitaDatos = !!session || demoPedida
  const [status, setStatus] = useState<StoreValue['status']>(necesitaDatos ? 'cargando' : 'sin-datos')
  const [error, setError] = useState<string | null>(null)
  const [db, ponDb] = useState<Database | null>(null)
  // Mensaje 125: si la escuela no es escolar, primero llega su vocabulario y luego se muestran sus datos.
  const setDb = useCallback((d: Database | null) => {
    const espera = prepararGiro(d)
    if (espera) return espera.then(() => ponDb(d))
    ponDb(d)
  }, [])
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme)
  /** Aviso cuando un cambio no se pudo guardar (por ejemplo, sin internet con la base de datos en línea). */
  const [saveError, setSaveError] = useState<string | null>(null)
  const auditarEntrada = useRef<string | null>(null)
  const pedirDemo = useCallback(() => setDemoPedida(true), [])

  const token = cuenta?.token ?? null
  // Con una API configurada los datos viven en la base de datos; si no, en este navegador.
  // Cada cuenta real tiene su propio repositorio (su escuela); sin cuenta, el del Colegio Demo.
  const repo = useMemo<EdugridRepository>(() => {
    if (repository) return repository
    const api = apiUrl()
    return api ? new ApiRepository(api, 60_000, token) : new LocalStorageRepository()
  }, [repository, token])

  useEffect(() => usarFechaReal(!!token), [token])

  // Mensaje 107: si alguien cerró su sesión sin internet, se termina de cerrar en el servidor en cuanto se pueda.
  useEffect(() => {
    cerrarPendientes()
    window.addEventListener('online', cerrarPendientes)
    return () => window.removeEventListener('online', cerrarPendientes)
  }, [])

  const salirLocal = useCallback(() => {
    guardarSesion(null)
    setCuenta(null)
    setDb(null)
  }, [setDb])

  // D9: cualquier consulta de cuenta que responda 401 (por ejemplo, le quitaron el rol) cierra la sesión aquí.
  useEffect(() => {
    window.addEventListener(SESION_TERMINADA, salirLocal)
    return () => window.removeEventListener(SESION_TERMINADA, salirLocal)
  }, [salirLocal])

  const actualizarCuenta = useCallback((c: SesionPublica) => {
    guardarSesion(c)
    setCuenta(c)
  }, [])

  const writeAudit = useCallback(
    async (s: Session | null, a: AuditInput, r: EdugridRepository = repo) => {
      if (!s) return
      await r.insert('audit', [
        { id: uid('lg'), at: nowISO(), actorKey: `${s.role}:${s.personId}`, actorName: s.name, role: s.role, action: a.action, detail: a.detail, kind: a.kind ?? 'cambio' },
      ])
    },
    [repo],
  )

  // Carga los datos de la escuela de la sesión (o los del Colegio Demo).
  // Mensaje 54: con prueba de campus registrada, al terminar la prueba de la gestión se siguen cargando los datos del campus.
  const vencida = bloqueoTotal(cuenta)
  useEffect(() => {
    if (!necesitaDatos || vencida) {
      setStatus('sin-datos')
      return
    }
    let alive = true
    setStatus('cargando')
    setDb(null)
    ;(async () => {
      try {
        // Mensaje 96: los datos se piden al mismo tiempo que la revisión de la sesión, no después: el servidor revisa la
        // sesión en las dos, y en frío cada una tarda cerca de un segundo en despertar.
        const datos = repo.snapshot()
        datos.catch(() => undefined)
        if (token) {
          // Revisa que la sesión siga viva y trae los días de prueba al día.
          const fresca = await cuentaApi.sesion(token)
          if (!alive) return
          actualizarCuenta(fresca)
          if (bloqueoTotal(fresca)) return
        }
        const snap = await datos
        if (!alive) return
        await prepararGiro(snap)
        if (!alive) return
        setDb(snap)
        setStatus('listo')
        const entrada = auditarEntrada.current
        auditarEntrada.current = null
        const s = token ? sesionDeCuenta(leerSesionGuardada()) : null
        if (entrada && s) void writeAudit(s, { action: 'Inició sesión', detail: entrada, kind: 'acceso' }, repo).then(() => repo.snapshot().then((d) => (alive ? setDb(d) : undefined)))
      } catch (e) {
        if (!alive) return
        if (e instanceof ErrorApi && e.estado === 401) return salirLocal()
        setError(e instanceof Error ? e.message : 'Error desconocido')
        setStatus('error')
      }
    })()
    return () => {
      alive = false
    }
    // La sesión se vuelve a revisar solo cuando cambia el token o el repositorio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, necesitaDatos, vencida])

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      // Mensaje 41: el contraste alto de accesibilidad siempre usa fondo oscuro con texto claro.
      const dark = contrasteAlto() || theme === 'oscuro' || (theme === 'sistema' && media.matches)
      const raiz = document.documentElement
      if (raiz.classList.contains('dark') === dark) return
      // Mensaje 90: todo cambia de tema en el mismo cuadro; sin esto, lo que tiene transición de color (interruptores,
      // botones) se quedaba un momento en el tema anterior.
      raiz.classList.add('cambiando-tema')
      raiz.classList.toggle('dark', dark)
      requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove('cambiando-tema')))
    }
    apply()
    media.addEventListener('change', apply)
    const quitar = suscribirAccesibilidad(apply)
    return () => {
      media.removeEventListener('change', apply)
      quitar()
    }
  }, [theme])

  const refresh = useCallback(async () => setDb(await repo.snapshot()), [repo, setDb])

  // Adaptador en línea: datos nuevos que llegan por detrás, guardados que fallaron,
  // sesión que expiró o prueba que terminó.
  useEffect(() => {
    return repo.suscribir?.((e) => {
      if (e.tipo === 'sesion') return salirLocal()
      if (e.tipo === 'prueba') {
        if (token) void cuentaApi.sesion(token).then(actualizarCuenta).catch(() => undefined)
        return
      }
      if (e.tipo === 'error') setSaveError(e.mensaje)
      void repo.snapshot().then(setDb)
    })
  }, [repo, token, salirLocal, actualizarCuenta, setDb])

  // Mensaje 69: al entrar (y cuando el navegador cambia la suscripción) se revisa el push de esta persona en este
  // dispositivo y se renueva si venció. Nunca pide permiso: solo si ya lo había activado aquí.
  const escuelaId = cuenta?.escuela.id ?? ''
  const usuarioPush = cuenta && session ? userKey(session) : ''
  useEffect(() => {
    if (!token || !escuelaId || !usuarioPush) return
    const revisar = () => void sincronizarPush(token, escuelaId, usuarioPush).catch(() => undefined)
    revisar()
    window.addEventListener(EVENTO_RENOVAR, revisar)
    return () => window.removeEventListener(EVENTO_RENOVAR, revisar)
  }, [token, escuelaId, usuarioPush])

  // Mensaje 53: la demo ve sus datos sin nada del campus, o con el campus de muestra si el interruptor está prendido.
  // Mensaje 96: el campus de muestra viene en la semilla, que se descarga aparte. Al prender el interruptor primero se
  // baja y luego se prende (la pantalla sigue a la vista); si la demo se abre con él ya prendido, se espera como a los datos.
  const [semilla, setSemilla] = useState<SemillaDemo | null>(null)
  const campusPedido = useRef(campusDemo)
  const cambiarCampusDemo = useCallback((prendido: boolean) => {
    campusPedido.current = prendido
    const aplicar = (valor: boolean) => {
      guardarCampusDemo(valor)
      setCampusDemo(valor)
    }
    if (!prendido) return aplicar(false)
    cargarSemillaDemo().then(
      (s) => {
        if (!campusPedido.current) return
        setSemilla(s)
        aplicar(true)
      },
      () => {
        aplicar(false)
        setSaveError('No se pudo abrir el campus de muestra. Revisa tu internet e intenta de nuevo.')
      },
    )
  }, [])
  const faltaSemilla = !!sesionDemo && !cuenta && campusDemo && !semilla
  useEffect(() => {
    if (faltaSemilla) cambiarCampusDemo(true)
  }, [faltaSemilla, cambiarCampusDemo])
  // Mensaje 125: en la demo el giro cambia solo en este navegador, con categorías, grupos y avances de muestra. Primero se
  // descarga (vocabulario y muestra) y luego se cambia, para que la pantalla siga a la vista.
  const [giroDemo, setGiroDemo] = useState<Giro | null>(leerGiroDemo)
  const [muestraGiro, setMuestraGiro] = useState<typeof muestraDeGiro | null>(null)
  const cambiarGiroDemo = useCallback(async (g: Giro) => {
    const nuevo = g.tipo === 'escolar' ? null : g
    if (nuevo) {
      try {
        const [m] = await Promise.all([import('../lib/giroDemo'), prepararGiro({ meta: { giro: nuevo } })])
        setMuestraGiro(() => m.muestraDeGiro)
      } catch {
        // Sin internet: la demo se queda en el giro escolar en vez de esperar para siempre.
        setGiroDemo(null)
        setSaveError('No se pudo cambiar el giro de la demo. Revisa tu internet e intenta de nuevo.')
        return
      }
    }
    guardarGiroDemo(nuevo)
    setGiroDemo(nuevo)
  }, [])
  const faltaMuestraGiro = !cuenta && necesitaDatos && !!giroDemo && !muestraGiro
  useEffect(() => {
    if (faltaMuestraGiro && giroDemo) void cambiarGiroDemo(giroDemo)
  }, [faltaMuestraGiro, giroDemo, cambiarGiroDemo])
  const dbVisible = useMemo(() => {
    if (!db || cuenta) return db
    const demo = datosDemo(db, campusDemo, semilla)
    return giroDemo && muestraGiro ? muestraGiro(demo, giroDemo) : demo
  }, [db, cuenta, campusDemo, semilla, giroDemo, muestraGiro])
  // Mensaje 117: con la app en inglés, lo que escribió la escuela se queda como está. Mensaje 125: y su giro da el vocabulario.
  fijarEscuela(dbVisible)
  const giro = giroDe(dbVisible?.meta)
  const claveGiro = `${giro.tipo}:${giro.subtipo ?? ''}`
  useLayoutEffect(avisaGiro, [claveGiro])
  const sesionVisible = useMemo(() => (session && giro.tipo !== 'escolar' ? { ...session, giro: giro.tipo } : session), [session, giro.tipo])

  const value = useMemo<StoreValue>(
    () => ({
      status: (faltaSemilla || faltaMuestraGiro) && status === 'listo' ? 'cargando' : status,
      error,
      db: dbVisible,
      repo,
      session: sesionVisible,
      esDemo: !cuenta,
      cuenta,
      theme,
      setTheme: (t) => {
        setThemeState(t)
        try {
          localStorage.setItem(THEME_KEY, t)
        } catch {
          /* sin almacenamiento */
        }
      },
      pedirDemo,
      login: async (s) => {
        if (cuenta) void cuentaApi.cerrar(cuenta.token).catch(() => undefined)
        guardarSesion(null)
        setCuenta(null)
        setDemoSession(s)
        writeDemoSession(s)
        await writeAudit(s, { action: 'Inició sesión', detail: 'Acceso demo sin contraseña', kind: 'acceso' })
        await refresh()
      },
      entrarConCuenta: (c, detalle = 'Con correo y contraseña') => {
        writeDemoSession(null)
        setDemoSession(null)
        setDemoPedida(false)
        auditarEntrada.current = detalle
        actualizarCuenta(c)
      },
      actualizarCuenta,
      cambiarPerfil: async (perfilId) => {
        if (!cuenta) return
        actualizarCuenta(await cuentaApi.perfil(cuenta.token, perfilId))
      },
      logout: () => {
        if (cuenta) {
          anotarPorCerrar(cuenta.token, true)
          void writeAudit(session, { action: 'Cerró sesión', detail: '', kind: 'acceso' })
            .then(() => repo.confirmar?.())
            .catch(() => undefined)
            // Mensaje 28: apaga el push de esta persona en este dispositivo antes de cerrar la sesión.
            .then(() => (session ? apagarAlSalir(cuenta.token, cuenta.escuela.id, userKey(session)) : undefined))
            .finally(() => void cuentaApi.cerrar(cuenta.token).catch(() => undefined))
          salirLocal()
          return
        }
        void writeAudit(session, { action: 'Cerró sesión', detail: '', kind: 'acceso' })
        setDemoSession(null)
        writeDemoSession(null)
      },
      act: async (fn, audit) => {
        try {
          await fn(repo)
          if (audit) await writeAudit(session, audit)
          // Con base de datos en línea, espera a que el servidor confirme (un solo lote).
          await repo.confirmar?.()
          setSaveError(null)
        } catch (e) {
          setSaveError(e instanceof Error ? e.message : 'Error desconocido')
          await refresh().catch(() => undefined)
          throw e
        }
        await refresh()
      },
      log: async (audit) => {
        await writeAudit(session, audit)
        await refresh()
      },
      resetDemo: async () => {
        await repo.reset()
        // Mensaje 53: restablecer la demo también apaga el campus (vuelve a «Gestión escolar»).
        cambiarCampusDemo(false)
        void cambiarGiroDemo({ tipo: 'escolar' })
        guardarIADemo(false)
        await refresh()
      },
      campusDemo: !cuenta && campusDemo,
      cambiarCampusDemo: (prendido) => {
        if (!cuenta) cambiarCampusDemo(prendido)
      },
      cambiarGiroDemo: (g) => {
        if (!cuenta) void cambiarGiroDemo(g)
      },
    }),
    // `session` se deriva de cuenta y demoSession.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, faltaSemilla, faltaMuestraGiro, cambiarGiroDemo, error, dbVisible, sesionVisible, repo, cuenta, demoSession, sesionDemo, campusDemo, cambiarCampusDemo, theme, refresh, writeAudit, salirLocal, actualizarCuenta, pedirDemo],
  )

  return (
    <StoreContext.Provider value={value}>
      {children}
      {saveError && (
        <div role="alert" className="fixed inset-x-3 bottom-24 z-[60] mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-red-700 p-4 text-sm text-white shadow-lg lg:bottom-6">
          <p className="flex-1">
            <strong className="block">No se guardó el cambio</strong>
            {saveError}
          </p>
          <button type="button" className="rounded-lg px-2 py-1 font-semibold underline" onClick={() => setSaveError(null)}>
            Cerrar
          </button>
        </div>
      )}
    </StoreContext.Provider>
  )
}

// Mensaje 86 — volver siempre a donde estabas.
// Cada entrada del historial (location.key) recuerda, solo en memoria de esta pestaña, la posición de
// desplazamiento, los filtros y pestañas de la pantalla, y la tarjeta que se tocó. Al regresar (botón «Volver»,
// atrás del navegador o gesto del celular) la pantalla vuelve igual. Nada se guarda en el dispositivo.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

interface Recuerdo {
  y: number
  /** Dirección de la última tarjeta tocada: al volver, el teclado y el lector de pantalla siguen ahí. */
  tarjeta?: string
  estado: Record<string, unknown>
}

const MAXIMO = 60
const memoria = new Map<string, Recuerdo>()
/** Nombre de la pantalla en cada lugar del historial, para decir «Volver a …». */
const nombres = new Map<number, string>()
let duenio = ''

export function recuerdoDe(key: string): Recuerdo {
  let r = memoria.get(key)
  if (!r) {
    r = { y: 0, estado: {} }
    memoria.set(key, r)
    if (memoria.size > MAXIMO) memoria.delete(memoria.keys().next().value!)
  }
  return r
}

/** Otra persona entró en este navegador: lo recordado de la anterior se olvida. */
export function recordarPara(usuario: string) {
  if (duenio === usuario) return
  duenio = usuario
  memoria.clear()
  nombres.clear()
}

/** Lugar de la pantalla actual en el historial de la app (null si se llegó escribiendo la dirección). */
export const lugarActual = (): number | null => {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx
  return typeof idx === 'number' ? idx : null
}

export const nombrarPantalla = (nombre: string) => {
  const i = lugarActual()
  if (i !== null) nombres.set(i, nombre)
}
export const nombreAnterior = (): string | undefined => {
  const i = lugarActual()
  return i ? nombres.get(i - 1) : undefined
}

/**
 * Como useState, pero al regresar a esta pantalla conserva el valor que tenía (filtros, pestaña, grupo elegido…).
 * `nombre` distingue los valores de una misma pantalla.
 */
export function useEstadoPantalla<T>(nombre: string, inicial: T | (() => T)) {
  const { key } = useLocation()
  const guardado = (k: string) => {
    const e = memoria.get(k)?.estado
    return e && nombre in e ? { valor: e[nombre] as T } : null
  }
  const [valor, setValor] = useState<T>(() => {
    const g = guardado(key)
    return g ? g.valor : typeof inicial === 'function' ? (inicial as () => T)() : inicial
  })
  // Regresar dentro de la misma pantalla (por ejemplo ?vista=…) también recupera su valor.
  const [llave, setLlave] = useState(key)
  if (llave !== key) {
    setLlave(key)
    const g = guardado(key)
    if (g) setValor(g.valor)
  }
  useEffect(() => {
    recuerdoDe(key).estado[nombre] = valor
  }, [key, nombre, valor])
  return [valor, setValor] as const
}

// ───────────── Ventanas: «atrás» cierra la ventana abierta, no la pantalla ─────────────

const ventanas: { cerrar: () => void; lugar: number | null }[] = []
let lugar: number | null = null
let regresando: (() => void) | null = null

/** El marco de la app dice en qué lugar del historial está (null fuera de la app con sesión). */
export const fijarLugar = (i: number | null) => {
  lugar = i
}

/** Registra una ventana abierta; devuelve cómo quitarla. */
export function registrarVentana(cerrar: () => void) {
  const ventana = { cerrar, lugar: lugarActual() }
  ventanas.push(ventana)
  return () => {
    const i = ventanas.indexOf(ventana)
    if (i >= 0) ventanas.splice(i, 1)
  }
}

/** Mientras `abierta`, el botón o gesto de atrás la cierra y se queda en la misma pantalla. */
export function useAtrasCierra(abierta: boolean, cerrar: () => void) {
  const ultimo = useRef(cerrar)
  useEffect(() => {
    ultimo.current = cerrar
  })
  useEffect(() => (abierta ? registrarVentana(() => ultimo.current()) : undefined), [abierta])
}

// Va antes que el enrutador (main.tsx lo carga primero): si hay una ventana abierta, el paso atrás se deshace y la
// ventana se cierra. El enrutador no se entera, así que la pantalla no cambia ni pierde lo escrito.
if (typeof window !== 'undefined')
  window.addEventListener(
    'popstate',
    (e) => {
      // Dirección escrita a mano o liga «#/…»: el navegador agrega el paso sin numerarlo; se numera antes de que el
      // enrutador lo lea, para que «Volver» y lo recordado funcionen igual.
      if (lugarActual() === null)
        window.history.replaceState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx: (lugar ?? 0) + 1 }, '')
      if (regresando) {
        const cerrar = regresando
        regresando = null
        e.stopImmediatePropagation()
        cerrar()
        return
      }
      // Solo cuenta la ventana de esta pantalla, no la de una que se está yendo.
      const ventana = ventanas.at(-1)
      const cerrar = ventana?.lugar === lugar ? ventana?.cerrar : undefined
      const destino = lugarActual()
      if (!cerrar || lugar === null || destino === null || destino >= lugar) return
      e.stopImmediatePropagation()
      regresando = cerrar
      window.history.go(lugar - destino)
    },
    true,
  )

// ───────────── Abrir una liga desde fuera de React (notificación push) ─────────────

let abrir: ((liga: string) => void) | null = null
export const fijarNavegacion = (f: ((liga: string) => void) | null) => {
  abrir = f
}
/** Abre la liga con el enrutador, para que «atrás» regrese a la pantalla anterior; sin sesión abierta, por la dirección. */
export const abrirLiga = (liga: string) => {
  if (abrir) abrir(liga)
  else window.location.hash = liga
}

// ───────────── Posición de desplazamiento y foco ─────────────

/** Lo que tarda como máximo una pantalla en volver a tener su alto (se descarga al abrirla). */
const ESPERA_ALTO = 3000

/**
 * Para el marco de la app: al abrir una pantalla se empieza arriba; al regresar, en el punto donde se quedó. Cambiar
 * una pestaña o un filtro de la misma pantalla no mueve la página.
 */
export function useDesplazamiento(nombreInicio: string | null) {
  const { key, pathname } = useLocation()
  const tipo = useNavigationType()
  const rutaAntes = useRef<string | null>(null)
  useLayoutEffect(() => {
    const i = lugarActual()
    fijarLugar(i)
    if (i !== null) {
      if (nombreInicio) nombres.set(i, nombreInicio)
      else if (tipo !== 'POP') nombres.delete(i)
    }
  }, [key, tipo, nombreInicio])
  useEffect(() => () => fijarLugar(null), [])
  useLayoutEffect(() => {
    const mismaPantalla = rutaAntes.current === pathname
    rutaAntes.current = pathname
    const recuerdo = recuerdoDe(key)
    const meta = tipo === 'POP' ? recuerdo.y : mismaPantalla ? window.scrollY : 0
    let restaurando = true
    let cuadro = 0
    const limite = performance.now() + ESPERA_ALTO
    const terminar = () => {
      restaurando = false
      cancelAnimationFrame(cuadro)
    }
    const colocar = () => {
      if (!restaurando) return
      const alcanza = document.documentElement.scrollHeight - window.innerHeight >= meta - 1
      window.scrollTo({ top: meta, left: 0, behavior: 'instant' })
      if (alcanza || performance.now() > limite) {
        restaurando = false
        const tarjeta = tipo === 'POP' ? recuerdo.tarjeta : undefined
        const enlace = tarjeta && [...document.querySelectorAll<HTMLElement>('#contenido a[href]')].find((a) => a.getAttribute('href') === tarjeta)
        if (enlace) enlace.focus({ preventScroll: true })
        else if (!mismaPantalla && tipo === 'PUSH' && document.activeElement === document.body) document.getElementById('contenido')?.focus({ preventScroll: true })
        return
      }
      cuadro = requestAnimationFrame(colocar)
    }
    colocar()
    const guardar = () => {
      if (!restaurando) recuerdo.y = window.scrollY
    }
    // Con teclado (Enter en una tarjeta), al volver el foco regresa a la misma tarjeta.
    const alAbrir = (e: MouseEvent) => {
      const a = e.detail === 0 && e.target instanceof Element ? e.target.closest('#contenido a[href]') : null
      recuerdo.tarjeta = a?.getAttribute('href') ?? undefined
    }
    window.addEventListener('scroll', guardar, { passive: true })
    window.addEventListener('wheel', terminar, { passive: true })
    window.addEventListener('touchstart', terminar, { passive: true })
    window.addEventListener('keydown', terminar)
    document.addEventListener('click', alAbrir, true)
    return () => {
      terminar()
      window.removeEventListener('scroll', guardar)
      window.removeEventListener('wheel', terminar)
      window.removeEventListener('touchstart', terminar)
      window.removeEventListener('keydown', terminar)
      document.removeEventListener('click', alAbrir, true)
    }
  }, [key, pathname, tipo])
}

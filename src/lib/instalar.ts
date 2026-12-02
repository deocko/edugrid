// Mensaje 25: instalar EDUGRID en el celular (PWA).
// El navegador avisa una sola vez que la app se puede instalar (beforeinstallprompt, Chrome/Android),
// casi siempre antes de entrar. Por eso el aviso se escucha aquí desde que carga la página y se guarda
// para cuando la burbuja lo necesite, ya con la sesión iniciada. iOS no tiene ese evento: ahí la
// burbuja explica «Compartir → Agregar a inicio».
// Todo es por origen: el manifiesto usa rutas relativas, así que funciona igual en
// <escuela>.edugrid.mx que en edugrid.mx (cada origen se instala por separado).

/** Evento de Chrome para instalar (no está en los tipos del DOM). */
export interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

/** Clave en localStorage: { cerradaHasta?: ISO, instalada?: true }. */
export const CLAVE_INSTALAR = 'edugrid.instalarApp'
export const DIAS_SIN_MOSTRAR = 7

interface Guardado {
  cerradaHasta?: string
  instalada?: boolean
}

let evento: EventoInstalar | null = null
/** Cerrada en esta visita (no vuelve hasta recargar, aunque cambie de pantalla). */
let cerradaEnSesion = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((fn) => fn())

export function alCambiar(fn: () => void): () => void {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

export const eventoInstalar = () => evento

function leer(): Guardado {
  try {
    return (JSON.parse(localStorage.getItem(CLAVE_INSTALAR) ?? '{}') as Guardado) ?? {}
  } catch {
    return {}
  }
}

function guardar(g: Guardado) {
  try {
    localStorage.setItem(CLAVE_INSTALAR, JSON.stringify(g))
  } catch {
    /* sin almacenamiento: solo vale para esta visita */
  }
}

/** ¿Ya corre como app instalada? (Android/escritorio: display-mode; iOS: navigator.standalone). */
export function yaInstalada(): boolean {
  if (typeof window === 'undefined') return false
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios || window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches
}

/** iPhone o iPad (incluye el iPad que se presenta como Mac). */
export function esIos(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

/** Mismo criterio que el menú móvil de la app (barra de abajo, oculta desde lg = 1024 px). */
export const CONSULTA_MOVIL = '(max-width: 1023.98px)'

export function puedeMostrarse(ahora = new Date()): boolean {
  if (cerradaEnSesion || yaInstalada()) return false
  const g = leer()
  if (g.instalada) return false
  return !(g.cerradaHasta && new Date(g.cerradaHasta) > ahora)
}

/** La X: no vuelve en esta visita ni en los siguientes 7 días. */
export function cerrar(ahora = new Date()) {
  cerradaEnSesion = true
  guardar({ ...leer(), cerradaHasta: new Date(ahora.getTime() + DIAS_SIN_MOSTRAR * 86_400_000).toISOString() })
  avisar()
}

function marcarInstalada() {
  evento = null
  guardar({ ...leer(), instalada: true })
  avisar()
}

/** «Instalar»: abre el diálogo del sistema. Si la persona acepta, la burbuja no vuelve nunca. */
export async function instalar(): Promise<'accepted' | 'dismissed' | 'sin-evento'> {
  const e = evento
  if (!e) return 'sin-evento'
  // El evento solo sirve una vez: después de prompt() Chrome manda otro si vuelve a ser instalable.
  evento = null
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') marcarInstalada()
  else avisar()
  return outcome
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Sin la mini barra de Chrome: la burbuja de EDUGRID ofrece instalar después de entrar.
    e.preventDefault()
    evento = e as EventoInstalar
    avisar()
  })
  window.addEventListener('appinstalled', marcarInstalada)
}

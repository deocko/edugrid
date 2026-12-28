// Service worker sencillo: guarda en caché la app para que abra sin conexión.
const CACHE = 'edugrid-v4'
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icons/icon-192.png'])))
  self.skipWaiting()
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})
// Tope de archivos con huella guardados: una versión usa cerca de 100; los más viejos son de versiones pasadas.
const TOPE_ARCHIVOS = 250
async function traerArchivo(cache, req) {
  const res = await fetch(req)
  if (res.ok) {
    cache
      .put(req, res.clone())
      .then(() => cache.keys())
      .then((claves) => {
        const archivos = claves.filter((k) => k.url.includes('/assets/'))
        return Promise.all(archivos.slice(0, Math.max(0, archivos.length - TOPE_ARCHIVOS)).map((k) => cache.delete(k)))
      })
      .catch(() => undefined)
  }
  return res
}
self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  // Los datos de la API siempre se piden al servidor: nunca se guardan en caché.
  if (url.pathname.startsWith('/api/')) return
  // Mensaje 70: la página (index.html) siempre se revalida con el servidor, sin la caché HTTP del
  // navegador, para que una versión publicada llegue en la siguiente apertura. Los archivos con
  // huella (assets/*-hash.js) sí pueden venir de la caché: su nombre cambia con cada versión.
  const pagina = req.mode === 'navigate'
  // Mensaje 96: los archivos con huella nunca cambian de contenido: si ya están aquí se usan sin ir a la red. Una
  // versión nueva trae otros nombres, así que la actualización automática sigue igual.
  if (!pagina && url.pathname.includes('/assets/')) {
    event.respondWith(caches.open(CACHE).then((c) => c.match(req).then((guardado) => guardado || traerArchivo(c, req))))
    return
  }
  event.respondWith(
    fetch(pagina ? new Request(req, { cache: 'no-cache' }) : req)
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))),
  )
})

// ── Mensaje 28: notificaciones push ─────────────────────────────────────────────
// El servidor manda solo título, cuerpo y liga de una notificación que ya existe en la app
// (más su id como «tag», para que la misma notificación no se apile dos veces).
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { body: event.data ? event.data.text() : '' }
  }
  const opciones = {
    body: d.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/favicon-32.png',
    data: { link: typeof d.link === 'string' && d.link ? d.link : '/' },
  }
  if (d.tag) opciones.tag = String(d.tag)
  event.waitUntil(self.registration.showNotification(d.title || 'EDUGRID', opciones))
})

// Al tocarla: si la app ya está abierta, la trae al frente y va a la liga; si no, la abre ahí.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const link = typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/'
  const destino = new URL(`./#${link}`, self.registration.scope).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (ventanas) => {
      const app = ventanas.find((c) => c.url.startsWith(self.registration.scope))
      if (app) {
        // La app cambia de pantalla sin recargar (src/lib/push.ts escucha este mensaje).
        app.postMessage({ tipo: 'edugrid-abrir', link })
        return app.focus()
      }
      return self.clients.openWindow(destino)
    }),
  )
})

// ── Mensaje 69: renovación de la suscripción ───────────────────────────────────
// El servicio push (Google, Apple, Mozilla) puede vencer o cambiar la suscripción. Aquí se pide una nueva
// con la misma llave VAPID para no perder avisos, y se avisa a la app abierta: ella la registra en el
// servidor con la sesión (el service worker no tiene sesión). Si no hay ninguna ventana abierta, la app
// lo hace la próxima vez que se abra (src/lib/push.ts, sincronizarPush).
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const llave = event.oldSubscription && event.oldSubscription.options ? event.oldSubscription.options.applicationServerKey : null
      if (!event.newSubscription && llave) {
        await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llave }).catch(() => null)
      }
      const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const v of ventanas) v.postMessage({ tipo: 'edugrid-push-renovar' })
    })(),
  )
})

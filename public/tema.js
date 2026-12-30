// Mensaje 71: las páginas públicas con dirección propia (dist/precios/index.html…, para los buscadores) traen
// <meta name="edugrid-ruta">. Quien las abre pasa a la misma pantalla de la app (#/precios).
// Mensaje 79: sin redirección. Antes era location.replace('/#/precios'), una redirección por JavaScript que Google
// sigue como cualquier otra: al quitar el «#…» le llevaba a la portada, y podía tomarla como la canónica de todas
// las páginas. Ahora solo se reescribe la dirección en la barra (history.replaceState, no carga otra página): esta
// sigue siendo la página que pidió el navegador, con su canonical, y la app monta en la ruta del «#».
try {
  var marca = document.querySelector('meta[name="edugrid-ruta"]')
  var destino = marca && marca.getAttribute('content')
  if (destino && /^\/[a-z0-9/-]+$/.test(destino)) {
    var camino = location.pathname.replace(/\/+$/, '')
    var raiz = camino.slice(0, camino.length - destino.length) + '/'
    if (camino.slice(-destino.length) === destino) history.replaceState(null, '', raiz + location.search + '#' + destino)
  }
} catch (e) {}

// Aplica el tema oscuro antes de pintar la página (sin parpadeo). Va en archivo aparte, no en línea,
// para que la política de seguridad de contenido (CSP) pueda exigir scripts solo del mismo sitio.
// Mensaje 41: también aplica las opciones de accesibilidad guardadas en este navegador (el contraste alto
// siempre es oscuro).
try {
  var t = localStorage.getItem('edugrid.tema') || 'sistema'
  var a = {}
  try {
    a = JSON.parse(localStorage.getItem('edugrid.accesibilidad') || '{}') || {}
  } catch (e) {}
  var c = document.documentElement.classList
  if (a.contraste === true || t === 'oscuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches)) c.add('dark')
  if (a.letra === 'grande') c.add('a11y-letra-grande')
  if (a.letra === 'muy-grande') c.add('a11y-letra-muy-grande')
  if (a.contraste === true) c.add('a11y-contraste')
  if (a.sinMovimiento === true) c.add('a11y-sin-movimiento')
  if (a.subrayarEnlaces === true) c.add('a11y-subrayar')
  if (a.resaltarFoco === true) c.add('a11y-foco')
} catch (e) {}

// Mensaje 46: dist/index.html trae el inicio público ya escrito dentro de #root (para los buscadores).
// Si esta dirección no abre ese inicio (otra ruta #/…, la escuela en el subdominio o en ?escuela=, una
// sesión guardada o el idioma inglés), se oculta antes de pintar y React monta como siempre, sin parpadeo.
try {
  var h = location.hostname.toLowerCase().replace(/\.$/, '')
  var ruta = location.hash.split('?')[0]
  var conEscuela =
    (/\.edugrid\.mx$/.test(h) && h !== 'www.edugrid.mx') ||
    /[?&]escuela=/.test(location.search) ||
    /[?&]escuela=/.test(location.hash)
  if (
    (ruta !== '' && ruta !== '#' && ruta !== '#/') ||
    conEscuela ||
    localStorage.getItem('edugrid.sesion') ||
    localStorage.getItem('edugrid.demo.sesion') ||
    localStorage.getItem('edugrid.idioma') === 'en'
  )
    document.documentElement.classList.add('sin-inicio-estatico')
} catch (e) {
  document.documentElement.classList.add('sin-inicio-estatico')
}

// Mensaje 96: con sesión guardada (o al abrir la demo) los datos se piden desde aquí, mientras baja el código de la app;
// ella usa esta misma respuesta (src/data/adelanto.ts). Solo si la compilación tiene API (<meta name="edugrid-api">).
try {
  var api = document.querySelector('meta[name="edugrid-api"]')
  var cuenta = JSON.parse(localStorage.getItem('edugrid.sesion') || 'null')
  var enDemo = !cuenta && (localStorage.getItem('edugrid.demo.sesion') || location.hash.split('?')[0] === '#/demo')
  if (api && (enDemo || (cuenta && cuenta.token && cuenta.perfil && !(cuenta.escuela && cuenta.escuela.pruebaVencida)))) {
    var opciones = { headers: { 'content-type': 'application/json' } }
    // Mensaje 107: la llave va en una cookie protegida; aquí solo se dice cuál (misma regla que src/data/llaveSesion.ts).
    if (cuenta && cuenta.token.indexOf('en-cookie.') === 0) opciones.headers['x-edugrid-sesion'] = cuenta.token.slice(10)
    else if (cuenta) {
      opciones.headers.authorization = 'Bearer ' + cuenta.token
      if (window.isSecureContext && /^\/(?!\/)/.test(api.getAttribute('content'))) opciones.headers['x-edugrid-sesion'] = 'nueva'
    }
    var adelantar = function (r) {
      var p = fetch(api.getAttribute('content') + '/' + r, opciones)
      p.catch(function () {})
      return p
    }
    window.edugridAdelanto = { token: cuenta ? cuenta.token : null, en: Date.now(), pedidos: { datos: adelantar('datos') } }
    if (cuenta) window.edugridAdelanto.pedidos['cuenta/sesion'] = adelantar('cuenta/sesion')
  }
} catch (e) {}

// Mensaje 96: la ilustración de la portada se pide desde aquí solo cuando la portada es lo que se va a ver. En el HTML va
// con loading="lazy": oculta no se descarga (antes la bajaban todas las pantallas, también el acceso y los paneles).
try {
  var ilustracion = document.querySelector('link[data-ilustracion-portada]')
  if (ilustracion && !marca && !document.documentElement.classList.contains('sin-inicio-estatico')) ilustracion.media = '(max-width: 639px)'
} catch (e) {}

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

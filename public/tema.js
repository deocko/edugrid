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

// Aplica el tema oscuro antes de pintar la página (sin parpadeo). Va en archivo aparte, no en línea,
// para que la política de seguridad de contenido (CSP) pueda exigir scripts solo del mismo sitio.
try {
  var t = localStorage.getItem('edugrid.tema') || 'sistema'
  if (t === 'oscuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark')
} catch (e) {}

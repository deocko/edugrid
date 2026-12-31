import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Mensaje 86: va primero para que «atrás» cierre la ventana abierta antes de que el enrutador cambie de pantalla.
import './lib/regreso'
import { App } from './App'
import './fuentes'
import './index.css'
// Mensaje 25: escucha desde el inicio el aviso de instalación (llega antes de entrar).
import './lib/instalar'
// Mensaje 28: al tocar un push con la app abierta, la app va a su liga.
import './lib/push'
import { StoreProvider } from './state/StoreProvider'
import { AvisoVersion } from './components/AvisoVersion'
import { VERSION_APP } from './lib/version'
// Mensaje 41: opciones de accesibilidad (se aplican antes del primer dibujo) y su botón en todas las páginas.
import './lib/accesibilidad'
import { BotonAccesibilidadFlotante } from './components/BotonAccesibilidad'
import { ChatAyuda } from './components/ChatAyuda'
import { precargarPantallaInicial, precargarSiguientes } from './pantallas'

// Mensaje 86: la app recuerda la posición de cada pantalla (src/lib/regreso.ts); el navegador no debe moverla por su cuenta.
try {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
} catch {
  // algunos navegadores incrustados no lo permiten
}

const montar = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <StoreProvider>
        <App />
        {/* Mensaje 30: avisa cuando hay versión nueva publicada. */}
        <AvisoVersion />
        {/* Mensaje 50: el flotante solo sin sesión; con sesión está en el encabezado (AppShell). */}
        <BotonAccesibilidadFlotante />
        {/* Mensaje 113: chat de ayuda con el logo, asomado a la mitad; en el sitio público y con sesión. */}
        <ChatAyuda />
      </StoreProvider>
    </StrictMode>,
  )

// Mensaje 96: solo se descarga la pantalla de esta dirección; las páginas públicas montan cuando ya está.
const pantalla = precargarPantallaInicial()
if (pantalla) void pantalla.then(montar)
else montar()

// Mensaje 70: versión que corre en esta pestaña, visible para soporte y para las pruebas.
document.documentElement.dataset.version = VERSION_APP

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // updateViaCache «none»: el navegador nunca toma sw.js de su caché HTTP al buscar versión nueva.
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).catch(() => {
      /* la app funciona igual sin service worker */
    })
  })
}

// Mensaje 96: con la primera pantalla ya a la vista, y sin estorbarle, se dejan listas las que siguen.
const cargada = new Promise((r) => (document.readyState === 'complete' ? r(null) : window.addEventListener('load', r, { once: true })))
void Promise.all([pantalla, cargada]).then(() => window.setTimeout(precargarSiguientes, 400))

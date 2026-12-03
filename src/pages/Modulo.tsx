import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { BOTON_PUBLICO, MODULOS_PUBLICOS } from '../lib/modulosPublicos'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'

/**
 * Imagen principal del módulo (public/modulo-<id>.jpg, ilustración de Diego, recortada sin el marco blanco).
 * Mismo patrón que IlustracionHeroe del inicio: si el archivo falta o no carga, panel provisional en el
 * color del módulo con el isotipo, con la misma proporción.
 */
function ImagenModulo({ src, alt }: { src: string; alt: string }) {
  const [falla, setFalla] = useState(false)
  if (falla)
    return (
      <div
        aria-hidden="true"
        className="grid aspect-[3/2] w-full place-items-center bg-[linear-gradient(135deg,#101d32_0%,var(--s)_100%)]"
        data-modulo-imagen="provisional"
      >
        <Isotipo size={110} tone="invertida" />
      </div>
    )
  return <img src={src} alt={alt} onError={() => setFalla(true)} className="block h-auto w-full" data-modulo-imagen="imagen" />
}

/**
 * Página pública de información de un módulo (Mensaje 36): /modulo/academico, /alumnos, /asistencia y
 * /administracion. Sin sesión ni AppShell, con el encabezado y el pie del inicio. Un módulo que no existe
 * regresa al inicio (/).
 */
export function Modulo() {
  const { id } = useParams()
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const m = MODULOS_PUBLICOS.find((x) => x.id === id)
  if (!m) return <Navigate to="/" replace />
  const T = I.modulos[m.id]
  const nombre = I.tarjetas[m.id]
  const volver = (
    <Link
      to="/"
      aria-label={I.modulos.volverInicioAria}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-white/85 bg-[#101d32]/70 px-4 text-sm font-bold whitespace-nowrap text-white no-underline backdrop-blur-sm hover:bg-white/10"
      data-modulo-inicio
    >
      <Icon name="inicio" size={18} />
      {I.modulos.volverInicio}
    </Link>
  )
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-modulo-publico={m.id}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1">
        {/* Imagen principal a todo lo ancho (en pantallas grandes, centrada sobre la franja azul marino). */}
        <section className="bg-nav sm:px-6 sm:pt-5 sm:pb-8" aria-label={nombre}>
          <div className="mx-auto max-w-5xl">
            <div className="flex px-4 py-3 sm:px-0 sm:pt-0">{volver}</div>
            <div className="relative overflow-hidden sm:rounded-2xl sm:shadow-xl">
              <ImagenModulo key={m.id} src={`${import.meta.env.BASE_URL}${m.imagen}`} alt={T.imagen} />
              {/* La ilustración trae dibujado un botón «Inicio» en su esquina: también lleva al inicio. */}
              <Link to="/" tabIndex={-1} aria-hidden="true" className="absolute top-[2.5%] right-[2%] h-[11%] w-[19%] rounded-full" data-modulo-inicio-imagen />
            </div>
          </div>
        </section>

        {/* Contenido real del módulo (no dentro de la imagen): título, descripción y funciones. */}
        <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10" aria-labelledby="modulo-titulo">
          <div className="flex items-center gap-4">
            <span className="card-tint grid size-16 shrink-0 place-items-center rounded-2xl border shadow-sm">
              <Icon name={m.icon} size={36} className="text-[var(--s-ink)]" />
            </span>
            <div className="min-w-0">
              <h1 id="modulo-titulo" className="text-3xl font-extrabold break-words text-heading sm:text-4xl">{nombre}</h1>
              <span aria-hidden="true" className="mt-2 block h-1.5 w-28 rounded-full bg-[var(--s)]" />
            </div>
          </div>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-ink sm:text-xl" data-modulo-descripcion>{T.descripcion}</p>

          <h2 className="mt-8 mb-4 text-xl font-bold text-heading">{I.modulos.funciones}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-modulo-funciones>
            {T.funciones.map((f, i) => (
              <li key={f} className="card-tint flex min-w-0 items-center gap-3 rounded-2xl border p-4 shadow-sm">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface">
                  <Icon name={m.funciones[i] ?? m.icon} size={24} className="text-[var(--s-ink)]" />
                </span>
                <span className="min-w-0 text-lg font-bold break-words text-heading">{f}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Acciones: las mismas del inicio. */}
        <section className="bg-nav px-4 py-8 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
            <Link to="/iniciar-sesion" className={`${BOTON_PUBLICO} border-2 border-white/85 text-white hover:bg-white/10`}>
              <Icon name="persona" size={20} />
              {I.iniciarSesion}
            </Link>
            <Link to="/registro-escuela" className={`${BOTON_PUBLICO} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`}>
              {I.explorar}
              <Icon name="flecha" size={20} />
            </Link>
            <Link to="/demo" className={`${BOTON_PUBLICO} border-2 border-white bg-[#101d32] text-white hover:bg-[#1b2d4a]`}>
              <Icon name="reproducir" size={22} />
              {I.demo}
            </Link>
          </div>
        </section>
      </main>

      <PiePublico />
    </div>
  )
}

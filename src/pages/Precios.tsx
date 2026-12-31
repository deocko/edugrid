import { Link } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { formatMoney } from '../lib/format'
import { useIdioma } from '../lib/idioma'
import { BOTON_PUBLICO } from '../lib/modulosPublicos'
import { cotizar, DESCUENTO_FUNDADOR, MESES_COBRADOS_ANUAL, MESES_CONGELADO_FUNDADOR, TARIFAS_VIGENTES } from '../lib/planes'
import { centavosCampusMensual, tarifaCampusCentavos } from '../lib/productos'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'
import { useDescripcionPagina, useTituloPagina } from '../lib/titulo'
import { descripcionPublica } from '../lib/paginasPublicas'

/** Ejemplos fijos que pide el Mensaje 71 (50, 100, 250, 500 y 1,000 alumnos). */
export const EJEMPLOS_PRECIOS = [50, 100, 250, 500, 1000] as const

const TH = 'px-4 py-3 text-left text-xs font-bold tracking-wide text-muted uppercase'
const TD = 'border-t border-line px-4 py-3'

/**
 * Página pública de precios (/precios, Mensaje 71): escalera proporcional completa, ejemplos, campus virtual,
 * anual a 10 mensualidades, Piloto Fundador, implementación y migración. Todas las cifras salen de las mismas
 * funciones con que el servidor cobra (planes.ts y productos.ts), así que no pueden quedar desfasadas.
 */
export function Precios() {
  const { idioma, t } = useIdioma()
  const P = t.precios
  useTituloPagina(P.tituloPestana)
  useDescripcionPagina(descripcionPublica('/precios'))
  const tabla = TARIFAS_VIGENTES
  const campus = tarifaCampusCentavos(tabla) / 100
  const extras: { icon: IconName; titulo: string; texto: string; id: string }[] = [
    { id: 'campus', icon: 'campus', titulo: P.campusTitulo, texto: P.campusTexto(campus) },
    { id: 'anual', icon: 'calendario', titulo: P.anualTitulo, texto: P.anualTexto(MESES_COBRADOS_ANUAL) },
    { id: 'fundador', icon: 'pagos', titulo: P.fundadorTitulo, texto: P.fundadorTexto(Math.round(DESCUENTO_FUNDADOR * 100), MESES_CONGELADO_FUNDADOR) },
    { id: 'implementacion', icon: 'ajustes', titulo: P.implementacionTitulo, texto: P.implementacionTexto },
    { id: 'migracion', icon: 'subir', titulo: P.migracionTitulo, texto: P.migracionTexto },
  ]
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso flex min-h-dvh flex-col bg-bg" data-precios-publicos>
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">
        <div className="mx-auto grid max-w-5xl gap-10 px-4 py-8 sm:px-6 sm:py-12">
          <header className="text-center">
            <h1 className="text-3xl leading-tight font-extrabold text-balance text-heading sm:text-5xl">{P.titulo}</h1>
            <span aria-hidden="true" className="mx-auto mt-3 block h-1.5 w-20 rounded-full bg-[#0e8fa0] dark:bg-[#35c5d9]" />
            <p className="mx-auto mt-4 max-w-2xl text-lg text-ink">{P.intro}</p>
          </header>

          <section aria-labelledby="precios-escalera" className="grid gap-3">
            <h2 id="precios-escalera" className="text-2xl font-extrabold text-heading">{P.escaleraTitulo}</h2>
            <p className="text-ink">{P.escaleraIntro}</p>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
              <table className="w-full border-collapse text-sm sm:text-base" data-precios-escalera>
                <thead className="bg-surface-2">
                  <tr>
                    <th scope="col" className={TH}>{P.colTramo}</th>
                    <th scope="col" className={`${TH} text-right`}>{P.colTarifa}</th>
                  </tr>
                </thead>
                <tbody>
                  {tabla.tramos.map((tr) => (
                    <tr key={tr.desde} data-tramo={tr.desde} data-tarifa={tr.tarifaCentavos / 100}>
                      <th scope="row" className={`${TD} text-left font-semibold text-heading`}>{P.tramo(tr.desde, Number.isFinite(tr.hasta) ? tr.hasta : null)}</th>
                      <td className={`${TD} text-right font-bold whitespace-nowrap text-heading`}>
                        {formatMoney(tr.tarifaCentavos / 100)} <span className="text-xs font-normal text-muted">{P.ivaIncluido}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="precios-ejemplos" className="grid gap-3">
            <h2 id="precios-ejemplos" className="text-2xl font-extrabold text-heading">{P.ejemplosTitulo}</h2>
            <p className="text-ink">{P.ejemplosIntro}</p>
            {/* Tarjetas en vez de una tabla ancha: en el celular cada ejemplo se lee completo, sin desplazarse de lado. */}
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-precios-ejemplos>
              {EJEMPLOS_PRECIOS.map((n) => {
                const m = cotizar(n, 'mensual', false, tabla)
                const a = cotizar(n, 'anual', false, tabla)
                const conCampus = m.total + centavosCampusMensual(n, tabla) / 100
                return (
                  <li key={n} className="rounded-2xl border border-line bg-surface p-5 shadow-sm" data-ejemplo={n} data-mensual={m.total} data-anual={a.total} data-con-campus={conCampus}>
                    <p className="text-sm font-semibold text-muted">{P.colAlumnos}</p>
                    <p className="text-2xl font-extrabold text-heading">{P.alumnos(n)}</p>
                    <dl className="mt-3 grid gap-2 text-sm">
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt className="text-ink">{P.colMensual}</dt>
                        <dd className="font-bold whitespace-nowrap text-heading">{formatMoney(m.total)}</dd>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt className="text-ink">{P.colAnual}</dt>
                        <dd className="font-bold whitespace-nowrap text-heading">{formatMoney(a.total)}</dd>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt className="text-ink">{P.colPromedio}</dt>
                        <dd className="font-bold whitespace-nowrap text-heading">{formatMoney(m.porAlumno)}</dd>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3 border-t border-line pt-2">
                        <dt className="text-ink">{P.colConCampus}</dt>
                        <dd className="font-bold whitespace-nowrap text-heading">{formatMoney(conCampus)}</dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-xs text-muted">{P.ivaIncluido}</p>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Mensaje 61: el cotizador público, con el número exacto de alumnos. */}
          <section aria-labelledby="precios-cotizador" className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
            <h2 id="precios-cotizador" className="text-2xl font-extrabold text-balance text-heading">{t.cotizador.enlaceInicioTitulo}</h2>
            <p className="max-w-2xl text-ink">{t.cotizador.enlaceInicioTexto}</p>
            <Link to="/cotizador" className={`${BOTON_PUBLICO} border-2 border-heading text-heading hover:bg-surface-2 dark:border-white/85 dark:text-white dark:hover:bg-white/10`} data-precios-cotizador>
              {t.cotizador.enlaceInicio}
              <Icon name="flecha" size={20} />
            </Link>
          </section>

          <section aria-labelledby="precios-extras" className="grid gap-3">
            <h2 id="precios-extras" className="text-2xl font-extrabold text-heading">{P.extrasTitulo}</h2>
            <ul className="grid gap-3 sm:grid-cols-2" data-precios-extras>
              {extras.map((x) => (
                <li key={x.id} className="flex min-w-0 items-start gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" data-extra={x.id}>
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-info-bg text-info">
                    <Icon name={x.icon} size={22} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-heading">{x.titulo}</h3>
                    <p className="mt-1 text-ink">{x.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="precios-prueba" className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
            <h2 id="precios-prueba" className="text-2xl font-extrabold text-heading">{P.pruebaTitulo}</h2>
            <p className="mx-auto mt-2 max-w-xl text-ink">{P.pruebaTexto}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link to="/registro-escuela" className={`${BOTON_PUBLICO} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`} data-precios-prueba>
                {P.prueba}
                <Icon name="flecha" size={20} />
              </Link>
              <Link to="/demo" className={`${BOTON_PUBLICO} border-2 border-[#101d32] bg-[#101d32] text-white hover:bg-[#1b2d4a] dark:border-white`}>
                <Icon name="reproducir" size={22} />
                {P.demo}
              </Link>
            </div>
          </section>

          <p className="text-center text-sm text-muted" data-version-tarifas={tabla.version}>{P.notaMontos}</p>
        </div>
      </main>
      <PiePublico />
    </div>
  )
}

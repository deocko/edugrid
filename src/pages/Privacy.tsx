/** @jsxImportSource react */
// Mensaje 117: este aviso (de ejemplo) es texto legal y va solo en español; lo demás de la pantalla sigue el idioma.
import { Link } from 'react-router'
import { Card, DemoBadge, PageHeader } from '../components/ui'
import { useStore } from '../state/context'
import { useTituloPagina } from '../lib/titulo'
import { useIdioma } from '../lib/idioma'
import { tr } from '../lib/traductor'
import { SchoolLogo } from '../brand/SchoolBrand'

export function Privacy() {
  const { session, esDemo } = useStore()
  const { t } = useIdioma()
  const titulo = esDemo ? 'Aviso de ejemplo (demo)' : 'Aviso de privacidad'
  useTituloPagina(titulo)
  return (
    <div className={session ? '' : 'min-h-dvh bg-bg px-4 py-6 pb-24'}>
      <div className={session ? '' : 'mx-auto max-w-3xl'}>
        {!session && (
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link to="/" aria-label={tr('EDUGRID, ir al inicio')} className="inline-flex no-underline" data-logo-inicio><SchoolLogo height={30} /></Link>
            <Link to="/" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">
              {tr('Volver al inicio')}
            </Link>
          </div>
        )}
        {/* Mensaje 62: es el aviso del Colegio Demo, no el de EDUGRID (ese está en /aviso-privacidad). */}
        {session ? <PageHeader title={titulo} /> : <h1 className="text-2xl font-extrabold text-heading sm:text-3xl">{tr(titulo)}</h1>}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
          <DemoBadge /> {tr('Texto de ejemplo para la demo. Cada escuela debe publicar su propio aviso con apoyo legal.')}
        </p>
        {t.legal.soloEspanol && <p className="mt-3 text-sm text-muted" lang="en">{t.legal.soloEspanol}</p>}
        <div data-texto-legal><Card className={`mt-5 space-y-4 text-ink ${session ? 'amplio:columns-2 amplio:gap-10 [&>section]:break-inside-avoid' : ''}`}>
          <section>
            <h2 className="font-bold text-heading">¿Quién cuida tus datos?</h2>
            <p>El Colegio Demo EDUGRID (escuela ficticia) es responsable de los datos personales del alumnado, las familias y el personal. EDUGRID es la plataforma que la escuela usa para guardarlos de forma segura.</p>
          </section>
          <section>
            <h2 className="font-bold text-heading">¿Qué datos usamos y para qué?</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Datos de identificación de cada alumna o alumno (nombre, fecha de nacimiento, CURP) para su inscripción.</li>
              <li>Datos de contacto de madres, padres, tutoras y tutores para avisos y emergencias.</li>
              <li>Asistencia y calificaciones para dar seguimiento al aprendizaje.</li>
              <li>Datos de pago y fiscales para emitir recibos y facturas.</li>
            </ul>
          </section>
          <section>
            <h2 className="font-bold text-heading">Datos de menores de edad</h2>
            <p>Solo tratamos datos de niñas, niños y adolescentes con el consentimiento de su madre, padre, tutora o tutor. Cada persona ve únicamente lo que le corresponde: la dirección ve todo, cada docente solo a sus grupos, cada familia solo a sus hijas e hijos y cada estudiante solo lo suyo. Todos los accesos y cambios quedan registrados en una bitácora.</p>
          </section>
          <section>
            <h2 className="font-bold text-heading">Tus derechos</h2>
            <p>Puedes pedir acceso, corrección, cancelación u oposición (derechos ARCO) en la dirección de la escuela. En esta demo no se recibe ninguna solicitud real.</p>
          </section>
        </Card></div>
      </div>
    </div>
  )
}

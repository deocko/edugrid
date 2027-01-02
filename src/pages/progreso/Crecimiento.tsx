import { Badge, Card } from '../../components/ui'
import type { Avance, Student } from '../../data/types'
import { formatDate } from '../../lib/format'
import { giroDe } from '../../lib/giro'
import { avancesDe, DOMINIO, habilidadesDeAlumno, marcasDeAlumno, nivelDe, porCategoria, queLogro, validadosDe } from '../../lib/progreso'
import { studentName } from '../../lib/scope'
import { useApp } from '../../state/context'

const ESTADO: Record<Avance['status'], { tono: 'aviso' | 'exito' | 'peligro'; texto: string }> = {
  pendiente: { tono: 'aviso', texto: 'Por validar' },
  validado: { tono: 'exito', texto: 'Validado' },
  rechazado: { tono: 'peligro', texto: 'No validado' },
}

/** Mensaje 125: el crecimiento de una persona. La familia y el alumnado solo ven lo validado; la escuela ve todo. */
export function Crecimiento({ alumno }: { alumno: Student }) {
  const { db, session } = useApp()
  const interno = session.role === 'admin' || session.role === 'docente'
  const categoria = porCategoria(giroDe(db.meta))
  const n = nivelDe(db, alumno)
  const habilidades = habilidadesDeAlumno(db, alumno.id)
  const marcas = marcasDeAlumno(db, alumno.id)
  const historial = interno ? avancesDe(db, alumno.id) : validadosDe(db, alumno.id)
  return (
    <div className="grid gap-4 medio:grid-cols-2" data-crecimiento={alumno.id}>
      <Card title={studentName(alumno)} className="medio:col-span-2">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
          <div className="min-w-0 rounded-2xl bg-surface-2 p-4">
            <dt className="text-sm text-muted">{categoria ? 'Categoría actual' : 'Nivel actual'}</dt>
            <dd className="m-0 text-2xl font-extrabold text-balance text-heading" data-nivel-actual>{n.actual ?? 'Aún sin registrar'}</dd>
          </div>
          <div className="min-w-0 rounded-2xl bg-surface-2 p-4">
            <dt className="text-sm text-muted">{categoria ? 'Categoría siguiente' : 'Nivel siguiente'}</dt>
            <dd className="m-0 text-2xl font-extrabold text-balance text-heading" data-nivel-siguiente>{n.siguiente ?? 'Ya está en el más alto'}</dd>
          </div>
        </dl>
        {n.escala.length > 1 && (
          <ol className="mt-4 flex gap-1" aria-label={categoria ? 'Camino por categorías' : 'Camino por niveles de avance'}>
            {n.escala.map((x, i) => (
              <li key={x} aria-current={i === n.i ? 'step' : undefined} className={`h-3 min-w-0 flex-1 rounded-full ${i <= n.i ? 'bg-trazo' : 'border border-line bg-surface-2'}`}>
                <span className="sr-only">{x}</span>
              </li>
            ))}
          </ol>
        )}
        {n.i >= 0 && n.escala.length > 1 && <p className="mt-2 text-sm text-muted">{`Paso ${n.i + 1} de ${n.escala.length}`}</p>}
      </Card>
      {habilidades.length > 0 && (
        <Card title="Habilidades">
          <ul className="grid gap-3">
            {habilidades.map((h) => {
              const paso = DOMINIO.indexOf(h.value ?? '') + 1
              return (
                <li key={h.id}>
                  <p className="flex justify-between gap-2 text-sm"><span className="font-semibold text-heading">{h.name}</span><span className="text-muted">{h.value}</span></p>
                  <span aria-hidden="true" className="mt-1 flex gap-1">{DOMINIO.map((d, i) => <span key={d} className={`h-2.5 flex-1 rounded-full ${i < paso ? 'bg-trazo' : 'border border-line bg-surface-2'}`} />)}</span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {marcas.length > 0 && (
        <Card title="Marcas">
          <ul className="divide-y divide-line">
            {marcas.map((m) => (
              <li key={m.prueba} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5">
                <span className="font-semibold text-heading">{m.prueba}</span>
                <span className="text-lg font-extrabold text-heading tabular-nums">{m.mejor.value}</span>
                <span className="w-full text-sm text-muted">{m.ultima.id === m.mejor.id ? `Mejor marca: ${formatDate(m.mejor.date)}` : `Mejor marca: ${formatDate(m.mejor.date)} · Última: ${m.ultima.value}`}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Historial de avance" className={habilidades.length || marcas.length ? '' : 'medio:col-span-2'}>
        {historial.length === 0 ? (
          <p className="text-sm text-muted">{interno ? 'Aún no hay avances registrados.' : 'Cuando la escuela valide un avance, aparecerá aquí.'}</p>
        ) : (
          <ol className="divide-y divide-line" data-historial>
            {historial.slice(0, 30).map((a) => (
              <li key={a.id} className="py-2.5">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-heading">{queLogro(a)}</span>
                  {interno && <Badge tone={ESTADO[a.status].tono}>{ESTADO[a.status].texto}</Badge>}
                </p>
                {a.note && <p className="text-sm">{a.note}</p>}
                {interno && a.reason && <p className="text-sm">{`Motivo: ${a.reason}`}</p>}
                <p className="text-sm text-muted">{formatDate(a.date)} · {`Registró: ${a.recordedByName}`}</p>
                {a.status === 'validado' && a.reviewedByName && <p className="text-sm text-muted">{`Validó: ${a.reviewedByName}`}</p>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  )
}

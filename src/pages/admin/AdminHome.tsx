import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { FilaEnlace } from '../../components/FilaEnlace'
import { porValidar } from '../../lib/progreso'
import { puedeIr, rutaAviso } from '../../lib/destinos'
import { BannerIA } from '../../components/BannerIA'
import { BannerPrueba } from '../cuenta/PruebaTerminada'
import { ReporteImportacion, type Reporte } from '../../components/ImportarExcel'
import type { TipoImportacion } from '../../lib/importar'
import { Grupo, Pila } from '../../components/Pila'
import { Badge, Card, LinkButton, PageHeader, Stat } from '../../components/ui'
import { formatDate, formatMoney, todayISO, plural } from '../../lib/format'
import { chargeView, monthCollection } from '../../lib/finance'
import { LEVEL_LABEL, audienceLabel, levelOfGroup, schoolLevels, studentName } from '../../lib/scope'
import { useApp } from '../../state/context'

export function AdminHome() {
  const { db, session } = useApp()
  const importacion = (useLocation().state as { importacion?: { tipo: TipoImportacion; reporte: Reporte } } | null)?.importacion
  const active = db.students.filter((s) => s.status === 'activo')
  const today = todayISO()

  const recentDates = [...new Set(db.attendance.map((a) => a.date))].sort().slice(-5)
  const recent = db.attendance.filter((a) => recentDates.includes(a.date))
  const presentRate = recent.length ? Math.round((recent.filter((a) => a.status === 'presente' || a.status === 'retardo').length / recent.length) * 100) : 0

  const views = db.charges.map((c) => chargeView(db, c, today))
  // Mismos datos que «Cobrado este mes» de Pagos.
  const { collected, expected, payments: monthPayments } = monthCollection(db, today)
  const overdue = views.filter((c) => c.status === 'vencido')
  const overdueTotal = overdue.reduce((s, c) => s + c.balance, 0)
  const debtors = new Set(overdue.map((c) => c.studentId)).size
  const pendingConsent = db.guardians.filter((g) => !g.consentAt && active.some((s) => s.guardianIds.includes(g.id)))

  // Solo los niveles que atiende la escuela (una escuela solo de primaria ve solo Primaria).
  const levels = schoolLevels(db)
  const ciclo = db.cycles.find((c) => c.active)
  const groupsCount = db.groups.filter((g) => (!ciclo || g.cycleId === ciclo.id) && levels.includes(levelOfGroup(db, g.id)!)).length
  const byLevel = levels.map((l) => ({ level: l, count: active.filter((s) => levelOfGroup(db, s.groupId) === l).length }))
  const max = Math.max(1, ...byLevel.map((b) => b.count))
  const latest = [...db.announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4)
  const newest = [...active].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3)

  return (
    <>
      <PageHeader
        title={`Hola, ${session.name.split(' ').slice(0, 2).join(' ')}`}
        subtitle={db.meta.school.name}
        actions={
          <>
            <LinkButton to="/admin/entradas" icon="qr">
              Escanear entradas
            </LinkButton>
            <LinkButton to="/admin/alumnos?alta=1" variant="secundario" icon="mas">
              Inscribir alumna o alumno
            </LinkButton>
            <LinkButton to="/pagos?registrar=1" variant="secundario" icon="pagos">
              Registrar pago
            </LinkButton>
          </>
        }
      />

      <BannerPrueba />
      <BannerIA />
      {importacion && (
        <Card title="Datos cargados desde Excel" className="mb-4">
          <ReporteImportacion tipo={importacion.tipo} reporte={importacion.reporte} />
        </Card>
      )}
      <Pila nombre="inicio">
      <Grupo titulo="Resumen de la escuela" className="piezas grid grid-cols-2 gap-3">
        <Stat label="Alumnado activo" value={active.length} hint={`${plural(groupsCount, 'grupo', 'grupos')} en ${levels.length === 1 ? LEVEL_LABEL[levels[0]!] : plural(levels.length, 'nivel', 'niveles')}`} icon="alumnos" tone="info" to="/admin/alumnos" action="Ver alumnado" />
        <Stat label="Asistencia (5 días)" value={`${presentRate}%`} hint="Presentes y retardos" icon="asistencia" tone="exito" progress={presentRate / 100} to="/docente/asistencia" action="Ver listas" />
        <Stat ancha label="Cobrado este mes" value={formatMoney(collected)} hint={`de ${formatMoney(expected)} esperado · ${plural(monthPayments.length, 'pago', 'pagos')}`} icon="pagos" tone="info" progress={expected ? Math.min(1, collected / expected) : 0} to="/pagos?vista=recibidos" action="Ver pagos" />
        <Stat ancha label="Adeudo vencido" value={formatMoney(overdueTotal)} hint={`${plural(debtors, 'alumna o alumno', 'alumnas y alumnos')} con atraso`} icon="alerta" tone="peligro" to="/pagos?vista=adeudos" action="Ver adeudos" />
      </Grupo>

      <Grupo titulo="Alumnado, pendientes y avisos">
      <Grupo className="grid gap-4 medio:grid-cols-3">
        <Card title="Alumnado por nivel" seccion="/admin/alumnos" className="medio:col-span-2">
          {active.length === 0 && <p className="mb-3 text-sm text-muted">Aún no hay alumnado inscrito. Inscríbelo o impórtalo desde Excel en Alumnado.</p>}
          <ul className="space-y-1">
            {byLevel.map((b) => (
              <li key={b.level}><FilaEnlace to={`/admin/alumnos?nivel=${b.level}`} className="text-sm" abre="Ver alumnado de">
                <span className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3">
                <span className="font-semibold text-heading">{LEVEL_LABEL[b.level]}</span>
                <span className="h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                  <span className="block h-full rounded-full bg-trazo" style={{ width: `${(b.count / max) * 100}%` }} />
                </span>
                <span className="text-right font-bold text-heading">{b.count}</span>
                </span>
              </FilaEnlace></li>
            ))}
          </ul>
        </Card>
        <Card title="Pendientes" seccion="/admin/bitacora">
          <ul className="divide-y divide-line text-sm">
            <Pendiente to="/admin/familias?consentimiento=pendiente">
              <span>Consentimientos de las familias sin firmar</span>
              <Badge tone={pendingConsent.length ? 'aviso' : 'exito'}>{pendingConsent.length}</Badge>
            </Pendiente>
            <Pendiente to="/pagos?vista=adeudos">
              <span>Cargos vencidos</span>
              <Badge tone={overdue.length ? 'peligro' : 'exito'}>{overdue.length}</Badge>
            </Pendiente>
            {puedeIr(session, '/admin/progreso') && (
              <Pendiente to="/admin/progreso">
                <span>Avances por validar</span>
                <Badge tone={porValidar(db).length ? 'aviso' : 'exito'}>{porValidar(db).length}</Badge>
              </Pendiente>
            )}
            <Pendiente to="/facturacion?facturar=1">
              <span>Pagos sin factura</span>
              <Badge tone="info">{db.payments.filter((p) => !p.invoiceId && !p.cancelledAt).length}</Badge>
            </Pendiente>
          </ul>
        </Card>
      </Grupo>

      <Grupo className="mt-4 grid gap-4 medio:grid-cols-2">
        <Card title="Últimos avisos" seccion="/avisos" action={puedeIr(session, '/avisos') && <Link to="/avisos" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">Ver todos</Link>}>
          {latest.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay avisos publicados. Publícalos desde Avisos.</p>}
          <ul className="divide-y divide-line">
            {latest.map((a) => (
              <li key={a.id}><FilaEnlace to={rutaAviso(a.id)} abre="Aviso">
                <p className="font-semibold text-heading">{a.title}</p>
                <p className="text-xs text-muted">
                  {formatDate(a.createdAt)} · {audienceLabel(db, a.audience)} · {plural(db.receipts.filter((r) => r.announcementId === a.id).length, 'lectura', 'lecturas')}
                </p>
              </FilaEnlace></li>
            ))}
          </ul>
        </Card>
        <Card title="Inscripciones recientes" seccion="/admin/alumnos" action={puedeIr(session, '/admin/alumnos') && <Link to="/admin/alumnos" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">Ver alumnado</Link>}>
          {newest.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay inscripciones en este ciclo.</p>}
          <ul className="divide-y divide-line">
            {newest.map((s) => (
              <li key={s.id}><FilaEnlace to={`/alumnos/${s.id}`} abre="Expediente de">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-heading">{studentName(s)}</span>
                  <span className="text-xs text-muted">{formatDate(s.createdAt)}</span>
                </span>
              </FilaEnlace></li>
            ))}
          </ul>
        </Card>
      </Grupo>
      </Grupo>
      </Pila>
    </>
  )
}

/** Un pendiente de la dirección: el renglón abre la lista donde se resuelve. */
function Pendiente({ to, children }: { to: string; children: ReactNode }) {
  return (
    <li>
      <FilaEnlace to={to}>
        <span className="flex items-center justify-between gap-2">{children}</span>
      </FilaEnlace>
    </li>
  )
}

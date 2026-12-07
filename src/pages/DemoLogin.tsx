import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon, type IconName } from '../components/Icon'
import { Button, DemoBadge, LoadingState, Notice, Select } from '../components/ui'
import type { Role, Session } from '../data/types'
import { HOME_BY_ROLE } from '../lib/permissions'
import { groupLabel, isPreschool, levelOfGroup, studentName } from '../lib/scope'
import { useStore } from '../state/context'
import { plural } from '../lib/format'
import { ByEdugrid, SchoolLogo } from '../brand/SchoolBrand'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { brandingOf } from '../lib/branding'
import { IdiomaSwitch } from '../components/IdiomaSwitch'
import { useIdioma } from '../lib/idioma'

interface RoleCard {
  role: Role
  icon: IconName
}

/** Color pastel de cada tarjeta de acceso. */
const LOGIN_COLORS: Record<Role, string> = { admin: 'subj-indigo', docente: 'subj-verde', familia: 'subj-rosa', alumno: 'subj-azul' }

/** Los textos de cada tarjeta están en src/lib/idioma.ts (demo.tarjetas). */
const CARDS: RoleCard[] = [
  { role: 'admin', icon: 'escudo' },
  { role: 'docente', icon: 'docente' },
  { role: 'familia', icon: 'hijo' },
  { role: 'alumno', icon: 'libro' },
]

/** «Ver demo»: entra al Colegio Demo EDUGRID como cualquier persona, sin contraseña. Todo es DEMO. */
export function DemoLogin() {
  const { db, login, resetDemo, repo, pedirDemo, status, error } = useStore()
  const navigate = useNavigate()
  const { idioma, t } = useIdioma()
  const D = t.demo
  const [choice, setChoice] = useState<Record<Role, string>>({ admin: 'adm1', docente: 't14', familia: 'tu0', alumno: 'al1' })
  const [busy, setBusy] = useState<Role | null>(null)
  const [resetDone, setResetDone] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  useEffect(() => pedirDemo(), [pedirDemo])
  if (!db) return status === 'error' ? <div className="mx-auto max-w-lg p-6"><Notice tone="peligro">{error}</Notice></div> : <LoadingState label={D.cargando} />

  const teacherOptions = db.teachers.filter((t) => t.active).map((t) => {
    const groups = db.groups.filter((g) => g.homeroomTeacherId === t.id).map((g) => groupLabel(db, g))
    // Etiqueta corta para que el nombre no se corte en el selector
    return { id: t.id, label: groups.length ? `${t.firstName} ${t.lastName} · ${groups.join(', ')} (titular)` : `${t.firstName} ${t.lastName} · ${t.specialty}` }
  })
  // Las primeras 20 familias de la semilla y las que se den de alta en la demo
  const familyOptions = db.guardians.filter((g, i) => i < 20 || g.id.startsWith('tu-')).map((g) => {
    const kids = db.students.filter((s) => s.guardianIds.includes(g.id)).length
    return { id: g.id, label: `${g.firstName} ${g.lastName} · ${plural(kids, 'hija o hijo', 'hijas e hijos')}` }
  })
  const studentOptions = db.students
    .filter((s) => !isPreschool(levelOfGroup(db, s.groupId)))
    .map((s) => ({ id: s.id, label: `${studentName(s)} · ${groupLabel(db, s.groupId)}` }))

  const options: Record<Role, { id: string; label: string }[]> = {
    admin: db.staff.map((s) => ({ id: s.id, label: `${s.name} · ${s.position}` })),
    docente: teacherOptions,
    familia: familyOptions,
    alumno: studentOptions,
  }
  const selected = (role: Role) => choice[role] || options[role][0]?.id || ''

  const enter = async (role: Role) => {
    const id = selected(role)
    let name = ''
    if (role === 'admin') name = db.staff.find((s) => s.id === id)?.name ?? ''
    if (role === 'docente') {
      const t = db.teachers.find((x) => x.id === id)
      name = t ? `${t.firstName} ${t.lastName}` : ''
    }
    if (role === 'familia') {
      const g = db.guardians.find((x) => x.id === id)
      name = g ? `${g.firstName} ${g.lastName}` : ''
    }
    if (role === 'alumno') name = studentName(db.students.find((x) => x.id === id))
    const session: Session = { role, personId: id, name }
    setBusy(role)
    await login(session)
    navigate(HOME_BY_ROLE[role], { replace: true })
  }

  const branded = !!brandingOf(db.meta).logo
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso min-h-dvh bg-bg">
      <div className="border-b border-line bg-surface text-heading dark:border-transparent dark:bg-navy dark:text-white">
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:py-12">
          <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-surface px-1.5 shadow-sm ring-1 ring-line sm:top-6 dark:ring-0" data-tema-acceso><IdiomaSwitch /><ThemeSwitch className="" /></div>
          <Link to="/iniciar-sesion" className="w-fit text-sm font-semibold text-acento-publico underline">{D.volverACuenta}</Link>
          <span className="flex flex-wrap items-center justify-center gap-4"><SchoolLogo height={48} /><ByEdugrid /></span>
          <div>
            <p className="text-sm font-semibold tracking-wide text-acento-publico uppercase">{branded ? D.portal : D.identificador}</p>
            <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{branded ? db.meta.school.name : D.titulo}</h1>
            {branded ? (
              <p className="mt-2 max-w-2xl text-ink dark:text-[#dbe3ee]">
                {D.introAntes}<strong className="text-heading dark:text-white">{db.meta.school.name}</strong>{D.introDespues}
              </p>
            ) : (
              <div data-identidad className="mt-2 max-w-2xl space-y-2 text-ink dark:text-[#dbe3ee]">
                <p>{D.descripcion}</p>
                <p>
                  {D.complementarioAntes}<strong className="text-heading dark:text-white">{db.meta.school.name}</strong>{D.complementarioDespues}
                </p>
              </div>
            )}
          </div>
          {/* Lema centrado y un poco más abajo, como en el inicio de sesión (Mensaje 33). */}
          {!branded && (
            <p className="mt-2 flex items-center justify-center gap-2 text-center font-semibold text-heading sm:mt-4 dark:text-white" data-eslogan>
              <Icon name="escudo" size={18} />
              {t.layout.esloganAcceso}
            </p>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning">
          <DemoBadge label={D.avisoEtiqueta} />
          <span>{D.aviso}</span>
        </div>
        <p className="mb-5 flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink" data-demo-campus-linea>
          <Icon name="campus" size={18} className="mt-0.5 shrink-0 text-link" />
          <span>{D.campus}</span>
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          {CARDS.map((c) => (
            <section key={c.role} className={`${LOGIN_COLORS[c.role]} card-tint flex min-w-0 flex-col gap-3 rounded-2xl border p-5 shadow-sm sm:p-6`}>
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-info-bg p-2.5 text-info">
                  <Icon name={c.icon} size={24} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-heading">{D.tarjetas[c.role].name}</h2>
                  <p className="text-sm text-muted">{D.tarjetas[c.role].description}</p>
                </div>
              </div>
              <label className="text-sm font-semibold text-heading" htmlFor={`cuenta-${c.role}`}>
                {D.cuentaDemo}
              </label>
              <Select id={`cuenta-${c.role}`} value={selected(c.role)} onChange={(e) => setChoice({ ...choice, [c.role]: e.target.value })}>
                {options[c.role].map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Select>
              <Button onClick={() => void enter(c.role)} disabled={busy !== null} className="mt-auto w-full">
                {busy === c.role ? D.entrando : D.tarjetas[c.role].title}
              </Button>
            </section>
          ))}
        </div>

        {resetDone && (
          <div className="mt-6" role="status">
            <Notice tone="exito" icon="check">{D.restablecido}</Notice>
          </div>
        )}

        <div className="mt-8 flex flex-col items-start gap-3 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Isotipo size={22} />
            <span>
              {D.cuidamos}{' '}
              <Link to="/privacidad" className="font-semibold text-link underline">
                {D.leeAviso}
              </Link>
              <span className="mt-1 block text-xs" data-testid="origen-datos">{D.datos} {repo.name}</span>
            </span>
          </div>
          {confirmReset ? (
            <div role="alertdialog" aria-labelledby="reset-pregunta" className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 sm:items-end">
              <p id="reset-pregunta" className="font-semibold text-heading">{D.seguroRestablecer}</p>
              <p className="text-xs">{D.seBorran}</p>
              <div className="flex gap-2">
                <Button variant="secundario" onClick={() => setConfirmReset(false)}>{D.cancelar}</Button>
                <Button
                  variant="peligro"
                  onClick={() => {
                    setConfirmReset(false)
                    void resetDemo().then(() => setResetDone(true))
                  }}
                >
                  {D.siRestablecer}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secundario" onClick={() => { setResetDone(false); setConfirmReset(true) }}>
              {D.restablecer}
            </Button>
          )}
        </div>
      </main>
    </div>
  )
}

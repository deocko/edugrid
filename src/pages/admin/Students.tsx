import { useMemo, useState, type FormEvent } from 'react'
import { CurpField } from '../../components/CurpField'
import { errorCurp, normalizarCurp } from '../../lib/importar'
import { Link, useSearchParams } from 'react-router'
import { useEstadoPantalla } from '../../lib/regreso'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Notice, PageHeader, Select, Table, Switch, TD, TH } from '../../components/ui'
import { PersonAvatarButton } from '../../components/PersonPhotos'
import type { Guardian, Level, Student } from '../../data/types'
import { formatMoney, nowISO, uid, plural } from '../../lib/format'
import { studentBalance } from '../../lib/finance'
import { LEVEL_LABEL, groupLabel, levelOfGroup, schoolLevels, studentName } from '../../lib/scope'
import { newQrCode } from '../../lib/qr'
import { useApp } from '../../state/context'
import { GuardianPicker } from '../../components/GuardianPicker'
import { ImportarExcel, ListaInvitaciones } from '../../components/ImportarExcel'
import { useInvitar } from '../../lib/invitar'
import { BotonExportar } from '../../components/BotonExportar'
import { InvitacionesModulo } from '../../components/Invitaciones'
import type { ResultadoInvitacion } from '../../data/cuentaTipos'
import { isPreschool } from '../../lib/scope'
import { DateInput } from '../../components/DateInput'
import { carrerasDe, gradosDeCarrera, gradosUniversidadSinCarrera } from '../../lib/carreras'


export function Students() {
  const { db } = useApp()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useEstadoPantalla('buscar', '')
  // «Alumnado por nivel» del inicio llega con el nivel ya elegido.
  const [level, setLevel] = useEstadoPantalla<Level | ''>('nivel', () => schoolLevels(db).find((l) => l === params.get('nivel')) ?? '')
  const [groupId, setGroupId] = useEstadoPantalla('grupo', '')
  const [showWithdrawn, setShowWithdrawn] = useEstadoPantalla('bajas', false)
  const [created, setCreated] = useState<Student | null>(null)
  const [invitadas, setInvitadas] = useState<ResultadoInvitacion[]>([])
  const open = params.get('alta') === '1'

  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return db.students
      .filter((s) => (showWithdrawn ? s.status === 'baja' : s.status === 'activo'))
      .filter((s) => !level || levelOfGroup(db, s.groupId) === level)
      .filter((s) => !groupId || s.groupId === groupId)
      .filter((s) => !term || `${studentName(s)} ${s.enrollmentId}`.toLowerCase().includes(term))
      .sort((a, b) => a.lastName.localeCompare(b.lastName))
  }, [db, q, level, groupId, showWithdrawn])

  return (
    <>
      <PageHeader
        title="Alumnado"
        subtitle={`${plural(db.students.filter((s) => s.status === 'activo').length, 'estudiante inscrito', 'estudiantes inscritos')} en el ciclo actual`}
        actions={
          <Button icon="mas" onClick={() => setParams({ alta: '1' }, { replace: true })}>
            Inscribir alumna o alumno
          </Button>
        }
        masAcciones={
          <>
            <ImportarExcel tipo="alumnos" />
            <BotonExportar
              datos={() => ({
                archivo: showWithdrawn ? 'alumnos-dados-de-baja' : 'alumnos',
                hoja: 'Alumnado',
                columnas: ['Alumna o alumno', 'Matrícula', 'Grupo', 'Consentimiento', 'Saldo'],
                filas: list.map((s) => [
                  studentName(s),
                  s.enrollmentId,
                  groupLabel(db, s.groupId),
                  s.guardianIds.every((gid) => db.guardians.find((g) => g.id === gid)?.consentAt) ? 'Firmado' : 'Pendiente',
                  studentBalance(db, s.id).balance,
                ]),
              })}
            />
          </>
        }
      />
      {created && (
        <div className="mb-4">
          <Notice tone="exito" icon="check">
            <strong>{studentName(created)}</strong> quedó con inscripción en {groupLabel(db, created.groupId)}.{' '}
            <Link to={`/alumnos/${created.id}`} className="font-semibold underline">
              Ver expediente
            </Link>{' '}
            ·{' '}
            <Link to={`/pagos?registrar=cargo&alumno=${created.id}`} className="font-semibold underline">
              Generar cargo
            </Link>
          </Notice>
          {invitadas.length > 0 && <div className="mt-3"><ListaInvitaciones resultados={invitadas} /></div>}
        </div>
      )}
      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Field label="Buscar">{(id) => <Input id={id} type="search" placeholder="Nombre o matrícula" value={q} onChange={(e) => setQ(e.target.value)} />}</Field>
          {/* Mensaje 88: en modo sencillo basta buscar; un filtro puesto siempre se ve, para poder quitarlo. */}
          <div data-extra={level || groupId ? undefined : ''}><Field label="Nivel">
            {(id) => (
              <Select id={id} value={level} onChange={(e) => { setLevel(e.target.value as Level | ''); setGroupId('') }}>
                <option value="">Todos los niveles</option>
                {schoolLevels(db).map((l) => (
                  <option key={l} value={l}>{LEVEL_LABEL[l]}</option>
                ))}
              </Select>
            )}
          </Field></div>
          <div data-extra={level || groupId ? undefined : ''}><Field label="Grupo">
            {(id) => (
              <Select id={id} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">Todos los grupos</option>
                {db.groups.filter((g) => !level || levelOfGroup(db, g.id) === level).map((g) => (
                  <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>
                ))}
              </Select>
            )}
          </Field></div>
        </div>
        <div data-extra={showWithdrawn ? undefined : ''}><Switch className="mb-3" checked={showWithdrawn} onChange={setShowWithdrawn} label={`Mostrar bajas del alumnado (${db.students.filter((s) => s.status === 'baja').length})`} /></div>
        {list.length === 0 ? (
          <EmptyState icon="buscar" title={showWithdrawn ? 'No hay bajas en el alumnado' : db.students.some((s) => s.status === 'activo') ? 'No encontramos a nadie con ese nombre' : 'Aún no hay alumnado inscrito'}>{showWithdrawn ? 'Cuando des de baja a una alumna o un alumno, aparecerá aquí.' : db.students.some((s) => s.status === 'activo') ? 'Prueba con otro nombre o quita los filtros.' : 'Inscribe a tu primera alumna o alumno, o importa al alumnado desde Excel.'}</EmptyState>
        ) : (
          <Table caption="Lista del alumnado">
            <thead>
              <tr>
                <th className={TH}>Alumna o alumno</th>
                <th className={TH}>Grupo</th>
                <th className={`${TH} hidden md:table-cell`} data-extra="">Consentimiento</th>
                <th className={`${TH} text-right`} data-extra="">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const bal = studentBalance(db, s.id)
                const consent = s.guardianIds.every((gid) => db.guardians.find((g) => g.id === gid)?.consentAt)
                return (
                  <tr key={s.id}>
                    <td className={TD}>
                      <div className="flex items-center gap-3">
                        <span className="contents" data-extra=""><PersonAvatarButton table="students" id={s.id} name={studentName(s)} photo={s.photo} profilePhoto={s.profilePhoto} size={36} /></span>
                        <div className="min-w-0">
                          <Link to={`/alumnos/${s.id}`} className="inline-flex min-h-11 items-center font-semibold text-link no-underline hover:underline">
                            {studentName(s)}
                          </Link>
                          <p className="text-xs text-muted" data-extra="">{s.enrollmentId}</p>
                        </div>
                      </div>
                    </td>
                    <td className={TD}>{groupLabel(db, s.groupId)}</td>
                    <td className={`${TD} hidden md:table-cell`} data-extra="">{consent ? <Badge tone="exito">Firmado</Badge> : <Badge tone="aviso">Pendiente</Badge>}</td>
                    <td className={`${TD} text-right font-semibold whitespace-nowrap ${bal.overdue > 0 ? 'text-danger' : 'text-heading'}`} data-extra="">{formatMoney(bal.balance)}</td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <div data-extra=""><InvitacionesModulo tipo="alumno" /></div>
      <Modal open={open} onClose={() => setParams({}, { replace: true })} title="Inscribir alumna o alumno">
        <EnrollForm
          onDone={(s, r) => {
            setCreated(s)
            setInvitadas(r)
            setParams({}, { replace: true })
          }}
        />
      </Modal>
    </>
  )
}

function EnrollForm({ onDone }: { onDone: (s: Student, invitadas: ResultadoInvitacion[]) => void }) {
  const { db, act, esDemo } = useApp()
  const invitar = useInvitar()
  const [form, setForm] = useState({ firstName: '', lastName: '', birthDate: '', curp: '', groupId: '', guardianMode: 'nuevo' as 'nuevo' | 'existente', guardianId: '', gFirst: '', gLast: '', gRelation: 'Madre' as Guardian['relation'], gEmail: '', gPhone: '', consent: false })
  const [error, setError] = useState('')
  const [revisarCurp, setRevisarCurp] = useState(false)
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  // Universidad (Mensaje 26): primero la carrera, luego el semestre y el grupo. «» = semestres generales (sin carrera).
  const [uni, setUni] = useState<{ on: boolean; carreraId: string; gradeId: string }>({ on: false, carreraId: '', gradeId: '' })
  const ciclo = db.cycles.find((c) => c.active)
  const gruposDe = (gradeId: string) => db.groups.filter((g) => g.gradeId === gradeId && (!ciclo || g.cycleId === ciclo.id))
  const carrerasActivas = carrerasDe(db).filter((c) => c.activa && gradosDeCarrera(db, c.id).some((g) => gruposDe(g.id).length))
  const generales = gradosUniversidadSinCarrera(db).filter((g) => gruposDe(g.id).length)
  const hayUniversidad = carrerasActivas.length > 0 || generales.length > 0
  const semestres = uni.on ? (uni.carreraId ? gradosDeCarrera(db, uni.carreraId) : generales).filter((g) => gruposDe(g.id).length) : []
  const elegirGrupo = (v: string) => {
    if (v === '__universidad') {
      const carreraId = carrerasActivas[0]?.id ?? ''
      setUni({ on: true, carreraId, gradeId: '' })
      set('groupId', '')
    } else {
      setUni({ on: false, carreraId: '', gradeId: '' })
      set('groupId', v)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const curp = normalizarCurp(form.curp)
    if (!form.firstName.trim() || !form.lastName.trim() || !form.birthDate || !form.groupId) return setError('Completa nombre, apellidos, fecha de nacimiento y grupo.')
    if (errorCurp(curp)) return setRevisarCurp(true)
    if (form.guardianMode === 'nuevo' && (!form.gFirst.trim() || !form.gLast.trim() || !form.gPhone.trim())) return setError('Escribe nombre, apellidos y teléfono de la madre, padre, tutora o tutor.')
    if (form.guardianMode === 'existente' && !form.guardianId) return setError('Elige a la madre, padre, tutora o tutor.')
    if (!form.consent) return setError('Para inscribir a un menor se necesita el consentimiento de su madre, padre, tutora o tutor.')

    const now = nowISO()
    let guardianId = form.guardianId
    const newGuardian: Guardian | null =
      form.guardianMode === 'nuevo'
        ? { id: uid('tu'), firstName: form.gFirst.trim(), lastName: form.gLast.trim(), relation: form.gRelation, email: form.gEmail.trim(), phone: form.gPhone.trim(), rfc: 'XAXX010101000', taxName: 'PUBLICO EN GENERAL', taxZip: db.meta.cfdiConfig.codigoPostal, taxRegime: '616', consentAt: now }
        : null
    if (newGuardian) guardianId = newGuardian.id
    const seq = db.students.length + 1
    const student: Student = { id: uid('al'), firstName: form.firstName.trim(), lastName: form.lastName.trim(), birthDate: form.birthDate, curp: curp || 'PENDIENTE', groupId: form.groupId, guardianIds: [guardianId], enrollmentId: `${esDemo ? 'DEMO' : 'MAT'}-${String(seq).padStart(4, '0')}`, status: 'activo', createdAt: now, qrCode: newQrCode(db.students.map((x) => x.qrCode)) }
    await act(
      async (repo) => {
        if (newGuardian) await repo.insert('guardians', [newGuardian])
        else await repo.update('guardians', guardianId, { consentAt: db.guardians.find((g) => g.id === guardianId)?.consentAt ?? now })
        await repo.insert('students', [student])
      },
      { action: 'Inscribió a estudiante', detail: `${studentName(student)} en ${groupLabel(db, student.groupId)}` },
    )
    // La familia nueva con correo recibe su invitación; el alumno (desde primaria) también, al correo de su tutor.
    // E1: con un tutor ya registrado, el hijo nuevo también recibe su perfil de Alumno (si la familia ya
    // tiene cuenta, el servidor lo agrega directo a esa cuenta; si no, va en su invitación pendiente).
    const tutor = newGuardian ?? db.guardians.find((g) => g.id === guardianId)
    const correo = tutor?.email.trim().toLowerCase() ?? ''
    const alumno = isPreschool(levelOfGroup(db, student.groupId)) ? [] : [{ tipo: 'alumno' as const, referencia: student.id, correo, nombre: studentName(student) }]
    const invitadas = tutor && correo
      ? await invitar(newGuardian ? [{ tipo: 'familia', referencia: newGuardian.id, correo, nombre: `${newGuardian.firstName} ${newGuardian.lastName}` }, ...alumno] : alumno)
      : []
    onDone(student, invitadas)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-bold text-heading">Datos de la alumna o el alumno</legend>
        <Field label="Nombre(s)">{(id) => <Input id={id} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="off" />}</Field>
        <Field label="Apellidos">{(id) => <Input id={id} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" />}</Field>
        <Field label="Fecha de nacimiento">{(id) => <DateInput id={id} value={form.birthDate} onChange={(v) => set('birthDate', v)} />}</Field>
        <CurpField label="CURP (opcional)" hint="Puedes capturarla después" value={form.curp} onChange={(v) => set('curp', v)} revisar={revisarCurp} onBlur={() => setRevisarCurp(true)} />
        <div className="sm:col-span-2">
          <Field label="Grupo">
            {(id) => (
              <Select id={id} value={uni.on ? '__universidad' : form.groupId} onChange={(e) => elegirGrupo(e.target.value)}>
                <option value="">Elige un grupo</option>
                {schoolLevels(db).filter((l) => l !== 'universidad' && db.groups.some((g) => levelOfGroup(db, g.id) === l)).map((l) => (
                  <optgroup key={l} label={LEVEL_LABEL[l]}>
                    {db.groups.filter((g) => levelOfGroup(db, g.id) === l).map((g) => (
                      <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>
                    ))}
                  </optgroup>
                ))}
                {hayUniversidad && (
                  <optgroup label={LEVEL_LABEL.universidad}>
                    <option value="__universidad">Universidad: elegir carrera, semestre y grupo</option>
                  </optgroup>
                )}
              </Select>
            )}
          </Field>
          {uni.on && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2" data-inscribir-universidad>
              <div className="sm:col-span-2">
              <Field label="Carrera">
                {(id) => (
                  <Select id={id} value={uni.carreraId} onChange={(e) => { setUni({ on: true, carreraId: e.target.value, gradeId: '' }); set('groupId', '') }}>
                    {carrerasActivas.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.clave ? ` (${c.clave})` : ''}</option>)}
                    {generales.length > 0 && <option value="">Sin carrera (semestres generales)</option>}
                  </Select>
                )}
              </Field>
              </div>
              <Field label="Semestre">
                {(id) => (
                  <Select id={id} value={uni.gradeId} onChange={(e) => { const gradeId = e.target.value; setUni({ ...uni, gradeId }); set('groupId', gruposDe(gradeId).length === 1 ? gruposDe(gradeId)[0]!.id : '') }}>
                    <option value="">Elige el semestre</option>
                    {semestres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Grupo">
                {(id) => (
                  <Select id={id} value={form.groupId} onChange={(e) => set('groupId', e.target.value)} disabled={!uni.gradeId}>
                    <option value="">{uni.gradeId ? 'Elige el grupo' : 'Primero el semestre'}</option>
                    {uni.gradeId && gruposDe(uni.gradeId).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </Select>
                )}
              </Field>
            </div>
          )}
          {db.groups.length === 0 && (
            <p className="mt-2 text-sm text-warning" role="status">
              Tu escuela todavía no tiene grupos. Créalos en{' '}
              <Link to="/admin/escuela" className="font-semibold text-link underline">Ciclos y grupos</Link> o importa a tu alumnado desde Excel (la vista previa te avisa antes de crear un grupo).
            </p>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold text-heading">Madre, padre, tutora o tutor</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex min-h-11 items-center gap-2">
            <input type="radio" name="gmode" checked={form.guardianMode === 'nuevo'} onChange={() => set('guardianMode', 'nuevo')} className="size-5 accent-[var(--c-primary)]" /> Registrar nuevo
          </label>
          <label className="inline-flex min-h-11 items-center gap-2">
            <input type="radio" name="gmode" checked={form.guardianMode === 'existente'} onChange={() => set('guardianMode', 'existente')} className="size-5 accent-[var(--c-primary)]" /> Ya tiene registro (hermanas o hermanos)
          </label>
        </div>
        {form.guardianMode === 'existente' ? (
          <GuardianPicker db={db} value={form.guardianId} onChange={(id) => set('guardianId', id)} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre(s)">{(id) => <Input id={id} value={form.gFirst} onChange={(e) => set('gFirst', e.target.value)} />}</Field>
            <Field label="Apellidos">{(id) => <Input id={id} value={form.gLast} onChange={(e) => set('gLast', e.target.value)} />}</Field>
            <Field label="Parentesco">
              {(id) => (
                <Select id={id} value={form.gRelation} onChange={(e) => set('gRelation', e.target.value as Guardian['relation'])}>
                  <option>Madre</option>
                  <option>Padre</option>
                  <option>Tutora</option>
                  <option>Tutor</option>
                </Select>
              )}
            </Field>
            <Field label="Teléfono">{(id) => <Input id={id} type="tel" value={form.gPhone} onChange={(e) => set('gPhone', e.target.value)} />}</Field>
            <div className="sm:col-span-2">
              <Field label="Correo (opcional)">{(id) => <Input id={id} type="email" value={form.gEmail} onChange={(e) => set('gEmail', e.target.value)} />}</Field>
            </div>
          </div>
        )}
      </fieldset>

      <label className="flex items-start gap-3 rounded-xl bg-surface-2 p-3 text-sm">
        <input type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--c-primary)]" />
        <span>
          La madre, padre, tutora o tutor leyó el{' '}
          <Link to="/privacidad" className="font-semibold text-link underline" target="_blank">
            aviso de privacidad
          </Link>{' '}
          y da su consentimiento para tratar los datos del menor.
        </span>
      </label>

      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end">
        <Button type="submit" icon="check">
          Inscribir alumna o alumno
        </Button>
      </div>
    </form>
  )
}

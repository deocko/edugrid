import { useState } from 'react'
import { ListaInvitaciones } from '../../components/ImportarExcel'
import { Badge, Button, Card, Field, Input, Modal, Notice, Select, Table, TD, TH } from '../../components/ui'
import { cuentaApi, hayServidor } from '../../data/cuenta'
import type { ResultadoInvitacion } from '../../data/cuentaTipos'
import type { RoleAssignment, StaffMember, StaffRole } from '../../data/types'
import { nowISO, uid } from '../../lib/format'
import { useInvitar } from '../../lib/invitar'
import { AREA_INFO, AREAS, limpiarPermisos, NIVEL_LABEL, nivelDe, nombreRol, PLANTILLAS, ROL_ADMIN, ROL_SIN_ACCESO, type Nivel, type Permisos, type PlantillaId } from '../../lib/roles'
import { useApp } from '../../state/context'

const TONO_NIVEL: Record<Nivel, string> = { total: 'bg-success-bg text-success', lectura: 'bg-warning-bg text-warning', ninguno: 'bg-surface-2 text-muted' }
const PLANTILLAS_ORDEN: PlantillaId[] = ['caja', 'control', 'direccion', 'recepcion', 'personalizado']

export const NivelChip = ({ n }: { n: Nivel }) => <span className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ${TONO_NIVEL[n]}`}>{NIVEL_LABEL[n]}</span>

/** Cambios de roles: con servidor, por la API de roles (que revisa que nadie se quite el suyo); sin servidor, aquí. */
function useRoles() {
  const { repo, act, cuenta, session } = useApp()
  const token = cuenta?.token
  return {
    asignar: async (staffId: string, roleId: string, detalle: string) => {
      if (hayServidor()) {
        await repo.confirmar?.()
        await cuentaApi.rolAsignar(token, staffId, roleId)
        await act(async () => void (await repo.actualizar?.()), { action: 'Cambió el rol de una persona', detail: detalle })
        return
      }
      if (staffId === session.personId) throw new Error('No puedes cambiar ni quitar tu propio rol: la escuela siempre necesita una persona administradora.')
      const fila: RoleAssignment = { id: staffId, staffId, roleId, at: nowISO(), by: session.name }
      await act((rp) => rp.upsert('roleAssignments', [fila]), { action: 'Cambió el rol de una persona', detail: detalle })
    },
    agregar: async (p: { nombre: string; correo: string; puesto: string; roleId: string }, detalle: string): Promise<StaffMember> => {
      if (hayServidor()) {
        await repo.confirmar?.()
        const r = await cuentaApi.rolPersonal(token, p)
        await act(async () => void (await repo.actualizar?.()), { action: 'Dio de alta personal con rol', detail: detalle })
        return r.staff
      }
      const staff: StaffMember = { id: uid('st'), name: p.nombre, position: p.puesto || 'Personal administrativo', ...(p.correo ? { email: p.correo } : {}) }
      await act(
        async (rp) => {
          await rp.insert('staff', [staff])
          await rp.upsert('roleAssignments', [{ id: staff.id, staffId: staff.id, roleId: p.roleId, at: nowISO(), by: session.name }])
        },
        { action: 'Dio de alta personal con rol', detail: detalle },
      )
      return staff
    },
  }
}

/** «Roles y permisos»: roles del personal (crear, editar, quitar) y quién tiene cada uno. */
export function RolesPersonal() {
  const { db, act, session, cuenta } = useApp()
  const roles = db.staffRoles
  const asignaciones = db.roleAssignments
  const rolDe = (staffId: string) => asignaciones.find((a) => a.staffId === staffId)?.roleId ?? ROL_ADMIN
  const [editar, setEditar] = useState<StaffRole | 'nuevo' | null>(null)
  const [agregar, setAgregar] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [invitaciones, setInvitaciones] = useState<ResultadoInvitacion[]>([])
  const api = useRoles()

  const personasCon = (roleId: string) => db.staff.filter((s) => rolDe(s.id) === roleId)

  const quitarRol = async (r: StaffRole) => {
    setError('')
    setOk('')
    if (personasCon(r.id).length) return setError(`«${r.nombre}» todavía lo tiene ${personasCon(r.id).length === 1 ? 'una persona' : `${personasCon(r.id).length} personas`}. Cámbiales el rol primero.`)
    await act((rp) => rp.remove('staffRoles', r.id), { action: 'Quitó un rol del personal', detail: r.nombre })
    setOk(`Se quitó el rol «${r.nombre}».`)
  }

  const cambiar = async (s: StaffMember, roleId: string) => {
    setError('')
    setOk('')
    try {
      await api.asignar(s.id, roleId, `${s.name}: ${nombreRol(roles, roleId)}`)
      setOk(roleId === ROL_SIN_ACCESO ? `${s.name} ya no tiene acceso. Si tenía la app abierta, la próxima consulta ya se le niega.` : `${s.name} ahora tiene el rol «${nombreRol(roles, roleId)}».`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el rol.')
    }
  }

  return (
    <div className="space-y-4">
      {ok && <div role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
      {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}

      <Card
        title="Roles del personal"
        action={<Button icon="mas" onClick={() => setEditar('nuevo')}>Nuevo rol</Button>}
      >
        <p className="mb-3 text-sm text-muted">
          Para caja, control escolar, dirección, recepción o lo que necesite tu escuela. Cada persona tiene un solo rol y solo ve los módulos de ese rol. Si en tu escuela solo administra una persona, no tienes que hacer nada aquí.
        </p>
        {roles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted" data-sin-roles>Todavía no hay roles. Crea uno desde una plantilla.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" data-roles>
            {roles.map((r) => {
              const gente = personasCon(r.id)
              return (
                <li key={r.id} className="card-tint sombra-tarjeta rounded-[1.25rem] border p-4" data-rol={r.nombre}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-heading">{r.nombre}</p>
                      <p className="text-xs text-muted">{PLANTILLAS[r.plantilla as PlantillaId]?.nombre ?? 'Personalizado'} · {gente.length === 1 ? '1 persona' : `${gente.length} personas`}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="secundario" onClick={() => setEditar(r)} aria-label={`Editar el rol ${r.nombre}`}>Editar</Button>
                      <Button variant="peligro" onClick={() => void quitarRol(r)} aria-label={`Quitar el rol ${r.nombre}`}>Quitar</Button>
                    </div>
                  </div>
                  <p className="mt-2 text-sm">
                    {AREAS.filter((a) => nivelDe(limpiarPermisos(r.permisos), a) !== 'ninguno')
                      .map((a) => `${AREA_INFO[a].nombre}${nivelDe(limpiarPermisos(r.permisos), a) === 'lectura' ? ' (consulta)' : ''}`)
                      .join(' · ') || 'Sin áreas'}
                  </p>
                  {gente.length > 0 && <p className="mt-1 text-xs text-muted">Lo tienen: {gente.map((g) => g.name).join(', ')}</p>}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card title="Personal y su rol" action={<Button icon="mas" variant="secundario" onClick={() => setAgregar(true)}>Agregar persona</Button>}>
        <p className="mb-3 text-sm text-muted">
          El personal entra con su correo (no es familia ni docente). Quitarle el rol le quita el acceso de inmediato. Nadie puede quitarse su propio rol y la escuela siempre conserva al menos a una persona administradora.
        </p>
        <Table caption="Personal de la escuela">
          <thead>
            <tr>
              <th className={TH}>Persona</th>
              <th className={TH}>Rol</th>
            </tr>
          </thead>
          <tbody>
            {db.staff.map((s) => {
              const yo = session.personId === s.id
              const actual = rolDe(s.id)
              return (
                <tr key={s.id} data-personal={s.name}>
                  <td className={TD}>
                    <p className="font-semibold text-heading">{s.name}{yo && <span className="ml-2"><Badge tone="info">Tú</Badge></span>}</p>
                    <p className="text-xs text-muted">{s.position}{s.email ? ` · ${s.email}` : ''}</p>
                  </td>
                  <td className={TD}>
                    {yo ? (
                      <p className="text-sm">Administración <span className="block text-xs text-muted">No puedes cambiar tu propio rol.</span></p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Select aria-label={`Rol de ${s.name}`} value={actual} onChange={(e) => void cambiar(s, e.target.value)} className="max-w-60">
                          <option value={ROL_ADMIN}>Administración (todo)</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>{r.nombre}</option>
                          ))}
                          <option value={ROL_SIN_ACCESO}>Sin acceso</option>
                        </Select>
                        {actual !== ROL_SIN_ACCESO && (
                          <Button variant="secundario" onClick={() => void cambiar(s, ROL_SIN_ACCESO)} aria-label={`Quitar el acceso de ${s.name}`}>Quitar acceso</Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
        {invitaciones.length > 0 && <div className="mt-3"><ListaInvitaciones resultados={invitaciones} /></div>}
        {!cuenta && <p className="mt-3 text-xs text-muted">En la demo no se mandan invitaciones: con una escuela real, la persona recibe su liga por correo.</p>}
      </Card>

      <Modal open={editar !== null} onClose={() => setEditar(null)} title={editar === 'nuevo' ? 'Nuevo rol' : 'Editar rol'}>
        {editar !== null && <EditorRol rol={editar === 'nuevo' ? null : editar} onListo={(m) => { setEditar(null); setOk(m) }} />}
      </Modal>
      <Modal open={agregar} onClose={() => setAgregar(false)} title="Agregar persona del personal">
        {agregar && (
          <AltaPersonal
            roles={roles}
            onListo={(m, inv) => {
              setAgregar(false)
              setOk(m)
              setInvitaciones(inv)
            }}
            agregar={api.agregar}
          />
        )}
      </Modal>
    </div>
  )
}

function EditorRol({ rol, onListo }: { rol: StaffRole | null; onListo: (mensaje: string) => void }) {
  const { act } = useApp()
  const [plantilla, setPlantilla] = useState<PlantillaId>((rol?.plantilla as PlantillaId) ?? 'caja')
  const [nombre, setNombre] = useState(rol?.nombre ?? PLANTILLAS.caja.nombre)
  const [permisos, setPermisos] = useState<Permisos>(rol ? limpiarPermisos(rol.permisos) : PLANTILLAS.caja.permisos)
  const [error, setError] = useState('')

  const elegir = (p: PlantillaId) => {
    setPlantilla(p)
    if (!rol || nombre === PLANTILLAS[plantilla].nombre) setNombre(PLANTILLAS[p].nombre)
    setPermisos({ ...PLANTILLAS[p].permisos })
  }
  const guardar = async () => {
    const n = nombre.trim()
    if (n.length < 3) return setError('Escribe el nombre del rol.')
    if (AREAS.every((a) => nivelDe(permisos, a) === 'ninguno')) return setError('Elige al menos un área.')
    const fila: StaffRole = { id: rol?.id ?? uid('rol'), nombre: n, plantilla, permisos: limpiarPermisos(permisos), createdAt: rol?.createdAt ?? nowISO(), ...(rol ? { updatedAt: nowISO() } : {}) }
    await act((rp) => (rol ? rp.update('staffRoles', rol.id, fila) : rp.insert('staffRoles', [fila])), { action: rol ? 'Editó un rol del personal' : 'Creó un rol del personal', detail: n })
    onListo(rol ? `Se guardó el rol «${n}».` : `Se creó el rol «${n}». Ya puedes asignarlo a tu personal.`)
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-heading">Plantilla</legend>
        <div className="grid gap-2">
          {PLANTILLAS_ORDEN.map((p) => (
            <label key={p} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${plantilla === p ? 'border-primary bg-surface-2' : 'border-line'}`}>
              <input type="radio" name="plantilla" value={p} checked={plantilla === p} onChange={() => elegir(p)} className="mt-1" />
              <span>
                <span className="block font-semibold text-heading">{PLANTILLAS[p].nombre}</span>
                <span className="text-xs text-muted">{PLANTILLAS[p].descripcion}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Nombre del rol">{(id) => <Input id={id} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />}</Field>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-heading">Área por área</legend>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {AREAS.map((a) => (
            <li key={a} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-heading">{AREA_INFO[a].nombre}</span>
                <span className="text-xs text-muted">{AREA_INFO[a].descripcion}</span>
              </span>
              <Select
                aria-label={`Permiso en ${AREA_INFO[a].nombre}`}
                value={nivelDe(permisos, a)}
                onChange={(e) => {
                  setPlantilla('personalizado')
                  setPermisos({ ...permisos, [a]: e.target.value as Nivel })
                }}
                className="w-40"
              >
                {(['ninguno', 'lectura', 'total'] as Nivel[]).map((n) => (
                  <option key={n} value={n}>{NIVEL_LABEL[n]}</option>
                ))}
              </Select>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Datos bancarios, cobro, roles, respaldo y el plan de la escuela son siempre solo de la administración.</p>
      </fieldset>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button onClick={() => void guardar()} icon="check">{rol ? 'Guardar rol' : 'Crear rol'}</Button>
      </div>
    </div>
  )
}

function AltaPersonal({
  roles,
  onListo,
  agregar,
}: {
  roles: StaffRole[]
  onListo: (mensaje: string, invitaciones: ResultadoInvitacion[]) => void
  agregar: (p: { nombre: string; correo: string; puesto: string; roleId: string }, detalle: string) => Promise<StaffMember>
}) {
  const invitar = useInvitar()
  const [nombre, setNombre] = useState('')
  const [correo, setCorreo] = useState('')
  const [puesto, setPuesto] = useState('')
  const [roleId, setRoleId] = useState(roles[0]?.id ?? ROL_ADMIN)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const guardar = async () => {
    setError('')
    if (nombre.trim().length < 3) return setError('Escribe el nombre de la persona.')
    const c = correo.trim().toLowerCase()
    if (c && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return setError('El correo no tiene un formato válido.')
    setEnviando(true)
    try {
      const staff = await agregar({ nombre: nombre.trim(), correo: c, puesto: puesto.trim(), roleId }, `${nombre.trim()} · ${nombreRol(roles, roleId)}`)
      const inv = c ? await invitar([{ tipo: 'administrador', referencia: staff.id, correo: c, nombre: staff.name }]) : []
      onListo(`${staff.name} quedó con el rol «${nombreRol(roles, roleId)}».${inv.length ? ' Se le mandó la invitación por correo.' : ''}`, inv)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo agregar a la persona.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-3">
      <Field label="Nombre completo">{(id) => <Input id={id} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" />}</Field>
      <Field label="Correo" hint="Le llega la invitación para crear su contraseña.">{(id) => <Input id={id} type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="off" />}</Field>
      <Field label="Puesto">{(id) => <Input id={id} value={puesto} onChange={(e) => setPuesto(e.target.value)} placeholder="Caja, Control escolar…" />}</Field>
      <Field label="Rol">
        {(id) => (
          <Select id={id} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.nombre}</option>
            ))}
            <option value={ROL_ADMIN}>Administración (todo)</option>
          </Select>
        )}
      </Field>
      {roles.length === 0 && <Notice tone="aviso">Todavía no hay roles: crea uno primero o esta persona entrará con acceso de administración.</Notice>}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button onClick={() => void guardar()} disabled={enviando} icon="enviar">{enviando ? 'Guardando…' : 'Agregar e invitar'}</Button>
      </div>
    </div>
  )
}

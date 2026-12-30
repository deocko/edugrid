import { useState, type CSSProperties, type FormEvent } from 'react'
import { Logo } from '../../brand/Logo'
import { LogoMenu } from '../../brand/SchoolBrand'
import { BotonCopiar } from '../../components/BotonCopiar'
import { CampoSubdominio } from '../../components/CampoSubdominio'
import { Badge, Button, Card, Field, FilePickButton, Input, Notice, PageHeader } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import { direccionDe, errorSubdominio, limpiarSubdominio } from '../../data/subdominio'
import type { Appearance, Branding, SubjectColor } from '../../data/types'
import { Icon } from '../../components/Icon'
import { appearanceOf, DEFAULT_APPEARANCE } from '../../lib/appearance'
import { SUBJECT_COLORS } from '../../lib/subjects'
import { DEFAULT_BRANDING, SCHOOL_PRESETS, brandTokens, brandingOf, contrast, isHex, logoToPng, type SchoolPreset } from '../../lib/branding'
import { colorPropio, superficiesDe, tonosBarra, tonosMenu, varsBarra, varsMenu, type TemaMenu } from '../../lib/menuColor'
import { PaletasMarca } from './PaletasMarca'
import { useApp, useStore } from '../../state/context'

const MAX_LOGO_BYTES = 2 * 1024 * 1024

/** Marca de la escuela: identidad (nombre, logo, colores) y colores de menús y tarjetas. */
export function SchoolSettings() {
  return (
    <>
      <PageHeader title="Configuración de la escuela" subtitle="El logo y los colores que ven todos los miembros." />
      <div className="space-y-4">
        <DireccionEscuela />
        <PaletasMarca />
        <PresetPicker />
        <IdentityForm />
        <MenuForm cual="abajo" />
        <MenuForm cual="lateral" />
        <AppearanceForm />
      </div>
    </>
  )
}

/** General: dirección propia de la escuela (<subdominio>.edugrid.mx). Solo con cuenta real, no en la demo. */
function DireccionEscuela() {
  const { cuenta, actualizarCuenta } = useStore()
  const actual = cuenta?.escuela.subdominio ?? ''
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState(actual)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)
  if (!cuenta || !actual) return null
  const direccion = direccionDe(actual)
  const esAdmin = cuenta.perfil?.tipo === 'administrador'

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setOk('')
    const nuevo = limpiarSubdominio(valor)
    if (nuevo === actual) return setEditando(false)
    const err = errorSubdominio(nuevo)
    if (err) return setError(err)
    setOcupado(true)
    try {
      actualizarCuenta(await cuentaApi.cambiarSubdominio(cuenta.token, nuevo))
      setOk(`Listo. La dirección de tu escuela ahora es ${direccionDe(nuevo)}.`)
      setEditando(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la dirección.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Card title="General">
      <div className="grid gap-3" data-direccion-escuela>
        <p className="text-ink">
          Dirección de tu escuela: <strong className="break-all text-heading" data-direccion>{direccion}</strong>
        </p>
        <div className="flex flex-wrap gap-2">
          <BotonCopiar valor={direccion} etiqueta="Copiar dirección" nombre="la dirección de la escuela" />
          {esAdmin && !editando && (
            <Button variant="secundario" onClick={() => { setValor(actual); setOk(''); setError(''); setEditando(true) }}>
              Cambiar dirección
            </Button>
          )}
        </div>
        {ok && <Notice tone="exito" icon="check">{ok}</Notice>}
        {editando && (
          <form onSubmit={(e) => void guardar(e)} className="grid gap-3 rounded-xl border border-line p-4" noValidate>
            <CampoSubdominio valor={valor} onChange={setValor} propio={actual} label="Nueva dirección" />
            <Notice tone="aviso">Al cambiarlo, la dirección anterior dejará de funcionar.</Notice>
            {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={ocupado} icon="check">{ocupado ? 'Guardando…' : 'Guardar dirección'}</Button>
              <Button variant="fantasma" disabled={ocupado} onClick={() => { setEditando(false); setError('') }}>Cancelar</Button>
            </div>
          </form>
        )}
      </div>
    </Card>
  )
}

function PresetPicker() {
  const { db, act } = useApp()
  const [busy, setBusy] = useState('')
  const current = brandingOf(db.meta)
  const apply = async (p: SchoolPreset) => {
    setBusy(p.id)
    try {
      const logo = p.logoSvg ? await logoToPng(p.logoSvg) : null
      await act(
        (repo) => repo.updateMeta({ school: { ...db.meta.school, name: p.name, shortName: p.shortName }, branding: { logo, primary: p.primary, accent: p.accent } }),
        { action: 'Cambió la marca de la escuela', detail: `Escuela de ejemplo: ${p.name}` },
      )
    } finally {
      setBusy('')
    }
  }
  const active = (p: SchoolPreset) => db.meta.school.name === p.name && current.primary.toLowerCase() === p.primary && current.accent.toLowerCase() === p.accent
  return (
    <Card title="Prueba con otra escuela de ejemplo">
      <p className="mb-3 text-sm text-muted">EDUGRID se adapta a cada escuela que lo contrata. Elige una escuela ficticia para ver cómo cambia el encabezado, los colores y los documentos para toda la comunidad escolar.</p>
      <ul className="grid gap-3 sm:grid-cols-3" data-escuelas-ejemplo>
        {SCHOOL_PRESETS.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => void apply(p)}
              disabled={busy !== ''}
              aria-pressed={active(p)}
              className={`flex h-full w-full flex-col items-start gap-3 rounded-2xl border-2 bg-surface p-4 text-left transition hover:border-link disabled:opacity-60 ${active(p) ? 'border-trazo' : 'border-line'}`}
            >
              <span className="flex h-12 items-center rounded-lg bg-white px-2">
                {p.logoSvg ? <img src={p.logoSvg} alt="" className="h-10 max-w-[11rem] object-contain" /> : <Logo height={26} tone="color" />}
              </span>
              <span className="text-sm font-semibold text-heading">{p.name}</span>
              <span className="flex items-center gap-1.5" aria-hidden="true">
                <span className="size-5 rounded-full" style={{ background: p.primary }} />
                <span className="size-5 rounded-full" style={{ background: p.accent }} />
              </span>
              {active(p) ? <Badge tone="exito">En uso</Badge> : <span className="text-sm font-semibold text-link">{busy === p.id ? 'Aplicando…' : 'Usar esta'}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function IdentityForm() {
  const { db, act } = useApp()
  const saved = brandingOf(db.meta)
  const [name, setName] = useState(db.meta.school.name)
  const [shortName, setShortName] = useState(db.meta.school.shortName)
  const [draft, setDraft] = useState<Branding>(saved)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  // Si otra acción (p. ej. una escuela de ejemplo) cambió lo guardado, el formulario se pone al día.
  const [seen, setSeen] = useState(JSON.stringify([db.meta.school.name, saved]))
  const key = JSON.stringify([db.meta.school.name, saved])
  if (key !== seen) {
    setSeen(key)
    setName(db.meta.school.name)
    setShortName(db.meta.school.shortName)
    setDraft(saved)
  }

  const t = brandTokens(draft)
  const s = superficiesDe(draft, 'claro')
  const pick = async (f?: File) => {
    if (!f) return
    setError('')
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(f.type)) return setError('Usa una imagen PNG, JPG, SVG o WebP.')
    if (f.size > MAX_LOGO_BYTES) return setError('El logo pesa más de 2 MB. Usa una versión más ligera.')
    try {
      setDraft({ ...draft, logo: await logoToPng(f) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el logo.')
    }
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setOk('')
    if (!name.trim()) return setError('Escribe el nombre de la escuela.')
    if (!isHex(draft.primary) || !isHex(draft.accent)) return setError('Los colores deben tener formato #RRGGBB.')
    await act(
      (repo) => repo.updateMeta({ school: { ...db.meta.school, name: name.trim(), shortName: shortName.trim() || name.trim() }, branding: { ...draft, primary: draft.primary.toLowerCase(), accent: draft.accent.toLowerCase() } }),
      { action: 'Cambió la marca de la escuela', detail: name.trim() },
    )
    setOk('Listo. Toda la comunidad escolar ya ve el logo y los colores nuevos.')
  }

  return (
    <Card title="Logo, nombre y colores">
      <form onSubmit={(e) => void save(e)} className="grid gap-6 medio:grid-cols-2">
        <div className="space-y-4">
          <Field label="Nombre de la escuela">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Nombre corto" hint="Se usa en la pestaña del navegador y en espacios pequeños.">{(id) => <Input id={id} value={shortName} onChange={(e) => setShortName(e.target.value)} />}</Field>
          <div>
            <p className="mb-2 text-sm font-semibold text-heading">Logo de la escuela</p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-16 min-w-24 items-center justify-center rounded-xl border border-line bg-white px-3">
                {draft.logo ? <img src={draft.logo} alt="Logo actual de la escuela" className="max-h-12 max-w-[12rem] object-contain" /> : <span className="text-xs text-[#4b5b72]">Sin logo</span>}
              </span>
              <FilePickButton icon="subir" accept="image/png,image/jpeg,image/svg+xml,image/webp" onFile={(f) => void pick(f)}>{draft.logo ? 'Cambiar logo' : 'Subir logo'}</FilePickButton>
              {draft.logo && <Button variant="fantasma" icon="cerrar" onClick={() => setDraft({ ...draft, logo: null })}>Quitar</Button>}
            </div>
            <p className="mt-1 text-xs text-muted">PNG con fondo transparente se ve mejor. Máximo 2 MB. Sin logo se muestra el de EDUGRID.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField label="Color principal" hint="Botones y enlaces" value={draft.primary} onChange={(primary) => setDraft({ ...draft, primary })} />
            <ColorField label="Color de acento" hint="Detalles y avisos" value={draft.accent} onChange={(accent) => setDraft({ ...draft, accent })} />
          </div>
          {t.adjusted && <Notice tone="info">Oscurecimos un poco el color principal en botones y enlaces para que el texto se lea bien.</Notice>}
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-heading">Así lo verán todos</p>
          <div className="overflow-hidden rounded-2xl border border-line" style={{ background: s.fondo, color: s.tinta }} aria-label="Vista previa de la marca">
            <div className="flex items-center gap-3 border-b px-4 py-3" style={{ background: s.superficie, borderColor: s.linea }}>
              {draft.logo ? (
                <span className="py-1"><img src={draft.logo} alt="" className="h-7 max-w-[9rem] object-contain" /></span>
              ) : (
                <Logo height={22} tone="color" />
              )}
              <span className="truncate text-sm font-semibold" style={{ color: s.titulo }}>{name || 'Tu escuela'}</span>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-sm font-bold" style={{ color: t.link }}>Avisos</p>
              <p className="text-lg font-bold" style={{ color: s.titulo }}>Junta de familias el viernes</p>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-xl px-4 py-2 text-sm font-semibold" style={{ background: t.primary, color: t.onPrimary }}>Confirmar lectura</span>
                <span className="rounded-xl border px-4 py-2 text-sm font-semibold" style={{ color: t.link, borderColor: t.link }}>Ver más</span>
              </div>
              <span className="inline-block rounded-full px-2 py-0.5 text-xs font-bold text-[#101d32]" style={{ background: draft.accent }}>Nuevo</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 border-t py-2 text-xs" style={{ background: s.superficie, borderColor: s.linea, color: s.apoyo }}>
              {draft.logo ? (
                <>
                  by <Logo height={12} tone="color" />
                </>
              ) : (
                'EDUGRID · Administra tu escuela'
              )}
            </div>
          </div>
        </div>

        {error && <div className="medio:col-span-2"><Notice tone="peligro">{error}</Notice></div>}
        {ok && <div className="medio:col-span-2" role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
        <div className="flex flex-wrap justify-end gap-2 medio:col-span-2">
          <Button variant="secundario" onClick={() => setDraft(DEFAULT_BRANDING)}>Usar colores de EDUGRID</Button>
          <Button type="submit" icon="check">Guardar marca</Button>
        </div>
      </form>
    </Card>
  )
}

const OPCIONES_MENU: { value: Appearance['menuLateral']; label: string; detalle: string }[] = [
  { value: 'contraste', label: 'Contraste', detalle: 'Oscuro en modo claro (azul marino en EDUGRID) y claro en modo oscuro.' },
  { value: 'tema', label: 'Según el tema', detalle: 'Claro en modo claro y oscuro en modo oscuro.' },
  { value: 'propio', label: 'Color propio', detalle: 'El color de tu escuela, igual en los dos modos.' },
]

type CualMenu = 'abajo' | 'lateral'

/** Los dos menús que la escuela puede colorear, cada uno con lo suyo guardado en `meta.appearance`. */
const MENUS: Record<CualMenu, { titulo: string; nombre: string; ayuda: string; opcion: 'menuAbajo' | 'menuLateral'; color: 'menuAbajoColor' | 'menuColor' }> = {
  abajo: {
    titulo: 'Menú de abajo',
    nombre: 'menú de abajo',
    ayuda: 'Es la barra con íconos que se ve abajo en el celular y la tableta. Se aplica a toda la escuela, también en modo sencillo. La opción activa va en una cápsula que siempre contrasta con el color que elijas.',
    opcion: 'menuAbajo',
    color: 'menuAbajoColor',
  },
  lateral: {
    titulo: 'Menú lateral',
    nombre: 'menú lateral',
    ayuda: 'Es el menú de la izquierda en la computadora y el que se abre con el botón de menú en el celular. Se aplica a toda la escuela, también en modo sencillo.',
    opcion: 'menuLateral',
    color: 'menuColor',
  },
}

/** Mensajes 95 y 97: color de un menú para toda la escuela, con vista previa en claro y oscuro antes de guardar. */
function MenuForm({ cual }: { cual: CualMenu }) {
  const { db, act } = useApp()
  const { titulo, nombre, ayuda, opcion, color: campoColor } = MENUS[cual]
  const look = appearanceOf(db.meta)
  const marca = brandingOf(db.meta)
  const guardado = { opcion: look[opcion], color: look[campoColor] }
  const [draft, setDraft] = useState(guardado)
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)
  // Si lo guardado cambió por otro lado, el formulario se pone al día.
  const key = JSON.stringify(guardado)
  const [seen, setSeen] = useState(key)
  if (key !== seen) {
    setSeen(key)
    setDraft(guardado)
  }
  const cambiar = (patch: Partial<typeof draft>) => {
    setOk('')
    setDraft({ ...draft, ...patch })
  }
  // Lo guardado del otro menú y de las tarjetas se conserva; sin color elegido, el campo no se guarda.
  const conBorrador = (): Appearance => {
    const siguiente: Appearance = { ...look, [opcion]: draft.opcion }
    if (draft.color) siguiente[campoColor] = draft.color
    else delete siguiente[campoColor]
    return siguiente
  }
  const previa = conBorrador()
  const color = colorPropio(draft.color, marca)
  const conPropio: Appearance = { ...previa, [opcion]: 'propio' }
  const propio = cual === 'abajo' ? tonosBarra(conPropio, 'claro', marca) : tonosMenu(conPropio, 'claro', marca)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const etiqueta = OPCIONES_MENU.find((o) => o.value === draft.opcion)?.label ?? draft.opcion
    setOcupado(true)
    try {
      await act((repo) => repo.updateMeta({ appearance: previa }), {
        action: `Cambió el color del ${nombre}`,
        detail: draft.opcion === 'propio' ? `${etiqueta}: ${color}` : etiqueta,
      })
      setOk(etiqueta)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <Card title={titulo}>
      <form onSubmit={(e) => void guardar(e)} className="grid gap-6 medio:grid-cols-2" data-color-menu={cual}>
        <div className="space-y-4">
          <p className="text-sm text-muted">{ayuda}</p>
          <fieldset>
            <legend className="mb-2 block text-sm font-semibold text-heading">Color del {nombre}</legend>
            <div className="grid gap-2">
              {OPCIONES_MENU.map((o) => (
                <label key={o.value} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 bg-surface p-3 ${draft.opcion === o.value ? 'border-link' : 'border-line hover:border-muted'}`}>
                  <input type="radio" name={`color-menu-${cual}`} value={o.value} checked={draft.opcion === o.value} onChange={() => cambiar({ opcion: o.value })} className="mt-0.5 size-5 shrink-0 accent-link" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-heading">{o.label}</span>
                    <span className="block text-sm text-muted">{o.detalle}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {draft.opcion === 'propio' && (
            <div className="space-y-3">
              <ColorField label={`Color propio del ${nombre}`} hint={draft.color ? 'Formato #RRGGBB' : 'Ahora es el color principal de tu marca'} value={color} onChange={(c) => cambiar({ color: c })} />
              {draft.color && <Button variant="secundario" onClick={() => cambiar({ color: undefined })}>Usar el color principal</Button>}
              <Notice tone="info">
                Con este color, el texto del menú va en {contrast(propio.tinta, '#000000') > contrast(propio.tinta, '#ffffff') ? 'claro' : 'oscuro'} para que se lea bien (contraste {(Math.floor(contrast(propio.tinta, propio.fondo) * 10) / 10).toFixed(1)}:1).
              </Notice>
            </div>
          )}
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-heading">Vista previa</p>
          <div className="grid grid-cols-2 gap-3">
            {(['claro', 'oscuro'] as const).map((tema) => (cual === 'abajo' ? <PreviaBarra key={tema} tema={tema} look={previa} /> : <PreviaMenu key={tema} tema={tema} look={previa} />))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 medio:col-span-2">
          <span role="status" aria-live="polite">{ok && <Badge tone="exito">Guardado: {ok}</Badge>}</span>
          <Button type="submit" icon="check" disabled={ocupado}>{ocupado ? 'Guardando…' : `Guardar ${nombre}`}</Button>
        </div>
      </form>
    </Card>
  )
}

/** Un celular en pequeño con el menú de abajo, con los mismos tonos que el de verdad, en el tema indicado. */
function PreviaBarra({ tema, look }: { tema: TemaMenu; look: Appearance }) {
  const { db } = useApp()
  const s = superficiesDe(brandingOf(db.meta), tema)
  return (
    <figure className="m-0 min-w-0">
      <div role="img" aria-label={`Menú de abajo en modo ${tema}`} data-previa-barra={tema} className="rounded-2xl border border-line p-1.5" style={{ background: s.fondo }}>
        <div className="space-y-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-8 rounded-lg" style={{ background: s.superficie }} />
          ))}
        </div>
        <div className="zona-barra mt-3 flex items-center justify-between rounded-full border border-line bg-surface px-2.5 py-2 text-muted" style={varsBarra(tonosBarra(look, tema, brandingOf(db.meta))) as CSSProperties}>
          <span className="capsula-activa -my-1 -ml-1.5 flex items-center gap-1 rounded-full px-1.5 py-1 text-xs font-bold [&_svg]:stroke-[2.5]"><Icon name="inicio" size={16} />Inicio</span>
          <Icon name="avisos" size={16} />
          <Icon name="chat" size={16} />
          <Icon name="menu" size={16} />
        </div>
      </div>
      <figcaption className="mt-1 text-center text-xs text-muted">Modo {tema}</figcaption>
    </figure>
  )
}

/** Un menú en pequeño con los mismos tonos que el de verdad, en el tema indicado. */
function PreviaMenu({ tema, look }: { tema: TemaMenu; look: Appearance }) {
  const { db } = useApp()
  const marca = brandingOf(db.meta)
  const m = tonosMenu(look, tema, marca)
  const s = superficiesDe(marca, tema)
  return (
    <figure className="m-0 min-w-0">
      <div role="img" aria-label={`Menú en modo ${tema}`} data-previa-menu={tema} className="flex overflow-hidden rounded-2xl border border-line" style={{ background: s.fondo }}>
        <div className="zona-menu w-4/5 bg-menu p-2 text-menu-ink" style={varsMenu(m) as CSSProperties}>
          <LogoMenu height={16} logo={marca.logo} nombre="" />
          <p className="mt-1 truncate text-xs font-semibold text-menu-strong">{db.meta.school.shortName}</p>
          <div className="mt-2 space-y-1 text-xs font-semibold">
            <p className="flex items-center gap-1.5 rounded-lg bg-primary px-2 py-1.5 text-nav-active" style={{ boxShadow: `inset 0 0 0 2px ${m.contorno}` }}><Icon name="inicio" size={14} />Inicio</p>
            <p className="flex items-center gap-1.5 px-2 py-1.5"><Icon name="avisos" size={14} />Avisos</p>
            <p className="flex items-center gap-1.5 rounded-lg bg-menu-hover px-2 py-1.5 text-menu-strong"><Icon name="chat" size={14} />Chat</p>
          </div>
          <p className="mt-2 flex items-center gap-1.5 border-t border-menu-line px-2 pt-2 text-xs"><Icon name="salir" size={14} />Salir</p>
        </div>
        <div className="flex-1 space-y-1.5 p-1.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-6 rounded" style={{ background: s.superficie }} />
          ))}
        </div>
      </div>
      <figcaption className="mt-1 text-center text-xs text-muted">Modo {tema}</figcaption>
    </figure>
  )
}

/** Colores de las tarjetas, para toda la escuela. Los menús se eligen aparte (MenuForm). */
function AppearanceForm() {
  const { db, act } = useApp()
  const look = appearanceOf(db.meta)
  const [saved, setSaved] = useState('')
  const set = async (patch: Partial<Appearance>, label: string) => {
    const next = { ...look, ...patch }
    await act((repo) => repo.updateMeta({ appearance: next }), { action: 'Cambió los colores de tarjetas', detail: label })
    setSaved(label)
  }
  const colorName = (c: SubjectColor) => SUBJECT_COLORS.find((x) => x.value === c)?.label ?? c
  return (
    <Card title="Colores de tarjetas">
      <p className="mb-4 text-sm text-muted">Elige el color de las tarjetas. Se aplica al momento para toda la escuela, en modo claro y oscuro.</p>
      <div className="space-y-5">
        <SwatchGroup
          legend="Fondo de las tarjetas"
          value={look.cards}
          special={[
            { value: 'seccion', label: 'Color de cada sección' },
            { value: 'blanco', label: 'Sin color' },
          ]}
          onChange={(v) => void set({ cards: v as Appearance['cards'] }, `Tarjetas: ${v === 'seccion' ? 'color de cada sección' : v === 'blanco' ? 'sin color' : colorName(v as SubjectColor)}`)}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="secundario" onClick={() => void set({ cards: DEFAULT_APPEARANCE.cards }, 'Colores originales')}>Volver a los colores originales</Button>
        <span role="status" aria-live="polite">{saved && <Badge tone="exito">Guardado: {saved}</Badge>}</span>
      </div>
    </Card>
  )
}

function SwatchGroup({ legend, value, special, onChange }: { legend: string; value: string; special: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const chip = (on: boolean) => `inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-3 text-sm font-semibold transition ${on ? 'border-heading text-heading' : 'border-line text-heading hover:border-muted'}`
  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-semibold text-heading">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className="flex flex-wrap gap-2">
        {special.map((o) => {
          const on = value === o.value
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)} className={`${chip(on)} bg-surface`}>
              {o.value === 'blanco' ? (
                <span aria-hidden="true" className="size-5 rounded-full border border-line bg-white dark:bg-surface" />
              ) : (
                <span aria-hidden="true" className="size-5 rounded-full bg-[conic-gradient(var(--c-primary)_0_25%,var(--c-brand-accent,#35c5d9)_0_50%,var(--c-brand-navy,#101d32)_0_75%,var(--c-link)_0)]" />
              )}
              {o.label}
              {on && <Icon name="check" size={16} />}
            </button>
          )
        })}
        {SUBJECT_COLORS.map((c) => {
          const on = value === c.value
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c.label}
              title={c.label}
              onClick={() => onChange(c.value)}
              className={`subj-${c.value} inline-flex size-11 items-center justify-center rounded-full border-2 transition ${on ? 'border-heading' : 'border-transparent hover:border-line'}`}
            >
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--r)] text-[var(--r-on)]">{on && <Icon name="check" size={16} />}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value)
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setText(value)
  }
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="flex items-center gap-2">
          <input type="color" aria-label={`${label}: selector`} value={isHex(value) && value.length === 7 ? value : '#000000'} onChange={(e) => onChange(e.target.value)} className="size-11 shrink-0 cursor-pointer rounded-xl border border-line bg-surface p-1" />
          <Input
            id={id}
            value={text}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value.trim()
              setText(v)
              if (isHex(v)) onChange(v)
            }}
            className="font-mono uppercase"
          />
        </div>
      )}
    </Field>
  )
}

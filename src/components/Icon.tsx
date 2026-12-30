// Iconografía de la app: Lucide (licencia ISC), empaquetada con la app (sin CDN).
// Mensaje 108: los íconos de cada sección tienen diseño propio, llenos y de dos tonos (iconosDiseno.ts); Lucide queda para
// las señales chicas de la interfaz (flechas, cerrar, buscar…) y para tamaños muy pequeños.
// Los nombres en español se mantienen para que el resto del código no dependa de la librería.
import {
  ArrowRight,
  Baby,
  Bell,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  Camera,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Landmark,
  CreditCard,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  HeartHandshake,
  House,
  Layers3,
  LockKeyhole,
  Mail,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  MessagesSquare,
  MonitorPlay,
  MonitorSmartphone,
  Moon,
  NotebookPen,
  Plus,
  QrCode,
  ReceiptText,
  RotateCw,
  ScrollText,
  Search,
  SendHorizontal,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  TriangleAlert,
  Upload,
  UsersRound,
  WalletCards,
  X,
  type LucideIcon,
  MessageSquare,
  UserRound,
  Wallet,
  CloudUpload,
  DatabaseBackup,
  Laptop,
  History,
  UserCog,
  PanelLeftClose,
  PanelLeftOpen,
  CirclePlay,
  FileText,
  Mic,
  Square,
  Type,
  Video,
  createLucideIcon,
} from 'lucide-react'
import { ICONOS_DISENO } from './iconosDiseno'

// Mensaje 42: símbolo universal de accesibilidad (personita con los brazos abiertos), dibujado aquí porque el
// glifo «Accessibility» de Lucide es abstracto y a 26 px no se lee como una persona. Igual a la referencia de
// Diego: cabeza de anillo, brazos en sonrisa, piernas en V invertida justo debajo de los brazos. Estilo Lucide:
// vista 24×24, currentColor, puntas y uniones redondeadas, trazo de 2 (el resto de íconos usa 1.75).
const PersonitaAccesibilidad = createLucideIcon('personita-accesibilidad', [
  ['circle', { cx: '12', cy: '5', r: '2', strokeWidth: '2', key: 'cabeza' }],
  ['path', { d: 'M5 9.5 Q12 12 19 9.5', strokeWidth: '2', key: 'brazos' }],
  ['path', { d: 'M12 10.75v1.75', strokeWidth: '2', key: 'cuerpo' }],
  ['path', { d: 'm12 12.5-3.2 7.5', strokeWidth: '2', key: 'pierna-izq' }],
  ['path', { d: 'm12 12.5 3.2 7.5', strokeWidth: '2', key: 'pierna-der' }],
])

const ICONS = {
  copiar: Copy,
  banco: Landmark,
  inicio: House,
  alumnos: UsersRound,
  docente: GraduationCap,
  estructura: Layers3,
  avisos: Megaphone,
  mensajes: MessageSquareText,
  pagos: WalletCards,
  factura: ReceiptText,
  calendario: CalendarDays,
  horario: Clock3,
  tareas: NotebookPen,
  asistencia: CalendarCheck2,
  calificaciones: ChartNoAxesColumn,
  escudo: ShieldCheck,
  bitacora: ScrollText,
  ajustes: Settings2,
  salir: LogOut,
  sol: Sun,
  qr: QrCode,
  camara: Camera,
  chat: MessagesSquare,
  aula: DoorOpen,
  pantalla: MonitorSmartphone,
  /** Mensaje 48: campus virtual (aula en línea). */
  campus: MonitorPlay,
  luna: Moon,
  mas: Plus,
  subir: Upload,
  descargar: Download,
  alerta: TriangleAlert,
  campana: Bell,
  menu: Menu,
  cerrar: X,
  derecha: ChevronRight,
  izquierda: ChevronLeft,
  check: Check,
  ojo: Eye,
  ojoCerrado: EyeOff,
  correo: Mail,
  candado: LockKeyhole,
  enviar: SendHorizontal,
  buscar: Search,
  hijo: HeartHandshake,
  bebe: Baby,
  libro: BookOpen,
  tarjeta: CreditCard,
  girar: RotateCw,
  borrar: Trash2,
  abajo: ChevronDown,
  flecha: ArrowRight,
  persona: UserRound,
  cartera: Wallet,
  observacion: MessageSquare,
  nube: CloudUpload,
  respaldo: DatabaseBackup,
  pc: Laptop,
  historial: History,
  rol: UserCog,
  contraerMenu: PanelLeftClose,
  expandirMenu: PanelLeftOpen,
  reproducir: CirclePlay,
  // Mensaje 41: entregas de tareas y accesibilidad.
  accesibilidad: PersonitaAccesibilidad,
  archivo: FileText,
  microfono: Mic,
  detener: Square,
  texto: Type,
  video: Video,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS

/** Desde este tamaño se distinguen los dos tonos. */
const MINIMO_DISENO = 18
/** Son señales de la interfaz (una palomita, el botón del menú, mostrar la contraseña): su dibujo con diseño solo se usa en `IconoCaja`. */
const SENALES: IconName[] = ['check', 'menu', 'ojo']
const TONO = { 1: 'var(--i1, currentColor)', 2: 'var(--i2, color-mix(in srgb, currentColor 55%, var(--i3, var(--c-surface))))', 3: 'var(--i3, var(--c-surface))', 4: 'var(--i4, var(--c-tinta-clara, #101d32))' } as const

export function Icon({ name, size = 20, className = '', label, diseno }: { name: IconName; size?: number; className?: string; label?: string; diseno?: boolean }) {
  const a11y = { role: label ? 'img' : undefined, 'aria-hidden': label ? undefined : true, 'aria-label': label } as const
  const piezas = (diseno ?? (size >= MINIMO_DISENO && !SENALES.includes(name))) ? ICONOS_DISENO[name] : undefined
  if (piezas)
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} data-icono={name} {...a11y}>
        {piezas.map(([tono, d, grosor], i) => (
          <path key={i} d={d} style={grosor ? { stroke: TONO[tono], strokeWidth: grosor } : { fill: TONO[tono], opacity: tono === 4 ? 0.2 : undefined }} />
        ))}
      </svg>
    )
  const Svg = ICONS[name]
  return <Svg size={size} strokeWidth={1.75} absoluteStrokeWidth={size < 18} className={`shrink-0 ${className}`} {...a11y} />
}

/**
 * Mensaje 108: ícono con diseño dentro de su contenedor. `clara` va sobre una tarjeta de color sólido y `solida`, sobre una
 * superficie clara, con el color del rubro. `medida` son las clases de tamaño del contenedor.
 */
export function IconoCaja({ name, size, medida, tipo = 'solida', className = '' }: { name: IconName; size: number; medida: string; tipo?: 'clara' | 'solida'; className?: string }) {
  return (
    <span aria-hidden="true" className={`caja-icono ${tipo === 'clara' ? 'caja-clara' : 'caja-solida'} ${medida} ${className}`} data-caja-icono>
      <Icon name={name} size={size} diseno />
    </span>
  )
}

/** Mensaje 108, diseño «Mosaico»: ícono enorme y a todo color de una pieza sólida. Las orillas que recorta las da `className`. */
export function IconoGigante({ name, size, tono, className = '' }: { name: IconName; size: number; tono?: 'aviso' | 'peligro'; className?: string }) {
  return (
    <span aria-hidden="true" className={`icono-gigante ${tono ? `gigante-${tono}` : ''} ${className}`} data-icono-gigante>
      <Icon name={name} size={size} diseno className="block size-full" />
    </span>
  )
}

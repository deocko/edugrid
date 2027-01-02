import { precargarPantallas, perezosa } from './lib/perezosa'
import { hayEscuelaEnDireccion } from './lib/direccion'
import { leerSesionGuardada } from './data/cuenta'
import { ROL_DE_PERFIL } from './data/cuentaTipos'
import type { Role } from './data/types'

// Todas las pantallas, cada una en su propio archivo que se descarga al abrirla. Mensaje 72: las de la app (con
// sesión). Mensaje 96: también las públicas, el acceso y el marco de la app, para que cada quien baje solo lo de la
// pantalla que abrió: quien ve la portada no baja el registro ni el campus, y quien entra a su panel no baja la portada.
export const AppShell = perezosa(() => import('./layout/AppShell'), 'AppShell')
export const InicioSegunModo = perezosa(() => import('./pages/shared/InicioSencillo'), 'InicioSegunModo')
export const Login = perezosa(() => import('./pages/Login'), 'Login')
export const Inicio = perezosa(() => import('./pages/Inicio'), 'Inicio')
export const FuncionModulo = perezosa(() => import('./pages/Modulo'), 'FuncionModulo')
export const Modulo = perezosa(() => import('./pages/Modulo'), 'Modulo')
export const DemoLogin = perezosa(() => import('./pages/DemoLogin'), 'DemoLogin')
export const RegistroEscuela = perezosa(() => import('./pages/cuenta/RegistroEscuela'), 'RegistroEscuela')
export const Invitacion = perezosa(() => import('./pages/cuenta/Invitacion'), 'Invitacion')
export const Restablecer = perezosa(() => import('./pages/cuenta/Restablecer'), 'Restablecer')
export const PruebaTerminada = perezosa(() => import('./pages/cuenta/PruebaTerminada'), 'PruebaTerminada')
export const Privacy = perezosa(() => import('./pages/Privacy'), 'Privacy')
export const AcuerdoTratamiento = perezosa(() => import('./pages/Terminos'), 'AcuerdoTratamiento')
export const LicenciaUso = perezosa(() => import('./pages/Terminos'), 'LicenciaUso')
export const Terminos = perezosa(() => import('./pages/Terminos'), 'Terminos')
export const AvisoPrivacidad = perezosa(() => import('./pages/AvisoPrivacidad'), 'AvisoPrivacidad')
export const Accesibilidad = perezosa(() => import('./pages/Accesibilidad'), 'Accesibilidad')
export const NoEncontrada = perezosa(() => import('./pages/NoEncontrada'), 'NoEncontrada')
export const CampusPage = perezosa(() => import('./pages/campus/CampusPage'), 'CampusPage')
export const Precios = perezosa(() => import('./pages/Precios'), 'Precios')
export const Cotizador = perezosa(() => import('./pages/publico/Cotizador'), 'Cotizador')
export const PreguntasFrecuentesPagina = perezosa(() => import('./pages/PreguntasFrecuentesPagina'), 'PreguntasFrecuentesPagina')
export const QuienesSomos = perezosa(() => import('./pages/QuienesSomos'), 'QuienesSomos')
export const AdminHome = perezosa(() => import('./pages/admin/AdminHome'), 'AdminHome')
export const AuditLog = perezosa(() => import('./pages/admin/AuditLog'), 'AuditLog')
export const Permissions = perezosa(() => import('./pages/admin/Permissions'), 'Permissions')
export const SchoolStructure = perezosa(() => import('./pages/admin/SchoolStructure'), 'SchoolStructure')
export const StudentDetail = perezosa(() => import('./pages/admin/StudentDetail'), 'StudentDetail')
export const Students = perezosa(() => import('./pages/admin/Students'), 'Students')
export const Teachers = perezosa(() => import('./pages/admin/Teachers'), 'Teachers')
export const Families = perezosa(() => import('./pages/admin/Families'), 'Families')
export const Rooms = perezosa(() => import('./pages/admin/Rooms'), 'Rooms')
export const Classes = perezosa(() => import('./pages/admin/Classes'), 'Classes')
export const StatusPage = perezosa(() => import('./pages/academy/StatusPage'), 'StatusPage')
export const ChatPage = perezosa(() => import('./pages/connect/ChatPage'), 'ChatPage')
export const NotificationsPage = perezosa(() => import('./pages/connect/NotificationsPage'), 'NotificationsPage')
export const QrPage = perezosa(() => import('./pages/family/QrPage'), 'QrPage')
export const ScanPage = perezosa(() => import('./pages/shared/ScanPage'), 'ScanPage')
export const AttendancePage = perezosa(() => import('./pages/academy/AttendancePage'), 'AttendancePage')
export const ProgresoPage = perezosa(() => import('./pages/progreso/ProgresoPage'), 'ProgresoPage')
export const GradesPage = perezosa(() => import('./pages/academy/GradesPage'), 'GradesPage')
export const HomeworkPage = perezosa(() => import('./pages/academy/HomeworkPage'), 'HomeworkPage')
export const SchedulePage = perezosa(() => import('./pages/academy/SchedulePage'), 'SchedulePage')
export const TeacherHome = perezosa(() => import('./pages/academy/TeacherHome'), 'TeacherHome')
export const CfdiConfigPage = perezosa(() => import('./pages/cfdi/CfdiConfigPage'), 'CfdiConfigPage')
export const InvoicesPage = perezosa(() => import('./pages/cfdi/InvoicesPage'), 'InvoicesPage')
export const ConnectPage = perezosa(() => import('./pages/connect/ConnectPage'), 'ConnectPage')
export const ChildPage = perezosa(() => import('./pages/family/ChildPage'), 'ChildPage')
export const FamilyCalendar = perezosa(() => import('./pages/family/FamilyCalendar'), 'FamilyCalendar')
export const FamilyHome = perezosa(() => import('./pages/family/FamilyHome'), 'FamilyHome')
export const FamilyPayments = perezosa(() => import('./pages/family/FamilyPayments'), 'FamilyPayments')
export const StudentPayments = perezosa(() => import('./pages/family/FamilyPayments'), 'StudentPayments')
export const ReceiptPage = perezosa(() => import('./pages/pay/ReceiptPage'), 'ReceiptPage')
export const CobroSettings = perezosa(() => import('./pages/admin/CobroSettings'), 'CobroSettings')
export const PayPage = perezosa(() => import('./pages/pay/PayPage'), 'PayPage')
export const StatementPage = perezosa(() => import('./pages/pay/StatementPage'), 'StatementPage')
export const Contratar = perezosa(() => import('./pages/cuenta/Contratar'), 'Contratar')
export const SuscripcionPage = perezosa(() => import('./pages/admin/SuscripcionPage'), 'SuscripcionPage')
export const StudentGrades = perezosa(() => import('./pages/student/StudentPages'), 'StudentGrades')
export const StudentHome = perezosa(() => import('./pages/student/StudentPages'), 'StudentHome')
export const StudentHomework = perezosa(() => import('./pages/student/StudentPages'), 'StudentHomework')
export const StudentSchedule = perezosa(() => import('./pages/student/StudentPages'), 'StudentSchedule')
export const PlataformaPage = perezosa(() => import('./pages/PlataformaPage'), 'PlataformaPage')
export const GiroInstitucion = perezosa(() => import('./pages/admin/GiroInstitucion'), 'GiroInstitucion')
export const SchoolSettings = perezosa(() => import('./pages/admin/SchoolSettings'), 'SchoolSettings')
export const FamilyCards = perezosa(() => import('./pages/family/FamilyCards'), 'FamilyCards')
export const AdminCalendar = perezosa(() => import('./pages/admin/AdminCalendar'), 'AdminCalendar')
export const SettingsHub = perezosa(() => import('./pages/admin/SettingsHub'), 'SettingsHub')
export const CheckinPlaces = perezosa(() => import('./pages/admin/CheckinPlaces'), 'CheckinPlaces')
export const BankSettings = perezosa(() => import('./pages/admin/BankSettings'), 'BankSettings')
export const RespaldoPage = perezosa(() => import('./pages/admin/RespaldoPage'), 'RespaldoPage')
export const ProfilePage = perezosa(() => import('./pages/shared/ProfilePage'), 'ProfilePage')
export const PushSettings = perezosa(() => import('./pages/shared/PushSettings'), 'PushSettings')
export const CursoPage = perezosa(() => import('./pages/campus/AulaVirtual'), 'CursoPage')
export const TareaPage = perezosa(() => import('./pages/shared/TareaPage'), 'TareaPage')
export const AvisoPage = perezosa(() => import('./pages/connect/AvisoPage'), 'AvisoPage')
export const GrupoPage = perezosa(() => import('./pages/shared/GrupoPage'), 'GrupoPage')
export const UsuariosCampus = perezosa(() => import('./pages/campus/UsuariosCampus'), 'UsuariosCampus')

const INICIO_DE_ROL: Record<Role, { precargar: () => Promise<void> }> = { admin: AdminHome, docente: TeacherHome, familia: FamilyHome, alumno: StudentHome }

/** Pantallas que se ven sin sesión, por el principio de su ruta. */
const PUBLICAS: [string, { precargar: () => Promise<void> }][] = [
  ['/iniciar-sesion', Login],
  ['/demo', DemoLogin],
  ['/registro-escuela', RegistroEscuela],
  ['/precios', Precios],
  ['/cotizador', Cotizador],
  ['/preguntas-frecuentes', PreguntasFrecuentesPagina],
  ['/quienes-somos', QuienesSomos],
  ['/modulo/', Modulo],
  ['/terminos', Terminos],
  ['/aviso-privacidad', AvisoPrivacidad],
  ['/acuerdo-tratamiento-datos', AcuerdoTratamiento],
  ['/licencia-uso', LicenciaUso],
  ['/accesibilidad', Accesibilidad],
  ['/invitacion/', Invitacion],
  ['/restablecer/', Restablecer],
]

/** Rol de la sesión guardada en este navegador; null si la cuenta no ha elegido perfil, `undefined` si no hay sesión. */
function rolGuardado(): Role | null | undefined {
  try {
    if (localStorage.getItem('edugrid.sesion')) {
      const perfil = leerSesionGuardada()?.perfil
      return perfil ? ROL_DE_PERFIL[perfil.tipo] : null
    }
    const demo = localStorage.getItem('edugrid.demo.sesion')
    return demo ? (JSON.parse(demo) as { role: Role }).role : undefined
  } catch {
    return undefined
  }
}

/**
 * Mensaje 96: empieza a bajar la pantalla de esta dirección antes de montar la app.
 *  - Sin sesión devuelve la promesa: main.tsx espera a tenerla para montar, así el HTML ya escrito de la página pública
 *    (Mensaje 46) sigue a la vista y no parpadea un «Cargando…» en medio.
 *  - Con sesión devuelve null: la app monta de inmediato y pide los datos mientras llega el código de la pantalla.
 */
export function precargarPantallaInicial(): Promise<void> | null {
  const ruta = window.location.hash.replace(/^#/, '').split('?')[0] || '/'
  const rol = rolGuardado()
  if (rol !== undefined) {
    const inicio = rol ? INICIO_DE_ROL[rol] : undefined
    const enInicio = ruta === '/' || ruta === '/iniciar-sesion' || ruta === '/demo' || /^\/(admin|docente|familia|alumno)$/.test(ruta)
    void precargarPantallas([AppShell, ...(enInicio && inicio ? [InicioSegunModo, inicio] : [])])
    return null
  }
  const publica = ruta === '/' ? (hayEscuelaEnDireccion() ? Login : Inicio) : PUBLICAS.find(([r]) => ruta.startsWith(r))?.[1]
  return publica ? precargarPantallas([publica]) : null
}

/**
 * Ya con la primera pantalla a la vista, deja listas las demás páginas públicas (son ligeras): al tocar un enlace abren
 * al instante, como cuando venían todas en el código inicial.
 */
export function precargarSiguientes(): void {
  if (rolGuardado() !== undefined) return
  void precargarPantallas([Inicio, ...PUBLICAS.map(([, pantalla]) => pantalla), FuncionModulo, NoEncontrada])
}

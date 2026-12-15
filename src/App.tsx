import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { RequireRole } from './components/guards'
import { Button, ErrorState, LoadingState } from './components/ui'
import { AppShell } from './layout/AppShell'
import { homeFor } from './layout/nav'
import { AdminHome } from './pages/admin/AdminHome'
import { AuditLog } from './pages/admin/AuditLog'
import { Permissions } from './pages/admin/Permissions'
import { SchoolStructure } from './pages/admin/SchoolStructure'
import { StudentDetail } from './pages/admin/StudentDetail'
import { Students } from './pages/admin/Students'
import { Teachers } from './pages/admin/Teachers'
import { Families } from './pages/admin/Families'
import { Rooms } from './pages/admin/Rooms'
import { Classes } from './pages/admin/Classes'
import { StatusPage } from './pages/academy/StatusPage'
import { ChatPage } from './pages/connect/ChatPage'
import { NotificationsPage } from './pages/connect/NotificationsPage'
import { QrPage } from './pages/family/QrPage'
import { ScanPage } from './pages/shared/ScanPage'
import { AttendancePage } from './pages/academy/AttendancePage'
import { GradesPage } from './pages/academy/GradesPage'
import { HomeworkPage } from './pages/academy/HomeworkPage'
import { SchedulePage } from './pages/academy/SchedulePage'
import { TeacherHome } from './pages/academy/TeacherHome'
import { CfdiConfigPage } from './pages/cfdi/CfdiConfigPage'
import { InvoicesPage } from './pages/cfdi/InvoicesPage'
import { ConnectPage } from './pages/connect/ConnectPage'
import { ChildPage } from './pages/family/ChildPage'
import { FamilyCalendar } from './pages/family/FamilyCalendar'
import { FamilyHome } from './pages/family/FamilyHome'
import { FamilyPayments, StudentPayments } from './pages/family/FamilyPayments'
import { ReceiptPage } from './pages/pay/ReceiptPage'
import { CobroSettings } from './pages/admin/CobroSettings'
import { RecordatoriosAutomaticos } from './lib/cobroCliente'
import { Login } from './pages/Login'
import { Inicio } from './pages/Inicio'
import { FuncionModulo, Modulo } from './pages/Modulo'
import { hayEscuelaEnDireccion } from './lib/direccion'
import { DemoLogin } from './pages/DemoLogin'
import { RegistroEscuela } from './pages/cuenta/RegistroEscuela'
import { Invitacion } from './pages/cuenta/Invitacion'
import { Restablecer } from './pages/cuenta/Restablecer'
import { PruebaTerminada } from './pages/cuenta/PruebaTerminada'
import { PayPage } from './pages/pay/PayPage'
import { StatementPage } from './pages/pay/StatementPage'
import { Privacy } from './pages/Privacy'
import { AcuerdoTratamiento, LicenciaUso, Terminos } from './pages/Terminos'
import { Contratar } from './pages/cuenta/Contratar'
import { SuscripcionPage } from './pages/admin/SuscripcionPage'
import { AvisoPrivacidad } from './pages/AvisoPrivacidad'
import { Accesibilidad } from './pages/Accesibilidad'
import { NoEncontrada } from './pages/NoEncontrada'
import { StudentGrades, StudentHome, StudentHomework, StudentSchedule } from './pages/student/StudentPages'
import { useStore } from './state/context'
import { BrandStyle } from './brand/SchoolBrand'
import { PlataformaPage } from './pages/PlataformaPage'
import { SchoolSettings } from './pages/admin/SchoolSettings'
import { FamilyCards } from './pages/family/FamilyCards'
import { AdminCalendar } from './pages/admin/AdminCalendar'
import { SettingsHub } from './pages/admin/SettingsHub'
import { CheckinPlaces } from './pages/admin/CheckinPlaces'
import { BankSettings } from './pages/admin/BankSettings'
import { RespaldoPage } from './pages/admin/RespaldoPage'
import { ProfilePage } from './pages/shared/ProfilePage'
import { PushSettings } from './pages/shared/PushSettings'
import { CursoPage } from './pages/campus/AulaVirtual'
import { CampusPage, GuardaProducto } from './pages/campus/CampusPage'
import { bloqueoTotal } from './lib/campusPrueba'
import { UsuariosCampus } from './pages/campus/UsuariosCampus'
import { Precios } from './pages/Precios'
import { PreguntasFrecuentesPagina } from './pages/PreguntasFrecuentesPagina'

export function App() {
  const { status, error, session, esDemo, cuenta, logout } = useStore()

  // La prueba de 30 días terminó: no se entra a los datos de la escuela. Mensaje 54: salvo al campus (en solo
  // lectura) y a la suscripción, si la escuela tiene prueba de campus registrada; ahí la sesión usa el derecho «campus».
  if (bloqueoTotal(cuenta))
    return (
      <HashRouter>
        <Routes>
          {/* Mensaje 40: con la prueba terminada se puede contratar (y leer los documentos). */}
          <Route path="/contratar" element={<Contratar />} />
          <Route path="/terminos" element={<Terminos />} />
          <Route path="/aviso-privacidad" element={<AvisoPrivacidad />} />
          <Route path="/acuerdo-tratamiento-datos" element={<AcuerdoTratamiento />} />
          <Route path="/licencia-uso" element={<LicenciaUso />} />
          <Route path="/accesibilidad" element={<Accesibilidad />} />
          <Route path="/precios" element={<Precios />} />
          <Route path="/preguntas-frecuentes" element={<PreguntasFrecuentesPagina />} />
          <Route path="*" element={<PruebaTerminada />} />
        </Routes>
      </HashRouter>
    )
  if (session && (status === 'cargando' || status === 'sin-datos')) return <LoadingState label="Cargando EDUGRID…" />
  if (session && status === 'error')
    return (
      <div className="mx-auto max-w-lg p-6">
        <ErrorState
          title={esDemo ? 'No pudimos abrir los datos de la demo' : 'No pudimos abrir los datos de tu escuela'}
          action={
            esDemo ? (
              <Button variant="secundario" onClick={() => location.reload()}>
                Volver a cargar
              </Button>
            ) : (
              <Button variant="secundario" onClick={logout}>
                Cerrar sesión
              </Button>
            )
          }
        >
          {error}
        </ErrorState>
      </div>
    )

  return (
    <HashRouter>
      <BrandStyle />
      {session && <RecordatoriosAutomaticos />}
      <Routes>
        {/* Mensaje 35: sin sesión, edugrid.mx muestra la página de inicio pública; con escuela en la dirección
            (<subdominio>.edugrid.mx o ?escuela=), su inicio de sesión como antes. */}
        <Route path="/" element={session ? <Navigate to={homeFor(session)} replace /> : hayEscuelaEnDireccion() ? <Login /> : <Inicio />} />
        <Route path="/iniciar-sesion" element={session ? <Navigate to={homeFor(session)} replace /> : <Login />} />
        {/* Mensaje 36: páginas públicas de información de cada módulo del inicio (con o sin sesión). */}
        <Route path="/modulo/:id" element={<Modulo />} />
        <Route path="/modulo/:id/:funcion" element={<FuncionModulo />} />
        {/* Mensaje 71: precios públicos (con o sin sesión). */}
        <Route path="/precios" element={<Precios />} />
          <Route path="/preguntas-frecuentes" element={<PreguntasFrecuentesPagina />} />
        {/* Pantallas públicas: abrir una invitación o la liga de recuperar contraseña funciona con o sin sesión. */}
        <Route path="/invitacion/:token" element={<Invitacion />} />
        <Route path="/restablecer/:token" element={<Restablecer />} />
        {/* Documentos legales de la plataforma (Mensaje 23): públicos, con o sin sesión. */}
        <Route path="/terminos" element={<Terminos />} />
        <Route path="/aviso-privacidad" element={<AvisoPrivacidad />} />
        {/* Mensaje 40: acuerdo de tratamiento, licencia de uso y contratación (la pantalla pide sesión de administradora). */}
        <Route path="/acuerdo-tratamiento-datos" element={<AcuerdoTratamiento />} />
        <Route path="/licencia-uso" element={<LicenciaUso />} />
        <Route path="/contratar" element={<Contratar />} />
        {/* Mensaje 29: administración de la plataforma (fuera de cualquier escuela; la API exige EDUGRID_ADMINS_PLATAFORMA). */}
        <Route path="/plataforma" element={<PlataformaPage />} />
        {!session && <Route path="/demo" element={<DemoLogin />} />}
        {!session && <Route path="/registro-escuela" element={<RegistroEscuela />} />}
        {!session && <Route path="/privacidad" element={<Privacy />} />}
        {/* Mensaje 41: declaración y ayuda de accesibilidad (sin sesión aquí; con sesión dentro del marco de la app). */}
        {!session && <Route path="/accesibilidad" element={<Accesibilidad />} />}
        {/* Mensaje 62: sin sesión, una ruta de la app pide iniciar sesión y una ruta que no existe muestra «No encontramos
            esta página» (antes mandaba al inicio de sesión). */}
        <Route element={session ? <AppShell /> : <Outlet />}>
          {/* Mensaje 48: el derecho de la escuela (gestión, campus o ambos) decide qué rutas se abren. */}
          <Route element={session ? <GuardaProducto /> : <Navigate to="/iniciar-sesion" replace />}>
          {/* Mensaje 47: aula virtual del campus (solo con la cuenta de la escuela; sin sesión, /modulo/campus sigue siendo la página pública).
              Mensaje 48: CampusPage es el aula del 47 más el aviso de solo campus. */}
          {session && <Route path="/modulo/campus" element={<CampusPage />} />}
          {session && <Route path="/modulo/campus/curso/:cursoId" element={<CursoPage />} />}
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="/accesibilidad" element={<Accesibilidad />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/ajustes/notificaciones" element={<PushSettings />} />
          <Route path="/admin" element={<RequireRole roles={['admin']}><AdminHome /></RequireRole>} />
          <Route path="/admin/alumnos" element={<RequireRole roles={['admin']}><Students /></RequireRole>} />
          <Route path="/alumnos/:id" element={<RequireRole roles={['admin', 'docente']}><StudentDetail /></RequireRole>} />
          <Route path="/admin/familias" element={<RequireRole roles={['admin']}><Families /></RequireRole>} />
          <Route path="/admin/aulas" element={<RequireRole roles={['admin']}><Rooms /></RequireRole>} />
          <Route path="/admin/clases" element={<RequireRole roles={['admin']}><Classes /></RequireRole>} />
          <Route path="/admin/entradas" element={<RequireRole roles={['admin']}><ScanPage /></RequireRole>} />
          <Route path="/admin/docentes" element={<RequireRole roles={['admin']}><Teachers /></RequireRole>} />
          <Route path="/admin/escuela" element={<RequireRole roles={['admin']}><SchoolStructure /></RequireRole>} />
          <Route path="/mas" element={<RequireRole roles={['docente', 'familia', 'alumno']}><SettingsHub /></RequireRole>} />
          <Route path="/admin/ajustes" element={<RequireRole roles={['admin']}><SettingsHub /></RequireRole>} />
          <Route path="/admin/calificaciones" element={<RequireRole roles={['admin']}><GradesPage /></RequireRole>} />
          <Route path="/admin/calendario" element={<RequireRole roles={['admin']}><AdminCalendar /></RequireRole>} />
          <Route path="/admin/configuracion" element={<RequireRole roles={['admin']}><SchoolSettings /></RequireRole>} />
          <Route path="/admin/lugares-qr" element={<RequireRole roles={['admin']}><CheckinPlaces /></RequireRole>} />
          <Route path="/admin/datos-bancarios" element={<RequireRole roles={['admin']}><BankSettings /></RequireRole>} />
          <Route path="/admin/cobro" element={<RequireRole roles={['admin']}><CobroSettings /></RequireRole>} />
          {/* Mensaje 52: lista de usuarios propia de las escuelas con solo el campus (GuardaProducto la cierra con gestión). */}
          <Route path="/admin/usuarios-campus" element={<RequireRole roles={['admin']}><UsuariosCampus /></RequireRole>} />
          <Route path="/admin/permisos" element={<RequireRole roles={['admin']}><Permissions /></RequireRole>} />
          <Route path="/admin/respaldo" element={<RequireRole roles={['admin']}><RespaldoPage /></RequireRole>} />
          <Route path="/admin/suscripcion" element={<RequireRole roles={['admin']}><SuscripcionPage /></RequireRole>} />
          <Route path="/admin/bitacora" element={<RequireRole roles={['admin']}><AuditLog /></RequireRole>} />

          <Route path="/docente" element={<RequireRole roles={['docente']}><TeacherHome /></RequireRole>} />
          <Route path="/docente/asistencia" element={<RequireRole roles={['docente', 'admin']}><AttendancePage /></RequireRole>} />
          <Route path="/docente/calificaciones" element={<RequireRole roles={['docente', 'admin']}><GradesPage /></RequireRole>} />
          <Route path="/docente/tareas" element={<RequireRole roles={['docente']}><HomeworkPage /></RequireRole>} />
          <Route path="/docente/entradas" element={<RequireRole roles={['docente']}><ScanPage /></RequireRole>} />
          <Route path="/docente/novedades" element={<RequireRole roles={['docente']}><StatusPage /></RequireRole>} />
          <Route path="/docente/chat" element={<RequireRole roles={['docente']}><ChatPage /></RequireRole>} />
          <Route path="/docente/horario" element={<RequireRole roles={['docente']}><SchedulePage /></RequireRole>} />

          <Route path="/familia" element={<RequireRole roles={['familia']}><FamilyHome /></RequireRole>} />
          <Route path="/familia/hijo/:id" element={<RequireRole roles={['familia']}><ChildPage /></RequireRole>} />
          <Route path="/familia/tarjetas" element={<RequireRole roles={['familia']}><FamilyCards /></RequireRole>} />
          <Route path="/familia/pagos" element={<RequireRole roles={['familia']}><FamilyPayments /></RequireRole>} />
          <Route path="/familia/qr" element={<RequireRole roles={['familia']}><QrPage /></RequireRole>} />
          <Route path="/familia/chat" element={<RequireRole roles={['familia']}><ChatPage /></RequireRole>} />
          <Route path="/familia/calendario" element={<RequireRole roles={['familia']}><FamilyCalendar /></RequireRole>} />

          <Route path="/alumno" element={<RequireRole roles={['alumno']}><StudentHome /></RequireRole>} />
          <Route path="/alumno/horario" element={<RequireRole roles={['alumno']}><StudentSchedule /></RequireRole>} />
          <Route path="/alumno/tareas" element={<RequireRole roles={['alumno']}><StudentHomework /></RequireRole>} />
          <Route path="/alumno/qr" element={<RequireRole roles={['alumno']}><QrPage /></RequireRole>} />
          <Route path="/alumno/calificaciones" element={<RequireRole roles={['alumno']}><StudentGrades /></RequireRole>} />
          <Route path="/alumno/pagos" element={<RequireRole roles={['alumno']}><StudentPayments /></RequireRole>} />

          <Route path="/avisos" element={<ConnectPage />} />
          <Route path="/notificaciones" element={<NotificationsPage />} />

          <Route path="/pagos" element={<RequireRole roles={['admin']}><PayPage /></RequireRole>} />
          <Route path="/pagos/estado/:id" element={<RequireRole roles={['admin', 'familia', 'alumno']}><StatementPage /></RequireRole>} />
          <Route path="/pagos/recibo/:id" element={<RequireRole roles={['admin', 'familia', 'alumno']}><ReceiptPage /></RequireRole>} />
          <Route path="/facturacion" element={<RequireRole roles={['admin']}><InvoicesPage /></RequireRole>} />
          <Route path="/facturacion/configuracion" element={<RequireRole roles={['admin']}><CfdiConfigPage /></RequireRole>} />
          </Route>
          <Route path="*" element={<NoEncontrada />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

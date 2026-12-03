// Mensaje 27: sección `panel` del diccionario (src/lib/idioma.ts). Textos del marco del área con
// sesión: menú por ruta, tarjetas de «Configuración»/«Más», encabezado, barra lateral, pie y
// componentes comunes. Las pantallas de contenido siguen en español (van en otro mensaje).
// El español es idéntico a los textos que ya tenía cada lugar, sin cambios de redacción.
// Vive en su propio archivo para no chocar con otros cambios del diccionario; idioma.ts lo monta
// como `t.panel` y `Textos` sigue exigiendo que el inglés tenga exactamente las mismas claves.

/** Nombre de una sección en el menú lateral; `short` es el de la barra inferior del celular. */
export interface EtiquetaMenu {
  label: string
  short?: string
}

/** Tarjeta de la pantalla «Configuración» (dirección) o «Más» (docente, familia y alumno). */
export interface EtiquetaTarjeta {
  label: string
  description: string
}

const menuEs = {
  // Dirección
  '/admin': { label: 'Inicio' },
  '/admin/entradas': { label: 'Entradas y salidas', short: 'Entradas' },
  '/admin/alumnos': { label: 'Alumnos' },
  '/avisos': { label: 'Avisos' },
  '/admin/familias': { label: 'Familias' },
  '/admin/docentes': { label: 'Docentes' },
  '/admin/calificaciones': { label: 'Calificaciones' },
  '/admin/calendario': { label: 'Calendario' },
  '/admin/clases': { label: 'Clases' },
  '/admin/aulas': { label: 'Aulas' },
  '/admin/escuela': { label: 'Ciclos y grupos' },
  '/pagos': { label: 'Pagos' },
  '/facturacion': { label: 'Facturación' },
  '/admin/ajustes': { label: 'Configuración' },
  '/admin/permisos': { label: 'Roles y permisos' },
  '/admin/bitacora': { label: 'Bitácora' },
  // Docente
  '/docente': { label: 'Inicio' },
  '/docente/entradas': { label: 'Escanear QR', short: 'Escanear' },
  '/docente/novedades': { label: 'Novedades' },
  '/docente/chat': { label: 'Chat' },
  '/docente/asistencia': { label: 'Asistencia' },
  '/docente/calificaciones': { label: 'Calificaciones', short: 'Calificar' },
  '/docente/tareas': { label: 'Tareas' },
  '/docente/horario': { label: 'Horario' },
  // Familia
  '/familia': { label: 'Mis hijos' },
  '/familia/qr': { label: 'Credencial QR', short: 'QR' },
  '/familia/chat': { label: 'Chat' },
  '/familia/calendario': { label: 'Calendario' },
  '/familia/pagos': { label: 'Pagos' },
  '/familia/tarjetas': { label: 'Mis tarjetas', short: 'Tarjetas' },
  // Alumno
  '/alumno': { label: 'Inicio' },
  '/alumno/horario': { label: 'Horario' },
  '/alumno/tareas': { label: 'Tareas' },
  '/alumno/calificaciones': { label: 'Calificaciones', short: 'Boleta' },
  '/alumno/qr': { label: 'Mi credencial QR', short: 'QR' },
  '/alumno/pagos': { label: 'Pagos' },
  // Personal con rol sin secciones de configuración (E2 del Mensaje 22)
  '/perfil': { label: 'Mi perfil', short: 'Perfil' },
} satisfies Record<string, EtiquetaMenu>

/** Rutas con nombre en el menú: el inglés debe tener exactamente las mismas. */
export type RutaMenu = keyof typeof menuEs

const menuEn: Record<RutaMenu, EtiquetaMenu> = {
  '/admin': { label: 'Home' },
  '/admin/entradas': { label: 'Check-in and out', short: 'Check-in' },
  '/admin/alumnos': { label: 'Students' },
  '/avisos': { label: 'Announcements', short: 'News' },
  '/admin/familias': { label: 'Families' },
  '/admin/docentes': { label: 'Teachers' },
  '/admin/calificaciones': { label: 'Grades' },
  '/admin/calendario': { label: 'Calendar' },
  '/admin/clases': { label: 'Classes' },
  '/admin/aulas': { label: 'Classrooms' },
  '/admin/escuela': { label: 'School years and groups' },
  '/pagos': { label: 'Payments' },
  '/facturacion': { label: 'Invoicing' },
  '/admin/ajustes': { label: 'Settings' },
  '/admin/permisos': { label: 'Roles and permissions' },
  '/admin/bitacora': { label: 'Activity log' },
  '/docente': { label: 'Home' },
  '/docente/entradas': { label: 'Scan QR', short: 'Scan' },
  '/docente/novedades': { label: 'Updates' },
  '/docente/chat': { label: 'Chat' },
  '/docente/asistencia': { label: 'Attendance' },
  '/docente/calificaciones': { label: 'Grades', short: 'Grade' },
  '/docente/tareas': { label: 'Homework' },
  '/docente/horario': { label: 'Schedule' },
  '/familia': { label: 'My children' },
  '/familia/qr': { label: 'QR ID card', short: 'QR' },
  '/familia/chat': { label: 'Chat' },
  '/familia/calendario': { label: 'Calendar' },
  '/familia/pagos': { label: 'Payments' },
  '/familia/tarjetas': { label: 'My cards', short: 'Cards' },
  '/alumno': { label: 'Home' },
  '/alumno/horario': { label: 'Schedule' },
  '/alumno/tareas': { label: 'Homework' },
  '/alumno/calificaciones': { label: 'Grades', short: 'Grades' },
  '/alumno/qr': { label: 'My QR ID card', short: 'QR' },
  '/alumno/pagos': { label: 'Payments' },
  '/perfil': { label: 'My profile', short: 'Profile' },
}

const tarjetasEs = {
  admin: {
    '/perfil': { label: 'Perfil', description: 'Tu foto, correo y teléfono' },
    '/admin/familias': { label: 'Familias', description: 'Tutores, datos fiscales y hermanos' },
    '/admin/docentes': { label: 'Docentes', description: 'Catálogo, grupos y materias' },
    '/admin/calificaciones': { label: 'Calificaciones', description: 'Captura y cierre por trimestre' },
    '/admin/calendario': { label: 'Calendario', description: 'Eventos, trimestres y tareas' },
    '/admin/clases': { label: 'Clases', description: 'Horario de cada grupo' },
    '/admin/aulas': { label: 'Aulas', description: 'Salones, cupo y espacios' },
    '/admin/escuela': { label: 'Ciclos y grupos', description: 'Ciclos, grados, grupos y materias' },
    '/pagos': { label: 'Pagos', description: 'Cargos, cobros y adeudos' },
    '/facturacion': { label: 'Facturación', description: 'CFDI de demostración' },
    '/admin/cobro': { label: 'Cobro', description: 'Tarjeta, SPEI, OXXO, efectivo y depósito' },
    '/admin/datos-bancarios': { label: 'Datos bancarios', description: 'CLABE para SPEI y depósitos' },
    '/admin/configuracion': { label: 'Marca', description: 'Logo, colores, tarjetas y menú' },
    '/admin/lugares-qr': { label: 'Entradas QR', description: 'Dónde se escanean entradas y salidas' },
    '/admin/permisos': { label: 'Roles y permisos', description: 'Qué ve cada perfil y los roles del personal' },
    '/admin/respaldo': { label: 'Respaldo y almacenamiento', description: 'Dónde se guarda la copia de la escuela' },
    '/admin/bitacora': { label: 'Bitácora', description: 'Accesos y cambios' },
    '/ajustes/notificaciones': { label: 'Notificaciones', description: 'Avisos en tu celular' },
    '/privacidad': { label: 'Privacidad', description: 'Aviso de privacidad' },
  },
  docente: {
    '/perfil': { label: 'Perfil', description: 'Tu foto, correo y teléfono' },
    '/docente/asistencia': { label: 'Asistencia', description: 'Pase de lista del día' },
    '/docente/calificaciones': { label: 'Calificaciones', description: 'Captura por materia y trimestre' },
    '/avisos': { label: 'Avisos', description: 'Mensajes a tus grupos' },
    '/docente/tareas': { label: 'Tareas', description: 'Deja y revisa tareas' },
    '/docente/horario': { label: 'Horario', description: 'Tus clases de la semana' },
    '/ajustes/notificaciones': { label: 'Notificaciones', description: 'Avisos en tu celular' },
    '/privacidad': { label: 'Privacidad', description: 'Aviso de privacidad' },
  },
  familia: {
    '/perfil': { label: 'Perfil', description: 'Tu foto, correo y teléfono' },
    '/familia/calendario': { label: 'Calendario', description: 'Eventos, tareas y entradas' },
    '/familia/pagos': { label: 'Pagos', description: 'Colegiaturas y estado de cuenta' },
    '/familia/tarjetas': { label: 'Mis tarjetas', description: 'Tarjetas para pagar en la app' },
    '/ajustes/notificaciones': { label: 'Notificaciones', description: 'Avisos en tu celular' },
    '/privacidad': { label: 'Privacidad', description: 'Aviso de privacidad' },
  },
  alumno: {
    '/perfil': { label: 'Perfil', description: 'Tu foto, correo y teléfono' },
    '/alumno/qr': { label: 'Mi credencial', description: 'Tu código QR para entrar' },
    '/alumno/pagos': { label: 'Pagos', description: 'Tus cargos y estado de cuenta' },
    '/avisos': { label: 'Avisos', description: 'Lo que manda tu escuela' },
    '/ajustes/notificaciones': { label: 'Notificaciones', description: 'Avisos en tu celular' },
    '/privacidad': { label: 'Privacidad', description: 'Aviso de privacidad' },
  },
} satisfies Record<'admin' | 'docente' | 'familia' | 'alumno', Record<string, EtiquetaTarjeta>>

/** Mismas tarjetas (perfil y ruta) en inglés que en español. */
type Tarjetas = { [P in keyof typeof tarjetasEs]: Record<keyof (typeof tarjetasEs)[P], EtiquetaTarjeta> }

const tarjetasEn: Tarjetas = {
  admin: {
    '/perfil': { label: 'Profile', description: 'Your photo, email and phone' },
    '/admin/familias': { label: 'Families', description: 'Guardians, tax details and siblings' },
    '/admin/docentes': { label: 'Teachers', description: 'Directory, groups and subjects' },
    '/admin/calificaciones': { label: 'Grades', description: 'Entry and closing by term' },
    '/admin/calendario': { label: 'Calendar', description: 'Events, terms and homework' },
    '/admin/clases': { label: 'Classes', description: 'Each group’s schedule' },
    '/admin/aulas': { label: 'Classrooms', description: 'Rooms, capacity and spaces' },
    '/admin/escuela': { label: 'School years and groups', description: 'School years, grades, groups and subjects' },
    '/pagos': { label: 'Payments', description: 'Charges, collections and balances due' },
    '/facturacion': { label: 'Invoicing', description: 'Demo CFDI invoices' },
    '/admin/cobro': { label: 'Collections', description: 'Card, SPEI, OXXO, cash and deposit' },
    '/admin/datos-bancarios': { label: 'Bank details', description: 'CLABE for SPEI and deposits' },
    '/admin/configuracion': { label: 'Branding', description: 'Logo, colors, cards and menu' },
    '/admin/lugares-qr': { label: 'QR check-in', description: 'Where check-ins and check-outs are scanned' },
    '/admin/permisos': { label: 'Roles and permissions', description: 'What each profile sees and staff roles' },
    '/admin/respaldo': { label: 'Backup and storage', description: 'Where the school’s copy is kept' },
    '/admin/bitacora': { label: 'Activity log', description: 'Sign-ins and changes' },
    '/ajustes/notificaciones': { label: 'Notifications', description: 'Alerts on your phone' },
    '/privacidad': { label: 'Privacy', description: 'Privacy notice' },
  },
  docente: {
    '/perfil': { label: 'Profile', description: 'Your photo, email and phone' },
    '/docente/asistencia': { label: 'Attendance', description: 'Today’s roll call' },
    '/docente/calificaciones': { label: 'Grades', description: 'Entry by subject and term' },
    '/avisos': { label: 'Announcements', description: 'Messages to your groups' },
    '/docente/tareas': { label: 'Homework', description: 'Assign and review homework' },
    '/docente/horario': { label: 'Schedule', description: 'Your classes this week' },
    '/ajustes/notificaciones': { label: 'Notifications', description: 'Alerts on your phone' },
    '/privacidad': { label: 'Privacy', description: 'Privacy notice' },
  },
  familia: {
    '/perfil': { label: 'Profile', description: 'Your photo, email and phone' },
    '/familia/calendario': { label: 'Calendar', description: 'Events, homework and check-ins' },
    '/familia/pagos': { label: 'Payments', description: 'Tuition and account statement' },
    '/familia/tarjetas': { label: 'My cards', description: 'Cards to pay in the app' },
    '/ajustes/notificaciones': { label: 'Notifications', description: 'Alerts on your phone' },
    '/privacidad': { label: 'Privacy', description: 'Privacy notice' },
  },
  alumno: {
    '/perfil': { label: 'Profile', description: 'Your photo, email and phone' },
    '/alumno/qr': { label: 'My ID card', description: 'Your QR code to get in' },
    '/alumno/pagos': { label: 'Payments', description: 'Your charges and account statement' },
    '/avisos': { label: 'Announcements', description: 'What your school sends' },
    '/ajustes/notificaciones': { label: 'Notifications', description: 'Alerts on your phone' },
    '/privacidad': { label: 'Privacy', description: 'Privacy notice' },
  },
}

export const panelEs = {
  /** Menú lateral y barra inferior, por ruta. */
  menu: menuEs as Record<RutaMenu, EtiquetaMenu>,
  /** Tarjetas de «Configuración» (dirección) y «Más» (los demás perfiles), por perfil y ruta. */
  tarjetas: tarjetasEs as Tarjetas,
  hub: {
    configuracion: 'Configuración',
    /** «Configuración» no cabe en la barra de celulares angostos: ahí se ve este nombre. */
    configuracionAngosto: 'Ajustes',
    mas: 'Más',
    masOpciones: 'Más opciones',
    subRol: 'Las secciones de tu rol, en un solo lugar.',
    subDireccion: 'Todo lo que administra la dirección, en un solo lugar.',
    subMas: 'Todo lo que no cabe en la barra de abajo, en un solo lugar.',
  },
  saltarContenido: 'Saltar al contenido',
  navegacion: 'Navegación principal',
  editarPerfil: 'Editar mi perfil',
  miPerfil: (nombre: string) => `Mi perfil: ${nombre}`,
  avisoPrivacidad: 'Aviso de privacidad',
  demoFicticios: ' · Demo con datos ficticios.',
  notificaciones: 'Notificaciones',
  notificacionesSinLeer: (n: number) => `Notificaciones: ${n} sin leer`,
  sinLeer: (n: number) => `${n} sin leer`,
  modoOscuro: 'Modo oscuro',
  modoDemo: 'MODO DEMO',
  franjaDemo: (escuela: string) => `DEMO · ${escuela} · Datos ficticios, no son de personas reales`,
  salir: 'Salir',
  salirDemo: 'Salir de la cuenta demo',
  cerrarSesion: 'Cerrar sesión',
  /** Pie en el celular. */
  pieDemo: 'Datos de ejemplo (DEMO). ',
  /** Pie en escritorio. */
  pieEdugrid: 'EDUGRID · Administra tu Escuela',
  pieDemoLargo: ' · Datos de ejemplo (DEMO), no corresponden a personas reales.',
  /** Rol de la dirección cuando no tiene puesto ni rol del personal (los puestos y roles son datos de la escuela). */
  rolDireccion: 'Dirección / Administración',
  comunes: {
    cargando: 'Cargando…',
    algoSalioMal: 'Algo salió mal',
    ver: 'Ver',
    verLista: 'Ver lista',
    cerrar: 'Cerrar',
    demo: 'DEMO',
    demoTitulo: 'Datos de ejemplo, sin validez real',
  },
}

export const panelEn: typeof panelEs = {
  menu: menuEn,
  tarjetas: tarjetasEn,
  hub: {
    configuracion: 'Settings',
    configuracionAngosto: 'Settings',
    mas: 'More',
    masOpciones: 'More options',
    subRol: 'Your role’s sections, all in one place.',
    subDireccion: 'Everything the school office manages, all in one place.',
    subMas: 'Everything that doesn’t fit in the bottom bar, all in one place.',
  },
  saltarContenido: 'Skip to content',
  navegacion: 'Main navigation',
  editarPerfil: 'Edit my profile',
  miPerfil: (nombre) => `My profile: ${nombre}`,
  avisoPrivacidad: 'Privacy notice',
  demoFicticios: ' · Demo with fictitious data.',
  notificaciones: 'Notifications',
  notificacionesSinLeer: (n) => `Notifications: ${n} unread`,
  sinLeer: (n) => `${n} unread`,
  modoOscuro: 'Dark mode',
  modoDemo: 'DEMO MODE',
  franjaDemo: (escuela) => `DEMO · ${escuela} · Fictitious data, not real people`,
  salir: 'Sign out',
  salirDemo: 'Leave the demo account',
  cerrarSesion: 'Sign out',
  pieDemo: 'Sample data (DEMO). ',
  pieEdugrid: 'EDUGRID · Run your School',
  pieDemoLargo: ' · Sample data (DEMO), not real people.',
  rolDireccion: 'School administration',
  comunes: {
    cargando: 'Loading…',
    algoSalioMal: 'Something went wrong',
    ver: 'View',
    verLista: 'View list',
    cerrar: 'Close',
    demo: 'DEMO',
    demoTitulo: 'Sample data, not valid for real use',
  },
}

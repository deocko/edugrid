// Idioma de las pantallas de acceso (Mensaje 23): español (por defecto) o inglés.
// Estos textos cubren las pantallas sin sesión (iniciar sesión, demo, registro, invitación, restablecer,
// prueba terminada y el marco de las páginas legales). Mensaje 117: el resto de la app se escribe en español y
// src/lib/traductor lo pasa al inglés al dibujarlo (diccionario: src/lib/ingles/diccionario.json).
// Los textos en español son los mismos que ya tenía cada pantalla, sin cambios de redacción
// (salvo la identidad institucional del Mensaje 17: demo, subtítulo del login y eslogan del acceso).
// Mensaje 27: la sección `panel` (en idiomaPanel.ts) cubre además el marco del área con sesión.
import { useSyncExternalStore } from 'react'
import { fijarIngles } from './traductor'
import { panelEn, panelEs } from './idiomaPanel'
import { contratacionEn, contratacionEs } from './idiomaContratacion'
import { cotizadorEn, cotizadorEs } from './idiomaCotizador'
import { preciosEn, preciosEs } from './idiomaPrecios'
import type { TipoPerfil } from '../data/cuentaTipos'
import type { Level } from '../data/types'

export type Idioma = 'es' | 'en'
/** Mensaje 64: categoría de cada pregunta frecuente del inicio. */
export type CategoriaPregunta = 'general' | 'niveles' | 'soporte' | 'marca'
const CLAVE = 'edugrid.idioma'

/**
 * Mensaje 75: definición única y citable de EDUGRID. Es la misma, palabra por palabra, en «Quiénes somos», en la
 * respuesta a «¿Qué es EDUGRID?» (inicio y /preguntas-frecuentes) y en los datos estructurados de index.html
 * (Organization, WebSite y el nodo FAQPage). Si cambia, cambiar index.html también: scripts/prueba-mensaje-75.ts
 * lo comprueba sobre las páginas ya compiladas.
 */
export const DEFINICION_EDUGRID =
  'EDUGRID es una plataforma mexicana de gestión escolar en línea para escuelas en México, públicas y privadas, de educación inicial a superior.'
export const DEFINICION_EDUGRID_EN =
  'EDUGRID is a Mexican online school management platform for schools in Mexico, public and private, from early childhood through higher education.'

const es = {
  layout: {
    eslogan: 'La gestión escolar, en un solo lugar.',
    /** Eslogan de las pantallas de acceso (Mensaje 17; sin «EDUGRID: » desde el Mensaje 33). Mismo texto que `eslogan` a propósito. */
    esloganAcceso: 'La gestión escolar, en un solo lugar.',
    irAIniciar: (escuela: string | null) => (escuela ? `${escuela}, ir a iniciar sesión` : 'EDUGRID, ir a iniciar sesión'),
    /** Mensaje 62: el logo siempre lleva al inicio. */
    irAlInicio: (escuela: string | null) => (escuela ? `${escuela}, ir al inicio` : 'EDUGRID, ir al inicio'),
    terminos: 'Términos y condiciones',
    avisoPrivacidad: 'Aviso de privacidad',
    /** Nombre del interruptor claro/oscuro (M2). */
    modoOscuro: 'Modo oscuro',
    mostrar: 'Mostrar',
    ocultar: 'Ocultar',
    ingles: 'English',
  },
  login: {
    hola: (nombre: string) => `Hola, ${nombre}`,
    variosPerfiles: (escuela: string) => `Tu cuenta de ${escuela} tiene varios perfiles. ¿Con cuál quieres entrar?`,
    queEscuela: '¿A qué escuela quieres entrar?',
    variasEscuelas: 'Tu correo tiene cuenta en varias escuelas.',
    volver: 'Volver',
    recuperarTitulo: 'Recuperar contraseña',
    recuperarSub: 'Te mandamos una liga a tu correo para crear una contraseña nueva.',
    correo: 'Correo electrónico',
    recuperarDemo: 'Modo demo: este servidor todavía no tiene configurado el envío de correos (RESEND_API_KEY), así que el correo no sale. Por seguridad, la liga nunca se muestra en pantalla.',
    enviando: 'Enviando…',
    enviarLiga: 'Enviar liga',
    volverAIniciar: 'Volver a iniciar sesión',
    iniciaSesion: 'Inicia sesión',
    buscandoEscuela: 'Buscando tu escuela…',
    noExisteTitulo: 'Esta escuela no existe',
    noExisteAntes: 'Esta escuela no existe. Revisa la dirección o entra por',
    entrarA: (escuela: string) => `Entrar a ${escuela}`,
    bienvenido: 'Qué gusto verte de nuevo',
    bienvenidoSub: 'Conectamos la gestión académica y administrativa para hacer más eficiente la vida escolar.',
    acceso: 'Acceso',
    entrar: 'Entrar',
    registrarEscuela: 'Registrar escuela',
    errorDireccion: (m: string) => `No pudimos revisar la escuela de esta dirección (${m}). Recarga la página para intentar de nuevo.`,
    contrasena: 'Contraseña',
    olvide: 'Olvidé mi contraseña',
    entrando: 'Entrando…',
    sinServidor: 'Esta copia de EDUGRID no tiene servidor (por ejemplo, GitHub Pages): aquí solo está la demo. Para entrar con tu cuenta usa la dirección de tu escuela.',
    o: 'o',
    verDemo: 'Ver demo',
    prueba30: '30 días de prueba gratis, sin tarjeta. ',
    verDemoAyuda: '«Ver demo» abre el Colegio Demo con datos de ejemplo (DEMO), sin contraseña.',
    privacidad: 'Aviso de privacidad',
    errEscribeCorreoYContrasena: 'Escribe tu correo y tu contraseña.',
    errNoSePudoIniciar: 'No se pudo iniciar sesión.',
    errEscribeCorreo: 'Escribe el correo con el que entras.',
    errNoSePudoEnviar: 'No se pudo enviar la liga.',
  },
  perfiles: {
    entrarComo: (perfil: string) => `Entrar como ${perfil}`,
    actual: ' · perfil actual',
    errCambiar: 'No se pudo cambiar de perfil.',
    nombre: { administrador: 'Administración', docente: 'Docente', familia: 'Familia', alumno: 'Estudiante' } as Record<TipoPerfil, string>,
  },
  demo: {
    cargando: 'Cargando la demo…',
    /** Mensaje 62: título de la pestaña. */
    tituloPestana: 'Demostración',
    volverACuenta: '← Iniciar sesión con tu cuenta',
    portal: 'Portal escolar',
    // Mensaje 17: identidad institucional (Colegio Demo sin logo propio)
    identificador: 'Plataforma integral de control escolar',
    titulo: 'Toda tu escuela. En una sola plataforma.',
    descripcion: 'Conectamos la gestión académica y administrativa de tu escuela.',
    complementarioAntes: 'Alumnado, grupos, calificaciones, asistencia, pagos y comunicación. Elige cómo entrar a la demo del ',
    complementarioDespues: '.',
    // Escuela con logo propio
    introAntes: 'Todo conectado. Elige cómo entrar a la demo del ',
    introDespues: '.',
    avisoEtiqueta: 'ENTORNO DEMO',
    aviso: 'Esta es una versión de demostración de EDUGRID. Explora sus funcionalidades con información y personas de ejemplo. No se requieren contraseñas.',
    // Mensaje 53: el interruptor del campus dentro de la demo.
    campus: 'Campus virtual: ya dentro de la demo, activa «Campus virtual» en «Más» (en administración, «Configuración») para ver cursos, materiales, tareas y calificaciones de muestra (de consulta). Desactívalo para volver a «Gestión escolar».',
    tarjetas: {
      admin: { name: 'Administración', title: 'Ingresar como administración.', description: 'Gestión institucional y control escolar: alumnado, docentes, grupos, inscripciones, pagos, reportes y configuración de la plataforma.' },
      docente: { name: 'Docente', title: 'Ingresar como docente.', description: 'Gestión académica de tus grupos: pase de lista, captura de calificaciones, asignación de tareas y seguimiento de cada estudiante.' },
      familia: { name: 'Familia', title: 'Ingresar como familia.', description: 'Seguimiento escolar de tus hijas e hijos: calificaciones, asistencia, pagos y comunicación con la escuela.' },
      alumno: { name: 'Estudiante', title: 'Ingresar como estudiante.', description: 'Consulta académica personal: horario de clases, tareas asignadas y calificaciones por materia.' },
    },
    cuentaDemo: 'Cuenta demo',
    entrando: 'Entrando…',
    restablecido: 'Listo: los datos demo se restablecieron. Todo volvió a como estaba al inicio.',
    cuidamos: 'Cuidamos los datos de niñas, niños y adolescentes.',
    /** Mensaje 62: /privacidad es el aviso de ejemplo del Colegio Demo, no el aviso real de EDUGRID. */
    leeAviso: 'Aviso de ejemplo (demo)',
    soloLectura: 'Demo de solo lectura: puedes explorar y probar todo, pero los cambios no se guardan y se pierden al recargar.',
    datos: 'Datos:',
    seguroRestablecer: '¿Seguro que quieres restablecer los datos demo?',
    seBorran: 'Se borran los cambios que hiciste y se vuelven a cargar los datos de ejemplo.',
    cancelar: 'Cancelar',
    siRestablecer: 'Sí, restablecer',
    restablecer: 'Restablecer datos demo',
  },
  registro: {
    pasos: ['Escuela', 'Administración', 'Cargar datos', 'Resumen'],
    avance: 'Avance del registro',
    listaTitulo: '¡Tu escuela está lista!',
    listaSub: (escuela: string) => `${escuela} ya tiene 30 días de prueba gratis.`,
    yaTieneDireccion: 'Tu escuela ya tiene su dirección:',
    copiarDireccion: 'Copiar dirección',
    copiado: 'Copiado',
    copiarAMano: 'Selecciónalo y cópialo',
    /** Nombre accesible del botón de copiar (D2). */
    copiarLaDireccion: 'Copiar la dirección',
    ayudaSubdominio: 'Letras minúsculas sin acentos, números y guiones (3 a 40).',
    compartela: 'Compártela con docentes y familias: ahí entran directo a tu escuela.',
    entrarAMiEscuela: 'Entrar a mi escuela',
    titulo: 'Registra tu escuela',
    sinServidor: 'Esta copia de EDUGRID no tiene servidor (por ejemplo, GitHub Pages). Para dar de alta tu escuela, usa la dirección de EDUGRID en Vercel.',
    subtitulo: '4 pasos y listo: 30 días de prueba gratis, sin tarjeta.',
    pasoDe: (n: number, nombre: string) => `Paso ${n} de 4 · ${nombre}`,
    nombreEscuela: 'Nombre de la escuela',
    direccionEscuela: 'Dirección de tu escuela',
    niveles: 'Niveles que atiende',
    correoContacto: 'Correo de contacto de la escuela',
    cuentaDireccion: 'Esta es la cuenta de dirección: con ella entras y das de alta al personal docente, a las familias y al alumnado.',
    tuNombre: 'Tu nombre',
    tuCorreo: 'Tu correo',
    contrasena: 'Contraseña',
    alMenos: (n: number) => `Al menos ${n} caracteres.`,
    confirma: 'Confirma la contraseña',
    excelAyuda: 'Opcional: sube tu lista desde Excel. Cada persona con correo recibe una invitación. También lo puedes hacer después desde Alumnado, Docentes o Familias.',
    queCargar: '¿Qué vas a cargar?',
    subirExcel: 'Subir Excel',
    consentimientoMenores: 'La escuela tiene el consentimiento de las madres, los padres, las tutoras o los tutores para registrar a estos menores (aviso de privacidad).',
    rEscuela: 'Escuela',
    rDireccion: 'Dirección',
    rNiveles: 'Niveles',
    rContacto: 'Contacto',
    rAdministrador: 'Administración',
    rExcel: 'Datos desde Excel',
    rParaImportar: (cantidad: string) => `${cantidad} para importar`,
    rDespues: 'Lo hago después',
    rPrueba: 'Prueba gratis',
    r30: '30 días a partir de hoy',
    atras: 'Atrás',
    despues: 'Lo hago después',
    creando: 'Creando tu escuela…',
    crear: 'Crear mi escuela',
    siguiente: 'Siguiente',
    errNombreEscuela: 'Escribe el nombre de la escuela.',
    errNivel: 'Elige al menos un nivel.',
    errCorreoContacto: 'Escribe un correo de contacto válido.',
    errSubdominio: 'No se pudo revisar el subdominio.',
    pruebaCon: (s: string) => `Prueba con «${s}».`,
    errTuNombre: 'Escribe tu nombre.',
    errTuCorreo: 'Escribe un correo válido: con él vas a entrar.',
    errContrasena: (n: number) => `La contraseña debe tener al menos ${n} caracteres.`,
    errNoCoinciden: 'Las contraseñas no coinciden.',
    errConsentimiento: 'Marca el consentimiento de las familias para registrar al alumnado.',
    teProponemos: (s: string) => `Te proponemos «${s}».`,
    errCrear: 'No se pudo crear la escuela.',
    niveles_: { maternal: 'Maternal', kinder: 'Kínder', primaria: 'Primaria', secundaria: 'Secundaria', preparatoria: 'Preparatoria', universidad: 'Universidad' } as Record<Level, string>,
    tipos: { alumnos: ['alumna o alumno', 'alumnas y alumnos'], docentes: ['docente', 'docentes'], familias: ['familia', 'familias'], grupos: ['grupo', 'grupos'] } as Record<'alumnos' | 'docentes' | 'familias' | 'grupos', [string, string]>,
  },
  terminos: {
    // El texto exacto lo pidió Diego (Mensaje 23).
    antes: 'He leído y acepto los ',
    terminos: 'términos y condiciones',
    medio: ' y el ',
    aviso: 'aviso de privacidad',
    despues: '',
    errAceptar: 'Para continuar, marca que aceptas los términos y condiciones y el aviso de privacidad.',
  },
  invitacion: {
    titulo: 'Invitación',
    irAIniciar: 'Ir a iniciar sesión',
    abriendo: 'Abriendo tu invitación…',
    errAbrir: 'No se pudo abrir la invitación.',
    teInvitan: (escuela: string) => `Te invitan a ${escuela}`,
    holaAntes: 'Hola, ',
    holaMedio: (rol: boolean) => `. La escuela te dio de alta con ${rol ? 'el rol de' : 'el perfil de'} `,
    holaDespues: '.',
    usada: 'Esta invitación ya se usó. Entra con tu correo y contraseña.',
    vencida: 'Esta invitación ya venció. Pide a la escuela que te la envíe de nuevo.',
    tuCorreo: 'Tu correo:',
    yaTienes: (escuela: string, perfil: string, rol = false) => `Ya tienes cuenta en ${escuela} con este correo. Escribe tu contraseña y ${rol ? 'el rol de' : 'el perfil de'} ${perfil} se agrega a tu cuenta.`,
    tuContrasena: 'Tu contraseña',
    creaContrasena: 'Crea tu contraseña',
    alMenos: (n: number) => `Al menos ${n} caracteres.`,
    confirma: 'Confirma tu contraseña',
    entrando: 'Entrando…',
    agregar: 'Agregar perfil y entrar',
    crear: 'Crear contraseña y entrar',
    errContrasena: (n: number) => `La contraseña debe tener al menos ${n} caracteres.`,
    errNoCoinciden: 'Las contraseñas no coinciden.',
    errEscribe: 'Escribe tu contraseña.',
    errAceptar: 'No se pudo aceptar la invitación.',
  },
  restablecer: {
    titulo: 'Crea una contraseña nueva',
    subtitulo: 'Por seguridad, se cierran las sesiones abiertas en otros dispositivos.',
    nueva: 'Contraseña nueva',
    alMenos: (n: number) => `Al menos ${n} caracteres.`,
    confirma: 'Confirma la contraseña',
    guardando: 'Guardando…',
    guardar: 'Guardar y entrar',
    volver: 'Volver a iniciar sesión',
    errContrasena: (n: number) => `La contraseña debe tener al menos ${n} caracteres.`,
    errNoCoinciden: 'Las contraseñas no coinciden.',
    errCambiar: 'No se pudo cambiar la contraseña.',
  },
  prueba: {
    titulo: 'Tu prueba terminó',
    subtitulo: (escuela: string, fecha: string | null) => `Los 30 días de prueba gratis de ${escuela} terminaron${fecha ? ` el ${fecha}` : ''}.`,
    datos: 'Tus datos siguen guardados. Para seguir usando EDUGRID, contrata tu plan y lo activamos de inmediato.',
    contactar: 'Contactar para contratar',
    reiniciar: 'Solo pruebas: volver a 30 días',
    cerrar: 'Cerrar sesión',
  },
  legal: {
    volver: 'Volver al inicio',
    terminosTitulo: 'Términos y condiciones',
    terminosSub: 'Uso de la plataforma EDUGRID',
    avisoTitulo: 'Aviso de privacidad',
    avisoSub: 'Plataforma EDUGRID (LFPDPPP)',
    acuerdoTitulo: 'Acuerdo de Tratamiento de Datos',
    acuerdoSub: 'La Escuela es responsable; EDUGRID, encargado',
    licenciaTitulo: 'Licencia de Uso',
    licenciaSub: 'Se emite con folio tras cada pago',
    version: (v: string) => `Versión ${v}`,
    /** Mensaje 71: enlaces a los documentos que se citan entre sí. */
    relacionados: 'Documentos relacionados',
    borrador: 'BORRADOR — pendiente de revisión legal antes de la primera venta real. Los datos entre corchetes ([RAZÓN SOCIAL], [DOMICILIO], [CORREO], [TELÉFONO]) se completarán antes de publicarse.',
    soloEspanol: '',
  },
  panel: panelEs,
  /** Mensaje 40: contratación (/contratar), suscripción y banner de suspensión. */
  contratacion: contratacionEs,
  /** Mensaje 61: cotizador público y solicitud de prueba gratuita. */
  cotizador: cotizadorEs,
  /** Mensaje 71: página pública de precios (/precios). */
  precios: preciosEs,
  recaptcha: {
    errNoDisponible: 'No se pudo cargar la verificación de seguridad (reCAPTCHA). Revisa tu conexión e intenta de nuevo.',
  },
  /** Página de inicio pública de edugrid.mx (Mensaje 35). El lema sale de layout.esloganAcceso. */
  inicio: {
    legal: 'Documentos legales',
    /** Mensaje 73: navegación del pie (precios, preguntas frecuentes y módulos). */
    pieExplorar: 'Conoce EDUGRID',
    /** Mensaje 75: enlace del pie a /quienes-somos. */
    pieQuienes: 'Quiénes somos',
    iniciarSesion: 'Iniciar sesión',
    /** Titular del héroe (Mensaje 81): la primera parte va en el color de acento y el resto en el principal. */
    tituloResaltado: 'Gestiona todo',
    tituloResto: 'en tu escuela',
    subtitulo: 'Alumnos, pagos, calificaciones y comunicación con las familias, desde un solo lugar.',
    /** Mensaje 62: título de la pestaña del inicio (igual al <title> de index.html). */
    tituloPestana: 'EDUGRID · Administra tu escuela',
    /** Mensaje 62: el botón lleva al registro, así que dice lo que es (mayúsculas en español). */
    explorar: 'Prueba 30 días gratis',
    demo: 'Acceder a la demostración',
    ilustracion: 'Maestras, maestros, familias y estudiantes, con su perro y su gato, frente a su escuela',
    franjaAntes: 'En',
    franjaResaltado: '1 plataforma',
    tarjetas: { academico: 'Académico', alumnos: 'Alumnado', asistencia: 'Asistencia', administracion: 'Administración' },
    /** Mensaje 56: preguntas frecuentes del inicio. El texto en español debe coincidir palabra por palabra con el
     *  nodo FAQPage del JSON-LD de index.html (Google exige que el marcado sea igual al texto visible). */
    preguntasTitulo: 'Preguntas frecuentes',
    preguntas: [
      {
        categoria: 'general',
        pregunta: '¿Qué es EDUGRID?',
        respuesta: DEFINICION_EDUGRID,
      },
      {
        categoria: 'niveles',
        pregunta: '¿Para qué escuelas es EDUGRID?',
        respuesta: 'Para escuelas en México, públicas y privadas, desde educación inicial hasta educación superior: maternal, kínder, primaria, secundaria, preparatoria y universidad. Cada escuela trabaja en su propio espacio, con sus roles de dirección, docentes, estudiantes y familias.',
      },
      {
        categoria: 'marca',
        pregunta: '¿EDUGRID es el mismo proyecto que otros llamados EduGrid?',
        respuesta: 'No. EDUGRID, en edugrid.mx, es una plataforma mexicana independiente de gestión escolar. No está afiliada a otros proyectos o empresas con nombres parecidos en otros países.',
      },
      {
        categoria: 'general',
        pregunta: '¿EDUGRID incluye campus virtual?',
        respuesta: 'Sí, como módulo opcional: el campus virtual reúne cursos con materiales, tareas y calificaciones para que la escuela también exista en línea. Solo entran las personas que la propia escuela da de alta.',
      },
      {
        categoria: 'soporte',
        pregunta: '¿Cómo empiezo a usar EDUGRID en mi escuela?',
        respuesta: 'Puedes registrar tu escuela desde esta página y conocer la plataforma con tus propios grupos. La migración de tus datos desde Excel está incluida en la implementación.',
      },
    ] as { categoria: CategoriaPregunta; pregunta: string; respuesta: string }[],
    /** Mensaje 64: categorías del filtro de preguntas frecuentes (mayúscula solo al inicio, como se escribe en español). */
    preguntasCategorias: { todos: 'Todos', general: 'General', niveles: 'Niveles escolares', soporte: 'Puesta en marcha', marca: 'Sobre la marca' } as Record<'todos' | CategoriaPregunta, string>,
    preguntasFiltro: 'Filtrar preguntas por categoría',
    /** Mensaje 79: contenido propio de /preguntas-frecuentes (la sección del inicio no lo muestra). `detalle[i]` amplía
     *  la respuesta i de `preguntas` con datos que el sitio ya dice (definición, módulos, niveles, campus, registro,
     *  migración desde Excel y prueba de 30 días). Sin precios, sin contacto y sin promesas nuevas. */
    preguntasPagina: {
      intro:
        'Aquí respondemos con más detalle las dudas más comunes sobre EDUGRID: qué hace, para qué escuelas es, cómo se distingue de otros proyectos, qué incluye el campus virtual y cómo empezar en tu escuela.',
      detalle: [
        'Reúne en un solo lugar el control escolar: alumnado, docentes, calificaciones, asistencia, pagos y comunicación con las familias. Se organiza en cuatro módulos: Académico (planeación, tareas, calificaciones y seguimiento), Alumnado (horario, tareas, calificaciones y credencial QR), Asistencia (pase de lista, entradas y salidas en tiempo real, avisos a las familias y bitácora) y Administración (usuarios y roles, cobros con recibo, aulas y espacios, y el tablero de la dirección).',
        'Al registrar tu escuela eliges los niveles que atiende. La dirección da de alta al personal y asigna a cada quien un rol con los permisos que necesita; el personal docente publica tareas y captura calificaciones y asistencia; estudiantes y familias consultan horario, tareas y calificaciones, y las familias reciben un aviso cuando su hija o hijo entra o sale de la escuela.',
        'El sitio oficial de EDUGRID es edugrid.mx. Cada escuela entra desde su propia dirección dentro del mismo dominio (nombre.edugrid.mx).',
        'El campus virtual se puede contratar solo o junto con la gestión escolar, al mismo precio por alumno en los dos casos; el monto está en la página de precios. En él, el personal docente publica materiales y tareas, y el alumnado entrega en línea.',
        'El registro tiene 4 pasos: Escuela, Administración, Cargar datos y Resumen. Al terminar, tu escuela tiene 30 días de prueba gratis, sin tarjeta. Subir tus listas desde Excel es opcional: cada persona con correo recibe una invitación, y también puedes hacerlo después desde Alumnado, Docentes o Familias. La migración de tu alumnado, docentes, familias y grupos desde Excel está incluida en la implementación. Si prefieres conocer la plataforma antes, abre la demostración con datos de ejemplo.',
      ] as string[],
    },
    /** Mensaje 71: sin correo ni WhatsApp reales todavía, la tarjeta no promete respuesta: lleva a precios y prueba.
     *  Mensaje 77: redacción positiva, sin admitir que falta un canal de contacto ni inventar uno. */
    contactoTitulo: '¿Aún tienes dudas?',
    contactoTexto: 'Consulta los precios completos o prueba EDUGRID 30 días gratis, sin tarjeta, con tus propios grupos.',
    contactoBoton: 'Ver precios y prueba gratuita',
    /** Texto del botón cuando ya exista CORREO_CONTACTO (Inicio.tsx). */
    contactoBotonCorreo: 'Contáctanos',
    /** Nombre accesible de cada tarjeta (enlace a su página de información, Mensaje 36). */
    verModulo: (modulo: string) => `${modulo}: ver información del módulo`,
    /** Páginas de información por módulo (/modulo/:id, Mensaje 36). Nombres en `tarjetas`. */
    modulos: {
      volverInicioAria: 'Volver a la página de inicio',
      verFuncion: (funcion: string) => `${funcion}: ver cómo se ve en EDUGRID`,
      otrasFunciones: 'Más funciones del módulo',
      volverModulo: (modulo: string) => `Volver a ${modulo}`,
      capturaDe: (que: string) => `Captura de la demostración de EDUGRID: ${que}`,
      capturaNota: 'Captura de la demostración, con datos de ejemplo.',
      /** Carrusel de módulos (/modulo/:id, Mensaje 38). */
      carrusel: 'Módulos de EDUGRID',
      carruselAyuda: 'Desliza la imagen, usa las flechas o los puntos para ver otro módulo.',
      anterior: 'Módulo anterior',
      siguiente: 'Módulo siguiente',
      irA: (modulo: string) => `Ir a ${modulo}`,
      posicion: (modulo: string, n: number, total: number) => `${modulo}, módulo ${n} de ${total}`,
      /** Deslizar entre las funciones de un módulo (/modulo/:id/:funcion, Mensaje 39). */
      carruselFunciones: (modulo: string) => `Funciones de ${modulo}`,
      carruselFuncionesAyuda: 'Desliza la captura o usa las flechas para ver otra función del módulo.',
      funcionAnterior: 'Función anterior',
      funcionSiguiente: 'Función siguiente',
      posicionFuncion: (funcion: string, n: number, total: number) => `${funcion}, función ${n} de ${total}`,
      academico: {
        descripcion: 'Gestiona y da seguimiento al proceso educativo de forma integral.',
        funciones: [
          { nombre: 'Planeación', texto: 'Organiza el ciclo escolar en un calendario: eventos, trimestres y entregas de tareas de todos los grupos.', captura: 'Calendario escolar con eventos, trimestres y tareas' },
          { nombre: 'Tareas', texto: 'Publica tareas por grupo y materia, con instrucciones y fecha de entrega. El alumnado y las familias las ven al momento y entregan en línea.', captura: 'Tareas publicadas por la maestra y el formulario para crear una nueva' },
          { nombre: 'Calificaciones', texto: 'Captura calificaciones por grupo, materia y periodo, y expórtalas cuando las necesites.', captura: 'Captura de calificaciones de 4° de primaria A en Español, primer trimestre' },
          { nombre: 'Seguimiento', texto: 'Consulta la ficha de cada alumna o alumno: datos generales, familia, asistencia reciente y credencial.', captura: 'Ficha de una alumna con datos generales, familia y asistencia reciente' },
        ],
        imagen: 'Docente con lentes y tableta señalando una pantalla con un birrete y gráficas de avance',
      },
      alumnos: {
        descripcion: 'Un espacio para la comunidad estudiantil donde puede consultar, realizar y dar seguimiento a sus actividades.',
        funciones: [
          { nombre: 'Horario', texto: 'Cada estudiante ve su horario de la semana con materias, docentes y recesos.', captura: 'Horario semanal de una alumna de 4° de primaria' },
          { nombre: 'Tareas', texto: 'Sus tareas pendientes de entregar, con la materia y la fecha de entrega.', captura: 'Lista de tareas pendientes de una alumna' },
          { nombre: 'Calificaciones', texto: 'Sus calificaciones por materia y trimestre, con promedio y boleta para descargar.', captura: 'Calificaciones de una alumna por materia y trimestre' },
          { nombre: 'Credencial QR', texto: 'Su credencial digital con código QR: la primera lectura del día registra la entrada y la siguiente, la salida.', captura: 'Credencial QR de una alumna con su registro de entrada de hoy' },
        ],
        imagen: 'Dos estudiantes con mochila, uno con el pulgar arriba y otra con una tableta, frente a una pantalla con su perfil y calendario',
      },
      asistencia: {
        descripcion: 'Control y registro de la asistencia escolar del alumnado en tiempo real.',
        funciones: [
          { nombre: 'Registro', texto: 'Pase de lista por grupo y fecha: asistió, retardo, falta o justificada, con la entrada por QR ya marcada.', captura: 'Pase de lista de 4° de primaria A' },
          { nombre: 'Reportes', texto: 'Quién está dentro, quién salió y quién no tiene registro hoy, por grupo y en tiempo real.', captura: 'Entradas y salidas del día con el escáner de credenciales' },
          { nombre: 'Alertas', texto: 'La familia recibe un aviso en cuanto su hija o hijo entra o sale de la escuela.', captura: 'Notificaciones de entrada a la escuela que recibe una familia' },
          { nombre: 'Bitácora', texto: 'Registro de accesos y cambios en la plataforma. Solo la dirección puede consultarlo.', captura: 'Bitácora de accesos y cambios' },
        ],
        imagen: 'Docente con lentes y tableta frente a una lista de asistencia con palomitas y un lector de credenciales QR',
      },
      administracion: {
        descripcion: 'Centraliza la gestión institucional, los recursos y los procesos administrativos de tu escuela.',
        funciones: [
          { nombre: 'Usuarios', texto: 'Da de alta al personal y asigna a cada quien un rol con los permisos que necesita.', captura: 'Roles y permisos del personal' },
          { nombre: 'Procesos', texto: 'Cobros, cuotas y pagos de las familias en un solo lugar, cada pago con su recibo.', captura: 'Pagos y cuotas: adeudos, cobranza del mes y alumnado con saldo vencido' },
          { nombre: 'Recursos', texto: 'Administra las aulas y los espacios de la escuela: su cupo y el grupo que los ocupa.', captura: 'Aulas y espacios de la escuela con su cupo' },
          { nombre: 'Reportes', texto: 'Un tablero con el alumnado activo, la asistencia, la cobranza y los adeudos; cada cifra abre su detalle.', captura: 'Tablero de la dirección con alumnado, asistencia y cobranza' },
        ],
        imagen: 'Administradora en su escritorio con una laptop, frente a una pantalla con un engrane y gráficas',
      },
    },
    terminos: 'Términos y condiciones',
    avisoPrivacidad: 'Aviso de privacidad',
    /** Mensaje 78: solo la marca, sin el nombre del dueño (que va en contratos, no en el sitio) y sin ®. */
    derechos: (anio: number) => `© ${anio} EDUGRID`,
    /** Mensaje 84: contador discreto al final del pie público. */
    visitas: (total: number) => `Visitas: ${total.toLocaleString('en-US')}`,
  },
  /** Mensaje 62: página de error para una ruta que no existe. */
  noEncontrada: {
    titulo: 'No encontramos esta página',
    texto: 'La dirección no existe o cambió. Revisa que esté bien escrita o regresa al inicio.',
    volver: 'Ir al inicio',
  },
  /** Mensaje 41: botón de accesibilidad (en todas las páginas) y página /accesibilidad. */
  /** Mensaje 75: página pública /quienes-somos. La definición sale de DEFINICION_EDUGRID; el lema, de layout.esloganAcceso. */
  quienes: {
    titulo: 'Quiénes somos',
    definicion: DEFINICION_EDUGRID,
    lemaEtiqueta: 'Nuestro lema',
    queHaceTitulo: 'Qué hace EDUGRID',
    queHace:
      'Reúne en un solo lugar el control escolar: alumnado, docentes, calificaciones, asistencia, pagos y comunicación con las familias, con el campus virtual como módulo opcional.',
    paraQuienTitulo: 'Para qué escuelas es',
    paraQuien:
      'Para escuelas en México, públicas y privadas, desde educación inicial hasta educación superior: maternal, kínder, primaria, secundaria, preparatoria y universidad. Cada escuela trabaja en su propio espacio, con sus roles de dirección, docentes, estudiantes y familias.',
    sitioTitulo: 'Dónde encontrarnos',
    sitio: 'El sitio oficial de EDUGRID es edugrid.mx. Cada escuela entra desde su propia dirección dentro del mismo dominio (nombre.edugrid.mx).',
    distincionTitulo: 'No confundir con otros proyectos',
    distincion:
      'EDUGRID, en edugrid.mx, es una plataforma mexicana independiente de gestión escolar. No está afiliada a otros proyectos o empresas con nombres parecidos en otros países.',
    fichaTitulo: 'EDUGRID de un vistazo',
    ficha: [
      ['Nombre', 'EDUGRID'],
      ['Qué es', 'Plataforma de gestión escolar en línea'],
      ['País', 'México'],
      ['Para', 'Escuelas públicas y privadas, de educación inicial a superior'],
      ['Sitio oficial', 'edugrid.mx'],
    ] as [string, string][],
    fichaLema: 'Lema',
  },
  /** Mensaje 113: botón del chat de ayuda (el resto de sus textos, en idiomaAyuda.ts, se baja al abrirlo). */
  chatAyuda: 'Abrir el chat de ayuda',
  accesibilidad: {
    boton: 'Opciones de accesibilidad',
    titulo: 'Accesibilidad',
    intro: 'Ajusta la página a tu manera de leer y navegar. Se guarda en este navegador.',
    letra: 'Tamaño de letra',
    letraNormal: 'Normal',
    letraGrande: 'Grande',
    letraMuyGrande: 'Muy grande',
    contraste: 'Contraste alto',
    contrasteAyuda: 'Fondo oscuro con texto claro.',
    movimiento: 'Reducir movimiento',
    movimientoAyuda: 'Quita animaciones y transiciones.',
    subrayar: 'Subrayar enlaces',
    foco: 'Resaltar el foco del teclado',
    focoAyuda: 'Contorno grueso en el elemento activo.',
    restablecer: 'Restablecer',
    cerrar: 'Cerrar',
    verPagina: 'Más sobre accesibilidad',
    enlacePie: 'Accesibilidad',
    pagina: {
      titulo: 'Accesibilidad en EDUGRID',
      intro: 'Queremos que toda la comunidad escolar pueda usar EDUGRID: alumnas y alumnos, familias, maestras y maestros y el personal de la escuela, incluidas las personas con discapacidad.',
      opcionesTitulo: 'Opciones que puedes activar',
      opcionesIntro: 'Toca el botón de accesibilidad (abajo a la derecha, en todas las páginas). Los cambios se aplican de inmediato y se guardan en este navegador; no se guardan en tu cuenta, así que en otro dispositivo hay que elegirlos de nuevo.',
      opciones: [
        ['Tamaño de letra', 'Normal, grande o muy grande. Todo el texto de la página crece.'],
        ['Contraste alto', 'Fondo oscuro con texto claro y botones amarillos, con el tema claro o el oscuro. Sustituye los colores de la escuela mientras esté activo.'],
        ['Reducir movimiento', 'Quita animaciones, transiciones y deslizamientos. También se activa sola si tu dispositivo pide menos movimiento.'],
        ['Subrayar enlaces', 'Todos los enlaces se ven subrayados para distinguirlos del texto.'],
        ['Resaltar el foco del teclado', 'Un contorno grueso marca dónde estás al navegar con el teclado.'],
      ] as [string, string][],
      tecladoTitulo: 'Navegar con el teclado',
      teclado: [
        'Tab y Mayús + Tab avanzan y regresan entre enlaces, botones y campos.',
        'Enter o la barra espaciadora activan el botón o la casilla que tiene el foco.',
        'Escape cierra el panel de accesibilidad, los menús y las ventanas; el foco regresa al botón que las abrió.',
        'En la app, el primer Tab muestra «Saltar al contenido» para ir directo a la página.',
        'En la app, la tecla / abre el buscador.',
      ],
      compromisoTitulo: 'Nuestro compromiso',
      compromiso: 'Nuestro objetivo es cumplir las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2 en su nivel AA. Revisamos el contraste de los colores, el uso con teclado y las etiquetas para lectores de pantalla en cada cambio, y corregimos lo que nos reporten.',
      limitacionesTitulo: 'Limitaciones conocidas',
      limitaciones: [
        'Los documentos PDF que genera la plataforma (boletas, recibos y facturas) todavía no están etiquetados para lectores de pantalla.',
        'Las fotos, audios y videos que suben las familias y el alumnado no llevan descripción ni subtítulos automáticos.',
        'Las fotos e imágenes que sube cada escuela (logotipo, avisos) dependen de la escuela y pueden no tener texto alternativo.',
        'El contraste alto no cambia los colores dentro de las imágenes ni de los documentos PDF.',
      ],
      contactoTitulo: '¿Encontraste una barrera?',
      contacto: 'Escríbenos a [CORREO] con la página, lo que intentabas hacer y el dispositivo que usas. Te respondemos y lo corregimos.',
      actualizado: 'Última revisión: diciembre de 2026.',
      volver: 'Volver',
    },
  },
}

export type Textos = typeof es

const en: Textos = {
  layout: {
    eslogan: 'School management, all in one place.',
    esloganAcceso: 'School management, all in one place.',
    irAIniciar: (escuela) => (escuela ? `${escuela}, go to sign in` : 'EDUGRID, go to sign in'),
    irAlInicio: (escuela) => (escuela ? `${escuela}, go to the home page` : 'EDUGRID, go to the home page'),
    terminos: 'Terms and conditions',
    avisoPrivacidad: 'Privacy notice',
    modoOscuro: 'Dark mode',
    mostrar: 'Show',
    ocultar: 'Hide',
    ingles: 'English',
  },
  login: {
    hola: (nombre) => `Hi, ${nombre}`,
    variosPerfiles: (escuela) => `Your ${escuela} account has several profiles. Which one do you want to use?`,
    queEscuela: 'Which school do you want to sign in to?',
    variasEscuelas: 'Your email has an account at several schools.',
    volver: 'Back',
    recuperarTitulo: 'Reset your password',
    recuperarSub: 'We will email you a link to create a new password.',
    correo: 'Email',
    recuperarDemo: 'Demo mode: this server does not have email sending set up yet (RESEND_API_KEY), so the email is not sent. For security, the link is never shown on screen.',
    enviando: 'Sending…',
    enviarLiga: 'Send link',
    volverAIniciar: 'Back to sign in',
    iniciaSesion: 'Sign in',
    buscandoEscuela: 'Looking for your school…',
    noExisteTitulo: 'This school does not exist',
    noExisteAntes: 'This school does not exist. Check the address or go to',
    entrarA: (escuela) => `Sign in to ${escuela}`,
    bienvenido: 'Welcome back',
    bienvenidoSub: 'We connect academic and administrative management to make school life more efficient.',
    acceso: 'Access',
    entrar: 'Sign in',
    registrarEscuela: 'Register a school',
    errorDireccion: (m) => `We could not check the school for this address (${m}). Reload the page to try again.`,
    contrasena: 'Password',
    olvide: 'I forgot my password',
    entrando: 'Signing in…',
    sinServidor: 'This copy of EDUGRID has no server (for example, GitHub Pages): only the demo is available here. To sign in with your account, use your school’s address.',
    o: 'or',
    verDemo: 'View demo',
    prueba30: '30-day free trial, no card required. ',
    verDemoAyuda: '“View demo” opens Colegio Demo with sample data (DEMO), no password.',
    privacidad: 'Privacy notice',
    errEscribeCorreoYContrasena: 'Enter your email and password.',
    errNoSePudoIniciar: 'Could not sign in.',
    errEscribeCorreo: 'Enter the email you sign in with.',
    errNoSePudoEnviar: 'Could not send the link.',
  },
  perfiles: {
    entrarComo: (perfil) => `Sign in as ${perfil}`,
    actual: ' · current profile',
    errCambiar: 'Could not switch profiles.',
    nombre: { administrador: 'Administrator', docente: 'Teacher', familia: 'Family', alumno: 'Student' },
  },
  demo: {
    cargando: 'Loading the demo…',
    tituloPestana: 'Demo',
    volverACuenta: '← Sign in with your account',
    portal: 'School portal',
    identificador: 'Comprehensive school management platform',
    titulo: 'Your whole school. On a single platform.',
    descripcion: "We connect your school's academic and administrative management.",
    complementarioAntes: 'Students, groups, grades, attendance, payments and communication. Choose how to enter the demo of ',
    complementarioDespues: '.',
    introAntes: 'All connected. Choose how to enter the demo of ',
    introDespues: '.',
    avisoEtiqueta: 'DEMO ENVIRONMENT',
    aviso: 'This is a demo version of EDUGRID. Explore its features with sample data and users. No passwords required.',
    campus: 'Virtual campus: once inside the demo, turn on “Virtual campus” under “More” (“Settings” for administration) to browse sample courses, materials, homework and grades (view only). Turn it off to go back to “School management”.',
    tarjetas: {
      admin: { name: 'Administrator', title: 'Sign in as administrator.', description: 'Institutional management and school administration: students, teachers, groups, enrollment, payments, reports and platform settings.' },
      docente: { name: 'Teacher', title: 'Sign in as teacher.', description: 'Academic management of your groups: attendance, grade entry, homework assignments and follow-up on each student.' },
      familia: { name: 'Family', title: 'Sign in as family.', description: 'School follow-up for your children: grades, attendance, payments and communication with the school.' },
      alumno: { name: 'Student', title: 'Sign in as student.', description: 'Personal academic overview: class schedule, assigned homework and grades by subject.' },
    },
    cuentaDemo: 'Demo account',
    entrando: 'Signing in…',
    restablecido: 'Done: the demo data was reset. Everything is back to how it started.',
    cuidamos: 'We take care of children’s and young people’s data.',
    leeAviso: 'Sample notice (demo)',
    soloLectura: 'Read-only demo: you can explore and try everything, but changes are not saved and are lost when you reload.',
    datos: 'Data:',
    seguroRestablecer: 'Are you sure you want to reset the demo data?',
    seBorran: 'Your changes are deleted and the sample data is loaded again.',
    cancelar: 'Cancel',
    siRestablecer: 'Yes, reset',
    restablecer: 'Reset demo data',
  },
  registro: {
    pasos: ['School', 'Administrator', 'Load data', 'Summary'],
    avance: 'Registration progress',
    listaTitulo: 'Your school is ready!',
    listaSub: (escuela) => `${escuela} now has a 30-day free trial.`,
    yaTieneDireccion: 'Your school already has its address:',
    copiarDireccion: 'Copy address',
    copiado: 'Copied',
    copiarAMano: 'Select it and copy it',
    copiarLaDireccion: 'Copy address',
    ayudaSubdominio: 'Lowercase letters without accents, numbers and hyphens (3 to 40).',
    compartela: 'Share it with teachers and families: they go straight to your school from there.',
    entrarAMiEscuela: 'Go to my school',
    titulo: 'Register your school',
    sinServidor: 'This copy of EDUGRID has no server (for example, GitHub Pages). To register your school, use the EDUGRID address on Vercel.',
    subtitulo: '4 steps and you are done: 30-day free trial, no card required.',
    pasoDe: (n, nombre) => `Step ${n} of 4 · ${nombre}`,
    nombreEscuela: 'School name',
    direccionEscuela: 'Your school’s address',
    niveles: 'Levels it serves',
    correoContacto: 'School contact email',
    cuentaDireccion: 'This is the administration account: you sign in with it and add teachers, families and students.',
    tuNombre: 'Your name',
    tuCorreo: 'Your email',
    contrasena: 'Password',
    alMenos: (n) => `At least ${n} characters.`,
    confirma: 'Confirm the password',
    excelAyuda: 'Optional: upload your list from Excel. Everyone with an email gets an invitation. You can also do it later from Students, Teachers or Families.',
    queCargar: 'What are you uploading?',
    subirExcel: 'Upload Excel',
    consentimientoMenores: 'The school has consent from the mothers, fathers or guardians to register these minors (privacy notice).',
    rEscuela: 'School',
    rDireccion: 'Address',
    rNiveles: 'Levels',
    rContacto: 'Contact',
    rAdministrador: 'Administrator',
    rExcel: 'Data from Excel',
    rParaImportar: (cantidad) => `${cantidad} to import`,
    rDespues: 'I’ll do it later',
    rPrueba: 'Free trial',
    r30: '30 days starting today',
    atras: 'Back',
    despues: 'I’ll do it later',
    creando: 'Creating your school…',
    crear: 'Create my school',
    siguiente: 'Next',
    errNombreEscuela: 'Enter the school name.',
    errNivel: 'Choose at least one level.',
    errCorreoContacto: 'Enter a valid contact email.',
    errSubdominio: 'Could not check the subdomain.',
    pruebaCon: (s) => `Try “${s}”.`,
    errTuNombre: 'Enter your name.',
    errTuCorreo: 'Enter a valid email: you will sign in with it.',
    errContrasena: (n) => `The password must be at least ${n} characters long.`,
    errNoCoinciden: 'The passwords do not match.',
    errConsentimiento: 'Check the families’ consent box to register the students.',
    teProponemos: (s) => `We suggest “${s}”.`,
    errCrear: 'Could not create the school.',
    niveles_: { maternal: 'Nursery', kinder: 'Kindergarten', primaria: 'Elementary', secundaria: 'Middle school', preparatoria: 'High school', universidad: 'University' },
    tipos: { alumnos: ['student', 'students'], docentes: ['teacher', 'teachers'], familias: ['family', 'families'], grupos: ['group', 'groups'] },
  },
  terminos: {
    antes: 'I have read and accept the ',
    terminos: 'terms and conditions',
    medio: ' and the ',
    aviso: 'privacy notice',
    despues: '',
    errAceptar: 'To continue, check that you accept the terms and conditions and the privacy notice.',
  },
  invitacion: {
    titulo: 'Invitation',
    irAIniciar: 'Go to sign in',
    abriendo: 'Opening your invitation…',
    errAbrir: 'Could not open the invitation.',
    teInvitan: (escuela) => `You are invited to ${escuela}`,
    holaAntes: 'Hi, ',
    holaMedio: (rol) => `. The school added you with the ${rol ? 'role' : 'profile'} of `,
    holaDespues: '.',
    usada: 'This invitation was already used. Sign in with your email and password.',
    vencida: 'This invitation has expired. Ask the school to send it again.',
    tuCorreo: 'Your email:',
    yaTienes: (escuela, perfil, rol = false) => `You already have an account at ${escuela} with this email. Enter your password and the ${perfil} ${rol ? 'role' : 'profile'} is added to your account.`,
    tuContrasena: 'Your password',
    creaContrasena: 'Create your password',
    alMenos: (n) => `At least ${n} characters.`,
    confirma: 'Confirm your password',
    entrando: 'Signing in…',
    agregar: 'Add profile and sign in',
    crear: 'Create password and sign in',
    errContrasena: (n) => `The password must be at least ${n} characters long.`,
    errNoCoinciden: 'The passwords do not match.',
    errEscribe: 'Enter your password.',
    errAceptar: 'Could not accept the invitation.',
  },
  restablecer: {
    titulo: 'Create a new password',
    subtitulo: 'For security, sessions open on other devices are closed.',
    nueva: 'New password',
    alMenos: (n) => `At least ${n} characters.`,
    confirma: 'Confirm the password',
    guardando: 'Saving…',
    guardar: 'Save and sign in',
    volver: 'Back to sign in',
    errContrasena: (n) => `The password must be at least ${n} characters long.`,
    errNoCoinciden: 'The passwords do not match.',
    errCambiar: 'Could not change the password.',
  },
  prueba: {
    titulo: 'Your trial has ended',
    subtitulo: (escuela, fecha) => `The 30-day free trial for ${escuela} ended${fecha ? ` on ${fecha}` : ''}.`,
    datos: 'Your data is still saved. To keep using EDUGRID, choose your plan and we activate it right away.',
    contactar: 'Contact us to subscribe',
    reiniciar: 'Testing only: back to 30 days',
    cerrar: 'Sign out',
  },
  legal: {
    volver: 'Back to home',
    terminosTitulo: 'Terms and conditions',
    terminosSub: 'Use of the EDUGRID platform',
    avisoTitulo: 'Privacy notice',
    avisoSub: 'EDUGRID platform (Mexican LFPDPPP)',
    acuerdoTitulo: 'Data Processing Agreement',
    acuerdoSub: 'The School is the controller; EDUGRID, the processor',
    licenciaTitulo: 'License of Use',
    licenciaSub: 'Issued with a folio after each payment',
    version: (v) => `Version ${v}`,
    relacionados: 'Related documents',
    borrador: 'DRAFT — pending review by a lawyer before the first real sale. The data in brackets ([RAZÓN SOCIAL], [DOMICILIO], [CORREO], [TELÉFONO]) will be completed before publication.',
    soloEspanol: 'The legal text is available in Spanish only for now.',
  },
  panel: panelEn,
  contratacion: contratacionEn,
  cotizador: cotizadorEn,
  precios: preciosEn,
  recaptcha: {
    errNoDisponible: 'The security check (reCAPTCHA) could not load. Check your connection and try again.',
  },
  inicio: {
    legal: 'Legal',
    pieExplorar: 'Explore EDUGRID',
    pieQuienes: 'About us',
    iniciarSesion: 'Sign in',
    tituloResaltado: 'Manage everything',
    tituloResto: 'at your school',
    subtitulo: 'Students, payments, grades and communication with families, from a single place.',
    tituloPestana: 'EDUGRID · Manage your school',
    explorar: 'Try 30 days free',
    demo: 'Try the demo',
    ilustracion: 'Teachers, families and students, with their dog and cat, in front of their school',
    franjaAntes: 'In',
    franjaResaltado: '1 platform',
    tarjetas: { academico: 'Academics', alumnos: 'Students', asistencia: 'Attendance', administracion: 'Administration' },
    preguntasTitulo: 'Frequently asked questions',
    preguntas: [
      {
        categoria: 'general',
        pregunta: 'What is EDUGRID?',
        respuesta: DEFINICION_EDUGRID_EN,
      },
      {
        categoria: 'niveles',
        pregunta: 'Which schools is EDUGRID for?',
        respuesta: 'For schools in Mexico, public and private, from early childhood education through higher education: nursery, kindergarten, elementary school, middle school, high school and university. Each school works in its own space, with its own roles for leadership, teachers, students and families.',
      },
      {
        categoria: 'marca',
        pregunta: 'Is EDUGRID the same project as others called EduGrid?',
        respuesta: 'No. EDUGRID, at edugrid.mx, is an independent Mexican school management platform. It is not affiliated with other projects or companies with similar names in other countries.',
      },
      {
        categoria: 'general',
        pregunta: 'Does EDUGRID include a virtual campus?',
        respuesta: 'Yes, as an optional module: the virtual campus brings together courses with materials, homework and grades so the school can also exist online. Only people the school itself registers can sign in.',
      },
      {
        categoria: 'soporte',
        pregunta: 'How do I start using EDUGRID at my school?',
        respuesta: 'You can register your school from this page and get to know the platform with your own groups. Migrating your data from Excel is included in the implementation.',
      },
    ],
    preguntasCategorias: { todos: 'All', general: 'General', niveles: 'School levels', soporte: 'Getting started', marca: 'About the brand' },
    preguntasFiltro: 'Filter questions by category',
    preguntasPagina: {
      intro:
        'Here we answer the most common questions about EDUGRID in more detail: what it does, which schools it is for, how it differs from other projects, what the virtual campus includes and how to get started at your school.',
      detalle: [
        'It brings school administration together in one place: students, teachers, grades, attendance, payments and communication with families. It is organized in four modules: Academics (planning, homework, grades and follow-up), Students (schedule, homework, grades and QR ID card), Attendance (daily attendance, real-time arrivals and departures, notices to families and activity log) and Administration (users and roles, payments with receipts, classrooms and spaces, and the leadership dashboard).',
        'When you register your school you choose the levels it serves. Leadership adds staff and gives each person a role with the permissions they need; teachers post homework and record grades and attendance; students and families see schedules, homework and grades, and families get a notice when their child enters or leaves school.',
        'The official EDUGRID website is edugrid.mx. Each school signs in from its own address within the same domain (name.edugrid.mx).',
        'Your school can purchase the virtual campus on its own or together with school management, at the same price per student either way; the amount is on the pricing page. In it, teachers post materials and homework, and students submit online.',
        'Registration has 4 steps: School, Administrator, Load data and Summary. When you finish, your school gets a 30-day free trial, no card required. Uploading your lists from Excel is optional: each person with an email receives an invitation, and you can also do it later from Students, Teachers or Families. Migrating your students, teachers, families and groups from Excel is included in the implementation. If you would rather get to know the platform first, open the demo with sample data.',
      ],
    },
    contactoTitulo: 'Still have questions?',
    contactoTexto: 'See the full pricing or try EDUGRID free for 30 days, no card required, with your own groups.',
    contactoBoton: 'See pricing and free trial',
    contactoBotonCorreo: 'Contact us',
    verModulo: (modulo: string) => `${modulo}: see module information`,
    modulos: {
      volverInicioAria: 'Back to the home page',
      verFuncion: (funcion: string) => `${funcion}: see how it looks in EDUGRID`,
      otrasFunciones: 'More features in this module',
      volverModulo: (modulo: string) => `Back to ${modulo}`,
      capturaDe: (que: string) => `Screenshot of the EDUGRID demo: ${que}`,
      capturaNota: 'Demo screenshot, with sample data.',
      carrusel: 'EDUGRID modules',
      carruselAyuda: 'Swipe the image or use the arrows or dots to see another module.',
      anterior: 'Previous module',
      siguiente: 'Next module',
      irA: (modulo: string) => `Go to ${modulo}`,
      posicion: (modulo: string, n: number, total: number) => `${modulo}, module ${n} of ${total}`,
      carruselFunciones: (modulo: string) => `${modulo} features`,
      carruselFuncionesAyuda: 'Swipe the screenshot or use the arrows to see another feature of the module.',
      funcionAnterior: 'Previous feature',
      funcionSiguiente: 'Next feature',
      posicionFuncion: (funcion: string, n: number, total: number) => `${funcion}, feature ${n} of ${total}`,
      academico: {
        descripcion: 'Manage and follow the whole learning process from start to finish.',
        funciones: [
          { nombre: 'Planning', texto: 'Organize the school year on one calendar: events, terms and homework due dates for every group.', captura: 'School calendar with events, terms and homework' },
          { nombre: 'Homework', texto: 'Post homework by group and subject, with instructions and a due date. Students and families see it right away and submit online.', captura: 'Homework posted by the teacher and the form to create a new one' },
          { nombre: 'Grades', texto: 'Enter grades by group, subject and term, and export them whenever you need.', captura: 'Grade entry for 4th grade A, Spanish, first term' },
          { nombre: 'Follow-up', texto: 'See each student’s record: general details, family, recent attendance and ID card.', captura: 'A student’s record with general details, family and recent attendance' },
        ],
        imagen: 'Teacher with glasses and a tablet pointing at a screen with a graduation cap and progress charts',
      },
      alumnos: {
        descripcion: 'A space for the student community to check, complete and keep track of their activities.',
        funciones: [
          { nombre: 'Schedule', texto: 'Each student sees their weekly schedule with subjects, teachers and breaks.', captura: 'Weekly schedule of a 4th grade student' },
          { nombre: 'Homework', texto: 'Their pending homework, with the subject and due date.', captura: 'A student’s pending homework list' },
          { nombre: 'Grades', texto: 'Their grades by subject and term, with their average and a report card to download.', captura: 'A student’s grades by subject and term' },
          { nombre: 'QR ID card', texto: 'Their digital ID card with a QR code: the first scan of the day records the arrival and the next one, the departure.', captura: 'A student’s QR ID card with today’s arrival' },
        ],
        imagen: 'Two students with backpacks, one giving a thumbs up and one holding a tablet, in front of a screen with their profile and calendar',
      },
      asistencia: {
        descripcion: 'Real-time tracking and recording of student attendance.',
        funciones: [
          { nombre: 'Check-in', texto: 'Take attendance by group and date: present, late, absent or excused, with QR arrivals already marked.', captura: 'Attendance for 4th grade A' },
          { nombre: 'Reports', texto: 'Who is in, who has left and who has no record today, by group and in real time.', captura: 'The day’s arrivals and departures with the ID card scanner' },
          { nombre: 'Alerts', texto: 'Families get a notice as soon as their child arrives at or leaves school.', captura: 'School arrival notifications a family receives' },
          { nombre: 'Log', texto: 'A record of access and changes on the platform. Only the principal’s office can see it.', captura: 'Access and change log' },
        ],
        imagen: 'Teacher with glasses and a tablet in front of an attendance list with check marks and a QR badge reader',
      },
      administracion: {
        descripcion: 'Bring your school’s institutional management, resources and administrative processes together in one place.',
        funciones: [
          { nombre: 'Users', texto: 'Add your staff and give each person a role with the permissions they need.', captura: 'Staff roles and permissions' },
          { nombre: 'Processes', texto: 'Family fees, charges and payments in one place, each payment with its receipt.', captura: 'Payments and fees: overdue balances, this month’s collections and students with overdue balances' },
          { nombre: 'Resources', texto: 'Manage your school’s classrooms and spaces: their capacity and the group using them.', captura: 'School classrooms and spaces with their capacity' },
          { nombre: 'Reports', texto: 'A dashboard with active students, attendance, collections and overdue balances; each figure opens its detail.', captura: 'Principal’s dashboard with students, attendance and collections' },
        ],
        imagen: 'Administrator at her desk with a laptop, in front of a screen with a gear and charts',
      },
    },
    terminos: 'Terms and conditions',
    avisoPrivacidad: 'Privacy notice',
    /** Mensaje 78: solo la marca, sin el nombre del dueño (que va en contratos, no en el sitio) y sin ®. */
    derechos: (anio: number) => `© ${anio} EDUGRID`,
    /** Mensaje 84: contador discreto al final del pie público. */
    visitas: (total: number) => `Visits: ${total.toLocaleString('en-US')}`,
  },
  noEncontrada: {
    titulo: 'We couldn’t find this page',
    texto: 'This address doesn’t exist or has changed. Check that it’s spelled correctly or go back to the home page.',
    volver: 'Go to the home page',
  },
  quienes: {
    titulo: 'About us',
    definicion: DEFINICION_EDUGRID_EN,
    lemaEtiqueta: 'Our tagline',
    queHaceTitulo: 'What EDUGRID does',
    queHace:
      'It brings school administration together in one place: students, teachers, grades, attendance, payments and communication with families, with the virtual campus as an optional module.',
    paraQuienTitulo: 'Which schools it is for',
    paraQuien:
      'For schools in Mexico, public and private, from early childhood education through higher education: nursery, kindergarten, elementary school, middle school, high school and university. Each school works in its own space, with its own roles for leadership, teachers, students and families.',
    sitioTitulo: 'Where to find us',
    sitio: 'The official EDUGRID website is edugrid.mx. Each school signs in from its own address within the same domain (name.edugrid.mx).',
    distincionTitulo: 'Not to be confused with other projects',
    distincion:
      'EDUGRID, at edugrid.mx, is an independent Mexican school management platform. It is not affiliated with other projects or companies with similar names in other countries.',
    fichaTitulo: 'EDUGRID at a glance',
    ficha: [
      ['Name', 'EDUGRID'],
      ['What it is', 'Online school management platform'],
      ['Country', 'Mexico'],
      ['For', 'Public and private schools, from early childhood to higher education'],
      ['Official website', 'edugrid.mx'],
    ] as [string, string][],
    fichaLema: 'Tagline',
  },
  chatAyuda: 'Open the help chat',
  accesibilidad: {
    boton: 'Accessibility options',
    titulo: 'Accessibility',
    intro: 'Adjust the page to the way you read and navigate. Saved in this browser.',
    letra: 'Text size',
    letraNormal: 'Normal',
    letraGrande: 'Large',
    letraMuyGrande: 'Extra large',
    contraste: 'High contrast',
    contrasteAyuda: 'Dark background with light text.',
    movimiento: 'Reduce motion',
    movimientoAyuda: 'Turns off animations and transitions.',
    subrayar: 'Underline links',
    foco: 'Highlight keyboard focus',
    focoAyuda: 'Thick outline on the active element.',
    restablecer: 'Reset',
    cerrar: 'Close',
    verPagina: 'More about accessibility',
    enlacePie: 'Accessibility',
    pagina: {
      titulo: 'Accessibility at EDUGRID',
      intro: 'We want the whole school community to be able to use EDUGRID: students, families, teachers and school staff, including people with disabilities.',
      opcionesTitulo: 'Options you can turn on',
      opcionesIntro: 'Tap the accessibility button (bottom right, on every page). Changes apply right away and are saved in this browser, not in your account, so on another device you need to choose them again.',
      opciones: [
        ['Text size', 'Normal, large or extra large. All text on the page grows.'],
        ['High contrast', 'Dark background with light text and yellow buttons, in light or dark theme. Replaces the school colors while it is on.'],
        ['Reduce motion', 'Turns off animations, transitions and slides. It also turns on by itself if your device asks for less motion.'],
        ['Underline links', 'All links are underlined so they stand out from the text.'],
        ['Highlight keyboard focus', 'A thick outline shows where you are when you navigate with the keyboard.'],
      ] as [string, string][],
      tecladoTitulo: 'Keyboard navigation',
      teclado: [
        'Tab and Shift + Tab move forward and back between links, buttons and fields.',
        'Enter or the space bar activate the focused button or checkbox.',
        'Escape closes the accessibility panel, menus and dialogs; focus returns to the button that opened them.',
        'In the app, the first Tab shows “Skip to content” to go straight to the page.',
        'In the app, the / key opens search.',
      ],
      compromisoTitulo: 'Our commitment',
      compromiso: 'Our goal is to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. We check color contrast, keyboard use and screen reader labels with every change, and we fix what you report.',
      limitacionesTitulo: 'Known limitations',
      limitaciones: [
        'PDF documents the platform creates (report cards, receipts and invoices) are not tagged for screen readers yet.',
        'Photos, audio and video uploaded by families and students have no automatic description or captions.',
        'Photos and images each school uploads (logo, announcements) depend on the school and may lack alternative text.',
        'High contrast does not change colors inside images or PDF documents.',
      ],
      contactoTitulo: 'Found a barrier?',
      contacto: 'Write to us at [CORREO] with the page, what you were trying to do and the device you use. We will reply and fix it.',
      actualizado: 'Last reviewed: December 2026.',
      volver: 'Back',
    },
  },
}

const TEXTOS: Record<Idioma, Textos> = { es, en }

// ───────────── Estado (localStorage + suscriptores, sin contexto) ─────────────

const leer = (): Idioma => {
  try {
    return localStorage.getItem(CLAVE) === 'en' ? 'en' : 'es'
  } catch {
    return 'es'
  }
}
let actual: Idioma = typeof window === 'undefined' ? 'es' : leer()
const oyentes = new Set<() => void>()
// Mensaje 117: el contenido de las pantallas (escrito en español) lo traduce src/lib/traductor con el mismo idioma.
/** Lista cuando el inglés guardado ya se puede dibujar completo; en español, de inmediato. */
export const idiomaListo: Promise<void> = fijarIngles(actual === 'en')

export function cambiarIdioma(i: Idioma): void {
  actual = i
  void fijarIngles(i === 'en')
  try {
    localStorage.setItem(CLAVE, i)
  } catch {
    /* sin almacenamiento: dura mientras esté abierta la página */
  }
  oyentes.forEach((f) => f())
}

const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

/** Idioma de las pantallas de acceso y sus textos. */
export function useIdioma(): { idioma: Idioma; t: Textos; cambiar: (i: Idioma) => void } {
  const idioma = useSyncExternalStore(suscribir, () => actual, () => 'es' as Idioma)
  return { idioma, t: TEXTOS[idioma], cambiar: cambiarIdioma }
}

export const inglesGuardado = () => actual === 'en'

export const textosDe = (i: Idioma): Textos => TEXTOS[i]

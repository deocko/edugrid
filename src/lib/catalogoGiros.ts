// Mensaje 126 — catálogo de giros: 20 categorías con sus subgiros y especialidades. Se descarga solo donde se elige o se
// nombra un giro. Las claves se guardan en la escuela: se puede agregar y cambiar nombres, pero no renombrar ni quitar claves.
import { GIROS, leerGiro, MODALIDADES, palabrasDelGiro, partesDe, SERVICIOS, type Giro, type Modalidad, type Palabras, type Servicio, type TipoGiro } from './giro.js'

export type Familia = 'escuelas' | 'deporte-arte' | 'cursos' | 'otros'
export interface Categoria {
  id: TipoGiro
  nombre: string
  descripcion: string
  familia: Familia
  subgiros: readonly (readonly [id: string, nombre: string])[]
  especialidades: readonly (readonly [id: string, nombre: string])[]
}

export const CATALOGO: readonly Categoria[] = [
  {
    id: 'escolar', nombre: 'Educación escolar', descripcion: 'De maternal a posgrado', familia: 'escuelas',
    subgiros: [['maternal', 'Maternal'], ['preescolar', 'Preescolar'], ['primaria', 'Primaria'], ['secundaria', 'Secundaria'], ['bachillerato', 'Bachillerato'], ['universidad', 'Universidad'], ['posgrado', 'Posgrados'], ['tecnica', 'Educación técnica']],
    especialidades: [['programa-bilingue', 'Programa bilingüe'], ['robotica-educativa', 'Robótica educativa'], ['educacion-fisica', 'Educación física'], ['bachillerato-internacional', 'Bachillerato internacional'], ['talleres-vespertinos', 'Talleres vespertinos'], ['preparacion-para-admision', 'Preparación para admisión']],
  },
  {
    id: 'especial', nombre: 'Educación especial e inclusiva', descripcion: 'Atención a la diversidad y apoyos', familia: 'escuelas',
    subgiros: [['discapacidad-intelectual', 'Discapacidad intelectual'], ['discapacidad-auditiva', 'Discapacidad auditiva'], ['discapacidad-visual', 'Discapacidad visual'], ['discapacidad-motriz', 'Discapacidad motriz'], ['espectro-autista', 'Espectro autista'], ['aptitudes-sobresalientes', 'Aptitudes sobresalientes'], ['centro-de-atencion-multiple', 'Centro de atención múltiple']],
    especialidades: [['terapia-de-lenguaje', 'Terapia de lenguaje'], ['terapia-ocupacional', 'Terapia ocupacional'], ['terapia-fisica', 'Terapia física'], ['estimulacion-sensorial', 'Estimulación sensorial'], ['apoyo-a-la-inclusion', 'Apoyo a la inclusión'], ['vida-independiente', 'Vida independiente']],
  },
  {
    id: 'adultos', nombre: 'Educación para adultos', descripcion: 'Terminar estudios y seguir aprendiendo', familia: 'escuelas',
    subgiros: [['alfabetizacion', 'Alfabetización'], ['primaria-abierta', 'Primaria para adultos'], ['secundaria-abierta', 'Secundaria para adultos'], ['preparatoria-abierta', 'Preparatoria abierta'], ['educacion-continua', 'Educación continua'], ['universidad-de-la-experiencia', 'Universidad de la experiencia']],
    especialidades: [['certificacion-de-estudios', 'Certificación de estudios'], ['habilidades-digitales', 'Habilidades digitales'], ['orientacion-laboral', 'Orientación laboral'], ['horario-nocturno', 'Horario nocturno'], ['fin-de-semana', 'Fin de semana']],
  },
  {
    id: 'idiomas', nombre: 'Idiomas', descripcion: 'Inglés, francés, lengua de señas y más', familia: 'cursos',
    subgiros: [['ingles', 'Inglés'], ['frances', 'Francés'], ['aleman', 'Alemán'], ['italiano', 'Italiano'], ['portugues', 'Portugués'], ['chino-mandarin', 'Chino mandarín'], ['japones', 'Japonés'], ['lengua-de-senas', 'Lengua de señas'], ['espanol-para-extranjeros', 'Español para extranjeros']],
    especialidades: [['ingles-para-ninos', 'Inglés para niños'], ['conversacion', 'Conversación'], ['idiomas-para-negocios', 'Idiomas para negocios'], ['preparacion-para-certificaciones', 'Preparación para certificaciones'], ['traduccion', 'Traducción'], ['curso-intensivo', 'Curso intensivo']],
  },
  {
    id: 'tecnologia', nombre: 'Tecnología e innovación', descripcion: 'Programación, robótica y diseño digital', familia: 'cursos',
    subgiros: [['programacion', 'Programación'], ['robotica', 'Robótica'], ['inteligencia-artificial', 'Inteligencia artificial'], ['diseno-digital', 'Diseño digital'], ['videojuegos', 'Videojuegos'], ['ciberseguridad', 'Ciberseguridad'], ['redes-y-soporte', 'Redes y soporte'], ['impresion-3d', 'Impresión 3D']],
    especialidades: [['desarrollo-web', 'Desarrollo web'], ['aplicaciones-moviles', 'Aplicaciones móviles'], ['ciencia-de-datos', 'Ciencia de datos'], ['electronica', 'Electrónica'], ['modelado-3d', 'Modelado 3D'], ['programacion-para-ninos', 'Programación para niños']],
  },
  {
    id: 'capacitacion', nombre: 'Capacitación y formación profesional', descripcion: 'Oficios, certificaciones y cursos para el trabajo', familia: 'cursos',
    subgiros: [['oficios', 'Oficios'], ['belleza-y-estetica', 'Belleza y estética'], ['gastronomia', 'Gastronomía'], ['enfermeria', 'Enfermería'], ['administracion-y-contabilidad', 'Administración y contabilidad'], ['mecanica', 'Mecánica'], ['construccion', 'Construcción'], ['turismo-y-hoteleria', 'Turismo y hotelería'], ['diplomados', 'Diplomados']],
    especialidades: [['electricidad', 'Electricidad'], ['plomeria', 'Plomería'], ['barberia', 'Barbería'], ['reposteria', 'Repostería'], ['primeros-auxilios', 'Primeros auxilios'], ['ventas-y-atencion-a-clientes', 'Ventas y atención a clientes']],
  },
  {
    id: 'regularizacion', nombre: 'Regularización y asesorías académicas', descripcion: 'Apoyo escolar y preparación para exámenes', familia: 'cursos',
    subgiros: [['apoyo-a-tareas', 'Apoyo a tareas'], ['matematicas', 'Matemáticas'], ['lectura-y-escritura', 'Lectura y escritura'], ['ciencias-apoyo', 'Ciencias'], ['examen-de-admision', 'Examen de admisión'], ['asesorias-universitarias', 'Asesorías universitarias']],
    especialidades: [['calculo-mental', 'Cálculo mental'], ['comprension-lectora', 'Comprensión lectora'], ['tecnicas-de-estudio', 'Técnicas de estudio'], ['algebra-y-calculo', 'Álgebra y cálculo'], ['fisica-y-quimica', 'Física y química'], ['clases-particulares', 'Clases particulares']],
  },
  {
    id: 'deporte', nombre: 'Academias deportivas', descripcion: 'Fútbol, básquetbol, natación y más', familia: 'deporte-arte',
    subgiros: [['futbol', 'Fútbol'], ['basquetbol', 'Básquetbol'], ['voleibol', 'Voleibol'], ['natacion', 'Natación'], ['artes-marciales', 'Artes marciales'], ['gimnasia', 'Gimnasia'], ['atletismo', 'Atletismo'], ['tenis', 'Tenis'], ['americano', 'Fútbol americano'], ['beisbol', 'Béisbol'], ['patinaje', 'Patinaje'], ['ciclismo', 'Ciclismo']],
    especialidades: [['formacion-infantil', 'Formación infantil'], ['alto-rendimiento', 'Alto rendimiento'], ['porteros', 'Porteros'], ['torneos-y-ligas', 'Torneos y ligas'], ['karate', 'Karate'], ['taekwondo', 'Taekwondo'], ['judo', 'Judo'], ['gimnasia-ritmica', 'Gimnasia rítmica'], ['nado-sincronizado', 'Nado sincronizado'], ['deporte-adaptado', 'Deporte adaptado']],
  },
  {
    id: 'bienestar', nombre: 'Actividades físicas y bienestar', descripcion: 'Yoga, acondicionamiento y salud', familia: 'deporte-arte',
    subgiros: [['yoga', 'Yoga'], ['pilates', 'Pilates'], ['acondicionamiento-fisico', 'Acondicionamiento físico'], ['baile-fitness', 'Baile fitness'], ['meditacion', 'Meditación'], ['nutricion-y-salud', 'Nutrición y salud'], ['entrenamiento-funcional', 'Entrenamiento funcional']],
    especialidades: [['yoga-para-ninos', 'Yoga para niños'], ['yoga-prenatal', 'Yoga prenatal'], ['adultos-mayores', 'Adultos mayores'], ['entrenamiento-personal', 'Entrenamiento personal'], ['rehabilitacion-fisica', 'Rehabilitación física'], ['manejo-del-estres', 'Manejo del estrés']],
  },
  {
    id: 'artes', nombre: 'Artes plásticas y visuales', descripcion: 'Pintura, dibujo, escultura y fotografía', familia: 'deporte-arte',
    subgiros: [['pintura', 'Pintura'], ['dibujo', 'Dibujo'], ['escultura', 'Escultura'], ['fotografia', 'Fotografía'], ['ceramica', 'Cerámica'], ['grabado', 'Grabado'], ['ilustracion-digital', 'Ilustración digital'], ['cine-y-video', 'Cine y video']],
    especialidades: [['acuarela', 'Acuarela'], ['oleo', 'Óleo'], ['arte-infantil', 'Arte infantil'], ['comic-e-historieta', 'Cómic e historieta'], ['historia-del-arte', 'Historia del arte'], ['exposiciones', 'Exposiciones']],
  },
  {
    id: 'musica', nombre: 'Música', descripcion: 'Instrumentos, canto y ensambles', familia: 'deporte-arte',
    subgiros: [['piano', 'Piano'], ['guitarra', 'Guitarra'], ['violin', 'Violín'], ['bateria-y-percusiones', 'Batería y percusiones'], ['canto', 'Canto'], ['instrumentos-de-viento', 'Instrumentos de viento'], ['produccion-musical', 'Producción musical']],
    especialidades: [['solfeo-y-teoria', 'Solfeo y teoría'], ['coro', 'Coro'], ['orquesta-y-ensambles', 'Orquesta y ensambles'], ['iniciacion-musical', 'Iniciación musical'], ['musica-mexicana', 'Música mexicana'], ['rock-y-jazz', 'Rock y jazz'], ['recitales', 'Recitales']],
  },
  {
    id: 'escenicas', nombre: 'Artes escénicas', descripcion: 'Danza, teatro y circo', familia: 'deporte-arte',
    subgiros: [['danza-clasica', 'Danza clásica'], ['danza-contemporanea', 'Danza contemporánea'], ['danza-folclorica', 'Danza folclórica'], ['baile-urbano', 'Baile urbano'], ['teatro', 'Teatro'], ['teatro-musical', 'Teatro musical'], ['circo', 'Circo'], ['ritmos-latinos', 'Ritmos latinos']],
    especialidades: [['actuacion-para-camara', 'Actuación para cámara'], ['expresion-corporal', 'Expresión corporal'], ['improvisacion', 'Improvisación'], ['maquillaje-escenico', 'Maquillaje escénico'], ['montajes-y-funciones', 'Montajes y funciones'], ['danza-para-ninos', 'Danza para niños']],
  },
  {
    id: 'guarderia', nombre: 'Guarderías y centros infantiles', descripcion: 'Cuidado y desarrollo de la primera infancia', familia: 'escuelas',
    subgiros: [['guarderia', 'Guardería'], ['estancia-infantil', 'Estancia infantil'], ['estimulacion-temprana', 'Estimulación temprana'], ['ludoteca', 'Ludoteca'], ['centro-de-desarrollo-infantil', 'Centro de desarrollo infantil'], ['club-de-tareas', 'Club de tareas']],
    especialidades: [['lactantes', 'Lactantes'], ['maternales', 'Maternales'], ['sala-de-lactancia', 'Sala de lactancia'], ['nutricion-infantil', 'Nutrición infantil'], ['psicomotricidad', 'Psicomotricidad'], ['actividades-para-la-familia', 'Actividades para la familia']],
  },
  {
    id: 'alternativa', nombre: 'Educación alternativa', descripcion: 'Montessori, Waldorf y otros modelos', familia: 'escuelas',
    subgiros: [['montessori', 'Montessori'], ['waldorf', 'Waldorf'], ['reggio-emilia', 'Reggio Emilia'], ['escuela-activa', 'Escuela activa'], ['educacion-en-casa', 'Educación en casa'], ['escuela-bosque', 'Escuela bosque'], ['comunidad-de-aprendizaje', 'Comunidad de aprendizaje']],
    especialidades: [['aprendizaje-por-proyectos', 'Aprendizaje por proyectos'], ['grupos-multiedad', 'Grupos multiedad'], ['huerto-escolar', 'Huerto escolar'], ['educacion-emocional', 'Educación emocional'], ['arte-y-movimiento', 'Arte y movimiento']],
  },
  {
    id: 'talleres', nombre: 'Talleres y manualidades', descripcion: 'Cocina, costura, carpintería y más', familia: 'deporte-arte',
    subgiros: [['taller', 'Taller'], ['cocina', 'Cocina'], ['costura-y-confeccion', 'Costura y confección'], ['carpinteria', 'Carpintería'], ['joyeria', 'Joyería'], ['tejido-y-bordado', 'Tejido y bordado'], ['manualidades', 'Manualidades'], ['jardineria', 'Jardinería']],
    especialidades: [['cocina-para-ninos', 'Cocina para niños'], ['pan-y-pasteles', 'Pan y pasteles'], ['encuadernacion', 'Encuadernación'], ['velas-y-jabones', 'Velas y jabones'], ['reciclaje-creativo', 'Reciclaje creativo'], ['decoracion', 'Decoración']],
  },
  {
    id: 'religiosa', nombre: 'Educación religiosa y formación en valores', descripcion: 'Catequesis, estudios y valores', familia: 'otros',
    subgiros: [['catequesis', 'Catequesis'], ['estudios-biblicos', 'Estudios bíblicos'], ['seminario', 'Seminario'], ['formacion-en-valores', 'Formación en valores'], ['escuela-dominical', 'Escuela dominical'], ['liderazgo-juvenil', 'Liderazgo juvenil']],
    especialidades: [['preparacion-para-sacramentos', 'Preparación para sacramentos'], ['retiros-y-convivencias', 'Retiros y convivencias'], ['coro-y-musica-liturgica', 'Coro y música litúrgica'], ['servicio-comunitario', 'Servicio comunitario'], ['formacion-para-familias', 'Formación para familias']],
  },
  {
    id: 'ambiental', nombre: 'Educación ambiental y científica', descripcion: 'Ciencia, naturaleza y sustentabilidad', familia: 'cursos',
    subgiros: [['educacion-ambiental', 'Educación ambiental'], ['club-de-ciencias', 'Club de ciencias'], ['astronomia', 'Astronomía'], ['biologia-y-naturaleza', 'Biología y naturaleza'], ['huertos-urbanos', 'Huertos urbanos'], ['museo-interactivo', 'Museo interactivo']],
    especialidades: [['laboratorio', 'Laboratorio'], ['campamentos', 'Campamentos'], ['observacion-del-cielo', 'Observación del cielo'], ['reciclaje', 'Reciclaje'], ['energias-renovables', 'Energías renovables'], ['ferias-de-ciencias', 'Ferias de ciencias']],
  },
  {
    id: 'enlinea', nombre: 'Educación en línea', descripcion: 'Cursos y programas a distancia', familia: 'cursos',
    subgiros: [['cursos-en-linea', 'Cursos en línea'], ['preparatoria-en-linea', 'Preparatoria en línea'], ['universidad-en-linea', 'Universidad en línea'], ['tutorias-en-linea', 'Tutorías en línea'], ['seminarios-web', 'Seminarios web'], ['programas-a-tu-ritmo', 'Programas a tu ritmo']],
    especialidades: [['clases-en-vivo', 'Clases en vivo'], ['clases-grabadas', 'Clases grabadas'], ['microcursos', 'Microcursos'], ['evaluacion-en-linea', 'Evaluación en línea'], ['comunidad-virtual', 'Comunidad virtual']],
  },
  {
    id: 'empresarial', nombre: 'Educación empresarial', descripcion: 'Capacitación para equipos de trabajo', familia: 'cursos',
    subgiros: [['capacitacion-corporativa', 'Capacitación corporativa'], ['universidad-corporativa', 'Universidad corporativa'], ['liderazgo', 'Liderazgo'], ['emprendimiento', 'Emprendimiento'], ['seguridad-e-higiene', 'Seguridad e higiene'], ['finanzas-y-negocios', 'Finanzas y negocios']],
    especialidades: [['induccion-de-personal', 'Inducción de personal'], ['habilidades-de-comunicacion', 'Habilidades de comunicación'], ['trabajo-en-equipo', 'Trabajo en equipo'], ['gestion-de-proyectos', 'Gestión de proyectos'], ['cumplimiento-normativo', 'Cumplimiento normativo'], ['mentoria', 'Mentoría']],
  },
  {
    id: 'otros', nombre: 'Otros centros de enseñanza', descripcion: 'Otro giro o uno con nombre propio', familia: 'otros',
    subgiros: [['personalizado', 'Otro giro'], ['escuela-de-manejo', 'Escuela de manejo'], ['aviacion', 'Aviación'], ['nautica', 'Náutica'], ['modelaje', 'Modelaje'], ['ajedrez', 'Ajedrez'], ['adiestramiento-canino', 'Adiestramiento canino']],
    especialidades: [['cursos-cortos', 'Cursos cortos'], ['certificacion-propia', 'Certificación propia'], ['practica-supervisada', 'Práctica supervisada'], ['eventos-y-demostraciones', 'Eventos y demostraciones']],
  },
]
export const categoria = (t: TipoGiro): Categoria => CATALOGO[GIROS.indexOf(t)]!

export const NOMBRE_MODALIDAD: Record<Modalidad, [nombre: string, descripcion: string]> = {
  presencial: ['Presencial', 'En el plantel'],
  'en-linea': ['En línea', 'Por internet'],
  hibrida: ['Híbrida', 'Una parte en el plantel y otra por internet'],
  'a-distancia': ['A distancia', 'Con materiales y asesoría, sin asistir'],
  flexible: ['Flexible', 'Cada quien elige horario o ritmo'],
}
export const NOMBRE_SERVICIO: Record<Servicio, string> = {
  transporte: 'Transporte', comedor: 'Comedor', extracurriculares: 'Extracurriculares', 'horario-extendido': 'Horario extendido', biblioteca: 'Biblioteca', enfermeria: 'Servicio médico',
  psicologia: 'Psicología', asesorias: 'Asesorías', becas: 'Becas', 'cursos-verano': 'Cursos de verano', tienda: 'Tienda y uniformes', certificaciones: 'Certificaciones',
}
export const NOMBRE_PALABRAS: Partial<Record<Palabras, string>> = {
  escolar: 'Escuela', actividades: 'Actividades', deporte: 'Deporte', idiomas: 'Idiomas', musica: 'Música', talleres: 'Talleres', capacitacion: 'Capacitación', guarderia: 'Guardería', universidad: 'Universidad',
}

const nombreEn = (pares: Categoria['subgiros'], id: string | undefined) => pares.find(([x]) => x === id)?.[1]
/** «deporte.futbol» → «Fútbol»; «deporte» → «Academias deportivas». */
export function nombreRef(ref: string): string {
  const p = partesDe(ref)
  if (!p) return ref
  const c = categoria(p[0])
  return nombreEn(c.subgiros, p[1]) ?? nombreEn(c.especialidades, p[1]) ?? c.nombre
}
/** Las partes del giro principal: «Academias deportivas» y «Natación». */
export const partesNombre = (g: Giro): string[] => [categoria(g.tipo).nombre, g.nombre ?? nombreEn(categoria(g.tipo).subgiros, g.subtipo)].filter((x): x is string => !!x)
/** «Academias deportivas · Natación». */
export const nombreGiro = (g: Giro) => partesNombre(g).join(' · ')

/** Lo que revisa el servidor: como leerGiro, y además todo lo elegido tiene que existir en el catálogo. */
export function validarGiro(x: unknown): Giro | null {
  const g = leerGiro(x)
  if (!g) return null
  const sub = (t: TipoGiro, s: string | undefined) => s === undefined || !!nombreEn(categoria(t).subgiros, s)
  if (!sub(g.tipo, g.subtipo)) return null
  if (g.subtipo === 'personalizado' && (g.nombre ?? '').length < 3) return null
  if (!(g.complementarios ?? []).every((c) => sub(...partesDe(c)!))) return null
  if (!(g.especialidades ?? []).every((e) => !!nombreEn(categoria(partesDe(e)![0]).especialidades, partesDe(e)![1]))) return null
  return g
}

/** Los giros elegidos (principal y complementarios) por categoría, sin repetir: de ahí salen las especialidades que se ofrecen. */
export const categoriasDe = (g: Giro): TipoGiro[] => [...new Set([g.tipo, ...(g.complementarios ?? []).map((c) => partesDe(c)![0])])]

/** Cada nivel con sus nombres, para el resumen y la bitácora. */
export function detalleGiro(g: Giro): { principal: string[]; complementarios: string[]; especialidades: string[]; servicios: string[]; modalidades: string[] } {
  return {
    principal: partesNombre(g),
    complementarios: (g.complementarios ?? []).map(nombreRef),
    especialidades: [...(g.especialidades ?? []).map(nombreRef), ...(g.propias ?? [])],
    servicios: SERVICIOS.filter((s) => g.servicios?.includes(s)).map((s) => NOMBRE_SERVICIO[s]),
    modalidades: MODALIDADES.filter((m) => g.modalidades?.includes(m)).map((m) => NOMBRE_MODALIDAD[m][0]),
  }
}

/** Renglón de bitácora: solo lo que cambió, con su antes y después. */
export function cambiosDeGiro(antes: Giro, despues: Giro): string {
  const [a, b] = [detalleGiro(antes), detalleGiro(despues)]
  const lista = (x: string[]) => x.join(', ') || 'ninguno'
  const r: string[] = []
  if (nombreGiro(antes) !== nombreGiro(despues)) r.push(`Principal: ${nombreGiro(antes)} → ${nombreGiro(despues)}`)
  for (const [k, n] of [['complementarios', 'Complementarios'], ['especialidades', 'Especialidades'], ['servicios', 'Servicios'], ['modalidades', 'Modalidades']] as const)
    if (lista(a[k]) !== lista(b[k])) r.push(`${n}: ${lista(a[k])} → ${lista(b[k])}`)
  if (!r.length && palabrasDelGiro(antes) !== palabrasDelGiro(despues)) r.push(`${nombreGiro(despues)}: palabras nuevas de la app`)
  return r.join('. ') || nombreGiro(despues)
}

const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export interface Hallazgo {
  tipo: TipoGiro
  /** El subgiro que coincide; al elegirlo queda puesto. */
  subtipo?: string
}
/** Busca en categorías, subgiros y especialidades, sin importar acentos. `otros`: cómo se ve cada texto (p. ej. en inglés). */
export function buscarGiro(texto: string, otros: (s: string) => string = (s) => s): Hallazgo[] {
  const q = llano(texto.trim())
  if (!q) return CATALOGO.map((c) => ({ tipo: c.id }))
  const va = (s: string) => llano(s).includes(q) || llano(otros(s)).includes(q)
  return CATALOGO.flatMap((c): Hallazgo[] => {
    const subs = c.subgiros.filter(([, n]) => va(n)).map(([id]) => ({ tipo: c.id, subtipo: id }))
    return subs.length && !va(c.nombre) ? subs : va(c.nombre) || va(c.descripcion) || c.especialidades.some(([, n]) => va(n)) ? [{ tipo: c.id }, ...subs] : []
  })
}
/** Todo lo que se lee del catálogo: son nombres de giros, no pasan por las palabras del giro que esté puesto. */
export const TEXTOS_CATALOGO: readonly string[] = [
  ...CATALOGO.flatMap((c) => [c.nombre, c.descripcion, ...c.subgiros.map(([, n]) => n), ...c.especialidades.map(([, n]) => n)]),
  ...Object.values(NOMBRE_MODALIDAD).flat(), ...Object.values(NOMBRE_SERVICIO), ...Object.values(NOMBRE_PALABRAS),
]

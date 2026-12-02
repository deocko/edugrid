import { useIdioma } from '../lib/idioma'
import { DocumentoLegal, type Seccion } from './legal/DocumentoLegal'

// BORRADOR pendiente de revisión legal (Mensaje 23). Al cambiar el texto, sube TERMINOS_VERSION
// en src/lib/legal.ts: así cada aceptación guardada apunta a la versión que la persona leyó.
const SECCIONES: Seccion[] = [
  {
    titulo: 'Quiénes somos y aceptación',
    cuerpo: (
      <>
        <p>EDUGRID es una plataforma en línea para la gestión escolar que ofrece [RAZÓN SOCIAL] («EDUGRID», «nosotros»), con domicilio en [DOMICILIO].</p>
        <p>Estos términos regulan el uso de la plataforma por parte de la escuela que la contrata («la Escuela») y de las personas a las que la Escuela da acceso: personal administrativo, docentes, madres, padres, tutores y alumnos («Usuarios»). Al crear una cuenta o aceptar una invitación, declaras que leíste y aceptas estos términos y el aviso de privacidad. Si no estás de acuerdo, no uses la plataforma.</p>
      </>
    ),
  },
  {
    titulo: 'El servicio',
    cuerpo: (
      <>
        <p>EDUGRID permite a la Escuela administrar alumnos, grupos, docentes y familias; registrar asistencia y calificaciones; publicar avisos; comunicarse con su comunidad; registrar entradas; y, cuando la Escuela lo configura, recibir pagos de colegiaturas por medio de proveedores de pago.</p>
        <p>Podemos mejorar, cambiar o retirar funciones. Si un cambio reduce de forma importante el servicio contratado, lo avisaremos con anticipación razonable.</p>
      </>
    ),
  },
  {
    titulo: 'Cuentas y acceso',
    cuerpo: (
      <ul>
        <li>La persona que registra a la Escuela declara que tiene facultades para obligarla y queda como administradora de su cuenta.</li>
        <li>La Escuela decide a quién invita y con qué perfil o rol, y es responsable de retirar el acceso a quien ya no deba tenerlo.</li>
        <li>Cada Usuario debe cuidar su contraseña, no compartirla y avisar a la Escuela si sospecha un uso indebido de su cuenta.</li>
        <li>Para proteger el registro usamos verificaciones automáticas contra abuso, como reCAPTCHA.</li>
      </ul>
    ),
  },
  {
    titulo: 'Prueba gratis, plan y pagos de la Escuela',
    cuerpo: (
      <>
        <p>Cada Escuela nueva tiene 30 días de prueba sin costo y sin tarjeta. Al terminar, para seguir usando la plataforma la Escuela debe contratar un plan. Los precios, la forma de pago y la facturación se acuerdan en la cotización o en el plan que la Escuela elija.</p>
        <p>Si la Escuela no contrata o deja de pagar, el acceso puede quedar limitado. Sus datos se conservan conforme a la sección «Terminación».</p>
      </>
    ),
  },
  {
    titulo: 'Datos de la comunidad escolar',
    cuerpo: (
      <>
        <p>La Escuela es la responsable de los datos personales de sus alumnos, familias y personal que captura o importa en EDUGRID, y debe contar con su propio aviso de privacidad y con el consentimiento de madres, padres o tutores cuando se trate de menores de edad.</p>
        <p>Respecto de esos datos, EDUGRID actúa como encargado: los trata solo para prestar el servicio y por instrucciones de la Escuela, los mantiene separados de los de otras escuelas, aplica medidas de seguridad y no los vende ni los usa para publicidad.</p>
      </>
    ),
  },
  {
    titulo: 'Uso aceptable',
    cuerpo: (
      <ul>
        <li>No uses la plataforma para fines ilícitos, para acosar o discriminar, ni para publicar contenido que dañe a menores de edad.</li>
        <li>No intentes entrar a cuentas, escuelas o datos que no te corresponden, ni alterar, saturar o analizar la plataforma para encontrar fallas sin autorización.</li>
        <li>No cargues información de terceros sin tener derecho a hacerlo.</li>
      </ul>
    ),
  },
  {
    titulo: 'Cobros a familias',
    cuerpo: (
      <p>Cuando la Escuela activa los cobros, los pagos de las familias se procesan por medio de proveedores de pago autorizados y se depositan a la cuenta de la Escuela. EDUGRID no es una institución financiera ni recibe esos fondos. Las aclaraciones sobre montos, becas o recargos corresponden a la Escuela.</p>
    ),
  },
  {
    titulo: 'Disponibilidad y respaldos',
    cuerpo: (
      <p>Procuramos que la plataforma esté disponible de forma continua, pero puede haber interrupciones por mantenimiento o causas fuera de nuestro control. Hacemos respaldos periódicos. La Escuela puede descargar o respaldar su información con las herramientas que la plataforma ofrece.</p>
    ),
  },
  {
    titulo: 'Propiedad intelectual',
    cuerpo: (
      <p>La plataforma, su código, diseño y marca son de EDUGRID o de sus licenciantes. La Escuela conserva la propiedad de su información, de su logotipo y de los contenidos que publica, y nos permite usarlos solo para prestar el servicio.</p>
    ),
  },
  {
    titulo: 'Responsabilidad',
    cuerpo: (
      <p>EDUGRID responde por prestar el servicio con diligencia. No responde por decisiones académicas o administrativas de la Escuela, por el contenido que publiquen los Usuarios, ni por daños indirectos o lucro cesante. En la medida que lo permita la ley, la responsabilidad total de EDUGRID se limita a lo que la Escuela haya pagado en los doce meses anteriores al hecho que la origine.</p>
    ),
  },
  {
    titulo: 'Terminación',
    cuerpo: (
      <p>La Escuela puede dejar de usar la plataforma en cualquier momento. Podemos suspender una cuenta que incumpla estos términos. Al terminar, la Escuela tendrá un plazo razonable para descargar su información; después se elimina de forma segura, salvo lo que la ley obligue a conservar.</p>
    ),
  },
  {
    titulo: 'Cambios a estos términos',
    cuerpo: (
      <p>Podemos actualizar estos términos. Cada versión tiene una fecha. Si el cambio es importante, lo avisaremos dentro de la plataforma o por correo y, cuando corresponda, pediremos una nueva aceptación.</p>
    ),
  },
  {
    titulo: 'Ley aplicable y contacto',
    cuerpo: (
      <>
        <p>Estos términos se rigen por las leyes federales de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes del domicilio de [RAZÓN SOCIAL], salvo lo que disponga la Ley Federal de Protección al Consumidor cuando sea aplicable.</p>
        <p>Dudas o aclaraciones: [CORREO DE CONTACTO] · [TELÉFONO] · [DOMICILIO].</p>
      </>
    ),
  },
]

/** /terminos: términos y condiciones de la plataforma (borrador). */
export function Terminos() {
  const { t } = useIdioma()
  return <DocumentoLegal id="terminos" titulo={t.legal.terminosTitulo} subtitulo={t.legal.terminosSub} secciones={SECCIONES} />
}

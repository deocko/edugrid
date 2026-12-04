// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
/**
 * Términos y condiciones de la plataforma EDUGRID. Mensaje 23 (texto original) + Mensaje 40 (planes y
 * precios, pago, vigencia, cancelación y reembolsos, suspensión, cambios, transparencia, ley aplicable
 * y soporte). Al cambiar CUALQUIER texto, sube VERSION_LEGAL en src/lib/legal.ts: cada aceptación
 * guardada apunta a la versión y a la huella (hash) del texto que la persona leyó.
 * Datos por completar: [RAZÓN SOCIAL], [DOMICILIO], [CORREO DE CONTACTO], [TELÉFONO].
 */
import { AVISO_BORRADOR, type DocumentoDatos } from './tipos.js'

export const TERMINOS: DocumentoDatos = {
  id: 'terminos',
  titulo: 'Términos y condiciones',
  borrador: AVISO_BORRADOR,
  secciones: [
    {
      titulo: 'Quiénes somos y aceptación',
      bloques: [
        'EDUGRID es una plataforma en línea para la gestión escolar que ofrece [RAZÓN SOCIAL] («EDUGRID», «nosotros»), con domicilio en [DOMICILIO].',
        'Estos términos regulan el uso de la plataforma por parte de la escuela que la contrata («la Escuela») y de las personas a las que la Escuela da acceso: personal administrativo, docentes, madres, padres, tutores y alumnos («Usuarios»). Al crear una cuenta o aceptar una invitación, declaras que leíste y aceptas estos términos y el aviso de privacidad. Si no estás de acuerdo, no uses la plataforma.',
      ],
    },
    {
      titulo: 'El servicio',
      bloques: [
        'EDUGRID permite a la Escuela administrar alumnos, grupos, docentes y familias; registrar asistencia y calificaciones; publicar avisos; comunicarse con su comunidad; registrar entradas; y, cuando la Escuela lo configura, recibir pagos de colegiaturas por medio de proveedores de pago.',
        'Podemos mejorar, cambiar o retirar funciones. Si un cambio reduce de forma importante el servicio contratado, lo avisaremos con anticipación razonable.',
      ],
    },
    {
      titulo: 'Cuentas y acceso',
      bloques: [
        {
          lista: [
            'La persona que registra a la Escuela declara que tiene facultades para obligarla y queda como administradora de su cuenta.',
            'La Escuela decide a quién invita y con qué perfil o rol, y es responsable de retirar el acceso a quien ya no deba tenerlo.',
            'Cada Usuario debe cuidar su contraseña, no compartirla y avisar a la Escuela si sospecha un uso indebido de su cuenta.',
            'Para proteger el registro usamos verificaciones automáticas contra abuso, como reCAPTCHA.',
          ],
        },
      ],
    },
    {
      titulo: 'Prueba gratis, plan y pagos de la Escuela',
      bloques: [
        'Cada Escuela nueva tiene 30 días de prueba sin costo y sin tarjeta. Al terminar, para seguir usando la plataforma la Escuela debe contratar un plan. Los precios, la forma de pago y la facturación se acuerdan en la cotización o en el plan que la Escuela elija.',
        'Si la Escuela no contrata o deja de pagar, el acceso puede quedar limitado. Sus datos se conservan conforme a la sección «Terminación».',
      ],
    },
    {
      titulo: 'Planes y precios',
      bloques: [
        'El precio depende del número de alumnos de la Escuela y siempre se cobra lo menor entre el precio por alumno y el del tramo que le corresponde. Precios mensuales en pesos mexicanos, más IVA:',
        {
          lista: [
            'Hasta 60 alumnos: $9 por alumno al mes.',
            'Esencial, hasta 150 alumnos: $990 al mes; cada alumno adicional, $7.',
            'Profesional, hasta 400 alumnos: $1,990 al mes; cada alumno adicional, $6.',
            'Institucional, hasta 900 alumnos: $3,990 al mes; cada alumno adicional, $5.',
            'Pago anual anticipado: 9 veces el precio mensual por 12 meses de servicio.',
          ],
        },
        'Antes de pagar, la pantalla de contratación muestra el precio, el IVA desglosado y el total. No hay cargos ocultos, de instalación ni por número de usuarios: docentes, familias y alumnos usan la plataforma sin costo adicional.',
        'Piloto Fundador: las primeras cinco escuelas que EDUGRID designe por escrito como fundadoras pagan el 50 % durante su primer año y conservan su precio por 24 meses.',
      ],
    },
    {
      titulo: 'Pago',
      bloques: [
        'El pago de la suscripción se hace con tarjeta de crédito o débito por medio de Conekta, procesador de pagos autorizado. EDUGRID no ve ni guarda el número completo de la tarjeta ni su código de seguridad. El pago por transferencia SPEI estará disponible próximamente.',
        'Al confirmarse el pago, EDUGRID emite la licencia de uso de la Escuela por el periodo pagado, con su folio, y la envía por correo a la persona que contrató junto con estos términos.',
      ],
    },
    {
      titulo: 'Vigencia y renovación',
      bloques: [
        'La suscripción dura el periodo pagado: un mes en el plan mensual o doce meses en el plan anual, contados desde la fecha del pago o desde el fin del periodo anterior si la Escuela renueva antes de que termine.',
        'La renovación no es automática: la Escuela renueva con un clic desde Configuración → Suscripción. EDUGRID avisa por correo 7 y 3 días antes del vencimiento y el día en que vence.',
      ],
    },
    {
      titulo: 'Cancelación y reembolsos',
      bloques: [
        'La Escuela puede cancelar cuando quiera desde Configuración → Suscripción. El servicio sigue hasta el fin del periodo ya pagado.',
        'No se devuelve el periodo ya corrido. En el plan anual se reembolsan los meses completos que no se hayan usado, al precio mensual efectivamente pagado, por el mismo medio de pago, dentro de los 30 días siguientes a la cancelación.',
      ],
    },
    {
      titulo: 'Suspensión por falta de pago',
      bloques: [
        'Si la suscripción vence y no se renueva, la Escuela tiene 5 días de gracia con el servicio completo. Al terminar la gracia, la cuenta queda suspendida.',
        'Durante la suspensión la Escuela sigue viendo, consultando y exportando toda su información: el acceso a los datos personales nunca se condiciona al pago. Lo que se detiene es registrar alumnos nuevos, recibir pagos de las familias por medio de la plataforma y generar cargos nuevos.',
        'La Escuela reactiva el servicio en un clic al pagar. Si no lo hace, EDUGRID conserva sus datos 90 días después de la suspensión, le avisa por correo 30 días antes de eliminarlos y después los elimina de forma segura conforme al aviso de privacidad.',
      ],
    },
    {
      titulo: 'Datos de la comunidad escolar',
      bloques: [
        'La Escuela es la responsable de los datos personales de sus alumnos, familias y personal que captura o importa en EDUGRID, y debe contar con su propio aviso de privacidad y con el consentimiento de madres, padres o tutores cuando se trate de menores de edad.',
        'Respecto de esos datos, EDUGRID actúa como encargado: los trata solo para prestar el servicio y por instrucciones de la Escuela, los mantiene separados de los de otras escuelas, aplica medidas de seguridad y no los vende ni los usa para publicidad. Las condiciones de ese tratamiento están en el Acuerdo de Tratamiento de Datos.',
      ],
    },
    {
      titulo: 'Uso aceptable',
      bloques: [
        {
          lista: [
            'No uses la plataforma para fines ilícitos, para acosar o discriminar, ni para publicar contenido que dañe a menores de edad.',
            'No intentes entrar a cuentas, escuelas o datos que no te corresponden, ni alterar, saturar o analizar la plataforma para encontrar fallas sin autorización.',
            'No cargues información de terceros sin tener derecho a hacerlo.',
          ],
        },
      ],
    },
    {
      titulo: 'Cobros a familias',
      bloques: [
        'Cuando la Escuela activa los cobros, los pagos de las familias se procesan por medio de proveedores de pago autorizados y se depositan a la cuenta de la Escuela. EDUGRID no es una institución financiera ni recibe esos fondos. Las aclaraciones sobre montos, becas o recargos corresponden a la Escuela.',
      ],
    },
    {
      titulo: 'Disponibilidad y respaldos',
      bloques: [
        'Procuramos que la plataforma esté disponible de forma continua, pero puede haber interrupciones por mantenimiento o causas fuera de nuestro control. Hacemos respaldos periódicos. La Escuela puede descargar o respaldar su información con las herramientas que la plataforma ofrece.',
      ],
    },
    {
      titulo: 'Propiedad intelectual',
      bloques: [
        'La plataforma, su código, diseño y marca son de EDUGRID o de sus licenciantes. La Escuela conserva la propiedad de su información, de su logotipo y de los contenidos que publica, y nos permite usarlos solo para prestar el servicio. El uso de la plataforma se rige además por la Licencia de Uso que se emite con cada pago.',
      ],
    },
    {
      titulo: 'Responsabilidad',
      bloques: [
        'EDUGRID responde por prestar el servicio con diligencia. No responde por decisiones académicas o administrativas de la Escuela, por el contenido que publiquen los Usuarios, ni por daños indirectos o lucro cesante. En la medida que lo permita la ley, la responsabilidad total de EDUGRID se limita a lo que la Escuela haya pagado en los doce meses anteriores al hecho que la origine.',
      ],
    },
    {
      titulo: 'Terminación',
      bloques: [
        'La Escuela puede dejar de usar la plataforma en cualquier momento. Podemos suspender una cuenta que incumpla estos términos. Al terminar, la Escuela tendrá un plazo razonable para descargar su información; después se elimina de forma segura, salvo lo que la ley obligue a conservar.',
        'Ese plazo es de 90 días contados desde la suspensión o el fin del periodo pagado, con aviso por correo 30 días antes de la eliminación.',
      ],
    },
    {
      titulo: 'Cambios a estos términos',
      bloques: [
        'Podemos actualizar estos términos. Cada versión tiene una fecha. Si el cambio es importante, lo avisaremos dentro de la plataforma o por correo y, cuando corresponda, pediremos una nueva aceptación.',
        'Avisaremos cualquier cambio con al menos 30 días de anticipación. Si el cambio es material (precio, alcance del servicio, tratamiento de datos o condiciones de cancelación), la Escuela deberá leer y aceptar la nueva versión antes de renovar; si no la acepta, puede cancelar sin penalización.',
      ],
    },
    {
      titulo: 'Transparencia',
      bloques: [
        'EDUGRID se compromete contractualmente con la Escuela a: precios claros y publicados, sin cargos ocultos; acceso en todo momento a la información de la propia Escuela y a su exportación completa; y aviso previo de cualquier cambio en precios, términos o tratamiento de datos.',
      ],
    },
    {
      titulo: 'Ley aplicable y jurisdicción',
      bloques: [
        'Estos términos se rigen por las leyes federales de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes de la ciudad de Querétaro, Querétaro, y renuncian a cualquier otro fuero que pudiera corresponderles, salvo lo que disponga la Ley Federal de Protección al Consumidor cuando sea aplicable.',
      ],
    },
    {
      titulo: 'Soporte y contacto',
      bloques: ['Dudas, aclaraciones o soporte: [CORREO DE CONTACTO] · [TELÉFONO] · [DOMICILIO].'],
    },
  ],
}

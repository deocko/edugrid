// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Términos y condiciones de la plataforma EDUGRID. Mensaje 23 (texto base) + Mensaje 40 (planes, pago,
// vigencia, cancelación, suspensión, transparencia, cambios, jurisdicción y soporte) + Mensaje 48 (campus virtual
// como producto opcional: qué incluye, precio, añadir o quitar).
// Al cambiar este texto, sube TERMINOS_VERSION en src/lib/legal.ts: cada aceptación guardada apunta a la
// versión (y al hash del texto) que la persona leyó. Los datos entre corchetes los completa EDUGRID.
import type { DocumentoLegalDatos } from './tipos.js'

export const TERMINOS: DocumentoLegalDatos = {
  id: 'terminos',
  titulo: 'Términos y condiciones',
  ruta: '/terminos',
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
        'La Escuela puede contratar la gestión escolar, el campus virtual o ambos (ver la sección «Campus virtual»). Lo que contrata decide qué funciones ve su comunidad y qué se cobra.',
        'Podemos mejorar, cambiar o retirar funciones. Si un cambio reduce de forma importante el servicio contratado, lo avisaremos con anticipación razonable.',
      ],
    },
    {
      titulo: 'Campus virtual',
      bloques: [
        'El campus virtual es un producto opcional de EDUGRID: un aula en línea donde la Escuela organiza cursos, comparte materiales y recibe y califica tareas, con acceso solo para las personas de la propia Escuela. Las familias lo consultan en modo de solo lectura.',
        'Cuesta $3.50 (tres pesos 50/100 M.N.) por alumno al mes, IVA incluido, y es el mismo precio si se contrata solo o junto con la gestión escolar. Se cobra con el mismo número de alumnos inscritos que la gestión escolar. En el plan anual se cobran 12 meses de campus: el descuento del plan anual y el del Programa Piloto Fundador aplican a la gestión escolar.',
        {
          lista: [
            'Gestión escolar + campus virtual: las calificaciones que se ponen en el campus pasan al control escolar de la Escuela.',
            'Solo campus virtual: la Escuela usa el mismo registro, los mismos perfiles y el mismo inicio de sesión, pero solo ve el campus, la administración de usuarios y roles, su perfil y sus notificaciones. Las calificaciones se quedan dentro del campus. Las funciones de gestión escolar (alumnado y control escolar, calificaciones oficiales, asistencia, pagos y facturación, inscripciones y reportes) no están incluidas.',
          ],
        },
        'Añadir el campus: una Escuela con gestión escolar puede añadirlo desde Configuración → Suscripción. Si tiene un periodo pagado vigente, paga solo la parte proporcional a los días que faltan de ese periodo y desde la renovación el campus se suma a su precio. En la prueba gratis se añade sin costo.',
        'Quitar el campus: la Escuela puede quitarlo desde Configuración → Suscripción. El campus sigue disponible hasta el fin del periodo pagado (no se corta a la mitad) y la renovación ya no lo cobra. No se devuelve la parte del periodo ya pagada del campus. Antes de quitarlo, la Escuela puede descargar lo que necesite.',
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
        'Cada Escuela nueva tiene 30 días de prueba sin costo y sin tarjeta. Al terminar, para seguir usando la plataforma la Escuela debe contratar un plan. Los precios, la forma de pago y la vigencia se describen en las secciones «Planes y precios», «Pago» y «Vigencia y renovación».',
        'Si la Escuela no contrata o deja de pagar, el acceso puede quedar limitado conforme a la sección «Suspensión por falta de pago». Sus datos se conservan conforme a esa sección y a la sección «Terminación».',
      ],
    },
    {
      titulo: 'Planes y precios',
      bloques: [
        'El precio mensual depende del número de alumnos inscritos de la Escuela y es escalonado: cada alumno paga la tarifa del tramo en el que queda, así que cada alumno nuevo cuesta menos y, mientras más alumnos tiene la Escuela, menos paga por alumno. Todos los precios están en pesos mexicanos y ya incluyen el IVA (16 %); antes de pagar se muestra el desglose (subtotal e IVA) sin sumar nada encima:',
        {
          lista: [
            'Alumnos 1 a 50: $19.90 al mes cada uno.',
            'Alumnos 51 a 150: $14.00 al mes cada uno.',
            'Alumnos 151 a 300: $10.00 al mes cada uno.',
            'Alumnos 301 a 500: $7.00 al mes cada uno.',
            'Alumnos 501 a 900: $5.00 al mes cada uno.',
            'Alumnos 901 en adelante: $3.50 al mes cada uno.',
          ],
        },
        'Por ejemplo, una Escuela con 100 alumnos paga 50 × $19.90 + 50 × $14.00 = $1,695.00 al mes (IVA incluido); si además contrata el campus virtual, suma 100 × $3.50 = $350.00 al mes (IVA incluido). Al crecer nunca hay saltos: un alumno más sube el total solo la tarifa de su tramo. El precio se recalcula con el número real de alumnos inscritos en cada pago.',
        'El plan anual se paga por adelantado y cuesta 10 mensualidades por 12 meses de servicio (2 meses de descuento).',
        'Programa Piloto Fundador: las primeras 5 escuelas que EDUGRID marque como fundadoras pagan 50 % menos durante su primer año (12 meses desde la activación), con el precio congelado durante 24 meses.',
        'No hay cargos ocultos, de alta ni de cancelación. El total que se muestra en la pantalla de contratación (precio con IVA incluido y su desglose) es lo único que se cobra por el periodo elegido.',
      ],
    },
    {
      titulo: 'Pago',
      bloques: [
        'El pago se hace con tarjeta de crédito o débito por medio de Conekta, procesador de pagos autorizado. EDUGRID no recibe ni guarda los datos completos de la tarjeta: se capturan en la página segura de Conekta. El pago por transferencia SPEI estará disponible próximamente.',
        'Al confirmarse el pago, EDUGRID emite a la Escuela una licencia de uso con folio por el periodo pagado y la envía por correo junto con estos términos. La factura (CFDI) del pago se solicita a [CORREO].',
      ],
    },
    {
      titulo: 'Vigencia y renovación',
      bloques: [
        'El plan mensual dura un mes calendario y el anual, doce meses, contados desde la fecha del pago o, si se renueva antes de vencer, desde el fin del periodo vigente, sin perder días pagados.',
        'Por ahora la renovación no es automática: la administradora la hace en un clic desde Configuración → Suscripción. Si los términos no cambiaron desde la última aceptación, no se piden de nuevo; si cambiaron, se deben leer y aceptar otra vez antes de pagar.',
      ],
    },
    {
      titulo: 'Cancelación y reembolsos',
      bloques: [
        'La Escuela puede cancelar cuando quiera desde Configuración → Suscripción. El servicio sigue completo hasta el fin del periodo pagado y después pasa a suspendido, con los datos disponibles conforme a la sección «Suspensión por falta de pago».',
        'No se devuelve el periodo ya corrido. En el plan anual, si la Escuela cancela, se reembolsan los meses completos que no se usaron, calculados con el precio mensual equivalente pagado. Los reembolsos se hacen al mismo medio de pago en un plazo de hasta 30 días naturales.',
      ],
    },
    {
      titulo: 'Suspensión por falta de pago',
      bloques: [
        'EDUGRID avisa por correo a la administradora 7 días y 3 días antes del vencimiento, el día del vencimiento y el día de la suspensión. Si el correo no llega, el aviso queda en el panel de la Escuela.',
        'Al vencer el periodo sin renovación hay 5 días de gracia con el servicio completo. Después, la suscripción queda suspendida:',
        {
          lista: [
            'Sigue funcionando: la Escuela y todos sus Usuarios pueden ver y exportar TODA su información. El acceso a los datos personales nunca se condiciona al pago.',
            'Se bloquea: registrar alumnos nuevos, recibir pagos de familias por la plataforma y generar cargos nuevos.',
          ],
        },
        'La Escuela reactiva el servicio en un clic al pagar el periodo. Los datos de una Escuela suspendida se conservan 90 días desde la suspensión; 30 días antes de eliminarlos se avisa por correo a la administradora. Después se eliminan de forma segura conforme al aviso de privacidad, salvo lo que la ley obligue a conservar.',
      ],
    },
    {
      titulo: 'Datos de la comunidad escolar',
      bloques: [
        'La Escuela es la responsable de los datos personales de sus alumnos, familias y personal que captura o importa en EDUGRID, y debe contar con su propio aviso de privacidad y con el consentimiento de madres, padres o tutores cuando se trate de menores de edad.',
        'Respecto de esos datos, EDUGRID actúa como encargado: los trata solo para prestar el servicio y por instrucciones de la Escuela, los mantiene separados de los de otras escuelas, aplica medidas de seguridad y no los vende ni los usa para publicidad. Las obligaciones de cada parte se detallan en el Acuerdo de Tratamiento de Datos.',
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
      titulo: 'Transparencia',
      bloques: [
        'EDUGRID se compromete contractualmente con la Escuela a: precios claros y publicados, sin cargos ocultos; acceso en todo momento a la información de la propia Escuela, incluida su exportación; mostrar antes de pagar el desglose de precio, IVA y total; y avisar con anticipación cualquier cambio a estos términos o a los precios.',
      ],
    },
    {
      titulo: 'Terminación',
      bloques: [
        'La Escuela puede dejar de usar la plataforma en cualquier momento. Podemos suspender una cuenta que incumpla estos términos. Al terminar, la Escuela tiene 90 días para descargar su información, como se describe en «Suspensión por falta de pago»; después se elimina de forma segura, salvo lo que la ley obligue a conservar.',
      ],
    },
    {
      titulo: 'Cambios a estos términos',
      bloques: [
        'Podemos actualizar estos términos. Cada versión tiene una fecha. Avisaremos cualquier cambio dentro de la plataforma y por correo con al menos 30 días de anticipación a que entre en vigor. Si el cambio es material (por ejemplo, en precios, en el tratamiento de datos o en las causas de suspensión), la Escuela deberá aceptarlo de nuevo, leyéndolo completo, antes de su siguiente pago; si no lo acepta, puede cancelar conforme a la sección «Cancelación y reembolsos».',
      ],
    },
    {
      titulo: 'Ley aplicable y jurisdicción',
      bloques: [
        'Estos términos se rigen por las leyes federales de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes de la ciudad de Querétaro, Querétaro, y renuncian a cualquier otro fuero que pudiera corresponderles, salvo lo que disponga la Ley Federal de Protección al Consumidor cuando sea aplicable.',
      ],
    },
    {
      titulo: 'Contacto y soporte',
      bloques: ['Dudas, aclaraciones, soporte y solicitudes de factura o reembolso: [CORREO] · [TELÉFONO] · [DOMICILIO].'],
    },
  ],
}

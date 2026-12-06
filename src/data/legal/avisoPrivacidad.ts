// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Aviso de privacidad de la PLATAFORMA (LFPDPPP), distinto del aviso de cada escuela (/privacidad).
// Mensaje 23 (texto base) + Mensaje 40 (finalidades primarias y secundarias por separado, transferencias
// internacionales y subencargados, revocación del consentimiento y datos de la contratación).
// Al cambiarlo, sube TERMINOS_VERSION en src/lib/legal.ts.
import type { DocumentoLegalDatos } from './tipos.js'

export const AVISO_PRIVACIDAD: DocumentoLegalDatos = {
  id: 'aviso-privacidad',
  titulo: 'Aviso de privacidad',
  ruta: '/aviso-privacidad',
  secciones: [
    {
      titulo: 'Responsable',
      bloques: [
        '[RAZÓN SOCIAL] («EDUGRID»), con domicilio en [DOMICILIO], es responsable del tratamiento de los datos personales que se describen en este aviso, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) y su normativa.',
      ],
    },
    {
      titulo: 'A quién aplica este aviso',
      bloques: [
        'Aplica a las personas que registran una escuela, a quienes la contratan, a quienes aceptan una invitación y crean su cuenta, y a quienes visitan las pantallas públicas de EDUGRID.',
        'Los datos de alumnos, familias y personal que cada escuela captura en la plataforma son responsabilidad de esa escuela, que debe dar a conocer su propio aviso de privacidad. Sobre esos datos EDUGRID actúa como encargado, por cuenta y según las instrucciones de la escuela, conforme al Acuerdo de Tratamiento de Datos.',
      ],
    },
    {
      titulo: 'Datos que recabamos',
      bloques: [
        {
          lista: [
            'Identificación y contacto: nombre, correo electrónico y, en su caso, teléfono y cargo de quien registra o contrata la escuela o acepta una invitación.',
            'Datos de la escuela: nombre, niveles que atiende, correo de contacto, dirección web elegida y número de alumnos.',
            'Datos de la cuenta: contraseña (guardada solo de forma cifrada e irreversible), perfiles, fecha de aceptación de los términos y su versión.',
            'Datos de la contratación: plan, periodo, montos, folio de la licencia, y la evidencia de aceptación de cada documento (versión, huella digital del texto, fecha y hora, confirmación de lectura completa y dirección IP).',
            'Datos de pago: los procesa Conekta. EDUGRID solo recibe el resultado del pago, la referencia de la orden y, en su caso, la marca y los últimos 4 dígitos de la tarjeta; nunca el número completo ni el código de seguridad.',
            'Datos técnicos y de uso: dirección IP, tipo de navegador y dispositivo, fecha y hora de acceso y registros de seguridad (bitácora).',
            'Verificación contra abuso: la información que la herramienta reCAPTCHA de Google recaba del navegador para distinguir personas de programas automáticos.',
          ],
        },
        'No recabamos datos personales sensibles de quien contrata. Los datos de menores de edad que la escuela captura los trata EDUGRID solo como encargado.',
      ],
    },
    {
      titulo: 'Para qué usamos tus datos: finalidades primarias (necesarias para el servicio)',
      bloques: [
        {
          lista: [
            'Crear y administrar la cuenta de la escuela y de cada persona, y permitir el inicio de sesión.',
            'Contratar, cobrar y renovar la suscripción; emitir la licencia de uso y guardar la evidencia de aceptación de los documentos.',
            'Enviar invitaciones, ligas para recuperar la contraseña, la licencia y los avisos sobre el servicio (vencimiento, suspensión y eliminación de datos).',
            'Proteger la plataforma: prevenir fraudes y accesos indebidos y llevar la bitácora de seguridad.',
            'Dar soporte, atender aclaraciones, facturar y cumplir obligaciones legales.',
          ],
        },
      ],
    },
    {
      titulo: 'Finalidades secundarias (puedes negarte)',
      bloques: [
        'Enviar novedades de la plataforma y encuestas de satisfacción. Negarte no afecta el servicio. Para negarte, escribe a [CORREO] en cualquier momento.',
      ],
    },
    {
      titulo: 'Transferencias internacionales y subencargados',
      bloques: [
        'No vendemos ni rentamos datos personales. Para operar la plataforma nos apoyamos en proveedores (subencargados) que solo pueden usar los datos para prestarnos su servicio:',
        {
          lista: [
            'Neon (base de datos Postgres) en Amazon Web Services, región US East 2 (Ohio, Estados Unidos): donde se guardan los datos.',
            'Vercel (alojamiento de la aplicación), en Estados Unidos.',
            'Conekta (procesamiento de pagos con tarjeta), en México.',
            'Resend (envío de correos), en Estados Unidos.',
            'Google reCAPTCHA (verificación contra abuso), en Estados Unidos.',
          ],
        },
        'Por eso los datos se alojan en Estados Unidos. Estas remisiones a encargados no requieren tu consentimiento conforme a la LFPDPPP; exigimos a cada proveedor medidas de seguridad y confidencialidad equivalentes a las de este aviso.',
        'Solo transferiremos datos a terceros sin tu consentimiento en los casos que permite la LFPDPPP, por ejemplo, cuando lo requiera una autoridad competente.',
      ],
    },
    {
      titulo: 'Derechos ARCO',
      bloques: [
        'Puedes pedir el Acceso a tus datos, su Rectificación si son inexactos, su Cancelación u Oponerte a su uso para ciertos fines (derechos ARCO).',
        'Envía tu solicitud a [CORREO] con tu nombre, un medio para responderte, el documento que acredite tu identidad (o la de tu representante) y la descripción clara de lo que pides. Te responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo dentro de los 15 días hábiles siguientes, como establece la LFPDPPP.',
        'Si tus datos los capturó una escuela (por ejemplo, como madre, padre, tutor o alumno), también puedes dirigir tu solicitud a esa escuela, que es la responsable de ellos.',
      ],
    },
    {
      titulo: 'Revocación del consentimiento y limitación del uso',
      bloques: [
        'Puedes revocar el consentimiento que nos diste o pedir que limitemos el uso o la divulgación de tus datos, con una solicitud a [CORREO] con los mismos requisitos que una solicitud ARCO. Si la revocación impide prestar el servicio (por ejemplo, si pides que eliminemos los datos de la cuenta de la administradora), te lo diremos antes de aplicarla. La evidencia de aceptación de los documentos se conserva mientras pueda requerirse para cumplir obligaciones legales o defender derechos.',
      ],
    },
    {
      titulo: 'Conservación y eliminación',
      bloques: [
        'Los datos se conservan mientras la escuela tenga su suscripción y, si se suspende o cancela, 90 días más para que pueda exportarlos; 30 días antes de eliminarlos avisamos por correo. Después se eliminan de forma segura, salvo lo que la ley obligue a conservar (por ejemplo, información fiscal de los pagos y la evidencia de aceptación).',
      ],
    },
    {
      titulo: 'Cookies y almacenamiento en el navegador',
      bloques: [
        'Guardamos en tu navegador lo indispensable para que la plataforma funcione: tu sesión, el tema claro u oscuro y el idioma de las pantallas de acceso. No usamos cookies de publicidad. En el registro y en las invitaciones, Google reCAPTCHA puede usar sus propias cookies conforme a su política de privacidad.',
      ],
    },
    {
      titulo: 'Seguridad',
      bloques: [
        'Aplicamos medidas administrativas, técnicas y físicas para proteger los datos: conexiones cifradas, contraseñas cifradas, separación de los datos de cada escuela (Row Level Security en la base de datos), control de acceso por perfil y bitácora de cambios.',
      ],
    },
    {
      titulo: 'Cambios a este aviso y contacto',
      bloques: [
        'Cualquier cambio a este aviso se publicará en esta misma página con su nueva versión y lo avisaremos dentro de la plataforma y por correo. Si el cambio es material, la escuela deberá aceptarlo de nuevo antes de su siguiente pago.',
        'Contacto de privacidad: [CORREO] · [TELÉFONO] · [DOMICILIO].',
      ],
    },
  ],
}

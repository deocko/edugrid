// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
/**
 * Aviso de privacidad de la PLATAFORMA (LFPDPPP), distinto del aviso de cada escuela (/privacidad).
 * Mensaje 23 (texto original) + Mensaje 40 (finalidades primarias y secundarias separadas, datos de la
 * contratación, transferencias internacionales y subencargados, revocación). Al cambiarlo, sube
 * VERSION_LEGAL en src/lib/legal.ts. Datos por completar: [RAZÓN SOCIAL], [DOMICILIO], [CORREO DE CONTACTO], [TELÉFONO].
 */
import { AVISO_BORRADOR, type DocumentoDatos } from './tipos.js'

export const AVISO_PRIVACIDAD: DocumentoDatos = {
  id: 'aviso-privacidad',
  titulo: 'Aviso de privacidad',
  borrador: AVISO_BORRADOR,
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
        'Aplica a las personas que registran una escuela, a quienes aceptan una invitación y crean su cuenta, y a quienes visitan las pantallas públicas de EDUGRID.',
        'Los datos de alumnos, familias y personal que cada escuela captura en la plataforma son responsabilidad de esa escuela, que debe dar a conocer su propio aviso de privacidad. Sobre esos datos EDUGRID actúa como encargado, por cuenta y según las instrucciones de la escuela.',
      ],
    },
    {
      titulo: 'Datos que recabamos',
      bloques: [
        {
          lista: [
            'Identificación y contacto: nombre, correo electrónico y, en su caso, teléfono y cargo de quien registra la escuela o acepta una invitación.',
            'Datos de la escuela: nombre, niveles que atiende, correo de contacto y dirección web elegida.',
            'Datos de la cuenta: contraseña (guardada solo de forma cifrada e irreversible), perfiles, fecha de aceptación de los términos y su versión.',
            'Datos técnicos y de uso: dirección IP, tipo de navegador y dispositivo, fecha y hora de acceso y registros de seguridad (bitácora).',
            'Verificación contra abuso: la información que la herramienta reCAPTCHA de Google recaba del navegador para distinguir personas de programas automáticos.',
            'Datos de la contratación: plan elegido, número de alumnos, montos pagados, folio de la licencia, marca y últimos cuatro dígitos de la tarjeta que informa el procesador de pagos, y la constancia de aceptación de cada documento (versión, huella del texto, fecha y hora, confirmación de lectura hasta el final y dirección IP).',
          ],
        },
        'No recabamos datos personales sensibles de quienes contratan. Los datos de la tarjeta los recibe directamente Conekta; EDUGRID nunca ve ni guarda el número completo ni el código de seguridad.',
      ],
    },
    {
      titulo: 'Finalidades primarias (necesarias para el servicio)',
      bloques: [
        {
          lista: [
            'Crear y administrar la cuenta de la escuela y de cada persona, y permitir el inicio de sesión.',
            'Enviar invitaciones, ligas para recuperar la contraseña y avisos sobre el servicio.',
            'Proteger la plataforma: prevenir fraudes y accesos indebidos y llevar la bitácora de seguridad.',
            'Dar soporte, atender aclaraciones, facturar y cumplir obligaciones legales.',
            'Cobrar la suscripción, emitir y enviar la licencia de uso, avisar vencimientos y conservar la evidencia de la aceptación de los documentos.',
          ],
        },
      ],
    },
    {
      titulo: 'Finalidades secundarias (puedes negarte)',
      bloques: [
        'Enviar novedades de la plataforma y encuestas de satisfacción. Puedes negarte en cualquier momento sin que afecte el servicio escribiendo a [CORREO DE CONTACTO].',
      ],
    },
    {
      titulo: 'Transferencias, subencargados y alojamiento en Estados Unidos',
      bloques: [
        'No vendemos ni rentamos datos personales. Para operar la plataforma compartimos datos con proveedores que nos prestan servicios (encargados), como alojamiento y base de datos en la nube, envío de correos, verificación reCAPTCHA y procesamiento de pagos. Ellos solo pueden usarlos para prestarnos ese servicio, y algunos pueden estar fuera de México.',
        'Hoy son: Neon (base de datos Postgres alojada en Amazon Web Services, región US East 2, Ohio, Estados Unidos), Vercel (alojamiento de la aplicación, Estados Unidos), Resend (envío de correos, Estados Unidos), Conekta (procesamiento de pagos, México) y Google (reCAPTCHA). Por eso los datos se alojan y se tratan en Estados Unidos, con medidas contractuales y técnicas equivalentes a las de este aviso.',
        'Solo transferiremos datos a terceros sin tu consentimiento en los casos que permite la LFPDPPP, por ejemplo, cuando lo requiera una autoridad competente.',
      ],
    },
    {
      titulo: 'Derechos ARCO y revocación del consentimiento',
      bloques: [
        'Puedes pedir el Acceso a tus datos, su Rectificación si son inexactos, su Cancelación u Oponerte a su uso para ciertos fines (derechos ARCO), así como revocar tu consentimiento o limitar el uso de tus datos.',
        'Envía tu solicitud a [CORREO DE CONTACTO] con tu nombre, un medio para responderte, el documento que acredite tu identidad (o la de tu representante) y la descripción clara de lo que pides. Te responderemos en los plazos que establece la LFPDPPP.',
        'Si tus datos los capturó una escuela (por ejemplo, como madre, padre, tutor o alumno), también puedes dirigir tu solicitud a esa escuela, que es la responsable de ellos.',
      ],
    },
    {
      titulo: 'Cómo revocar tu consentimiento',
      bloques: [
        'Para revocar el consentimiento que nos diste, escribe a [CORREO DE CONTACTO] con los mismos datos que una solicitud ARCO. Ten en cuenta que, si la revocación afecta una finalidad primaria, ya no podremos prestarte el servicio, y que algunos datos debemos conservarlos el tiempo que exija la ley (por ejemplo, los de facturación y la evidencia de la contratación).',
      ],
    },
    {
      titulo: 'Conservación y eliminación',
      bloques: [
        'Conservamos los datos mientras la cuenta esté activa. Si la suscripción de la escuela queda suspendida, sus datos se conservan 90 días y se avisa por correo 30 días antes de eliminarlos; después se eliminan de forma segura, salvo lo que la ley obligue a conservar.',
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
        'Aplicamos medidas administrativas, técnicas y físicas para proteger los datos: conexiones cifradas, contraseñas cifradas, separación de los datos de cada escuela, control de acceso por perfil y bitácora de cambios.',
      ],
    },
    {
      titulo: 'Cambios a este aviso y contacto',
      bloques: [
        'Cualquier cambio a este aviso se publicará en esta misma página con su nueva versión y, si es importante, lo avisaremos dentro de la plataforma o por correo.',
        'Contacto de privacidad: [CORREO DE CONTACTO] · [TELÉFONO] · [DOMICILIO].',
      ],
    },
  ],
}

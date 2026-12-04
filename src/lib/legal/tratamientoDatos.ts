// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
/**
 * Acuerdo de Tratamiento de Datos (EDUGRID como encargado), Mensaje 40. Se acepta por separado en
 * /contratar con su propia casilla. Al cambiarlo, sube VERSION_LEGAL en src/lib/legal.ts.
 * Datos por completar: [RAZÓN SOCIAL], [DOMICILIO], [CORREO DE CONTACTO], [TELÉFONO].
 */
import { AVISO_BORRADOR, type DocumentoDatos } from './tipos.js'

export const TRATAMIENTO_DATOS: DocumentoDatos = {
  id: 'tratamiento-datos',
  titulo: 'Acuerdo de Tratamiento de Datos',
  borrador: AVISO_BORRADOR,
  secciones: [
    {
      titulo: 'Partes y objeto',
      bloques: [
        'Este acuerdo lo celebran la escuela que contrata EDUGRID («la Escuela») y [RAZÓN SOCIAL] («EDUGRID»), con domicilio en [DOMICILIO]. Su objeto es fijar cómo trata EDUGRID los datos personales que la Escuela captura, importa o genera en la plataforma, y forma parte de los Términos y condiciones.',
      ],
    },
    {
      titulo: 'Quién es responsable y quién es encargado',
      bloques: [
        {
          lista: [
            'La Escuela es la responsable de los datos personales de sus alumnos, madres, padres, tutores, docentes y personal: decide qué datos captura, para qué y por cuánto tiempo, y debe contar con su propio aviso de privacidad y con los consentimientos necesarios, en especial los de menores de edad.',
            'EDUGRID es encargado de esos datos: los trata solo por cuenta de la Escuela y para prestarle el servicio.',
            'EDUGRID es responsable de los datos de la propia Escuela como cliente (nombre, contacto y datos de su administradora), conforme al aviso de privacidad de la plataforma.',
          ],
        },
      ],
    },
    {
      titulo: 'Instrucciones de la Escuela',
      bloques: [
        'EDUGRID trata los datos únicamente conforme a las instrucciones de la Escuela. La configuración que la Escuela hace en la plataforma y el uso que le da (dar de alta, invitar, publicar, cobrar, exportar o borrar) son sus instrucciones documentadas. Si una instrucción le parece contraria a la ley, EDUGRID lo avisará a la Escuela antes de cumplirla.',
        'EDUGRID no usa los datos para fines propios, no los vende, no los renta ni los usa para publicidad o para entrenar sistemas de terceros.',
      ],
    },
    {
      titulo: 'Fines del tratamiento',
      bloques: [
        {
          lista: [
            'Guardar y mostrar la información escolar: alumnos, grupos, docentes, familias, asistencia, calificaciones, tareas y avisos.',
            'Permitir el acceso de cada persona según el perfil y el rol que la Escuela le asigna.',
            'Enviar las invitaciones, avisos y notificaciones que la Escuela genera.',
            'Procesar los cobros a familias que la Escuela active, por medio de su propio proveedor de pagos.',
            'Hacer respaldos, dar soporte técnico y mantener la seguridad de la plataforma.',
          ],
        },
      ],
    },
    {
      titulo: 'Confidencialidad',
      bloques: [
        'Las personas de EDUGRID que pueden acceder a los datos están obligadas a guardar confidencialidad y solo acceden cuando hace falta para prestar el servicio o atender una solicitud de la Escuela.',
      ],
    },
    {
      titulo: 'Medidas de seguridad',
      bloques: [
        {
          lista: [
            'Cifrado: las conexiones viajan cifradas (HTTPS); las contraseñas se guardan con un algoritmo irreversible; las llaves de pago se guardan cifradas (AES-256-GCM); y el proveedor de base de datos cifra la información almacenada.',
            'Aislamiento por escuela: cada registro lleva el identificador de su escuela y la base de datos aplica seguridad a nivel de fila (RLS), de modo que una escuela no puede leer ni cambiar datos de otra.',
            'Control de accesos: cada persona entra con su propia cuenta y solo ve lo que su perfil y su rol permiten; los intentos de acceso no permitidos quedan en la bitácora.',
            'Respaldos diarios y copia de seguridad que la Escuela puede descargar.',
          ],
        },
      ],
    },
    {
      titulo: 'Subencargados y alojamiento en Estados Unidos',
      bloques: [
        'La Escuela autoriza a EDUGRID a apoyarse en estos subencargados, que tratan los datos solo para prestar el servicio:',
        {
          lista: [
            'Neon: base de datos Postgres alojada en Amazon Web Services, región US East 2 (Ohio, Estados Unidos).',
            'Vercel: alojamiento de la aplicación (Estados Unidos).',
            'Conekta: procesamiento de pagos con tarjeta (México).',
            'Resend: envío de correos electrónicos (Estados Unidos).',
          ],
        },
        'En consecuencia, los datos se alojan en Estados Unidos. EDUGRID exige a cada subencargado obligaciones de seguridad y confidencialidad equivalentes a las de este acuerdo y avisará a la Escuela con 30 días de anticipación antes de agregar o cambiar un subencargado; la Escuela podrá oponerse y, si no hay acuerdo, cancelar sin penalización.',
      ],
    },
    {
      titulo: 'Derechos de los titulares',
      bloques: [
        'Si un titular (por ejemplo, una madre o un alumno) pide a EDUGRID ejercer sus derechos ARCO sobre datos de la Escuela, EDUGRID lo canalizará a la Escuela sin demora y la apoyará con las herramientas de la plataforma para responder.',
      ],
    },
    {
      titulo: 'Incidentes de seguridad',
      bloques: [
        'Si EDUGRID detecta una vulneración de seguridad que afecte los datos de la Escuela, le avisará de inmediato y sin demora indebida, por correo a su administradora y dentro de la plataforma, con lo que se sepa en ese momento: qué ocurrió, qué datos pueden estar afectados, qué medidas se tomaron y qué recomienda hacer. EDUGRID ampliará la información conforme avance la investigación y apoyará a la Escuela para informar a los titulares cuando corresponda.',
      ],
    },
    {
      titulo: 'Derecho de la Escuela a auditar',
      bloques: [
        'La Escuela puede verificar que EDUGRID cumple este acuerdo. Para ello puede pedir por escrito, una vez al año o después de un incidente, la información y las evidencias de las medidas de seguridad o una revisión en una fecha acordada con 30 días de aviso, bajo confidencialidad y sin acceder a datos de otras escuelas.',
      ],
    },
    {
      titulo: 'Devolución y eliminación al terminar',
      bloques: [
        'La Escuela puede exportar toda su información en cualquier momento, también durante una suspensión. Al terminar la relación, EDUGRID conserva los datos 90 días para que la Escuela los descargue, le avisa por correo 30 días antes de eliminarlos y después los elimina de forma segura de la base de datos y, conforme a su ciclo de rotación, de los respaldos. A solicitud de la Escuela, EDUGRID entrega constancia de la eliminación.',
      ],
    },
    {
      titulo: 'Vigencia',
      bloques: [
        'Este acuerdo está vigente mientras EDUGRID trate datos de la Escuela, incluido el plazo de conservación posterior a la terminación. Dudas sobre este acuerdo: [CORREO DE CONTACTO] · [TELÉFONO].',
      ],
    },
  ],
}

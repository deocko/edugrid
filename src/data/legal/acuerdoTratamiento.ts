// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Acuerdo de Tratamiento de Datos entre la Escuela (responsable) y EDUGRID (encargado). Mensaje 40.
// Al cambiarlo, sube TERMINOS_VERSION en src/lib/legal.ts.
import type { DocumentoLegalDatos } from './tipos.js'

export const ACUERDO_TRATAMIENTO: DocumentoLegalDatos = {
  id: 'acuerdo-tratamiento',
  titulo: 'Acuerdo de Tratamiento de Datos',
  ruta: '/acuerdo-tratamiento-datos',
  secciones: [
    {
      titulo: 'Partes y papeles de cada una',
      bloques: [
        'Este acuerdo lo celebran la escuela que contrata EDUGRID («la Escuela») y [RAZÓN SOCIAL] («EDUGRID»), con domicilio en [DOMICILIO], y forma parte de los Términos y condiciones.',
        {
          lista: [
            'La Escuela es la RESPONSABLE de los datos personales de sus alumnos, madres, padres, tutores, docentes y personal que captura, importa o genera en la plataforma («Datos de la Escuela»). Ella decide para qué se usan, obtiene los consentimientos que correspondan (incluido el de madres, padres o tutores de menores de edad) y da a conocer su propio aviso de privacidad.',
            'EDUGRID es ENCARGADO de los Datos de la Escuela: los trata solo por cuenta de la Escuela y para prestarle el servicio.',
            'EDUGRID es RESPONSABLE de los datos de la propia Escuela como cliente (su nombre, su administradora y las personas que contratan), que trata conforme al Aviso de privacidad de la plataforma.',
          ],
        },
      ],
    },
    {
      titulo: 'Objeto e instrucciones',
      bloques: [
        'EDUGRID tratará los Datos de la Escuela únicamente conforme a las instrucciones documentadas de la Escuela. Son instrucciones de la Escuela: estos términos, la configuración que la Escuela hace en la plataforma (quién tiene acceso, qué módulos usa, a quién se envían avisos) y las solicitudes por escrito de su administradora.',
        'Si EDUGRID considera que una instrucción es contraria a la ley, lo avisará a la Escuela y podrá abstenerse de cumplirla hasta que se aclare.',
      ],
    },
    {
      titulo: 'Fines del tratamiento',
      bloques: [
        'EDUGRID trata los Datos de la Escuela solo para: prestar las funciones de la plataforma (alumnos, grupos, asistencia, calificaciones, avisos, mensajes, entradas, cobros y facturación); guardarlos, respaldarlos y restaurarlos; dar soporte cuando la Escuela lo pide; y cumplir obligaciones legales.',
        'EDUGRID no vende los Datos de la Escuela, no los usa para publicidad ni para perfilar a alumnos o familias, y no los combina con datos de otras escuelas.',
      ],
    },
    {
      titulo: 'Confidencialidad',
      bloques: [
        'Las personas de EDUGRID que pueden acceder a los Datos de la Escuela lo hacen solo cuando hace falta para prestar el servicio o dar soporte, y están obligadas a guardar confidencialidad aun después de terminar su relación con EDUGRID.',
      ],
    },
    {
      titulo: 'Medidas de seguridad',
      bloques: [
        {
          lista: [
            'Cifrado: las conexiones viajan cifradas (HTTPS/TLS); las contraseñas se guardan solo como huella cifrada e irreversible; las llaves de proveedores de pago se guardan cifradas.',
            'Separación por escuela: cada registro lleva el identificador de su escuela y la base de datos aplica Row Level Security, de modo que una escuela nunca puede leer ni cambiar datos de otra.',
            'Control de accesos: perfiles y roles por escuela (dirección, docentes, familias, alumnos y roles del personal); cada consulta y cada cambio se revisan en el servidor y los intentos indebidos quedan en la bitácora.',
            'Respaldos diarios y la posibilidad de que la Escuela exporte su información en cualquier momento.',
          ],
        },
      ],
    },
    {
      titulo: 'Subencargados y ubicación de los datos',
      bloques: [
        'La Escuela autoriza a EDUGRID a apoyarse en estos subencargados, a los que EDUGRID exige obligaciones de seguridad y confidencialidad equivalentes a este acuerdo:',
        {
          lista: [
            'Neon (base de datos Postgres) en Amazon Web Services, región US East 2 (Ohio, Estados Unidos).',
            'Conekta, para procesar los pagos con tarjeta.',
            'Resend, para enviar los correos de la plataforma.',
          ],
        },
        'Los Datos de la Escuela se alojan en Estados Unidos. EDUGRID avisará a la Escuela con 30 días de anticipación antes de agregar o cambiar un subencargado; si la Escuela se opone por una razón fundada, podrá cancelar conforme a los Términos.',
      ],
    },
    {
      titulo: 'Incidentes de seguridad',
      bloques: [
        'Si EDUGRID detecta una vulneración de seguridad que afecte los Datos de la Escuela, lo avisará a la administradora de la Escuela de inmediato y sin demora indebida, con lo que se sepa en ese momento: qué ocurrió, qué datos se vieron afectados, qué medidas se tomaron y qué recomienda hacer. Después irá completando la información y apoyará a la Escuela para que, como responsable, informe a las personas afectadas cuando corresponda.',
      ],
    },
    {
      titulo: 'Derechos de los titulares',
      bloques: [
        'Si un alumno, una familia o una persona del personal pide a EDUGRID ejercer sus derechos ARCO sobre los Datos de la Escuela, EDUGRID lo turnará a la Escuela y la ayudará a responder con las herramientas de la plataforma (consultar, corregir, exportar o eliminar registros).',
      ],
    },
    {
      titulo: 'Devolución o eliminación al terminar',
      bloques: [
        'Durante la relación y hasta 90 días después de la suspensión o cancelación, la Escuela puede exportar todos sus datos. Al terminar ese plazo, y después de avisar por correo con 30 días de anticipación, EDUGRID elimina de forma segura los Datos de la Escuela, incluidos los respaldos en un plazo razonable de rotación, salvo lo que la ley obligue a conservar. Si la Escuela lo pide por escrito antes, EDUGRID le entrega una exportación completa o elimina los datos en ese momento.',
      ],
    },
    {
      titulo: 'Derecho de la Escuela a auditar',
      bloques: [
        'La Escuela puede pedir, una vez al año o después de un incidente, la información necesaria para comprobar que EDUGRID cumple este acuerdo (descripción de medidas de seguridad, lista de subencargados, registros de acceso a sus datos) y, con aviso de 30 días, realizar una revisión por sí o por un tercero obligado a confidencialidad, sin afectar la seguridad de otras escuelas. Cada parte cubre sus propios costos.',
      ],
    },
    {
      titulo: 'Vigencia',
      bloques: [
        'Este acuerdo está vigente mientras EDUGRID trate Datos de la Escuela, incluido el plazo de conservación posterior a la terminación.',
      ],
    },
  ],
}

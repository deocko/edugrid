// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
/**
 * Licencia de Uso de EDUGRID (Mensaje 40). NO se acepta con casilla: se emite tras cada pago, con su
 * folio EDU-AAAA-NNNN, y se envía por correo. Las marcas {escuela}, {folio}, {plan}, {alumnos},
 * {inicio} y {fin} las llena el servidor al emitirla. Al cambiar el texto, sube VERSION_LEGAL.
 * Datos por completar: [RAZÓN SOCIAL], [DOMICILIO].
 */
import { AVISO_BORRADOR, type DocumentoDatos } from './tipos.js'

export const LICENCIA: DocumentoDatos = {
  id: 'licencia',
  titulo: 'Licencia de Uso',
  borrador: AVISO_BORRADOR,
  secciones: [
    {
      titulo: 'Otorgamiento',
      bloques: [
        '[RAZÓN SOCIAL] («EDUGRID»), con domicilio en [DOMICILIO], otorga a {escuela} («la Escuela») una licencia de uso de la plataforma EDUGRID no exclusiva, intransferible y sin derecho a sublicenciar, con el folio {folio}.',
      ],
    },
    {
      titulo: 'Vigencia',
      bloques: ['La licencia ampara el periodo comprado: del {inicio} al {fin}. Al renovar se emite una licencia nueva con su propio folio.'],
    },
    {
      titulo: 'Alcance',
      bloques: [
        'Plan contratado: {plan}. La licencia cubre hasta {alumnos} alumnos activos. Si la Escuela registra más alumnos, el ajuste de precio se aplica en la siguiente renovación, conforme a los Términos y condiciones.',
        'La licencia es solo para la Escuela identificada en este documento, para su propia gestión escolar.',
      ],
    },
    {
      titulo: 'Qué incluye',
      bloques: [
        {
          lista: [
            'Uso de todos los módulos de la plataforma disponibles en el plan, para el personal, los docentes, las familias y los alumnos de la Escuela, sin costo por usuario.',
            'Alojamiento, respaldos diarios, actualizaciones y mejoras durante la vigencia.',
            'Soporte por correo electrónico.',
            'Exportación de la información de la Escuela en cualquier momento.',
          ],
        },
      ],
    },
    {
      titulo: 'Prohibiciones',
      bloques: [
        {
          lista: [
            'Revender, rentar, sublicenciar, ceder o transferir la licencia o el acceso a la plataforma a otra persona o escuela.',
            'Copiar, modificar, descompilar o hacer ingeniería inversa del código o del diseño de la plataforma.',
            'Usar la plataforma para dar servicio a terceros o para construir un producto que compita con EDUGRID.',
          ],
        },
      ],
    },
    {
      titulo: 'Propiedad',
      bloques: [
        'La plataforma, su código, diseño y marca son de EDUGRID. La información de la Escuela es de la Escuela: esta licencia no le da a EDUGRID ningún derecho sobre ella más allá de lo necesario para prestar el servicio.',
      ],
    },
    {
      titulo: 'Al vencer o cancelarse',
      bloques: [
        'Si la licencia vence y no se renueva, la Escuela tiene 5 días de gracia con el servicio completo. Después, la cuenta queda suspendida: la Escuela sigue viendo y exportando toda su información, pero no puede registrar alumnos nuevos, recibir pagos de familias por la plataforma ni generar cargos nuevos. Si la Escuela cancela, el servicio sigue hasta el {fin} y luego queda suspendida. Los datos se conservan 90 días tras la suspensión, con aviso 30 días antes de eliminarlos.',
      ],
    },
    {
      titulo: 'Relación con otros documentos',
      bloques: ['Esta licencia se rige por los Términos y condiciones, el Aviso de privacidad y el Acuerdo de Tratamiento de Datos en la versión aceptada por la Escuela.'],
    },
  ],
}

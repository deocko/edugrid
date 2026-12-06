// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Licencia de Uso de EDUGRID (Mensaje 40). NO se acepta con casilla: se emite tras el pago, con folio,
// y se envía por correo. Los datos de cada licencia (escuela, folio, periodo, alumnos) se imprimen en el
// PDF junto a este texto. Al cambiarlo, sube TERMINOS_VERSION en src/lib/legal.ts.
import type { DocumentoLegalDatos } from './tipos.js'

export const LICENCIA_USO: DocumentoLegalDatos = {
  id: 'licencia-uso',
  titulo: 'Licencia de Uso',
  ruta: '/licencia-uso',
  secciones: [
    {
      titulo: 'Otorgamiento',
      bloques: [
        '[RAZÓN SOCIAL] («EDUGRID») otorga a la escuela identificada en esta licencia («la Escuela») una licencia de uso de la plataforma EDUGRID no exclusiva, intransferible y revocable solo en los casos previstos en los Términos y condiciones, para la Escuela identificada y por el periodo pagado que indica el folio.',
      ],
    },
    {
      titulo: 'Alcance',
      bloques: [
        'La licencia cubre el número de alumnos del plan contratado. Si la Escuela crece, el siguiente pago se calcula con su nuevo número de alumnos conforme a los precios publicados. La pueden usar las personas a las que la Escuela dé acceso (personal, docentes, familias y alumnos), sin límite de cuentas.',
      ],
    },
    {
      titulo: 'Qué incluye',
      bloques: [
        {
          lista: [
            'Todos los módulos de la plataforma: Admin, Academy, Family, Student, Connect, Pay y CFDI, y sus actualizaciones durante el periodo.',
            'Alojamiento, respaldos diarios y separación de datos por escuela.',
            'Exportación de la información de la Escuela en cualquier momento.',
            'Soporte por correo en [CORREO].',
          ],
        },
      ],
    },
    {
      titulo: 'Prohibiciones',
      bloques: [
        'La Escuela no puede: revender la plataforma o el acceso a ella; sublicenciarla; cederla o transferirla a otra escuela o persona; ni copiarla, descompilarla o aplicarle ingeniería inversa, salvo lo que la ley permita expresamente.',
      ],
    },
    {
      titulo: 'Al vencer o cancelarse',
      bloques: [
        'Si el periodo vence sin renovación, hay 5 días de gracia con el servicio completo. Después la licencia queda suspendida: la Escuela conserva el acceso para ver y exportar toda su información, pero no puede registrar alumnos nuevos, recibir pagos de familias por la plataforma ni generar cargos nuevos. Si la Escuela cancela, el servicio sigue hasta el fin del periodo pagado y luego pasa a suspendido. Los datos se conservan 90 días desde la suspensión, con aviso por correo 30 días antes de eliminarlos. La Escuela reactiva la licencia en un clic al pagar.',
      ],
    },
    {
      titulo: 'Relación con los demás documentos',
      bloques: [
        'Esta licencia se rige por los Términos y condiciones, el Aviso de privacidad y el Acuerdo de Tratamiento de Datos en la versión aceptada por la Escuela, que se adjuntan al correo de la licencia.',
      ],
    },
  ],
}

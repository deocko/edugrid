/**
 * Mensaje 49: cada error del servidor trae un folio (E-AAMMDD-XXXXXX) con el que soporte lo encuentra en el
 * panel de la plataforma. En los errores de la plataforma (5xx) la app lo agrega al mensaje para que la
 * escuela lo pueda dictar. Los de datos o permisos (4xx) ya se explican solos; su folio viaja igual en la
 * respuesta (cuerpo y encabezado «x-edugrid-folio»).
 */
export function conFolio(mensaje: string, estado: number, folio: unknown): string {
  if (estado < 500 || typeof folio !== 'string' || !folio) return mensaje
  return `${mensaje.replace(/\s+$/, '')} Si reportas este error, di el folio ${folio}.`
}

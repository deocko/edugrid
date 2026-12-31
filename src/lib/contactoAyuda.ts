// Mensaje 113 — datos que una persona deja en el chat de ayuda para que EDUGRID la contacte. La misma revisión corre en
// el navegador (para avisar antes de enviar) y en el servidor (api/_lib/contactos.ts), que es el que decide.

export interface DatosContacto {
  nombre: string
  escuela: string
  /** Al menos uno de los dos: correo o teléfono. */
  correo: string
  telefono: string
  /** Qué necesita (opcional). Se le pide no escribir datos de alumnas ni alumnos. */
  mensaje: string
}

/** Contacto como lo ve la administración de la plataforma. */
export interface ContactoAyuda extends DatosContacto {
  id: string
  creado: string
  atendido: string | null
}

export type CampoContacto = 'nombre' | 'escuela' | 'medio' | 'correo' | 'telefono' | 'mensaje'
export const LARGO = { nombre: 80, escuela: 120, correo: 254, telefono: 20, mensaje: 500 } as const

const CORREO = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/
// eslint-disable-next-line no-control-regex -- justo eso se quita
const limpio = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/ {2,}/g, ' ').trim() : '')

/** Deja los datos limpios y dice el primer campo que no se puede guardar, o null. */
export function revisarContacto(c: Partial<Record<keyof DatosContacto, unknown>>): { datos: DatosContacto; falta: CampoContacto | null } {
  const datos: DatosContacto = { nombre: limpio(c.nombre), escuela: limpio(c.escuela), correo: limpio(c.correo).toLowerCase(), telefono: limpio(c.telefono), mensaje: limpio(c.mensaje) }
  const digitos = datos.telefono.replace(/\D/g, '').length
  const falta: CampoContacto | null =
    datos.nombre.length < 2 || datos.nombre.length > LARGO.nombre
      ? 'nombre'
      : datos.escuela.length < 2 || datos.escuela.length > LARGO.escuela
        ? 'escuela'
        : !datos.correo && !datos.telefono
          ? 'medio'
          : datos.correo && (datos.correo.length > LARGO.correo || !CORREO.test(datos.correo))
            ? 'correo'
            : datos.telefono && (!/^[+\d][\d\s().-]*$/.test(datos.telefono) || digitos < 10 || digitos > 15 || datos.telefono.length > LARGO.telefono)
              ? 'telefono'
              : datos.mensaje.length > LARGO.mensaje
                ? 'mensaje'
                : null
  return { datos, falta }
}

/** Lo que responde el servidor si algo no se puede guardar. */
export const ERROR_CONTACTO: Record<CampoContacto, string> = {
  nombre: 'Escribe tu nombre.',
  escuela: 'Escribe el nombre de tu escuela.',
  medio: 'Escribe tu correo o tu teléfono, para poder contactarte.',
  correo: 'Revisa tu correo: no tiene un formato válido.',
  telefono: 'Revisa tu teléfono: son 10 dígitos.',
  mensaje: 'El mensaje es muy largo (máximo 500 caracteres).',
}

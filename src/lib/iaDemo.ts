// Mensaje 99 — interruptor «IA del campus» de la demo pública: vive solo en este navegador, apagado por omisión. La demo
// responde con un ejemplo fijo (EJEMPLO_IA) y nunca llama al proveedor. Solo se ofrece si el servidor tiene la función.
export const CLAVE_IA_DEMO = 'edugrid.demo.ia'
let valor: boolean | null = null
const oyentes = new Set<() => void>()

export const leerIADemo = (): boolean => {
  if (valor === null)
    try {
      valor = localStorage.getItem(CLAVE_IA_DEMO) === 'si'
    } catch {
      valor = false
    }
  return valor
}
export const guardarIADemo = (activa: boolean) => {
  valor = activa
  try {
    if (activa) localStorage.setItem(CLAVE_IA_DEMO, 'si')
    else localStorage.removeItem(CLAVE_IA_DEMO)
  } catch {
    /* sin almacenamiento: dura lo que dure la pestaña */
  }
  oyentes.forEach((f) => f())
}
export const suscribirIADemo = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

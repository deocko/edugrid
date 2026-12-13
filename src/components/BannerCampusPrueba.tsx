import { Button, LinkButton } from './ui'
import { cuentaApi } from '../data/cuenta'
import { formatDate } from '../lib/format'
import { campusSoloLectura, DIAS_PRUEBA_CAMPUS, type CampusSesion } from '../lib/campusPrueba'
import { useStore } from '../state/context'

const diasTexto = (n: number) => (n === 1 ? 'te queda 1 día' : `te quedan ${n} días`)

/** Textos de los avisos a la dirección (faltando 7 días, el último día y al vencer). */
function textos(c: CampusSesion) {
  const fin = formatDate(c.pruebaFinAt)
  if (c.estado === 'vencida')
    return {
      titulo: 'La prueba del campus virtual terminó: el campus está en solo lectura',
      detalle: `Venció el ${fin}. Todo lo creado sigue visible para docentes, alumnado y familias, pero no se puede registrar, modificar ni borrar nada hasta contratarlo. Al confirmarse el pago se reactiva al instante, con todo intacto.`,
    }
  return {
    titulo: c.aviso === '1d' ? 'Último día de prueba del campus virtual' : `Prueba gratis del campus virtual: ${diasTexto(c.diasRestantes ?? 0)}`,
    detalle: `Termina el ${fin}. Después el campus queda en solo lectura (se consulta todo, pero no se cambia nada) hasta que lo contrates: $3.50 por alumno al mes, IVA incluido.`,
  }
}

/**
 * Aviso de la prueba del campus para la dirección (perfil administrador sin rol limitado).
 *   - sin `siempre` (encabezado de todas las pantallas): los avisos de 7 días, 1 día y vencida.
 *   - `siempre` (pestaña Campus): los días que faltan el resto de la prueba, así la dirección los ve siempre ahí.
 */
export function BannerCampusPrueba({ siempre = false }: { siempre?: boolean }) {
  const { cuenta, actualizarCuenta } = useStore()
  const c = cuenta?.escuela.campus
  if (!cuenta || !c || c.estado === 'contratado' || cuenta.perfil?.tipo !== 'administrador' || cuenta.rol) return null
  // El encabezado de cada pantalla ya muestra los avisos (7 días, 1 día y vencida): la pestaña Campus muestra el resto de la prueba.
  if (siempre ? !!c.aviso : !c.aviso) return null
  const { titulo, detalle } = textos(c)
  const vencida = c.estado === 'vencida'
  const tono = vencida ? 'border-danger/40 bg-danger-bg' : c.aviso ? 'border-warning/50 bg-warning-bg' : 'border-info/40 bg-info-bg'
  const progreso = vencida ? 1 : Math.min(1, Math.max(0, (DIAS_PRUEBA_CAMPUS - (c.diasRestantes ?? 0)) / DIAS_PRUEBA_CAMPUS))
  return (
    <div className={`mb-4 rounded-2xl border p-4 text-ink ${tono}`} role={vencida ? 'alert' : 'status'} data-banner-campus-prueba={c.estado} data-aviso-campus={c.aviso ?? ''} data-dias-campus={c.diasRestantes ?? ''}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 font-semibold text-heading">
          {titulo}
          <span className="block text-sm font-normal text-muted">{detalle}</span>
        </p>
        <LinkButton to="/admin/suscripcion" variant={vencida ? 'primario' : 'secundario'} icon="tarjeta">
          {vencida ? 'Contratar y reactivar' : 'Contratar el campus'}
        </LinkButton>
        {cuenta.puedeSimularPrueba && !vencida && (
          <Button variant="fantasma" onClick={() => void cuentaApi.prueba(cuenta.token, 'vencer-campus').then(actualizarCuenta)} data-simular-vencer-campus>
            Solo pruebas: terminar la prueba del campus
          </Button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        <div className={`h-full rounded-full ${vencida ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${progreso * 100}%` }} />
      </div>
    </div>
  )
}

/** Aviso de solo lectura para todos los perfiles dentro del campus (la dirección ya ve el suyo, más completo). */
export function AvisoCampusSoloLectura() {
  const { cuenta } = useStore()
  if (!campusSoloLectura(cuenta)) return null
  if (cuenta?.perfil?.tipo === 'administrador' && !cuenta.rol) return null
  return (
    <div className="mb-4 rounded-2xl border border-warning/50 bg-warning-bg p-4 text-sm text-ink" role="status" data-aviso-campus-solo-lectura>
      <p className="font-semibold text-heading">El campus virtual está en modo de consulta</p>
      <p>Puedes ver tus cursos, materiales, tareas y calificaciones, pero por ahora no se pueden entregar tareas ni hacer cambios. La dirección de tu escuela puede reactivarlo.</p>
    </div>
  )
}

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { cuentaApi, hayServidor } from '../data/cuenta'
import { IA_NO_DISPONIBLE, type BorradorIA, type EstadoIA } from '../lib/ia'
import { guardarIADemo, leerIADemo, suscribirIADemo } from '../lib/iaDemo'
import { incluyeCampus } from '../lib/productos'
import { useStore } from './context'

// Lo último que dijo el servidor, por cuenta y perfil: al volver a una pantalla no parpadea mientras se vuelve a preguntar.
const sabido = new Map<string, EstadoIA>()

/**
 * Mensaje 99: ¿hay IA del campus para esta sesión? Mientras no se sabe, si no hay servidor o si la consulta falla, la
 * respuesta es «no disponible»: la función no se muestra y nadie ve un error.
 */
export function useIA(): { estado: EstadoIA; cambiar: (c: { activa?: boolean; tope?: number }) => Promise<void> } {
  const { cuenta, esDemo, session, campusDemo } = useStore()
  const activaDemo = useSyncExternalStore(suscribirIADemo, leerIADemo)
  const token = cuenta?.token
  const tipo = cuenta?.perfil?.tipo
  // Solo pregunta quien puede tenerla: docentes y administración de una escuela con campus, o la demo con el campus activado.
  const pregunta = hayServidor() && (cuenta ? incluyeCampus(cuenta.escuela.producto) && (tipo === 'docente' || (tipo === 'administrador' && !cuenta.rol)) : esDemo && campusDemo)
  const clave = !pregunta ? '' : cuenta ? `${cuenta.escuela.id}:${cuenta.usuario.id}:${cuenta.perfil?.id ?? ''}` : 'demo'
  const [, redibujar] = useState(0)
  useEffect(() => {
    if (!clave) return
    let vigente = true
    cuentaApi.iaEstado(token).then(
      (e) => {
        sabido.set(clave, e)
        if (vigente) redibujar((n) => n + 1)
      },
      () => undefined,
    )
    return () => {
      vigente = false
    }
  }, [clave, token])
  const servidor = (clave && sabido.get(clave)) || IA_NO_DISPONIBLE
  const cambiar = useCallback(
    async (c: { activa?: boolean; tope?: number }) => {
      if (!token) return guardarIADemo(c.activa === true)
      sabido.set(clave, await cuentaApi.iaConfig(token, c))
      redibujar((n) => n + 1)
    },
    [token, clave],
  )
  if (cuenta) return { estado: servidor, cambiar }
  const rol = session?.role
  return { estado: servidor.disponible && (rol === 'admin' || rol === 'docente') ? { disponible: true, activa: activaDemo } : IA_NO_DISPONIBLE, cambiar }
}

/** La retroalimentación que la persona docente ya aprobó en un curso, para usarla al revisar entregas. */
export function useRetroalimentacionIA(cursoId: string | undefined): BorradorIA[] {
  const { cuenta } = useStore()
  const { estado } = useIA()
  const [frases, setFrases] = useState<BorradorIA[]>([])
  const token = cuenta?.perfil?.tipo === 'docente' && estado.activa ? cuenta.token : ''
  useEffect(() => {
    if (!token || !cursoId) return
    let vigente = true
    cuentaApi.iaBorradores(token, cursoId).then((r) => vigente && setFrases(r.borradores.filter((b) => b.estado === 'aprobada')), () => undefined)
    return () => {
      vigente = false
    }
  }, [token, cursoId])
  return token ? frases : []
}

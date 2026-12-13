import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ConektaLlaves } from '../components/ConektaLlaves'
import { LoadingState, Notice } from '../components/ui'
import { cuentaApi, hayServidor } from '../data/cuenta'
import type { ConektaPlataforma } from '../lib/conekta'
import { useStore } from '../state/context'
import { AuthLayout } from './cuenta/AuthLayout'
import { SolicitudesPrueba } from './plataforma/SolicitudesPrueba'

const FUENTE: Record<ConektaPlataforma['fuente'], string> = {
  app: 'Usando llaves guardadas en la app',
  entorno: 'Usando variables de entorno',
  ninguna: 'Sin llaves: ni guardadas en la app ni en las variables de entorno',
}

/**
 * /plataforma (Mensaje 29): administración de la plataforma, fuera de cualquier escuela. Solo para las
 * cuentas de EDUGRID_ADMINS_PLATAFORMA. Llaves de la cuenta Conekta de EDUGRID, la que cobra la suscripción
 * a las escuelas (nunca las colegiaturas). Si hay llaves guardadas aquí, mandan; si no, las variables de entorno.
 */
export function PlataformaPage() {
  const { cuenta } = useStore()
  const token = cuenta?.token ?? ''
  const [estado, setEstado] = useState<ConektaPlataforma | null>(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    try {
      setEstado(await cuentaApi.plataformaConekta(token))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.')
    }
  }, [token])
  useEffect(() => {
    if (hayServidor() && token) void cargar()
  }, [cargar, token])

  const tras = (p: Promise<ConektaPlataforma>) => p.then((e) => (setEstado(e), e))
  let cuerpo
  if (!hayServidor() || !token) cuerpo = <Notice tone="info" icon="candado">Inicia sesión con una cuenta de administración de EDUGRID para ver esta sección.</Notice>
  else if (!estado) cuerpo = error ? <div role="alert"><Notice tone="peligro">{error}</Notice></div> : <LoadingState label="Cargando…" />
  else
    cuerpo = (
      <div className="space-y-4" data-plataforma>
        <section>
          <h2 className="text-lg font-bold text-heading">Cuenta Conekta de EDUGRID</h2>
          <p className="mt-1 text-sm text-muted">Cobra la suscripción a las escuelas. Las colegiaturas nunca pasan por aquí: cada escuela cobra con su propia cuenta.</p>
        </section>
        <div data-fuente={estado.fuente}>
          <Notice tone={estado.fuente === 'ninguna' ? 'aviso' : 'info'} icon="escudo">
            <strong>{FUENTE[estado.fuente]}.</strong>{' '}
            {estado.fuente === 'app'
              ? estado.hayEntorno
                ? 'Mandan sobre CONEKTA_PRIVATE_KEY y VITE_CONEKTA_PUBLIC_KEY. Si las borras, vuelven a mandar las variables de entorno.'
                : 'No hay variables de entorno de respaldo.'
              : estado.fuente === 'entorno'
                ? 'CONEKTA_PRIVATE_KEY y VITE_CONEKTA_PUBLIC_KEY del servidor. Si guardas llaves aquí, mandan sobre ellas.'
                : 'Guarda las llaves aquí o configúralas en las variables del servidor.'}
          </Notice>
        </div>
        <ConektaLlaves
          estado={estado}
          guardada={estado.fuente !== 'ninguna'}
          onGuardar={(pu, pr) => tras(cuentaApi.plataformaGuardar(token, pu, pr))}
          onProbar={() => tras(cuentaApi.plataformaProbar(token))}
          onBorrar={() => tras(cuentaApi.plataformaBorrar(token))}
          textoBorrar={estado.fuente === 'app' ? 'Borrar llaves guardadas' : 'Borrar'}
          avisoBorrar={estado.hayEntorno ? 'Llaves de la app borradas. Ahora mandan las variables de entorno.' : 'Llaves borradas.'}
        />
        <p className="text-xs text-muted">Aquí solo se configuran las llaves. El cobro de la suscripción es otro paso.</p>
        {/* Mensaje 61: solicitudes de prueba del cotizador público. */}
        <SolicitudesPrueba token={token} />
      </div>
    )
  return (
    <AuthLayout title="Administración de EDUGRID" subtitle="Configuración de la plataforma (no es de ninguna escuela)." wide>
      {cuerpo}
      <p className="mt-6 text-center text-sm">
        <Link to="/" className="font-semibold text-link">Volver a la app</Link>
      </p>
    </AuthLayout>
  )
}

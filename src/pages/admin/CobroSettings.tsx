import { useCallback, useEffect, useState } from 'react'
import { ConektaLlaves } from '../../components/ConektaLlaves'
import { cuentaApi, hayServidor } from '../../data/cuenta'
import { conektaConectada } from '../../lib/cobro'
import { SIN_CONFIGURAR, type ConektaEstado } from '../../lib/conekta'
import { Card, LinkButton, LoadingState, Notice, PageHeader, Switch } from '../../components/ui'
import type { CobroConfig, MetodoCobro } from '../../data/types'
import { bankOf } from '../../lib/banco'
import { cobroDe, METODO_COBRO_LABEL, METODOS_COBRO, requiereBanco, requiereConekta } from '../../lib/cobro'
import { schoolLevels } from '../../lib/scope'
import { useApp } from '../../state/context'

const DESCRIPCION: Record<MetodoCobro, string> = {
  tarjeta: 'Tarjeta en línea (Conekta) o en terminal física en ventanilla. En la app, la familia paga con Conekta; en la escuela, Caja registra el cobro de la terminal (Clip, Mercado Pago Point u otra) con el folio del voucher.',
  spei: 'La app muestra la CLABE de la escuela, una referencia única y el monto exacto para transferir.',
  oxxo: 'La app genera una referencia para pagar en efectivo en cualquier OXXO.',
  efectivo: 'La familia paga en la caja de la escuela; la escuela lo registra en Pagos y sale el recibo.',
  deposito: 'La familia sube la foto o PDF de su comprobante y la escuela lo valida en «Por validar».',
}

/**
 * Configuración → Cobro: qué formas de pago ve la familia y si los alumnos de secundaria,
 * preparatoria y universidad pueden pagar sus propios cargos. El dinero siempre va a la cuenta de la escuela.
 */
export function CobroSettings() {
  const { db, act, esDemo } = useApp()
  const cfg = cobroDe(db.meta)
  const banco = !!bankOf(db.meta)
  const [ok, setOk] = useState('')
  // Universidad solo se nombra en las escuelas que la atienden; las demás ven el mismo texto de siempre.
  const quienes = schoolLevels(db).includes('universidad') ? 'secundaria, preparatoria y universidad' : 'secundaria y preparatoria'

  const guardar = async (cobro: CobroConfig, detalle: string) => {
    setOk('')
    await act((repo) => repo.updateMeta({ cobro }), { action: 'Cambió las formas de cobro', detail: detalle })
    setOk('Guardado. Las familias ya ven el cambio al pagar.')
  }
  const cambiar = (m: MetodoCobro, v: boolean) => void guardar({ ...cfg, metodos: { ...cfg.metodos, [m]: v } }, `${METODO_COBRO_LABEL[m]}: ${v ? 'activado' : 'desactivado'}`)

  return (
    <>
      <PageHeader title="Cobro" subtitle="El dinero llega a la cuenta de la escuela, nunca a EDUGRID." />
      {ok && <div className="mb-4" role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
      <div className="grid gap-4 medio:grid-cols-5">
        <Card title="Formas de pago" className="h-fit medio:col-span-3">
          <ul className="divide-y divide-line" data-metodos-cobro>
            {METODOS_COBRO.map((m) => {
              const faltaConekta = !esDemo && requiereConekta(m) && !conektaConectada(db.meta)
              const faltaBanco = !faltaConekta && requiereBanco(m) && !banco
              return (
                <li key={m} className="py-2">
                  <Switch
                    checked={cfg.metodos[m]}
                    onChange={(v) => cambiar(m, v)}
                    label={METODO_COBRO_LABEL[m]}
                    description={
                      <>
                        {DESCRIPCION[m]}
                        {faltaBanco && cfg.metodos[m] && <span className="mt-1 block font-semibold text-warning" data-falta-banco={m}>No se ofrece todavía: faltan los datos bancarios de la escuela.</span>}
                        {faltaConekta && cfg.metodos[m] && <span className="mt-1 block font-semibold text-warning" data-falta-conekta={m}>No se ofrece todavía: falta conectar la cuenta de Conekta de la escuela.</span>}
                      </>
                    }
                  />
                </li>
              )
            })}
          </ul>
          {!banco && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">SPEI y depósito con comprobante necesitan la CLABE de la escuela.</p>
              <LinkButton to="/admin/datos-bancarios" variant="secundario" icon="banco">Capturar datos bancarios</LinkButton>
            </div>
          )}
        </Card>
        <div className="space-y-4 medio:col-span-2">
          <Card title={`Alumnado de ${quienes}`}>
            <Switch
              checked={cfg.alumnosPagan}
              onChange={(v) => void guardar({ ...cfg, alumnosPagan: v }, `Alumnado de ${quienes} paga sus cargos: ${v ? 'sí' : 'no'}`)}
              label={`El alumnado de ${quienes} puede pagar sus cargos`}
              description="Cada estudiante ve solo sus propios cargos. El recibo sale a nombre de su familia, que siempre lo ve. Apagado, el alumnado solo consulta su estado de cuenta."
            />
          </Card>
          <CobroEnLinea />
        </div>
      </div>
    </>
  )
}

/**
 * Cobro en línea (Mensaje 29): la escuela conecta SU cuenta Conekta pegando sus dos llaves. El servidor
 * cifra la privada, prueba la conexión y, si conecta, las familias ya ven tarjeta, SPEI y OXXO.
 * Solo el Administrador de la escuela ve y cambia las llaves.
 */
function CobroEnLinea() {
  const { db, cuenta, session, repo, esDemo } = useApp()
  const conectada = conektaConectada(db.meta)
  const esAdministrador = session.role === 'admin' && !cuenta?.rol
  const intro = (
    <p className="text-sm">
      Tarjeta, SPEI y OXXO se cobran con <strong>Conekta</strong>, con la cuenta de la escuela: el dinero llega directo a ella.{' '}
      {conectada ? (
        <>La cuenta de la escuela está <strong>conectada</strong>.{db.meta.conekta?.modo === 'pruebas' && ' Con llaves de prueba, las familias no ven el pago en línea en edugrid.mx: guarda las llaves reales para cobrar.'}</>
      ) : !esDemo ? (
        <span data-sin-conekta>Mientras no esté conectada, las familias pagan con depósito o en la escuela, y tú registras el pago.</span>
      ) : (
        <>Por ahora están en <strong data-modo-demo>modo demo</strong>: no se hace ningún cargo real y el pago se confirma con un botón de simulación.</>
      )}
    </p>
  )
  if (!esAdministrador)
    return (
      <Card title="Cobro en línea">
        {intro}
        <p className="mt-2 text-xs text-muted">Las llaves de Conekta solo las ve y cambia la administración de la escuela.</p>
      </Card>
    )
  return (
    <Card title="Cobro en línea">
      {intro}
      <div className="mt-3">
        {!hayServidor() || !cuenta ? (
          <Notice tone="info" icon="candado">Para cobrar de verdad, la escuela conecta su propia cuenta de Conekta desde aquí, con la cuenta de la escuela (las llaves se guardan cifradas en el servidor, nunca en el navegador). En el Colegio Demo no se guardan llaves.</Notice>
        ) : (
          <LlavesEscuela onCambio={() => void repo.actualizar?.().catch(() => undefined)} />
        )}
      </div>
    </Card>
  )
}

function LlavesEscuela({ onCambio }: { onCambio: () => void }) {
  const { cuenta } = useApp()
  const token = cuenta?.token
  const [estado, setEstado] = useState<ConektaEstado | null>(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    try {
      setEstado(await cuentaApi.conekta(token))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.')
    }
  }, [token])
  useEffect(() => void cargar(), [cargar])
  if (!estado) return error ? <Notice tone="peligro">{error}</Notice> : <LoadingState label="Cargando la cuenta de Conekta…" />
  const tras = (p: Promise<ConektaEstado>) =>
    p.then((e) => {
      setEstado(e)
      onCambio()
      return e
    })
  return (
    <ConektaLlaves
      estado={estado ?? SIN_CONFIGURAR}
      guardada={estado.estado !== 'sin-configurar'}
      onGuardar={(pu, pr) => tras(cuentaApi.conektaGuardar(token, pu, pr))}
      onProbar={() => tras(cuentaApi.conektaProbar(token))}
      onBorrar={() => tras(cuentaApi.conektaBorrar(token))}
      textoBorrar="Borrar llaves"
      avisoBorrar="Llaves borradas. Las familias ya no ven el pago en línea; pueden pagar con depósito o en la escuela."
    />
  )
}

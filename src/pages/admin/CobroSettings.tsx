import { useState } from 'react'
import { Card, LinkButton, Notice, PageHeader, Switch } from '../../components/ui'
import type { CobroConfig, MetodoCobro } from '../../data/types'
import { bankOf } from '../../lib/banco'
import { cobroDe, METODO_COBRO_LABEL, METODOS_COBRO, requiereBanco } from '../../lib/cobro'
import { schoolLevels } from '../../lib/scope'
import { useApp } from '../../state/context'

const DESCRIPCION: Record<MetodoCobro, string> = {
  tarjeta: 'La familia paga en la app con su tarjeta guardada. Cobro en línea con Conekta (hoy en modo demo).',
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
  const { db, act } = useApp()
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
      <PageHeader title="Cobro" subtitle="Cómo pueden pagar las familias. El dinero llega a la cuenta de la escuela, nunca a EDUGRID." />
      {ok && <div className="mb-4" role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Formas de pago" className="h-fit lg:col-span-3">
          <ul className="divide-y divide-line" data-metodos-cobro>
            {METODOS_COBRO.map((m) => {
              const faltaBanco = requiereBanco(m) && !banco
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
        <div className="space-y-4 lg:col-span-2">
          <Card title={`Alumnos de ${quienes}`}>
            <Switch
              checked={cfg.alumnosPagan}
              onChange={(v) => void guardar({ ...cfg, alumnosPagan: v }, `Alumnos de ${quienes} pagan sus cargos: ${v ? 'sí' : 'no'}`)}
              label={`Los alumnos de ${quienes} pueden pagar sus cargos`}
              description="Cada alumno ve solo sus propios cargos. El recibo sale a nombre de su responsable y la familia siempre lo ve. Apagado, el alumno solo consulta su estado de cuenta."
            />
          </Card>
          <Card title="Cobro en línea">
            <p className="text-sm">
              Tarjeta, SPEI y OXXO se cobran con <strong>Conekta</strong>, con la cuenta de la escuela. Por ahora están en <strong>modo demo</strong>: no se hace ningún cargo real y el pago se confirma con un botón de simulación.
            </p>
            <p className="mt-2 text-xs text-muted">Para cobrar de verdad, la escuela conecta su propia cuenta de Conekta (sus llaves se guardan en el servidor, nunca en el navegador).</p>
          </Card>
        </div>
      </div>
    </>
  )
}

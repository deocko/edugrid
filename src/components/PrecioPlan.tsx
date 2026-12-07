import { formatMoney } from '../lib/format'
import { useIdioma } from '../lib/idioma'
import { BANDAS, calcularPrecio, cotizar, TARIFAS_VIGENTES, type PlanPago, type TablaTarifas } from '../lib/planes'

/**
 * Precio escalonado de EDUGRID para N alumnos (Mensaje 43): precio mensual, anual (10 × mensual),
 * costo promedio por alumno (siempre visible) y cuánto cuesta el siguiente alumno. Todo con IVA
 * incluido. Lo usan el registro, /contratar y Configuración → Suscripción. `tarifas` es la tabla con que se
 * cotiza a la escuela (la congelada de una Fundadora dentro de sus 24 meses; si no, la vigente).
 */
export function PrecioPlan({ alumnos, plan, fundadora = false, conEscala = false, tarifas = TARIFAS_VIGENTES }: { alumnos: number; plan?: PlanPago | null; fundadora?: boolean; conEscala?: boolean; tarifas?: TablaTarifas }) {
  const { t } = useIdioma()
  const C = t.contratacion
  const p = calcularPrecio(alumnos, tarifas)
  // Guarda explícita (Mensaje 45): bandaDe siempre da una banda de BANDAS, pero si algún día no la hubiera,
  // solo se omite la línea de referencia; el precio no depende de la banda.
  const banda = BANDAS.find((b) => b.id === p.banda)
  const fund = fundadora ? { mensual: cotizar(p.alumnos, 'mensual', true, tarifas).total, anual: cotizar(p.alumnos, 'anual', true, tarifas).total } : null
  const tarjeta = (activa: boolean) => `grid content-start gap-0.5 rounded-xl border p-3 ${activa ? 'border-primary bg-info-bg' : 'border-line'}`
  return (
    <div className="grid gap-2" data-precio-plan data-version-tarifas={tarifas.version} data-alumnos={p.alumnos} data-mensual={p.precioMensual} data-anual={p.precioAnual} data-por-alumno={p.porAlumno}>
      <p className="font-semibold text-heading">{C.lema}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className={tarjeta(plan === 'mensual')}>
          <span className="text-xs text-muted">{C.precioMensual}</span>
          <span className="text-lg font-bold whitespace-nowrap text-heading" data-precio-mensual>{formatMoney(p.precioMensual)}</span>
          <span className="text-xs text-muted">{C.ivaIncluido}</span>
          {fund && <span className="text-xs font-semibold text-success" data-fundador-mensual={fund.mensual}>{C.descuento}: {formatMoney(fund.mensual)}</span>}
        </div>
        <div className={tarjeta(plan === 'anual')}>
          <span className="text-xs text-muted">{C.precioAnual}</span>
          <span className="text-lg font-bold whitespace-nowrap text-heading" data-precio-anual>{formatMoney(p.precioAnual)}</span>
          <span className="text-xs text-muted">{C.anualExplica} · {C.ivaIncluido}</span>
          {fund && <span className="text-xs font-semibold text-success" data-fundador-anual={fund.anual}>{C.descuento}: {formatMoney(fund.anual)}</span>}
        </div>
        <div className={tarjeta(false)}>
          <span className="text-xs text-muted">{C.porAlumno}</span>
          <span className="text-lg font-bold whitespace-nowrap text-heading" data-costo-por-alumno>{formatMoney(p.porAlumno)}</span>
          <span className="text-xs text-muted">{C.alMes} · {C.ivaIncluido}</span>
        </div>
      </div>
      <p className="text-sm" data-siguiente-alumno={p.siguienteAlumno}>{C.siguienteAlumno(p.siguienteAlumno)}</p>
      {banda && <p className="text-sm text-muted" data-banda={banda.id}>{C.tramo(banda.nombre, !!banda.recomendada)}</p>}
      {conEscala && <p className="text-xs text-muted" data-escalonado>{C.escalonado}</p>}
    </div>
  )
}

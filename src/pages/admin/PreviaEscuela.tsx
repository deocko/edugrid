import type { CSSProperties, ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import type { Appearance, Branding } from '../../data/types'
import { brandTokens, rubrosDeMarca } from '../../lib/branding'
import { superficiesDe, tonosBarra, tonosMenu, varsBarra, type TemaMenu } from '../../lib/menuColor'
import { paletaDe, tonosPaleta } from '../../lib/paletas'
import type { Rubro } from '../../lib/rubros'
import { tonosDeGrupo } from '../../lib/coloresGrupo'
import { tonoDeTarjetas } from '../../lib/tarjetas'

/**
 * Mensaje 112: vista previa viva de Marca. La app en pequeño, en claro y oscuro, con los colores en uso o con los de la
 * familia que se está viendo. En el celular se queda arriba mientras se recorren las familias, para ver el cambio al tocar.
 */
export function PreviaEscuela({ marca, look, muestras, estado, children }: { marca: Branding; look: Appearance; muestras: string[]; estado: 'uso' | 'prueba'; children: ReactNode }) {
  return (
    <figure
      className="sticky top-15 z-10 -mx-1 mb-4 self-start bg-[var(--s-card,var(--c-surface))] px-1 pt-2 pb-3 medio:top-20 medio:order-last medio:mb-0 [@media(max-height:35rem)]:static"
      data-previa-color={muestras.join(' ')}
      data-previa-estado={estado}
    >
      <figcaption className="mb-2 flex min-h-6 items-center gap-2 text-sm text-ink">
        <span className="flex shrink-0 gap-1" aria-hidden="true">
          {muestras.map((hex) => <span key={hex} className="size-5 rounded-full border border-[var(--c-control)]" style={{ background: hex }} />)}
        </span>
        <span className="min-w-0">{children}</span>
      </figcaption>
      <div className="grid grid-cols-2 gap-2" role="img" aria-label="Vista previa de la app en modo claro y en modo oscuro">
        <Miniatura marca={marca} look={look} tema="claro" />
        <Miniatura marca={marca} look={look} tema="oscuro" />
      </div>
    </figure>
  )
}

/** Menú, encabezado, accesos, una tarjeta con su botón y el menú de abajo, con sus tonos de verdad. */
function Miniatura({ marca, look, tema }: { marca: Branding; look: Appearance; tema: TemaMenu }) {
  const s = superficiesDe(marca, tema)
  const menu = tonosMenu(look, tema, marca)
  const p = paletaDe(marca)
  const rubros = rubrosDeMarca(marca)
  const claros = brandTokens(marca)
  const boton = p ? tonosPaleta(p, tema) : { boton: claros.primary, sobreBoton: claros.onPrimary }
  const fijo = tonoDeTarjetas(look, marca)
  const solida = (r: Rubro): CSSProperties => {
    const t = fijo ?? rubros[r]
    return { background: tema === 'claro' ? t.solido : t.oscuro, color: t.texto, boxShadow: `inset 0 0 0 1px ${t.borde ?? 'transparent'}` }
  }
  // «Sin color»: blancas, salvo el encabezado de la pantalla.
  const pieza = (r: Rubro): CSSProperties =>
    look.cards === 'blanco' ? { background: tema === 'claro' ? '#ffffff' : s.superficie, color: s.titulo, boxShadow: `inset 0 0 0 1px ${s.linea}` } : solida(r)
  // Mensaje 121: con un solo color, los accesos del grupo van en los tonos que los separan.
  const tonos = tonosDeGrupo(look, marca)
  const acceso = (r: Rubro, i: number): CSSProperties => {
    const t = tonos?.[i]
    return t ? { background: tema === 'claro' ? t.solido : t.oscuro, color: tema === 'claro' ? t.texto : t.textoOscuro, boxShadow: `inset 0 0 0 1px ${look.cards === 'blanco' ? s.linea : (t.borde ?? 'transparent')}` } : solida(r)
  }
  return (
    <div className="flex min-w-0 overflow-hidden rounded-xl border border-line text-[0.6875rem] leading-tight font-bold" style={{ background: s.fondo }} data-previa-paleta={tema}>
      <span className="flex w-6 shrink-0 flex-col items-center gap-2 py-2" style={{ background: menu.fondo, color: menu.tinta }} data-pieza="menu">
        <span className="flex size-4.5 items-center justify-center rounded" style={{ background: boton.boton, color: boton.sobreBoton, boxShadow: `inset 0 0 0 1px ${menu.contorno}` }}><Icon name="inicio" size={12} /></span>
        <Icon name="avisos" size={12} />
        <Icon name="chat" size={12} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 p-1.5">
        <span className="truncate rounded-md px-1.5 py-1.5" style={solida('inicio')} data-pieza="encabezado">Inicio</span>
        <span className="grid grid-cols-4 gap-1">
          {([['personas', 'alumnos'], ['academico', 'libro'], ['agenda', 'calendario'], ['pagos', 'pagos']] as const).map(([r, icono], i) => (
            <span key={r} className="flex h-5 min-w-0 items-center justify-center rounded" style={acceso(r, i)}><Icon name={icono} size={12} /></span>
          ))}
        </span>
        <span className="flex flex-col rounded-md p-0.5" style={pieza('comunicacion')} data-pieza="tarjeta">
          <span className="truncate px-1 pt-0.5 pb-1">Avisos</span>
          <span className="rounded p-1" style={{ background: s.superficie }}>
            <span className="block truncate rounded px-1.5 py-1 text-center" style={{ background: boton.boton, color: boton.sobreBoton }} data-pieza="boton">Abrir</span>
          </span>
        </span>
        <span className="zona-barra flex items-center justify-around rounded-full bg-surface px-1 py-0.5 text-muted" style={varsBarra(tonosBarra(look, tema, marca)) as CSSProperties}>
          <span className="capsula-activa rounded-full px-1.5 py-0.5"><Icon name="inicio" size={11} /></span>
          <Icon name="avisos" size={11} />
          <Icon name="chat" size={11} />
        </span>
      </span>
    </div>
  )
}

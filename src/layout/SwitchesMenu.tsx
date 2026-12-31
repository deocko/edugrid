import { IdiomaSwitch } from '../components/IdiomaSwitch'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { Switch } from '../components/ui'
import { useIdioma } from '../lib/idioma'
import { useModoSencillo } from '../lib/modoSencillo'
import { useStore } from '../state/context'

/**
 * Mensaje 117: «Ajustes rápidos» al final del menú lateral (deslizable en celular y tableta, fijo en escritorio): modo
 * sencillo, campus virtual, modo oscuro e idioma. Son los mismos controles de siempre, con la misma memoria; el de campus
 * solo existe en la demo, igual que en «Configuración»/«Más» (InterruptorCampusDemo). En el menú de solo íconos quedan las
 * perillas, con su nombre para el lector de pantalla y al pasar el cursor.
 */
export function SwitchesMenu({ compacto = false, idBase }: { compacto?: boolean; idBase: string }) {
  const { esDemo, session, campusDemo, cambiarCampusDemo } = useStore()
  const { sencillo, cambiar } = useModoSencillo()
  const { t } = useIdioma()
  const tx = t.panel
  const icono = (i: 'ojo' | 'campus') => (compacto ? { off: i, on: i } : undefined)
  const fila = compacto ? 'justify-center' : 'rounded-xl px-2 hover:bg-menu-hover lg:pointer-fine:min-h-9'
  return (
    <div role="group" aria-labelledby={`${idBase}-switches`} className={`border-t border-menu-line ${compacto ? 'py-1.5 [@media(max-height:44rem)]:hidden' : 'mt-2 pt-2'}`} data-switches-menu={idBase}>
      <p id={`${idBase}-switches`} className={compacto ? 'sr-only' : 'mb-1 px-2 text-xs font-bold text-menu-ink'}>{tx.menuUi.ajustesRapidos}</p>
      <div title={compacto ? tx.sencillo.nombre : undefined} data-switch="sencillo">
        <Switch checked={sencillo} onChange={cambiar} label={tx.sencillo.nombre} hideLabel={compacto} icons={icono('ojo')} className={fila} />
      </div>
      {esDemo && session && (
        <div title={compacto ? tx.campusDemo.nombre : undefined} data-switch="campus">
          <Switch checked={campusDemo} onChange={cambiarCampusDemo} label={tx.campusDemo.nombre} hideLabel={compacto} icons={icono('campus')} className={fila} />
        </div>
      )}
      <div title={compacto ? tx.modoOscuro : undefined} data-switch="tema">
        <ThemeSwitch label={tx.modoOscuro} conNombre={!compacto} className={fila} />
      </div>
      <div title={compacto ? tx.menuUi.idiomaIngles : undefined} data-switch="idioma">
        <IdiomaSwitch label={tx.menuUi.idiomaIngles} conNombre={!compacto} className={fila} />
      </div>
    </div>
  )
}

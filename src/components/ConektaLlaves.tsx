import { useState, type FormEvent } from 'react'
import { Badge, Button, Field, Input, Notice } from './ui'
import { errorLlaves, TEXTO_MODO, type ConektaEstado } from '../lib/conekta'
import { formatDateTime } from '../lib/format'

const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar. Intenta de nuevo.')

/** Campo de llave con botón para mostrar u ocultar lo que se escribió. */
function CampoLlave({ label, hint, value, onChange, nombre }: { label: string; hint: string; value: string; onChange: (v: string) => void; nombre: string }) {
  const [ver, setVer] = useState(false)
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="flex gap-2">
          <Input
            id={id}
            name={nombre}
            type={ver ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            className="min-w-0 flex-1 font-mono"
            data-llave={nombre}
          />
          <Button variant="secundario" icon={ver ? 'ojoCerrado' : 'ojo'} onClick={() => setVer(!ver)} aria-label={`${ver ? 'Ocultar' : 'Mostrar'} ${label.charAt(0).toLowerCase()}${label.slice(1)}`}>
            {ver ? 'Ocultar' : 'Mostrar'}
          </Button>
        </div>
      )}
    </Field>
  )
}

const TONO = { conectada: 'exito', error: 'peligro', 'sin-configurar': 'neutro' } as const
const ESTADO = { conectada: 'Conectada', error: 'Con error', 'sin-configurar': 'Sin configurar' } as const

/**
 * Llaves de Conekta (Mensaje 29), para la escuela y para EDUGRID. La llave privada solo viaja al servidor
 * al guardarla; después solo se muestran sus últimos 4. «Cambiar llaves» pide las dos de nuevo.
 */
export function ConektaLlaves({
  estado,
  guardada,
  onGuardar,
  onProbar,
  onBorrar,
  textoBorrar,
  avisoBorrar,
}: {
  estado: ConektaEstado
  /** ¿Hay llaves guardadas en la app? (si no, se muestra el formulario). */
  guardada: boolean
  onGuardar: (publica: string, privada: string) => Promise<ConektaEstado>
  onProbar: () => Promise<ConektaEstado>
  onBorrar: () => Promise<ConektaEstado>
  textoBorrar: string
  avisoBorrar: string
}) {
  const [editando, setEditando] = useState(false)
  const [publica, setPublica] = useState('')
  const [privada, setPrivada] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState<'' | 'guardar' | 'probar' | 'borrar'>('')
  const formulario = !guardada || editando

  const correr = async (que: 'guardar' | 'probar' | 'borrar', f: () => Promise<ConektaEstado>, exito: (e: ConektaEstado) => string) => {
    setError('')
    setOk('')
    setOcupado(que)
    try {
      const e = await f()
      setOk(exito(e))
      return e
    } catch (e) {
      setError(mensaje(e))
      return null
    } finally {
      setOcupado('')
    }
  }

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    // Mismo formato que revisa el servidor: el error sale antes de mandar nada.
    const e = errorLlaves(publica, privada)
    if (e) {
      setOk('')
      return setError(e)
    }
    const r = await correr('guardar', () => onGuardar(publica.trim(), privada.trim()), (x) => (x.estado === 'conectada' ? 'Llaves guardadas y conexión probada.' : 'Llaves guardadas, pero la prueba de conexión falló.'))
    if (r) {
      setPublica('')
      setPrivada('')
      setEditando(false)
    }
  }

  return (
    <div className="space-y-3" data-conekta>
      {guardada && (
        <div className="space-y-3" data-conekta-estado={estado.estado}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={TONO[estado.estado]}>{ESTADO[estado.estado]}</Badge>
            {estado.prueba && <span className="text-sm text-muted" data-conekta-prueba>Última prueba: <strong className="text-heading">{estado.mensaje}</strong>{estado.probadoAt ? ` · ${formatDateTime(estado.probadoAt)}` : ''}</span>}
          </div>
          {estado.estado === 'conectada' && (
            <div data-conekta-modo={estado.modo}>
              <Notice tone={estado.modo === 'pruebas' ? 'info' : 'aviso'} icon={estado.modo === 'pruebas' ? 'escudo' : 'alerta'}>{TEXTO_MODO[estado.modo]}</Notice>
            </div>
          )}
          {estado.estado === 'error' && <Notice tone="peligro">{estado.prueba === 'llaves-invalidas' ? 'Conekta rechazó las llaves. Revisa que copiaste las dos completas y del mismo modo (pruebas o real).' : 'No se pudo conectar con Conekta. Prueba de nuevo en un momento.'}</Notice>}
          <dl className="divide-y divide-line rounded-xl border border-line px-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2 py-2">
              <dt className="text-muted">Llave pública</dt>
              <dd className="min-w-0 font-mono break-all text-heading" data-conekta-publica>{estado.llavePublica}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-2">
              <dt className="text-muted">Llave privada</dt>
              <dd className="font-mono text-heading" data-conekta-privada>{'•'.repeat(12)}{estado.privadaUltimos4}</dd>
            </div>
          </dl>
          {estado.aviso && <p className="text-xs text-muted" data-conekta-aviso={estado.aviso.estado}>{estado.aviso.mensaje}{estado.aviso.estado === 'pendiente' && <> <span className="font-mono break-all">{estado.aviso.url}</span></>}</p>}
          {!editando && (
            <div className="flex flex-wrap gap-2">
              <Button icon="girar" onClick={() => void correr('probar', onProbar, (x) => (x.prueba === 'conectada' ? 'Conectada.' : x.mensaje))} disabled={!!ocupado}>{ocupado === 'probar' ? 'Probando…' : 'Probar conexión'}</Button>
              <Button variant="secundario" icon="candado" onClick={() => { setEditando(true); setOk(''); setError('') }} disabled={!!ocupado}>Cambiar llaves</Button>
              <Button variant="fantasma" icon="borrar" onClick={() => void correr('borrar', onBorrar, () => avisoBorrar)} disabled={!!ocupado}>{ocupado === 'borrar' ? 'Borrando…' : textoBorrar}</Button>
            </div>
          )}
        </div>
      )}
      {formulario && (
        <form onSubmit={(e) => void guardar(e)} className="space-y-3" noValidate data-conekta-form>
          {editando && <p className="text-sm text-muted">Pega las dos llaves de nuevo. Las anteriores se reemplazan al guardar.</p>}
          <CampoLlave label="Llave pública de Conekta" nombre="publica" value={publica} onChange={setPublica} hint="En tu tablero de Conekta: Desarrolladores → API Keys → Llave pública (empieza con «key_» o «pk_»)." />
          <CampoLlave label="Llave privada de Conekta" nombre="privada" value={privada} onChange={setPrivada} hint="En el mismo lugar: Llave privada (empieza con «key_» o «sk_»). Se guarda cifrada en el servidor y nunca se vuelve a mostrar completa." />
          <div className="flex flex-wrap justify-end gap-2">
            {editando && <Button variant="fantasma" onClick={() => { setEditando(false); setPublica(''); setPrivada(''); setError('') }}>Cancelar</Button>}
            <Button type="submit" icon="candado" disabled={!!ocupado}>{ocupado === 'guardar' ? 'Guardando y probando…' : 'Guardar y probar conexión'}</Button>
          </div>
        </form>
      )}
      {error && <div role="alert" data-conekta-error><Notice tone="peligro">{error}</Notice></div>}
      {ok && <div role="status" data-conekta-ok><Notice tone="exito" icon="check">{ok}</Notice></div>}
    </div>
  )
}

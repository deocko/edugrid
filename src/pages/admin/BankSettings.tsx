import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Input, Notice, PageHeader } from '../../components/ui'
import type { BankInfo } from '../../data/types'
import { bankOf, clabeDigits, clabeValida, formatClabe } from '../../lib/banco'
import { useApp } from '../../state/context'

/**
 * Datos bancarios de la escuela: con ellos las familias ven la opción «Transferencia» al pagar
 * (banco, CLABE, beneficiario y referencia, con botón para copiar). Sin ellos, la transferencia no se ofrece.
 */
export function BankSettings() {
  const { db, act } = useApp()
  const actual = db.meta.bank
  const [form, setForm] = useState<BankInfo>({ banco: actual?.banco ?? '', clabe: formatClabe(actual?.clabe ?? ''), beneficiario: actual?.beneficiario ?? '', referencia: actual?.referencia ?? '' })
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const activos = !!bankOf(db.meta)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setOk('')
    const faltan = [!form.banco.trim() && 'banco', !clabeDigits(form.clabe) && 'CLABE', !form.beneficiario.trim() && 'beneficiario'].filter(Boolean)
    if (faltan.length) return setError(`Falta: ${faltan.join(', ')}.`)
    if (clabeDigits(form.clabe).length !== 18) return setError(`La CLABE tiene ${clabeDigits(form.clabe).length} dígitos; debe tener 18.`)
    if (!clabeValida(form.clabe)) return setError('La CLABE no es válida: el último dígito (de control) no coincide. Cópiala tal cual del estado de cuenta del banco.')
    const bank: BankInfo = { banco: form.banco.trim(), clabe: clabeDigits(form.clabe), beneficiario: form.beneficiario.trim(), referencia: form.referencia.trim() }
    await act((repo) => repo.updateMeta({ bank }), { action: 'Actualizó datos bancarios', detail: `${bank.banco} · CLABE terminación ${bank.clabe.slice(-4)}` })
    setForm({ ...bank, clabe: formatClabe(bank.clabe) })
    setOk('Datos guardados. Las familias ya ven SPEI y depósito con comprobante al pagar.')
  }

  const quitar = async () => {
    await act((repo) => repo.updateMeta({ bank: { banco: '', clabe: '', beneficiario: '', referencia: '' } }), { action: 'Quitó datos bancarios', detail: 'Las familias ya no ven SPEI ni depósito' })
    setForm({ banco: '', clabe: '', beneficiario: '', referencia: '' })
    setOk('Datos bancarios quitados. SPEI y el depósito ya no se ofrecen a las familias.')
  }

  return (
    <>
      <PageHeader title="Datos bancarios" subtitle="La cuenta de la escuela donde las familias pagan por SPEI o depósito. El dinero va directo a la escuela." />
      <div className="grid gap-4 medio:grid-cols-5">
        <Card title="Cuenta para transferencias" className="h-fit medio:col-span-3">
          <form onSubmit={(e) => void save(e)} className="space-y-3" noValidate data-form-banco>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Banco">{(id) => <Input id={id} value={form.banco} autoComplete="off" onChange={(e) => setForm({ ...form, banco: e.target.value })} />}</Field>
              <Field label="CLABE interbancaria" hint="18 dígitos.">
                {(id) => <Input id={id} value={form.clabe} inputMode="numeric" autoComplete="off" maxLength={24} onChange={(e) => setForm({ ...form, clabe: e.target.value.replace(/[^\d ]/g, '') })} onBlur={() => setForm((f) => ({ ...f, clabe: formatClabe(f.clabe) }))} className="font-mono" data-clabe />}
              </Field>
              <Field label="Beneficiario" hint="Nombre o razón social del titular de la cuenta.">{(id) => <Input id={id} value={form.beneficiario} autoComplete="off" onChange={(e) => setForm({ ...form, beneficiario: e.target.value })} />}</Field>
              <Field label="Referencia (opcional)" hint="Qué deben escribir en el concepto. Por ejemplo: matrícula de la alumna o el alumno.">{(id) => <Input id={id} value={form.referencia} autoComplete="off" onChange={(e) => setForm({ ...form, referencia: e.target.value })} />}</Field>
            </div>
            {error && <Notice tone="peligro">{error}</Notice>}
            {ok && <div role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
            <div className="flex flex-wrap justify-end gap-2">
              {activos && <Button variant="secundario" onClick={() => void quitar()}>Quitar datos</Button>}
              <Button type="submit" icon="check">Guardar datos bancarios</Button>
            </div>
          </form>
        </Card>
        <Card title="Qué ven las familias" className="h-fit medio:col-span-2">
          {activos ? (
            <p className="text-sm">
              Al tocar «Pagar» pueden elegir <strong>SPEI</strong> (con referencia única y monto exacto) o <strong>Depósito</strong> con comprobante. Ven el banco, la CLABE <span className="font-mono whitespace-nowrap" data-clabe-formato>{formatClabe(db.meta.bank!.clabe)}</span> y el beneficiario, con botón para copiar. Los depósitos llegan a Pagos → Por validar. Las formas de pago se eligen en <a className="font-semibold text-link underline" href="#/admin/cobro">Cobro</a>.
            </p>
          ) : (
            <p className="text-sm">Mientras no guardes estos datos, a las familias no se les ofrece SPEI ni depósito con comprobante: solo tarjeta, OXXO o pago en la escuela.</p>
          )}
        </Card>
      </div>
    </>
  )
}

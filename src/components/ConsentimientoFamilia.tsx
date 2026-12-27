import { Link } from 'react-router'
import { nowISO } from '../lib/format'
import { useApp } from '../state/context'
import { Button, Card } from './ui'

/** Aviso de privacidad por aceptar en el inicio de la familia (completo y sencillo). Sin pendiente no se ve. */
export function ConsentimientoFamilia() {
  const { db, session, act } = useApp()
  const me = session.role === 'familia' ? db.guardians.find((g) => g.id === session.personId) : undefined
  if (!me || me.consentAt) return null
  const consent = async () => {
    await act((repo) => repo.update('guardians', session.personId, { consentAt: nowISO() }), { action: 'Otorgó consentimiento', detail: 'Aviso de privacidad aceptado desde el portal' })
  }
  return (
    <Card className="mb-4 border-warning/60">
      <p className="font-semibold text-heading">Necesitamos tu consentimiento</p>
      <p className="mt-1 text-sm">
        Para cuidar los datos de tus hijas e hijos, lee el{' '}
        <Link to="/privacidad" className="font-semibold text-link underline">aviso de privacidad</Link> y confirma que estás de acuerdo.
      </p>
      <Button className="mt-3" icon="check" onClick={() => void consent()}>Leí y acepto el aviso de privacidad</Button>
    </Card>
  )
}

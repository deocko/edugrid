import { useState } from 'react'
import { useEstadoPantalla } from '../../lib/regreso'
import { QrCode } from '../../components/QrCode'
import { Tira } from '../../components/Tira'
import { TituloSeccion } from '../../components/TituloSeccion'
import { Avatar, Badge, Card, EmptyState, Notice, PageHeader, Tabs } from '../../components/ui'
import { EnPila } from '../../lib/enPila'
import { checkinsOfDay, presenceOf } from '../../lib/presence'
import { formatQrCode, qrPayload } from '../../lib/qr'
import { groupLabel, studentName, visibleStudents } from '../../lib/scope'
import { useApp } from '../../state/context'
import type { Student } from '../../data/types'

/**
 * Credencial QR para que la familia (o el alumno) la muestre en la entrada.
 * Mensaje 123: con dos o más, se pasa de una a otra deslizando (Tira.tsx) o con las pestañas de nombre; ambas van juntas.
 */
export function QrPage() {
  const { db, session } = useApp()
  const kids = visibleStudents(db, session)
  const [who, setWho] = useEstadoPantalla('de-quien', kids[0]?.id ?? '')
  const [anuncio, setAnuncio] = useState({ texto: '', posicion: '' })
  const st = kids.find((k) => k.id === who) ?? kids[0]
  if (!st) return <EmptyState icon="hijo" title="No hay alumnado vinculado a tu cuenta">Pide a la escuela que vincule a tu hija o hijo con tu cuenta para ver su credencial.</EmptyState>
  const today = checkinsOfDay(db, st.id)
  const state = presenceOf(db, st.id)
  const mine = session.role === 'alumno'

  return (
    <>
      <PageHeader title={mine ? 'Mi credencial QR' : 'Credencial QR'} subtitle="Primera lectura del día, entrada; la siguiente, salida." />
      {kids.length > 1 && <Tabs label="Credencial de" value={st.id} onChange={(id) => { setWho(id); setAnuncio({ texto: '', posicion: '' }) }} options={kids.map((k) => ({ value: k.id, label: k.firstName }))} />}
      <div className={`grid gap-4 ${kids.length > 1 ? 'medio:grid-cols-[26rem_minmax(0,1fr)] medio:gap-x-10' : 'medio:grid-cols-[auto_1fr]'}`}>
        {kids.length > 1 ? (
          <div className="tira-credencial min-w-0">
            <TituloSeccion className="mb-3">Credenciales</TituloSeccion>
            <Tira
              etiqueta="Credenciales"
              tarjetas={kids.map((k) => ({ id: k.id, titulo: studentName(k), icono: 'qr', nodo: <EnPila.Provider value={null}><Credencial alumno={k} className="px-2!" /></EnPila.Provider> }))}
              desde={0}
              total={kids.length}
              recientes={[st.id]}
              alTraer={(id, _, posicion) => {
                const k = kids.find((x) => x.id === id)
                setWho(id)
                if (k) setAnuncio({ texto: `Credencial de ${studentName(k)}`, posicion })
              }}
            />
            <p role="status" className="sr-only" data-anuncio-credencial>
              <span>{anuncio.texto}</span> <span>{anuncio.posicion}</span>
            </p>
          </div>
        ) : (
          <Credencial alumno={st} />
        )}
        <div className="space-y-4">
          <Card title="Hoy">
            <p className="mb-3">
              {state === 'dentro' && <Badge tone="exito">Está en la escuela</Badge>}
              {state === 'salio' && <Badge tone="info">Ya salió</Badge>}
              {state === 'sin-registro' && <Badge>Aún sin registro</Badge>}
            </p>
            {today.length === 0 ? (
              <p className="text-sm text-muted">Cuando escaneen la credencial, aquí verás la hora de entrada y de salida.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {today.map((c) => <li key={c.id}><strong className="tabular-nums">{c.at.slice(11, 16)}</strong> · {c.type === 'entrada' ? 'Entrada' : 'Salida'} · {c.place}</li>)}
              </ul>
            )}
          </Card>
          <Notice tone="info" icon="candado">El QR no lleva el nombre ni datos de tu hija o hijo: solo un código que la escuela reconoce. Si lo pierdes o lo comparte alguien más, pide a la dirección uno nuevo.</Notice>
        </div>
      </div>
    </>
  )
}

/** Foto o iniciales, nombre, grupo, el QR para la cámara y el código para dictar. */
function Credencial({ alumno, className = '' }: { alumno: Student; className?: string }) {
  const { db } = useApp()
  return (
    <Card className={`flex flex-col items-center text-center ${className}`}>
      <Avatar name={studentName(alumno)} src={alumno.photo} size={72} />
      <p className="mt-2 text-lg font-bold text-heading">{studentName(alumno)}</p>
      <p className="mb-4 text-sm text-muted">{groupLabel(db, alumno.groupId)}</p>
      <div className="rounded-2xl bg-white p-3">
        <QrCode value={qrPayload(alumno.qrCode)} size={232} label={`Código QR de ${studentName(alumno)}`} />
      </div>
      <p className="mt-3 text-sm text-muted">Si la cámara no lo lee, dicta este código:</p>
      <p className="font-mono text-2xl font-bold tracking-widest text-heading">{formatQrCode(alumno.qrCode)}</p>
    </Card>
  )
}

import { Accessibility, Baby, BookOpenCheck, BriefcaseBusiness, Building2, Calculator, Cpu, Drama, Dumbbell, GraduationCap, HandHeart, Languages, Leaf, MonitorPlay, Music, Palette, Scissors, Shapes, Sprout, Trophy, type LucideIcon } from 'lucide-react'
import type { TipoGiro } from '../lib/giro'

const ICONO: Record<TipoGiro, LucideIcon> = {
  escolar: GraduationCap, especial: Accessibility, adultos: BookOpenCheck, idiomas: Languages, tecnologia: Cpu, capacitacion: BriefcaseBusiness, regularizacion: Calculator, deporte: Trophy, bienestar: Dumbbell, artes: Palette,
  musica: Music, escenicas: Drama, guarderia: Baby, alternativa: Sprout, talleres: Scissors, religiosa: HandHeart, ambiental: Leaf, enlinea: MonitorPlay, empresarial: Building2, otros: Shapes,
}

/** Mensaje 126: el ícono de cada giro. Va aparte de Icon.tsx para que no pese en las demás pantallas. */
export function IconoGiro({ tipo }: { tipo: TipoGiro }) {
  const I = ICONO[tipo]
  return (
    <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
      <I size={22} strokeWidth={2} />
    </span>
  )
}

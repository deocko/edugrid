import type { KeyboardEvent } from 'react'

const FLECHAS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** Las flechas recorren las muestras sin elegirlas (se elige con Enter, espacio o un toque): cada elección se guarda al momento. */
export function moverFoco(e: KeyboardEvent<HTMLElement>) {
  const paso = FLECHAS[e.key]
  if (!paso) return
  const todos = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')]
  const i = todos.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  e.preventDefault()
  todos[(i + paso + todos.length) % todos.length]?.focus()
}

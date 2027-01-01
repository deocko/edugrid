/** Título de un grupo de tarjetas: dice de qué es ese sector de la pantalla, en cualquier vista de tarjetas. */
export function TituloSeccion({ id, children, className = '', extra = false }: { id?: string; children: string; className?: string; extra?: boolean }) {
  return (
    <h2 id={id} className={`text-lg leading-tight font-extrabold tracking-tight text-heading sencillo:text-xl ${className}`} data-titulo-seccion="" data-extra={extra ? '' : undefined}>
      {children}
    </h2>
  )
}

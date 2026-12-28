/**
 * Mensaje 99 — proveedor de la «IA del campus». Mismo patrón que el correo (correo.ts): se enciende solo con una
 * variable de entorno. Sin EDUGRID_IA_LLAVE no hay proveedor, la función no aparece en ninguna pantalla y nada falla.
 *
 * ANTES DE CONFIGURAR LA LLAVE EN PRODUCCIÓN: el proveedor debe tener un compromiso ESCRITO de que (1) no entrena
 * modelos con los datos de la escuela y (2) no los retiene más de lo necesario. EDUGRID no ha contratado a ninguno;
 * los pasos están en docs/IA-CAMPUS.md.
 *
 * Al proveedor solo viajan el tipo de borrador, el tema, el nivel y el texto que escribió la persona docente (ya
 * revisado por datosPersonales en ia.ts). Nunca la escuela, el curso, quién lo pide ni nada del alumnado.
 *
 * Variables:
 *   EDUGRID_IA_LLAVE          Llave del proveedor (secreta). La única necesaria.
 *   EDUGRID_IA_MODELO         Modelo (por omisión, MODELO_PREDETERMINADO).
 *   EDUGRID_IA_COSTO_ENTRADA / EDUGRID_IA_COSTO_SALIDA   Dólares por millón de tokens, si cambia la tarifa.
 *   EDUGRID_IA_TIPO_CAMBIO    Pesos por dólar para el costo estimado (por omisión, 20).
 */
import { MAX_CONTENIDO_IA, MAX_TITULO_IA, type PeticionIA } from '../../src/lib/ia.js'

export interface RespuestaIA {
  titulo: string
  contenido: string
  tokensEntrada: number
  tokensSalida: number
}

/** Interfaz para cualquier proveedor: cambiarlo es escribir otra implementación de `generar`. */
export interface ProveedorIA {
  nombre: string
  modelo: string
  /** Dólares por millón de tokens. */
  costoEntrada: number
  costoSalida: number
  generar(p: PeticionIA, senal: AbortSignal): Promise<RespuestaIA>
}

/** Falla del proveedor. `gasto`: tokens que sí se cobraron; 'desconocido' si no se sabe (tardó de más o se cortó). */
export class ErrorProveedorIA extends Error {
  readonly gasto: { entrada: number; salida: number } | 'desconocido'
  constructor(motivo: string, gasto: ErrorProveedorIA['gasto'] = { entrada: 0, salida: 0 }) {
    super(motivo)
    this.gasto = gasto
  }
}

export const MODELO_PREDETERMINADO = 'claude-opus-5-6'
/** Tope de salida por petición (incluye el razonamiento del modelo). Con él se aparta el costo máximo antes de llamar. */
export const MAX_TOKENS_SALIDA = 6000
/** Cota de los tokens de entrada: instrucciones fijas más lo que puede escribir la persona docente. */
export const MAX_TOKENS_ENTRADA = 3000

/** Tarifas en dólares por millón de tokens (diciembre de 2026). Un modelo que no esté aquí se estima con OTRO. */
const TARIFAS_IA: Record<string, [number, number]> = {
  'claude-opus-5-6': [4, 20],
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-6': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
}
const OTRO: [number, number] = [10, 50]

type Variables = Record<string, string | undefined>
const numero = (v: string | undefined, omision: number) => {
  const n = Number((v ?? '').trim() || NaN)
  return Number.isFinite(n) && n > 0 ? n : omision
}
export const tipoCambio = (v: Variables) => numero(v.EDUGRID_IA_TIPO_CAMBIO, 20)

const PEDIDO: Record<PeticionIA['tipo'], string> = {
  tarea: 'Instrucciones de una tarea para el alumnado: qué hacer, paso a paso, y qué entregar. Máximo 300 palabras.',
  rubrica: 'Una rúbrica de evaluación: de 3 a 5 criterios, cada uno con tres niveles (Excelente, Bien, En proceso) descritos en una línea. Máximo 350 palabras.',
  retroalimentacion: 'Una retroalimentación general, amable y concreta, que sirva para cualquier estudiante con esa situación: qué va bien, qué mejorar y un siguiente paso. Máximo 120 palabras. Sin nombres ni calificaciones.',
}

const INSTRUCCIONES = `Ayudas a docentes de escuelas de México a preparar borradores que revisarán y corregirán antes de usarlos.
Escribe en español de México, claro y adecuado al nivel escolar indicado, con lenguaje incluyente.
Usa texto sencillo: párrafos, números y guiones; sin tablas, sin Markdown y sin encabezados con símbolos.
No inventes nombres de estudiantes, datos personales, enlaces ni citas textuales. Si algo depende de la escuela, dilo de forma general.`

const mensaje = (p: PeticionIA) =>
  [`Prepara: ${PEDIDO[p.tipo]}`, `Tema: ${p.tema}`, `Nivel: ${p.nivel}`, ...(p.texto ? [`Indicaciones de la persona docente:\n${p.texto}`] : [])].join('\n\n')

const ESQUEMA = {
  type: 'object',
  properties: {
    titulo: { type: 'string', description: 'Título breve, de menos de 100 caracteres' },
    contenido: { type: 'string', description: 'El borrador completo' },
  },
  required: ['titulo', 'contenido'],
  additionalProperties: false,
}

/** API de Anthropic con su SDK oficial, que solo se carga al pedir el primer borrador. */
function proveedorAnthropic(llave: string, modelo: string, costos: [number, number]): ProveedorIA {
  return {
    nombre: 'Anthropic',
    modelo,
    costoEntrada: costos[0],
    costoSalida: costos[1],
    async generar(p, senal) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk')
      // Sin reintentos: la petición tiene que caber en el tiempo de la función y cada intento cuesta.
      const cliente = new Anthropic({ apiKey: llave, maxRetries: 0 })
      let r
      try {
        r = await cliente.messages.create(
          {
            model: modelo,
            max_tokens: MAX_TOKENS_SALIDA,
            system: INSTRUCCIONES,
            messages: [{ role: 'user', content: mensaje(p) }],
            output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA } },
          },
          { signal: senal },
        )
      } catch (e) {
        // Nunca se copia el mensaje del proveedor: podría repetir el texto enviado. Solo el código.
        if (e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionError) throw new ErrorProveedorIA('sin respuesta', 'desconocido')
        if (e instanceof Anthropic.APIError) throw new ErrorProveedorIA(`respondió ${e.status ?? 'con error'}`)
        throw new ErrorProveedorIA('respuesta ilegible', 'desconocido')
      }
      const gasto = { entrada: r.usage.input_tokens, salida: r.usage.output_tokens }
      // refusal, max_tokens o schema_enforcement_failed: no hay un borrador que mostrar.
      if (r.stop_reason !== 'end_turn') throw new ErrorProveedorIA(`terminó por ${r.stop_reason}`, gasto)
      try {
        const d = JSON.parse(r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')) as { titulo: string; contenido: string }
        return { titulo: d.titulo, contenido: d.contenido, tokensEntrada: gasto.entrada, tokensSalida: gasto.salida }
      } catch {
        throw new ErrorProveedorIA('respuesta ilegible', gasto)
      }
    },
  }
}

/** El proveedor configurado, o null (lo normal hoy): entonces la IA no existe para nadie. */
export function proveedorIADe(v: Variables): ProveedorIA | null {
  const llave = (v.EDUGRID_IA_LLAVE ?? '').trim()
  if (!llave) return null
  const modelo = (v.EDUGRID_IA_MODELO ?? '').trim() || MODELO_PREDETERMINADO
  const [entrada, salida] = TARIFAS_IA[modelo] ?? OTRO
  return proveedorAnthropic(llave, modelo, [numero(v.EDUGRID_IA_COSTO_ENTRADA, entrada), numero(v.EDUGRID_IA_COSTO_SALIDA, salida)])
}

/**
 * Proveedor simulado para probar sin llave: nunca llama a internet. Lo usan las pruebas y el servidor local con
 * EDUGRID_IA_SIMULADA=si (servidor/index.ts); en Vercel no existe. Un tema con «FALLA» simula que el proveedor falla.
 */
export const proveedorSimulado = (): ProveedorIA => ({
  nombre: 'Simulado',
  modelo: 'simulado',
  costoEntrada: 4,
  costoSalida: 20,
  generar: async (p) => {
    if (p.tema.includes('FALLA')) throw new ErrorProveedorIA('falla simulada')
    return {
      titulo: `${p.tema} (borrador simulado)`.slice(0, MAX_TITULO_IA),
      contenido: `Borrador simulado de prueba para ${p.nivel}.\n\n1. Lee sobre ${p.tema}.\n2. Escribe tres ideas principales con tus palabras.\n3. Comparte un ejemplo de tu vida diaria.`.slice(0, MAX_CONTENIDO_IA[p.tipo]),
      tokensEntrada: 600,
      tokensSalida: 900,
    }
  },
})

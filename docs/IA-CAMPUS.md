# IA del campus (Mensaje 99)

Estado: **construida, apagada y sin proveedor contratado.** Sin la variable `EDUGRID_IA_LLAVE` la función no aparece en ninguna pantalla.

## Qué hace

- **Etapa 0, cimientos.** Interruptor «IA del campus» por escuela en Configuración (solo administración, apagado por omisión, con registro en la bitácora), uso y costo estimado por mes, tope mensual y apagado automático al llegar al tope.
- **Etapa 1, IA para la persona docente.** Dentro de su curso escribe tema y nivel, y la IA propone una tarea, una rúbrica o una retroalimentación. La persona docente la edita y la aprueba. Antes de aprobarla nadie más la recibe.
- No incluye tutor para el alumnado ni avisos de riesgo (etapas 2 y 3).

## Antes de encenderla en producción

El proveedor debe entregar **por escrito**:

1. que **no entrena modelos** con los datos que recibe, y
2. que **no los retiene más de lo necesario**, con el plazo de retención indicado.

Falta también la decisión de contratar, el gasto y la revisión legal del aviso de privacidad. Nada de eso está hecho.

El código trae lista la conexión con un proveedor, Anthropic, porque la interfaz necesitaba al menos uno; no hay contrato ni cuenta. El modelo por omisión, `claude-opus-5-6`, exige una retención de 30 días. Si se contrata sin retención de datos, usa `EDUGRID_IA_MODELO=claude-opus-5-5`. Para otro proveedor se escribe otra implementación de `ProveedorIA` en `api/_lib/iaProveedor.ts`.

## Variables de entorno

| Variable | Para qué | Si falta |
| --- | --- | --- |
| `EDUGRID_IA_LLAVE` | Llave del proveedor. Secreta: solo en Vercel, nunca en el código. | La IA no existe para nadie y nada falla. |
| `EDUGRID_IA_MODELO` | Modelo. | `claude-opus-5-6` |
| `EDUGRID_IA_COSTO_ENTRADA`, `EDUGRID_IA_COSTO_SALIDA` | Dólares por millón de tokens. | La tarifa del modelo en `iaProveedor.ts` (revísala al contratar). |
| `EDUGRID_IA_TIPO_CAMBIO` | Pesos por dólar para la estimación. | 20 |

Con la llave puesta, cada escuela sigue apagada hasta que su administración la encienda.

## Qué sale hacia el proveedor

Solo cuatro datos: tipo de borrador, tema, nivel y el texto que escribió la persona docente. No viajan la escuela, el curso, quién lo pide ni nada del alumnado. Antes de mandar, el servidor detiene la petición si encuentra una CURP, un correo, un teléfono, una matrícula, el nombre con apellido de cualquier alumna o alumno de la escuela, o el nombre de pila de alguien del grupo. Es una revisión por coincidencia: no reconoce apodos ni una situación descrita sin nombre, por eso el formulario también lo pide.

El texto de las indicaciones no se guarda en EDUGRID. El borrador sí, hasta que se aprueba o se descarta.

## Tope

Antes de cada petición se aparta su costo máximo y al terminar se ajusta al real. Cuando ya no cabe otra petición, la IA se apaga, queda en la bitácora y la administración ve el aviso. No se enciende sola el mes siguiente. Si el proveedor no responde a tiempo se cuenta el costo máximo, porque no se sabe cuánto cobró. EDUGRID no cobra por esto.

## Dónde vive

- Tablas `ia_escuela`, `ia_uso` e `ia_borradores` (migración 24), con RLS por escuela. No están en `TABLAS`, así que nunca viajan por `/api/datos` ni entran en el respaldo de la escuela.
- `api/_lib/ia.ts`, `api/_lib/iaProveedor.ts`, `src/lib/ia.ts`, `src/pages/campus/PanelIA.tsx`, `src/components/InterruptorIA.tsx`.

## Probar sin llave

```
npm run build:servidor
PORT=3099 EDUGRID_IA_SIMULADA=si EDUGRID_SIMULAR_PRUEBA=si npm run servidor
```

Abre `http://localhost:3099`. El proveedor simulado no usa internet; un tema con la palabra `FALLA` simula que el proveedor no responde. En la demo se activa «Campus virtual» y después «IA del campus» en Configuración: responde con un ejemplo fijo marcado DEMO. En Vercel el simulador no existe.

Pruebas: `scripts/prueba-mensaje-99.ts` (en `npm run prueba:api`) y `npm run prueba:ia` (navegador, con el servidor de arriba).

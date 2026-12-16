# Correo de EDUGRID con Resend (Mensajes 65 y 74)

El correo real ya funciona: recuperación de contraseña, invitaciones, recibos y avisos. Esta guía queda como
**referencia** de cómo se verificó, de cómo revisarlo y de qué hacer si deja de llegar. No hay pasos pendientes.
Ninguna llave se escribe en el código, en el chat ni en un archivo del repositorio: solo vive en las variables
de entorno de Vercel.

## Estado actual

| Qué | Estado |
| --- | --- |
| Dominio `edugrid.mx` en Resend | **Verified** desde el **15 de diciembre de 2026** |
| Remitente | `no-responder@edugrid.mx` |
| Recuperación de contraseña | Probada de punta a punta el 15 de diciembre de 2026 (paso 4) |
| `/api/salud` → `correo` | `listo: true` |
| `/plataforma` → **Activación** → Correo (Resend) | **Listo** |

El panel de activación da el correo por bueno mientras `RESEND_API_KEY` exista, el remitente sea válido y su
dominio sea `edugrid.mx` (la verificación de Resend no se puede consultar sin gastar un envío; quedó registrada
en `api/_lib/activacion.ts`, `CORREO_VERIFICADO`). Pasa a **Con error** si falta la llave en producción, si el
remitente es inválido o si Resend rechazó algún correo en las últimas 24 horas (códigos `RESEND_*` del registro de
errores); pasa a **Por verificar** si el remitente cambia a otro dominio. Cada cambio queda en la bitácora.

Las secciones 1 y 2 son la referencia de lo que ya se hizo; solo hay que repetirlas si se cambia de dominio, de
cuenta de Resend o de llave.

## Cómo decide el servidor

| Variable (Vercel → Settings → Environment Variables) | Para qué | Si falta |
| --- | --- | --- |
| `RESEND_API_KEY` | Llave de envío de Resend (empieza con `re_`). | Modo demo: no se envía ningún correo. En producción queda una alerta crítica en `/api/salud` y cada intento de recuperación deja un renglón en el registro de errores. |
| `EDUGRID_CORREO_REMITENTE` | Quién envía, con el formato `EDUGRID <no-responder@edugrid.mx>` o `no-responder@edugrid.mx`. | Se usa el valor por omisión **`EDUGRID <no-responder@edugrid.mx>`**, que solo entrega cuando `edugrid.mx` está verificado en Resend. |

Si `EDUGRID_CORREO_REMITENTE` existe pero no es una dirección válida (sin arroba, con saltos de línea, con `<` sin cerrar),
el servidor **no llama a Resend**, anota el código `RESEND_remitente_invalido` en el registro de errores y la persona
ve el mismo mensaje genérico de siempre.

## 1. Referencia: verificación de edugrid.mx en Resend (hecha el 15 de diciembre de 2026)

1. Entra a [resend.com](https://resend.com) → **Domains** → **Add Domain**. Escribe `edugrid.mx` y elige la región
   (recomendado: la que Resend proponga; la región cambia el valor del registro MX).
2. Resend muestra tres registros. **Copia los valores tal cual desde Resend**; los de abajo son solo ejemplo:

   | Tipo | Nombre (en Vercel) | Valor | Prioridad |
   | --- | --- | --- | --- |
   | MX | `send` | el que da Resend, por ejemplo `feedback-smtp.us-east-1.amazonses.com` | 10 |
   | TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
   | TXT | `resend._domainkey` | la llave DKIM que da Resend (empieza con `p=`) | — |

3. En Vercel: **Domains** → `edugrid.mx` → **DNS Records** → **Add**. Agrega cada registro:
   - En **Name** escribe solo `send` o `resend._domainkey` (Vercel agrega `.edugrid.mx` solo; no lo escribas).
   - Deja el TTL por omisión.
   - Si ya hay otro MX con prioridad 10 en `send`, usa 20.
   - Estos registros van en el subdominio `send`: **no tocan** el correo que ya reciba `edugrid.mx` (los MX de la raíz).
4. Recomendado (mejora la entrega en Gmail y Outlook): un registro DMARC.

   | Tipo | Nombre | Valor |
   | --- | --- | --- |
   | TXT | `_dmarc` | `v=DMARC1; p=none;` |

   Si ya existe un `_dmarc`, no agregues otro.
5. Regresa a Resend y pulsa **Verify DNS Records**. Suele tardar minutos; puede tardar hasta 72 horas.
   El dominio debe quedar en **Verified**.

## 2. Referencia: llave y remitente en Vercel

1. En Resend → **API Keys**: si la llave actual es de solo lectura, crea una con permiso **Sending access**
   (puede limitarse al dominio `edugrid.mx`).
2. En Vercel → proyecto → **Settings → Environment Variables**:
   - `RESEND_API_KEY` = la llave (ya existe; revísala solo si Resend la rechaza).
   - `EDUGRID_CORREO_REMITENTE` = `EDUGRID <no-responder@edugrid.mx>` en **Production** (y en Preview si quieres probar ahí).
3. **Redeploy** del último despliegue de producción para que tome las variables.

## 3. Revisar el estado

Abre `https://edugrid.mx/api/salud` y busca el bloque `correo`:

```json
"correo": {
  "proveedor": "Resend",
  "llave": "presente",
  "remitente": "configurado",
  "dominioRemitente": "edugrid.mx",
  "listo": true,
  "diagnostico": "Listo para enviar desde edugrid.mx (debe estar verificado en Resend)."
}
```

- `llave: "ausente"` → falta `RESEND_API_KEY` en ese entorno, o falta el redeploy.
- `remitente: "invalido"` → corrige `EDUGRID_CORREO_REMITENTE`.
- `remitente: "por-omision"` → funciona, pero conviene fijar la variable para que quede explícito.

`/api/salud` nunca muestra la llave ni la dirección completa del remitente. Que el dominio esté verificado solo lo sabe Resend:
si `listo` es `true` y el correo no llega, el motivo estará en el registro de errores (paso 5).

## 4. Probar el flujo completo (hecho el 15 de diciembre de 2026; repetir después de cambiar llave o remitente)

1. En `https://edugrid.mx/iniciar-sesion` pulsa **Olvidé mi contraseña** y escribe un correo con cuenta real.
2. La pantalla dice «Si el correo existe, recibirás una liga para restablecer tu contraseña.» (es igual exista o no la cuenta).
3. Llega el correo «Crea una contraseña nueva para …» desde `no-responder@edugrid.mx`. Revisa también spam.
4. Abre la liga y crea la contraseña: entras a la escuela y las demás sesiones se cierran.
5. Abre la misma liga otra vez: debe decir «La liga para crear una contraseña nueva no es válida o ya venció. Pide otra.»
6. La liga vence a los **30 minutos** y solo sirve la más reciente que se pidió.

## 5. Si el correo no llega

Entra a `/plataforma` → **Registro de errores** y busca los renglones de `POST /api/cuenta/recuperar`. Cada fallo trae folio, estado,
código y diagnóstico (sin el correo de la persona, la liga ni la llave):

| Código | Diagnóstico | Qué hacer |
| --- | --- | --- |
| `RESEND_llave_ausente` | Falta `RESEND_API_KEY` | Agrégala en Vercel y haz redeploy. |
| `RESEND_remitente_invalido` | `EDUGRID_CORREO_REMITENTE` mal escrito | Usa `EDUGRID <no-responder@edugrid.mx>`. |
| `RESEND_validation_error` (403) con «domain is not verified» | Dominio sin verificar | Revisa los registros DNS del paso 1 y pulsa **Verify** en Resend. |
| `RESEND_validation_error` / `RESEND_invalid_api_key` con «API key» | Llave inválida o sin permiso de envío | Crea una llave con **Sending access** y reemplázala en Vercel. |
| `RESEND_invalid_from_address` (422) | Remitente rechazado | El remitente debe ser del dominio verificado. |
| `RESEND_rate_limit_exceeded` (429) | Límite de envíos | Espera o revisa el plan de Resend. |
| `RESEND_sin_conexion` | Sin conexión con Resend | Revisa [status.resend.com](https://status.resend.com). |

En **Resend → Emails** también se ve cada envío con su estado (entregado, rebotado, marcado como spam).

## Pruebas automáticas

`scripts/prueba-mensaje-65.ts` (dentro de `npm run prueba:api`) simula Resend sin salir a internet y revisa:
envío correcto, dominio sin verificar, llave inválida, remitente rechazado o inválido, llave ausente, liga vencida,
liga reutilizada (también con dos peticiones a la vez), respuesta idéntica exista o no la cuenta y el bloque `correo` de `/api/salud`.

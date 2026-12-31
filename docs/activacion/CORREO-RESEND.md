# Correo con Resend — referencia de verificación

**Estado: listo.** `edugrid.mx` quedó **verificado en Resend el 15 de diciembre de 2026**. El remitente es
`no-responder@edugrid.mx` y la recuperación de contraseña se probó de punta a punta. En `/api/salud`, `correo.listo` es `true`.

Esta página ya no es un paso pendiente: sirve para **comprobar** que sigue bien y para saber qué mirar si algún día falla.
El paso a paso original (registros DNS, llave y remitente) está en [docs/CORREO-RESEND.md](../CORREO-RESEND.md).

## Comprobar en 1 minuto

1. **edugrid.mx/plataforma → Activación → Correo (Resend)** debe decir **Listo**, con «Dominio que envía: edugrid.mx».
2. **edugrid.mx/api/salud** → bloque `correo`: `"llave": "presente"`, `"remitente": "configurado"` (o `"por-omision"`),
   `"dominioRemitente": "edugrid.mx"`, `"listo": true`.
3. **resend.com → Domains → edugrid.mx**: estado **Verified** (verde). Los tres registros (MX y TXT de `send`, TXT de
   `resend._domainkey`) en verde.

## Lo que el servidor puede y no puede saber

- El servidor sabe si hay llave (`RESEND_API_KEY`) y si el remitente es válido. **No** puede saber si el dominio sigue
  verificado: eso solo lo sabe Resend. Si alguien borra un registro DNS, el panel seguirá en «Listo» y los correos fallarán.
- Por eso cada fallo de envío deja un renglón en **/plataforma → Registro de errores** con código `RESEND_…`
  (sin destinatario ni liga). Si ves `RESEND_validation_error` con «domain is not verified», revisa el paso 3 de arriba.

## Si el panel dice «Pendiente» o «Revisar»

| El panel dice | Pantalla | Qué tocar |
| --- | --- | --- |
| Pendiente: «modo demo» | Vercel → edugrid → Settings → Environment Variables | Revisa que `RESEND_API_KEY` exista en **Production**. Si la borraron, crea una en Resend → API Keys con **Sending access** y agrégala (Sensitive). **Redeploy**. |
| Revisar: «no es una dirección válida» | Vercel → Settings → Environment Variables | Edita `EDUGRID_CORREO_REMITENTE` a `EDUGRID <no-responder@edugrid.mx>` (o bórrala: ese es el valor por omisión). **Redeploy**. |

## No hace falta

- Volver a verificar el dominio ni tocar los DNS mientras Resend lo marque **Verified**.
- Cambiar la llave: solo si se filtra (créala nueva, reemplázala en Vercel, Redeploy, y borra la vieja en Resend).

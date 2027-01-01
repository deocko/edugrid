# Activación de la operación (Mensaje 74)

Cinco piezas de EDUGRID dependen de pasos que solo se hacen a mano en paneles externos (Resend, Cloudflare, Vercel,
Neon y GitHub). El código de todas ya está en `main`; esta carpeta dice **qué pantalla abrir y qué tocar** en cada una.

> 🔒 Ninguna llave, contraseña ni cadena de conexión va en el código, en un PR, en un issue, en un correo ni en un chat.
> Solo se pegan en Vercel o en GitHub → Secrets, y se guardan en tu gestor de contraseñas.

## Dónde ver el estado en vivo

**edugrid.mx/plataforma** → entra con tu segundo factor → pestaña **Activación**.

Cada pieza muestra uno de cuatro estados, lo que falta (paso por paso) y la liga a su guía:

| Estado | Qué significa |
| --- | --- |
| **Listo** | Funciona; no hay nada que hacer. |
| **Pendiente** | Falta el paso manual. |
| **En espera** | Ya está configurado; falta que el sistema lo compruebe (la primera copia o el primer respaldo). |
| **Revisar** | Está a medias o algo falló: corrige la variable que dice el panel. |

Cada vez que una pieza **cambia** de estado queda una entrada en **Bitácora** (`activacion-correo`, `activacion-copia-externa`,
`activacion-push`, `activacion-respaldos`, `activacion-base-pruebas`), con el estado y una frase. Nunca lleva valores de variables,
llaves, direcciones ni correos. El cron diario y cada vez que abres la pestaña revisan los cambios; si nada cambió, no se escribe nada.

`/api/salud` (público) trae además `activacion: { listos, total, estados }`, solo con el estado de cada pieza.

## Estado al 16 de diciembre de 2026 y orden sugerido

| # | Pieza | Estado | Guía |
| --- | --- | --- | --- |
| 1 | Correo (Resend) | **Listo**: `edugrid.mx` verificado el 15 de diciembre; recuperación de contraseña probada. | [CORREO-RESEND.md](CORREO-RESEND.md) (referencia) |
| 2 | Respaldos automáticos (cron) | Pendiente si falta `CRON_SECRET` (sin él no corren en producción). | [RESPALDOS-CRON.md](RESPALDOS-CRON.md) |
| 3 | Copia de respaldos en Cloudflare R2 | Pendiente: en la pantalla **Activate R2**, antes de crear el bucket. | [R2.md](R2.md) |
| 4 | Notificaciones push (VAPID) | Pendiente: faltan las 3 variables y el redeploy. | [VAPID.md](VAPID.md) |
| 5 | Base de pruebas separada | El código ya detiene las vistas previas sin base propia. Pendiente: rama `preview` en Neon y variables por entorno en Vercel. | [BASE-PRUEBAS.md](BASE-PRUEBAS.md) |

El orden importa poco, pero conviene el **2 antes que el 3**: la copia a R2 se hace al respaldar, y sin cron no hay respaldo diario.
Cada paso termina con **Redeploy**; puedes juntar varias variables y hacer un solo redeploy al final.

## Detalle técnico (referencia)

Las guías técnicas de cada módulo siguen en `docs/`: [CORREO-RESEND.md](../CORREO-RESEND.md), [RESPALDOS-R2.md](../RESPALDOS-R2.md)
(retención, alertas y restauración), [PUSH-VAPID.md](../PUSH-VAPID.md) (renovación de suscripciones) y
[GUIA-VERCEL-NEON.md](../GUIA-VERCEL-NEON.md).

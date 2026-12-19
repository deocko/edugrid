# Activar los respaldos automáticos (CRON_SECRET) — pantalla por pantalla

**Para qué:** que el respaldo automático de cada escuela (diario o semanal, según lo programe la escuela) corra solo. Vercel llama a `/api/cuenta/respaldo-automatico` todos los días
a las 08:00 UTC (02:00 hora del centro). En producción esa ruta **exige** `CRON_SECRET`: sin él responde 401 y **no se respalda nada**.

**Tiempo:** 5 minutos. **Necesitas:** acceso a Vercel y a GitHub, y una terminal con `openssl`.

> 🔒 `CRON_SECRET` es un secreto: va solo en Vercel (Sensitive), en GitHub → Secrets y en tu gestor de contraseñas.

---

## Pantalla 1 · Generar el secreto (tu terminal)

1. ```sh
   openssl rand -hex 32
   ```
2. Guárdalo en tu gestor de contraseñas («EDUGRID CRON_SECRET»).

## Pantalla 2 · Vercel

`vercel.com` → **Bluedatagrid** → **edugrid** → **Settings** → **Environment Variables** → **Add New**:

3. **Key:** `CRON_SECRET` · **Value:** el del paso 1 · **Environments:** solo **Production** · **Sensitive** → **Save**.
4. **Deployments** → el último de **Production** → **⋯** → **Redeploy**.
5. Revisa que el cron esté registrado: **Settings → Cron Jobs** debe listar `/api/cuenta/respaldo-automatico` (`0 8 * * *`) y
   `/api/cuenta/suscripcion-avisos`. Si la página dice que los cron jobs están deshabilitados, actívalos ahí.

## Pantalla 3 · GitHub (respaldo cada hora y monitoreo)

El flujo **Salud de producción** revisa `/api/salud` cada 15 minutos y, si tiene el secreto, también dispara los respaldos pendientes
cada hora (así no dependen solo de la corrida diaria de Vercel).

6. `github.com/deocko/edugrid` → **Settings** → **Secrets and variables** → **Actions** → pestaña **Secrets** → **New repository secret**.
7. **Name:** `EDUGRID_CRON_SECRET` · **Secret:** el **mismo** valor del paso 1 → **Add secret**.

## Pantalla 4 · Comprobar

8. **GitHub → Actions → Salud de producción → Run workflow** → al terminar, abre el paso del respaldo: debe responder con
   `escuelas` y sin error 401.
9. **edugrid.mx/plataforma → Activación → Respaldos automáticos** → **Revisar de nuevo**:
   - **En espera** si ninguna escuela tiene encendido el respaldo automático, o si todavía no corre el primero.
   - **Listo** después de la primera corrida, con la fecha del último respaldo y la del **próximo**.
   - Desde el Mensaje 76 el panel no cuenta horas desde el último respaldo: una escuela con respaldo **semanal** pasa
     varios días sin respaldo y está bien. Solo marca **Revisar** si el último respaldo **falló** o si una escuela lleva
     más de 26 horas pasada **su** horario sin respaldarse (**vencido**).
10. **Bitácora** muestra `activacion-respaldos` con el cambio de **[Pendiente]** a **[En espera]** o **[Listo]**, y
    `respaldo-automatico-<estado>` (admin `sistema:respaldos`) cada vez que el respaldo cambia entre **Al día**, **Falló**,
    **Vencido**, **Sin programar** y **Sin registro aún**. La escriben el cron y `/api/salud`, así que un vencimiento queda
    anotado aunque el cron haya dejado de correr. Sin escuelas, motivos técnicos, correos ni secretos.

## Cómo se lee en /api/salud

`monitoreo.respaldos.estado` es `al-dia`, `fallo`, `vencido`, `sin-programar` o `sin-registro`, con `texto`, `programadas`
(escuelas con el respaldo encendido) y `proximo` (el horario más cercano, UTC). `fallo` y `vencido` también suben
`alertasCriticas`, y eso pone en rojo **Salud de producción**. `horasDesdeUltimo` es solo informativo.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| Pendiente: «Sin CRON_SECRET…» | Falta el paso 3 en **Production**, o falta el Redeploy. |
| El paso de GitHub responde 401 | `EDUGRID_CRON_SECRET` no es igual a `CRON_SECRET`. Vuelve a pegarlo (paso 7). |
| Revisar: «Vencido: N escuela(s) no se respaldó/respaldaron en su horario» | Vercel → **Deployments → Logs**, filtra `respaldo-automatico`. 401 = `CRON_SECRET` distinto; si no aparece nada a las 08:00 UTC, revisa el paso 5. |
| Revisar: «Falló el último respaldo automático de N escuela(s)» | **/api/salud** con el token de monitoreo (`EDUGRID_TOKEN_SALUD`) dice qué escuela y el motivo. |
| Han pasado días sin respaldo pero dice **Listo** | Es lo esperado con respaldo semanal: mira **Próximo respaldo programado**. Si esa fecha pasa y no corre, a las 26 h cambia a **Vencido**. |
| El cron de GitHub responde `escuelas: 0` | A ninguna escuela le toca todavía (no es error). La que toca, la respalda. |

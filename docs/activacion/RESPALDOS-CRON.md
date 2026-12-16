# Activar los respaldos automáticos (CRON_SECRET) — pantalla por pantalla

**Para qué:** que el respaldo diario de cada escuela corra solo. Vercel llama a `/api/cuenta/respaldo-automatico` todos los días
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
   - **En espera** justo después: todavía no hay respaldo automático registrado (lo normal si ninguna escuela tenía uno pendiente).
   - **Listo** después de la primera corrida, con la fecha del último respaldo.
10. **Bitácora** muestra `activacion-respaldos` con el cambio de **[Pendiente]** a **[En espera]** o **[Listo]**.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| Pendiente: «Sin CRON_SECRET…» | Falta el paso 3 en **Production**, o falta el Redeploy. |
| El paso de GitHub responde 401 | `EDUGRID_CRON_SECRET` no es igual a `CRON_SECRET`. Vuelve a pegarlo (paso 7). |
| Revisar: «N escuela(s) no se respaldaron en su horario» | Vercel → **Deployments → Logs**, filtra `respaldo-automatico`. Si no aparece nada a las 08:00 UTC, revisa el paso 5. |
| Revisar: «El último respaldo de N escuela(s) falló» | **/api/salud** con el token de monitoreo (`EDUGRID_TOKEN_SALUD`) dice qué escuela y el motivo. |

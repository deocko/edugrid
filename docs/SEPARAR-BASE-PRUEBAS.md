# Separar la base de pruebas de la de producción (Mensajes 30, 60 y 74)

Hoy las vistas previas de Vercel (Preview) y producción pueden compartir la misma base de Neon: una prueba en una
vista previa podría tocar datos reales de escuelas y familias. El código ya trae la guarda (una vista previa que
apunte a la base de producción se niega a conectarse) y la manera de comprobarlo (`/api/salud` → `base`), pero la
separación solo existe cuando se hacen estos pasos en **Neon** y **Vercel**.

> 🔒 **Una cadena de conexión (`postgresql://…`) es una contraseña.** Solo se pega en Vercel. Nunca en el chat, en
> GitHub, en un PR ni en un archivo. El **endpoint** `ep-…` (sin usuario ni contraseña) no es secreto.

## Estado actual (15 de diciembre de 2026)

**Pendiente.** Sin `EDUGRID_BASE_PRODUCCION` no se puede comprobar la separación: `/api/salud` dice
`base.separacion: "sin-comprobar"` y **/plataforma → Activación → Base de pruebas separada** dice **Pendiente**.
El PR #58 (Mensaje 60), que vuelve obligatoria la variable en las vistas previas, sigue detenido por estos pasos.

**Orden:** haz las pantallas 1 a 6 **antes** de fusionar el PR #58. Con #58 fusionado, una vista previa sin
`EDUGRID_BASE_PRODUCCION` responde 503 (`base-sin-comprobar`); si la variable ya está, no se interrumpe nada.

## Pantalla por pantalla

### Pantalla 1 · Neon: identificar la rama de producción

1. **console.neon.tech** → proyecto **edugrid** → **Branches**.
2. En otra pestaña: **vercel.com** → proyecto **edugrid** → **Settings → Environment Variables** → `DATABASE_URL`
   → el ojo para ver el valor **de Production**. No lo copies a ningún lado: solo fíjate en el host, que empieza con
   `ep-…` (por ejemplo `ep-nombre-123456-pooler.us-east-2.aws.neon.tech`). Lo que importa es `ep-nombre-123456`
   (sin `-pooler`).
3. En Neon, abre cada rama → **Computes** (o la vista general de la rama): muestra su endpoint `ep-…`. La rama cuyo
   endpoint coincide es **producción**. Esa rama **no se toca** en ninguno de los pasos siguientes.
4. Anota el endpoint de producción, por ejemplo `ep-nombre-123456`. Es el valor de `EDUGRID_BASE_PRODUCCION`.

### Pantalla 2 · Neon: crear la rama de pruebas

1. **Branches → Create branch** (en algunas cuentas, **New branch**).
2. **Name:** `preview`.
3. **Parent branch:** la de producción (pantalla 1).
4. **Include data:** **Schema only** (sin datos: ninguna familia, alumno ni pago de producción viaja a pruebas). Si
   la opción no aparece, crea la rama de todos modos y vacíala: EDUGRID crea las tablas solo en la primera visita.
   *No uses «Current data»: copiaría datos personales a un entorno de pruebas.*
5. **Create branch**.
6. En la rama `preview` → **Connect** → copia la cadena **pooled** (empieza con `postgresql://`) directo a Vercel en
   la pantalla 4. Anota su endpoint `ep-…`: debe ser **distinto** del de producción.

### Pantalla 3 · Vercel: `DATABASE_URL` de producción solo en Production

1. **vercel.com** → proyecto **edugrid** → **Settings → Environment Variables**.
2. En `DATABASE_URL` (la de producción) → **⋯ → Edit**.
3. En **Environments** deja marcado **solo Production**. Quita **Preview** y **Development**. No cambies el valor.
4. **Save**.

### Pantalla 4 · Vercel: `DATABASE_URL` de pruebas en Preview y Development

1. **Add New** (o **Add Environment Variable**).
2. **Key:** `DATABASE_URL`.
3. **Value:** la cadena de la rama `preview` (pantalla 2).
4. **Environments:** **Preview** y **Development** (no Production).
5. **Sensitive:** activado.
6. **Save**. Debe haber dos `DATABASE_URL`: una solo en Production y otra solo en Preview/Development.

### Pantalla 5 · Vercel: `EDUGRID_BASE_PRODUCCION` en los tres entornos

1. **Add New**.
2. **Key:** `EDUGRID_BASE_PRODUCCION`.
3. **Value:** el endpoint de producción de la pantalla 1, por ejemplo `ep-nombre-123456` (sin `-pooler`, sin
   `postgresql://`, sin usuario ni contraseña).
4. **Environments:** **Production**, **Preview** y **Development**.
5. **Save**. No hace falta marcarla Sensitive (no es secreta), pero no pasa nada si lo haces.

### Pantalla 6 · Redeploy

1. **Deployments** → el último despliegue de **Production** → **⋯ → Redeploy**.
2. **Deployments** → el último despliegue **Preview** (por ejemplo, el del PR #58) → **⋯ → Redeploy**.

### Pantalla 7 · Comprobar

1. **Producción:** `https://edugrid.mx/api/salud` → `base`:
   - `entorno: "production"` y `separacion: "produccion"`.
   - Anota la `huella`.
   - **/plataforma → Activación → Volver a revisar:** *Base de pruebas separada* pasa de **Pendiente** a
     **Por verificar** (producción ya sabe cuál es su base; falta ver la vista previa).
2. **Vista previa:** Vercel → **Deployments** → el Preview redeployado → **Visit**, y agrega `/api/salud`:
   - `entorno: "preview"` y `separacion: "separada"`.
   - `huella` **distinta** de la de producción.
   - Si la vista previa pide iniciar sesión en Vercel, es la protección de despliegues: entra con tu cuenta.
3. **Prueba cruzada:** en la vista previa registra una escuela de prueba («Escuela Preview M74 DEMO»). En producción
   intenta entrar con ese correo: debe decir que no existe. Y al revés: una cuenta de producción no entra en la
   vista previa.
4. Con esto se puede fusionar el PR #58. Después, cada vista previa que no cumpla se detiene sola con 503.

| Lo que ves en `/api/salud` | Qué significa | Qué hacer |
| --- | --- | --- |
| `separacion: "sin-comprobar"` | Falta `EDUGRID_BASE_PRODUCCION` en ese entorno | Pantalla 5 y Redeploy |
| `separacion: "produccion-no-coincide"` (en producción) | `EDUGRID_BASE_PRODUCCION` no es el endpoint de la base que usa producción | Revisa la pantalla 1: el valor debe ser el `ep-…` de la rama de producción, sin `-pooler` |
| 503 «apunta a la base de PRODUCCIÓN» (en la vista previa) | La vista previa sigue con la cadena de producción | Pantallas 3 y 4: `DATABASE_URL` de producción solo en Production |
| Misma `huella` en producción y vista previa | Las dos usan la misma base | Pantallas 3 y 4 |

## Qué ve el panel

**/plataforma → Activación → Base de pruebas separada** lee `base` del entorno donde corre el panel:

- **Pendiente:** falta `EDUGRID_BASE_PRODUCCION` (no se puede comprobar).
- **Por verificar:** producción identificada; falta mirar `/api/salud` de una vista previa (paso 2 de la pantalla 7).
  Desde producción no se puede abrir la vista previa por ti: está detrás de la protección de Vercel.
- **Listo:** el panel abierto en una vista previa confirma que su base es distinta.
- **Con error:** `EDUGRID_BASE_PRODUCCION` no coincide con producción, falta `DATABASE_URL`, o una vista previa se
  detuvo por apuntar a producción.

Cada cambio de estado queda en la bitácora del panel (`activacion-…`).

**Servidor propio** (`npm run servidor`, VPS): la misma guarda aplica. Sin `EDUGRID_ENTORNO` el servidor cuenta como
desarrollo; uno que SÍ es producción se arranca con `EDUGRID_ENTORNO=production`.

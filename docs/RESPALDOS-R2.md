# Copia externa de los respaldos en Cloudflare R2 (Mensajes 66 y 74)

Los respaldos de cada escuela se guardan en la tabla `respaldos`, dentro de Neon. Si se perdiera la base o la cuenta de Neon, se perderían con ella. Por eso cada respaldo (automático, manual, de prueba o «antes de restaurar») se copia además a un almacenamiento de objetos **compatible con S3**. El recomendado es **Cloudflare R2**, que no cobra por descarga.

- **Sin variables:** el respaldo sigue funcionando igual. Su copia externa queda **«pendiente de configurar»**. El aviso se ve en `/api/salud` y queda en la bitácora del panel de la plataforma (`copia-externa-pendiente`).
- **Con variables:** cada respaldo sube `respaldos/<escuela>/<fecha>_<id>.json.gz` y un archivo `.sha256` con su huella. Después se **lee de vuelta** y se comprueba la huella. Si no coincide, la copia cuenta como fallida.
- **Cifrado:** con `EDUGRID_S3_CLAVE_CIFRADO`, cada paquete se cifra en el servidor con **AES-256-GCM** antes de subirlo. Quien entre al bucket sin la clave no puede leer nada. Sin esa variable, la protección es el bucket privado con llaves de acceso mínimas, y `/api/salud` lo dice.

## Estado actual (15 de diciembre de 2026)

**Pendiente.** R2 está en la pantalla **Activate R2** de Cloudflare, con el aviso de facturación de 1 USD, antes de
crear el bucket. `/api/salud` dice `copiaExterna.configurada: false` y el panel `/plataforma` → **Activación** →
*Copia externa (Cloudflare R2)* dice **Pendiente** con el paso exacto. Cuando termines el paso 8 de abajo, ese mismo
panel cambia solo a **Listo** y la bitácora anota `activacion-listo`.

## Pantalla por pantalla

> Ninguna llave se escribe en el código, en un PR, en un issue ni en el chat. El Access Key ID, el Secret Access
> Key y la clave de cifrado solo se pegan en Vercel y en tu gestor de contraseñas.
>
> Cloudflare cambia a veces los nombres de los botones. Si una pantalla no coincide con lo que dice aquí, no
> adivines: detente y revisa antes de aceptar cualquier cobro o permiso.

### Pantalla 1 · Activate R2 (donde estás ahora)

1. **dash.cloudflare.com** → la cuenta de EDUGRID → menú izquierdo **R2 Object Storage** → **Activate R2**.
2. Cloudflare pide un método de pago y muestra el aviso de facturación (hoy: **1 USD**). Lee el monto y el
   concepto **en esa misma pantalla** antes de aceptar. Si lo que aparece es un plan mensual o una suscripción
   en vez de ese aviso, detente: R2 cobra solo por uso y no requiere cambiar de plan.
3. R2 cobra por almacenamiento y operaciones, **no por descarga**, y tiene una cuota mensual sin costo (consulta la
   vigente en la página de precios de R2). La retención de abajo (24 horas + 7 diarias + 4 semanales por escuela)
   mantiene el volumen acotado.
4. Acepta y confirma. Al terminar, R2 Object Storage muestra la lista de buckets (vacía).

Opcional pero recomendado: **Manage Account → Notifications → Add** y crea una alerta de facturación por uso,
si tu cuenta la ofrece, para enterarte de cualquier cargo de R2.

### Pantalla 2 · Create bucket

1. **R2 Object Storage → Create bucket**.
2. **Bucket name:** `edugrid-respaldos` (exacto, en minúsculas).
3. **Location:** *Automatic*. *Si eliges una jurisdicción (por ejemplo EU), el endpoint del paso 4 cambia a
   `https://<cuenta>.eu.r2.cloudflarestorage.com`.*
4. **Default storage class:** *Standard*. No elijas *Infrequent Access*: cobra por recuperar y tiene permanencia
   mínima, y los respaldos se leen de vuelta en cada copia para verificarlos.
5. **Create bucket**.

### Pantalla 3 · El bucket queda privado

1. Abre `edugrid-respaldos` → pestaña **Settings**.
2. **Public access → R2.dev subdomain:** debe decir **Not allowed** / desactivado. Si está permitido, desactívalo.
3. **Custom Domains:** vacío. No conectes ningún dominio.
4. **CORS policy:** vacío. El servidor sube las copias directo, sin navegador.

Nadie debe poder bajar copias sin llaves. La copia además va cifrada (pantalla 5).

### Pantalla 4 · Token de API con el permiso mínimo

1. Regresa a **R2 Object Storage** (la lista de buckets) → **Manage API tokens** (arriba a la derecha; en algunas
   cuentas está en **Account Details → API Tokens → Manage**).
2. **Create Account API token** (no depende de tu usuario; si sales de la cuenta, el token sigue).
3. **Token name:** `edugrid-respaldos-vercel`.
4. **Permissions:** **Object Read & Write**. No uses *Admin Read & Write*: EDUGRID no crea ni borra buckets.
   *Object Read & Write* incluye borrar objetos, que la limpieza por retención necesita.
5. **Specify bucket(s):** **Apply to specific buckets only** → `edugrid-respaldos`.
6. **TTL:** *Forever* (si pones fecha, la copia dejará de funcionar ese día y el panel lo marcará con error).
7. **Create API Token**. La pantalla siguiente muestra **una sola vez**:
   - **Access Key ID** → a tu gestor de contraseñas.
   - **Secret Access Key** → a tu gestor de contraseñas.
   - **Use jurisdiction-specific endpoints for S3 clients:** `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` → anótalo
     (no es secreto). El *Token value* de arriba no se usa.

### Pantalla 5 · Clave de cifrado (en tu computadora)

```sh
openssl rand -base64 48
```

Guarda el resultado en tu gestor de contraseñas **antes** de ponerlo en Vercel. **Sin esta clave, las copias
cifradas no se pueden leer.** Si la pierdes, las copias de R2 ya no sirven, aunque los respaldos de Neon sigan ahí.
Debe tener 32 caracteres o más; si es más corta, la copia queda «pendiente» y el panel dice por qué.

### Pantalla 6 · Variables en Vercel

**vercel.com** → proyecto **edugrid** → **Settings → Environment Variables** → **Add New**. Entorno: solo
**Production**. Si algún día quieres probar en Preview, usa **otro bucket y otro token**, nunca los de producción.
Marca como **Sensitive** las tres llaves.

| Variable | Valor |
| --- | --- |
| `EDUGRID_S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (pantalla 4) |
| `EDUGRID_S3_BUCKET` | `edugrid-respaldos` |
| `EDUGRID_S3_REGION` | `auto` (opcional; es el valor por omisión) |
| `EDUGRID_S3_ACCESS_KEY_ID` | Access Key ID (**Sensitive**) |
| `EDUGRID_S3_SECRET_ACCESS_KEY` | Secret Access Key (**Sensitive**) |
| `EDUGRID_S3_CLAVE_CIFRADO` | la clave de la pantalla 5 (**Sensitive**) |
| `EDUGRID_S3_RETENCION_DIARIAS` | opcional, por omisión `7` |
| `EDUGRID_S3_RETENCION_SEMANALES` | opcional, por omisión `4` |

`CRON_SECRET` ya debe existir (ver [Respaldos diarios (cron)](#respaldos-diarios-cron)); el panel lo revisa.

### Pantalla 7 · Redeploy

**Deployments** → el último despliegue de **Production** → **⋯ → Redeploy**. Sin redeploy, el servidor no ve
las variables nuevas.

### Pantalla 8 · Comprobar

1. **/plataforma → Activación → Volver a revisar.** *Copia externa* debe pasar a **Por verificar** («R2
   configurado; todavía no hay ninguna copia buena»). Si dice **Pendiente** con variables faltantes, revisa sus
   nombres en Vercel y que estén en Production.
2. En la app de una escuela: **Configuración → Respaldo y almacenamiento → Respaldar ahora** (o espera el cron
   diario de las 08:00 UTC).
3. **Activación → Volver a revisar:** **Listo**, «Copias cifradas en R2 al día».
4. `https://edugrid.mx/api/salud` → `copiaExterna`:
   - `configurada: true`, `destino: "Cloudflare R2 · cifrada"` y `proteccion` con «AES-256-GCM».
   - `ultima.at` es la fecha de la última copia buena y `ultima.horas` su antigüedad. `masAtrasada` es la escuela con
     la copia buena más vieja.
   - `activacion.servicios["copia-externa"]: "listo"`.
   - La respuesta pública no muestra llaves, bucket, rutas ni ids de escuela. El detalle por escuela solo aparece con
     `EDUGRID_TOKEN_SALUD`.
5. En Cloudflare → `edugrid-respaldos` → **Objects** deben aparecer `respaldos/<escuela>/…json.gz` y su `.sha256`.
6. **/plataforma → Bitácora:** `activacion-listo` con `[copia-externa]`.

## Retención

Por escuela, en el almacenamiento externo, se conservan:

- todo lo de las **últimas 24 horas**;
- la copia más nueva de cada uno de los **últimos 7 días** con copia;
- la copia más nueva de cada una de las **últimas 4 semanas** (de lunes a domingo, UTC).

Lo demás, con su `.sha256`, se borra solo después de cada copia buena. Si la copia falla, no se borra nada. Los respaldos dentro de Neon conservan su propia regla (los últimos 10 por escuela).

## Alertas

- Si una copia externa **falla** (red, permisos, o la verificación no coincide), hay alerta crítica en la respuesta del cron, en el correo de `EDUGRID_CORREO_ALERTAS` y en la **bitácora del panel de la plataforma** (`copia-externa-fallo`).
- Si una escuela lleva **más de 48 horas** sin copia externa buena, hay alerta crítica (`copia-externa-vencida`) en el cron, en `/api/salud` (y por lo tanto en el flujo «Salud de producción») y en la bitácora.
- Si la copia **no está configurada**, hay un aviso en `/api/salud` y una entrada `copia-externa-pendiente` en la bitácora en cada corrida del cron.

## Respaldos diarios (cron)

Los respaldos dentro de Neon los hace el cron de Vercel `/api/cuenta/respaldo-automatico` (en `vercel.json`, todos
los días a las **08:00 UTC**) para cada escuela cuyo horario ya llegó. En el plan Hobby de Vercel el cron corre una
vez al día; el flujo de GitHub **Salud de producción** (`.github/workflows/salud.yml`) lo dispara además cada hora si
tiene el secreto `EDUGRID_CRON_SECRET`.

| Paso | Dónde |
| --- | --- |
| `CRON_SECRET`: un texto largo al azar (por ejemplo `openssl rand -hex 32`), **Sensitive**, solo Production | Vercel → Settings → Environment Variables |
| El mismo valor como `EDUGRID_CRON_SECRET` | GitHub → repo → Settings → Secrets and variables → Actions → New repository secret |
| Redeploy | Vercel → Deployments |

El panel **/plataforma → Activación → Respaldos automáticos** dice:

- **Con error** si falta `CRON_SECRET` en producción (el cron no se autoriza), si el último respaldo de alguna escuela
  falló (el motivo está en el registro de errores) o si alguna lleva más de 26 horas sin correr en su horario.
- **Por verificar** si todavía no hay respaldos registrados, o si el destino propio de una escuela falla y el
  respaldo quedó solo en EDUGRID.
- **Listo** con la fecha del último respaldo.

## Restauración (probada en `scripts/prueba-mensaje-66.ts`)

La prueba automática (`npm run prueba:api`) hace el ciclo completo contra un bucket S3 simulado. Respalda con cifrado, borra datos, borra **todo el historial de respaldos de la base** (como si Neon lo hubiera perdido), restaura desde la copia de R2 y comprueba que los datos vuelven. Con otra clave de cifrado, no se restaura.

### A. La app funciona, pero el historial o la base de la escuela se dañó

Solo la dirección de la escuela, y solo para su escuela. Antes de restaurar se guarda un respaldo de lo actual.

1. Inicia sesión como administrador de la escuela. En el navegador, abre la consola de desarrollador y copia el token: `JSON.parse(localStorage.getItem('edugrid.sesion')).token`.
2. Lista las copias externas:

   ```sh
   curl -H "Authorization: Bearer $TOKEN" https://edugrid.mx/api/cuenta/respaldo-externa
   ```

3. Restaura la que elijas (la `clave` de la lista):

   ```sh
   curl -X POST -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
     -d '{"clave":"respaldos/<escuela>/<fecha>_<id>.json.gz","confirmacion":"RESTAURAR"}' \
     https://edugrid.mx/api/cuenta/respaldo-restaurar-externa
   ```

   El servidor descifra la copia y exige que su huella sha-256 coincida con la del historial o, si el historial se perdió, con el `.sha256` de junto. Si no coincide, si falta la huella o si la clave de cifrado no corresponde, **no restaura nada**.

### B. Se perdió Neon por completo

1. Crea una base nueva en Neon y apunta `DATABASE_URL` a ella. Las migraciones se aplican solas en la primera petición.
2. Primero intenta la **restauración por fecha de Neon** (*point-in-time*). Recupera también cuentas y contraseñas, que el paquete de respaldo no lleva.
3. Si no se puede, revisa la copia de R2 desde tu computadora, con las mismas variables en tu terminal (nunca las guardes en el repo):

   ```sh
   export EDUGRID_S3_ENDPOINT=… EDUGRID_S3_BUCKET=edugrid-respaldos EDUGRID_S3_ACCESS_KEY_ID=… EDUGRID_S3_SECRET_ACCESS_KEY=… EDUGRID_S3_CLAVE_CIFRADO=…
   npm run copia-externa -- listar <escuela>
   npm run copia-externa -- verificar <escuela>      # baja la más nueva, la descifra y comprueba la huella
   npm run copia-externa -- bajar <clave> escuela.json
   ```

   `escuela.json` trae el manifiesto (escuela, fecha, migración), todas las tablas y los comprobantes.
4. La dirección vuelve a registrar la escuela (o la recreas con el mismo id). Después restaura con el paso A: la copia sigue en R2 y su `.sha256` está junto a ella.

### Rotar llaves

- **Llaves de R2:** crea un token nuevo, cambia las dos variables en Vercel, haz Redeploy y borra el token viejo en Cloudflare.
- **Clave de cifrado:** si la cambias, las copias viejas ya no se pueden leer con la nueva. Antes de cambiarla, baja las que quieras conservar con la clave vieja (`npm run copia-externa -- bajar …`), o espera a que la retención las reemplace (unas 4 semanas). Las copias viejas sin cifrar (de antes del Mensaje 66) se siguen leyendo.

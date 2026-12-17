# Copia externa de los respaldos en Cloudflare R2 (Mensaje 66)

> **Mensaje 74:** el estado en vivo está en **/plataforma → Activación**, y el paso a paso por pantallas en [docs/activacion/R2.md](activacion/R2.md).

Los respaldos de cada escuela se guardan en la tabla `respaldos`, dentro de Neon. Si se perdiera la base o la cuenta de Neon, se perderían con ella. Por eso cada respaldo (automático, manual, de prueba o «antes de restaurar») se copia además a un almacenamiento de objetos **compatible con S3**. El recomendado es **Cloudflare R2**, que no cobra por descarga.

- **Sin variables:** el respaldo sigue funcionando igual. Su copia externa queda **«pendiente de configurar»**. El aviso se ve en `/api/salud` y queda en la bitácora del panel de la plataforma (`copia-externa-pendiente`).
- **Con variables:** cada respaldo sube `respaldos/<escuela>/<fecha>_<id>.json.gz` y un archivo `.sha256` con su huella. Después se **lee de vuelta** y se comprueba la huella. Si no coincide, la copia cuenta como fallida.
- **Cifrado:** con `EDUGRID_S3_CLAVE_CIFRADO`, cada paquete se cifra en el servidor con **AES-256-GCM** antes de subirlo. Quien entre al bucket sin la clave no puede leer nada. Sin esa variable, la protección es el bucket privado con llaves de acceso mínimas, y `/api/salud` lo dice.

## 1. Crear el bucket

1. Entra a **dash.cloudflare.com** → **R2 Object Storage** → **Create bucket**.
2. Nombre: `edugrid-respaldos`. Ubicación: automática. *Si eliges una jurisdicción (por ejemplo, EU), el endpoint cambia: `https://<cuenta>.eu.r2.cloudflarestorage.com`.*
3. Deja el bucket **privado**: sin dominio público y sin `r2.dev` activado. Nadie debe poder bajar copias sin llaves.

## 2. Llaves de acceso mínimas

1. En **R2 Object Storage** → **Account Details** → **API Tokens** → **Manage**.
2. **Create Account API token** (no depende de tu usuario).
3. Permiso **Object Read & Write**, **solo para el bucket `edugrid-respaldos`**. No uses *Admin*: no hace falta crear ni borrar buckets. *Read & Write* incluye borrar objetos, y la limpieza por retención lo necesita.
4. Crea el token y copia en ese momento el **Access Key ID** y el **Secret Access Key** (el secreto no se vuelve a mostrar). Guárdalos en tu gestor de contraseñas, **nunca en el código ni en un chat**.
5. Anota el **endpoint**: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (el Account ID aparece en la misma página).

## 3. Clave de cifrado

En tu computadora:

```sh
openssl rand -base64 48
```

Guarda el resultado en tu gestor de contraseñas **antes** de ponerlo en Vercel. **Sin esta clave, las copias cifradas no se pueden leer.** Si la pierdes, las copias de R2 ya no sirven, aunque los respaldos de Neon sigan ahí. Debe tener 32 caracteres o más. Si es más corta, la copia queda «pendiente» y el motivo aparece en `/api/salud`.

## 4. Variables en Vercel

Vercel → proyecto **edugrid** → **Settings → Environment Variables**, para **Production**. Si quieres probar en Preview, usa **otro bucket y otras llaves**, nunca las de producción. Marca todas las llaves como **Sensitive**.

| Variable | Valor |
| --- | --- |
| `EDUGRID_S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `EDUGRID_S3_BUCKET` | `edugrid-respaldos` |
| `EDUGRID_S3_REGION` | `auto` (en R2; en AWS S3, la región del bucket) |
| `EDUGRID_S3_ACCESS_KEY_ID` | Access Key ID (**Sensitive**) |
| `EDUGRID_S3_SECRET_ACCESS_KEY` | Secret Access Key (**Sensitive**) |
| `EDUGRID_S3_CLAVE_CIFRADO` | la clave del paso 3 (**Sensitive**) |
| `EDUGRID_S3_RETENCION_DIARIAS` | opcional, por omisión `7` |
| `EDUGRID_S3_RETENCION_SEMANALES` | opcional, por omisión `4` |
| `CRON_SECRET` | si aún no está: un texto largo al azar. Sin él, el cron de respaldos no se autoriza en producción. |

Luego **Redeploy** de producción.

## 5. Comprobar que funciona

1. En la app, en «Configuración → Respaldo y almacenamiento», toca **Respaldar ahora**. Si no, espera al cron diario (08:00 UTC).
2. Abre `https://edugrid.mx/api/salud` y revisa `copiaExterna`:
   - `configurada: true`, `destino: "Cloudflare R2 · cifrada"` y `proteccion` con «AES-256-GCM».
   - `ultima.at` es la fecha de la última copia buena y `ultima.horas` su antigüedad. `masAtrasada` es la escuela con la copia buena más vieja.
   - `monitoreo.respaldos.ultimo` y `horasDesdeUltimo` son los del último respaldo, con o sin copia externa.
   - La respuesta pública no muestra llaves, bucket, rutas ni ids de escuela. El detalle por escuela solo aparece con `EDUGRID_TOKEN_SALUD`.
3. En R2 → `edugrid-respaldos` deben aparecer `respaldos/<escuela>/…json.gz` y su `.sha256`.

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

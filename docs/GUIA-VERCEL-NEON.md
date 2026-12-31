# Publicar EDUGRID en Vercel con la base de datos de Neon

Guía paso a paso, pensada para hacerse desde el celular. Toma unos 10 minutos.

Al terminar tendrás EDUGRID en una dirección de Vercel (algo como `edugrid-xxxx.vercel.app`) guardando los datos en tu base de Neon, rama **dev**. Lo que cambie una persona lo verá otra desde cualquier dispositivo.

> 🔒 **La cadena de conexión es una contraseña.** Solo se pega en Vercel, en la variable `DATABASE_URL`. Nunca en el chat, en GitHub, en un correo ni en un archivo. Si alguna vez se filtra, ve a Neon → tu proyecto → **Roles** → **Reset password** y pega la nueva en Vercel.

---

## Parte 1 · Ten a la mano la cadena de la rama dev

Ya la guardaste en tu gestor de contraseñas. Si necesitas copiarla otra vez:

1. Entra a **console.neon.tech** y abre el proyecto **edugrid**.
2. Toca el botón **Connect**.
3. En **Branch** elige **dev** (no production).
4. Copia la cadena completa. Empieza con `postgresql://` y termina con `sslmode=require` (o parecido).

## Parte 2 · Crear el proyecto en Vercel

1. Entra a **vercel.com** y toca **Sign Up** → **Continue with GitHub**. Usa tu cuenta `deocko`. El plan **Hobby** (gratis) alcanza.
   - Si te pide nombre de equipo, puedes poner **BlueDataGrid**.
2. Toca **Add New…** → **Project**.
3. En **Import Git Repository** busca **edugrid**.
   - Si no aparece, toca **Adjust GitHub App Permissions** (o **Configure GitHub App**), elige **Only select repositories** → **deocko/edugrid** → **Save**, y regresa.
4. Toca **Import** junto a **edugrid**.
5. En la pantalla **Configure Project**:
   - **Project Name:** `edugrid`
   - **Framework Preset:** debe decir **Vite** (sale solo). Si no, elígelo.
   - **Root Directory:** déjalo como está (`./`).
   - **Build and Output Settings:** no cambies nada.
6. Abre **Environment Variables** y agrega una:
   - **Key:** `DATABASE_URL`
   - **Value:** pega la cadena de la rama **dev**.
   - Toca **Add**.
7. Toca **Deploy** y espera a que termine.

> El primer despliegue sale de la rama `main`, que todavía está vacía (el código está en los PR de cada mensaje), así que **falla con «vite: command not found»**. Es normal. La versión con base de datos es la de la Parte 3.

## Parte 3 · Abrir la versión con base de datos

1. En GitHub abre el pull request **«Mensaje 9: base de datos Neon»**. Vercel deja un comentario con el enlace **Visit Preview**. Tócalo.
   - También lo encuentras en Vercel → proyecto **edugrid** → **Deployments**: el de la rama `claude/edugrid-mensaje-9-base-de-datos`.
   - Si no aparece ninguno de esa rama, avísame y lo vuelvo a disparar.
2. **Revisa la conexión:** a esa dirección agrégale `/api/salud` al final, por ejemplo `https://edugrid-git-claude-edugrid-mensaje-9-….vercel.app/api/salud`. Debe decir:
   - `"ok": true` y `"mensaje": "EDUGRID está conectado a la base de datos."`
   - `"aislamiento": "Row Level Security por escuela"` (o «Filtro por escuela…», que también protege)
   - `"students": 64` en registros.
3. **Abre la app** (la dirección sin `/api/salud`). Hasta abajo de la pantalla de inicio debe decir **«Datos: Base de datos en línea»**.
4. **Pruébala:** entra como Familia → **Mi perfil** → cambia el teléfono → **Guardar cambios**. Abre la misma dirección en otro celular o computadora: el teléfono nuevo ya está ahí.
5. En Neon → proyecto **edugrid** → rama **dev** → **Tables** verás las tablas que se crearon solas: `escuelas`, `students`, `payments`, `grade_records`… Cada una tiene la columna `school_id`.

La primera vez tarda unos segundos más: es cuando se crean las tablas y se cargan los datos DEMO.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| «Falta configurar DATABASE_URL en Vercel» | Vercel → **Settings** → **Environment Variables** → agrega `DATABASE_URL`. Luego **Deployments** → los tres puntos del último → **Redeploy**. |
| «No se pudo conectar con la base de datos» | Revisa que la cadena esté completa (sin espacios al inicio o al final) y que sea de la rama **dev**. Corrígela en Environment Variables y haz **Redeploy**. |
| Te pide iniciar sesión en Vercel al abrir el enlace | Es la protección de las versiones de prueba: solo tú las ves. Para que otras personas entren: **Settings** → **Deployment Protection** → apaga **Vercel Authentication**. |
| La pantalla de inicio dice «Datos: Local (demo en este navegador)» | Estás en GitHub Pages o en el despliegue de `main`, no en el del mensaje 9. |
| Aparece «No se guardó el cambio» | Se perdió la conexión o falló el servidor. El cambio no se guardó; inténtalo de nuevo. |

## Separar la vista previa de producción (Mensaje 30) — antes de la segunda escuela

Hoy `DATABASE_URL` tiene **la misma cadena en Production y en Preview**: una prueba en una vista previa puede tocar datos reales. El código ya se protege (una vista previa que apunte a la base de producción **se niega a conectarse** y `/api/salud` dice qué base usa cada entorno), pero la separación solo existe cuando haces estos pasos:

**En Neon** (console.neon.tech → proyecto **edugrid** → **Branches**)

1. Averigua cuál rama usa hoy Vercel: en Vercel → **Settings → Environment Variables** → `DATABASE_URL` → el ojo para ver el valor. El host empieza con `ep-…` (por ejemplo `ep-nombre-123456-pooler.us-east-2…`). En Neon, cada rama muestra su endpoint `ep-…` en **Branches → (rama) → Computes**. La rama que coincida es la que tiene los datos de hoy: **esa es producción** y no se toca.
2. Para la vista previa usa la **otra** rama (la `dev` o la `production`, la que NO tenga los datos de hoy) o crea una nueva: **Branches → New branch**, nombre `preview`, rama madre la de producción. Si Neon ofrece **Schema only**, elígelo (la vista previa queda vacía, sin copias de datos de familias). Una rama nueva vacía también sirve: EDUGRID crea las tablas solo en la primera visita.
3. En esa rama de vista previa toca **Connect** y copia su cadena (empieza con `postgresql://`). Anota también su endpoint `ep-…` y el de producción (el endpoint no es secreto; la cadena sí).

**En Vercel** (proyecto **edugrid** → **Settings → Environment Variables**)

4. Edita `DATABASE_URL`: deja la cadena de **producción** marcada **solo en Production** (quita la palomita de Preview y Development).
5. **Add New** → `DATABASE_URL` → pega la cadena de la **vista previa** → marca **solo Preview** (y Development si lo usas) → **Sensitive** → Save.
6. **Add New** → `EDUGRID_BASE_PRODUCCION` → el endpoint de producción, por ejemplo `ep-nombre-123456` (sin `-pooler`, sin contraseña) → marca **Production y Preview** → Save. Con esto, si algún día la vista previa vuelve a apuntar a producción, no arranca.
7. **Deployments** → los tres puntos del último despliegue de Production → **Redeploy**; y lo mismo con una vista previa.

**Comprobar** (toma 3 minutos)

8. Abre `/api/salud` en producción y en la vista previa. En `base` verás `separacion: "produccion"` en producción y `separacion: "separada"` en la vista previa, con **huellas distintas**. Si la vista previa dice `"sin-comprobar"`, falta el paso 6.
9. En la vista previa registra una escuela de prueba (por ejemplo «Escuela Preview M30»). En producción intenta entrar con ese correo: debe decir que no existe. Y al revés: una cuenta de producción no entra en la vista previa.
**Servidor propio** (`npm run servidor`, VPS o computadora): la misma guarda aplica. Si no dices nada, el servidor se considera de desarrollo y con la base de producción responde 503. Un servidor que SÍ es producción se arranca con `EDUGRID_ENTORNO=production`.

10. En el log de Vercel (**Deployments → Functions / Logs**) cada arranque escribe una línea `[edugrid-base] entorno=… base=ep-…/neondb huella=… separacion=…`. Nunca escribe la cadena ni la contraseña.

## Copia de los respaldos fuera de Neon (Mensaje 30)

Los respaldos de cada escuela viven en la tabla `respaldos`, dentro de Neon: si se perdiera la base, se perderían con ella. Desde el Mensaje 30 cada respaldo (manual, automático, de prueba o «antes de restaurar») se copia además a **Cloudflare R2** (compatible con S3). Mientras no lo configures, el respaldo sigue funcionando y su copia externa queda **«pendiente de configurar»** (se ve en `/api/salud`).

1. En **dash.cloudflare.com** → **R2 Object Storage** → **Create bucket** → nombre `edugrid-respaldos`, ubicación automática.
2. **R2 → Manage API tokens → Create API token** → permiso **Object Read & Write**, solo para ese bucket. Copia el **Access Key ID**, el **Secret Access Key** y el **endpoint** (`https://<cuenta>.r2.cloudflarestorage.com`).
3. En Vercel → **Environment Variables**, para **Production** (y si quieres probar, otras llaves y otro bucket para **Preview**):

| Variable | Valor |
| --- | --- |
| `EDUGRID_S3_ENDPOINT` | `https://<cuenta>.r2.cloudflarestorage.com` |
| `EDUGRID_S3_BUCKET` | `edugrid-respaldos` |
| `EDUGRID_S3_REGION` | `auto` (en R2; en AWS S3, la región del bucket) |
| `EDUGRID_S3_ACCESS_KEY_ID` | la Access Key ID (**Sensitive**) |
| `EDUGRID_S3_SECRET_ACCESS_KEY` | la Secret Access Key (**Sensitive**) |
| `EDUGRID_CORREO_ALERTAS` | tu correo (o varios separados por coma): recibe el aviso si un respaldo automático falla o no corre en su horario. Usa Resend (`RESEND_API_KEY`); sin Resend, el aviso queda en el log y en `/api/salud`. |

4. **Redeploy**. En «Configuración → Respaldo y almacenamiento» toca **Respaldar ahora** y revisa en R2 que aparezca `respaldos/<escuela>/<fecha>_<id>.json.gz`.

**Mensaje 66:** la guía completa y vigente (cifrado, retención diaria y semanal, alertas, restauración probada) está en [`docs/RESPALDOS-R2.md`](RESPALDOS-R2.md). **Retención:** desde el Mensaje 66 se conservan la copia más nueva de cada uno de los **últimos 7 días** y una por **semana** de las últimas 4 (más todo lo de las últimas 24 horas).

**Restaurar desde la copia externa:** `GET /api/cuenta/respaldo-externa` lista las copias de la escuela y `POST /api/cuenta/respaldo-restaurar-externa` con `{ "clave": "…", "confirmacion": "RESTAURAR" }` restaura (solo el administrador, solo su escuela; antes guarda un respaldo de lo actual). La huella sha-256 es **obligatoria**: se compara con la del historial o, si la base se perdió, con el archivo `.sha256` que se guarda junto a cada copia; si no coincide o no hay huella, no se restaura. El paquete trae los datos y los comprobantes de la escuela; las cuentas y contraseñas no viajan en él (para perder Neon completo, Neon tiene además su propia restauración por fecha).

## Monitoreo y alertas (Mensaje 30)

- **`/api/salud`** trae: migración vigente y esperada, **versión desplegada** (commit), la **base** de este entorno (huella y separación), la **copia externa** de respaldos, el **monitoreo** (escuelas medidas, mediana y máximo de `/api/datos`, último respaldo automático, fallidos y atrasados) y las **alertas**. Sin datos personales. El detalle por escuela solo aparece con el token: agrega en Vercel `EDUGRID_TOKEN_SALUD` (un texto largo al azar, 16+ caracteres, **Sensitive**) y abre `/api/salud?token=<ese texto>`.
- Cada respuesta de `/api/datos` trae el encabezado **`Server-Timing`** con su tiempo y tamaño (se ve en las herramientas del navegador → Red). Cada 5 minutos por escuela se guarda la última medición.
- **La app avisa** «Hay una versión nueva. Recarga para usarla.» cuando se publica otra versión (compara su versión con `/version.json`).
- **Alerta externa:** el flujo **Salud de producción** de GitHub Actions (`.github/workflows/salud.yml`) revisa `/api/salud` cada 15 minutos desde fuera de Vercel. Si no responde, tarda más de 5 s, dice `ok: false` o hay alertas críticas (un respaldo que falló o no corrió), el flujo falla y **GitHub te manda un correo**. Para activarlo (solo corre desde `main`, después de fusionar; **mientras falte la variable, el flujo falla** para que no parezca que se está monitoreando): GitHub → repositorio → **Settings → Secrets and variables → Actions** → pestaña **Variables** → `EDUGRID_URL_SALUD` = `https://<tu-dominio>/api/salud`. Opcionales en **Secrets**: `EDUGRID_TOKEN_SALUD` (el mismo de Vercel) y `EDUGRID_CRON_SECRET` (el `CRON_SECRET` de Vercel: así los respaldos automáticos pendientes corren cada hora y no solo una vez al día). Revisa que en tu perfil de GitHub → **Settings → Notifications → Actions** esté activado «Notify me for failed workflows only». Para probarlo: **Actions → Salud de producción → Run workflow**; con una URL equivocada debe fallar y llegarte el correo.
- `EDUGRID_DATOS_LENTO_MS` (opcional, por omisión 3000): a partir de cuántos milisegundos `/api/datos` cuenta como lento en las alertas.

## Variables opcionales

Solo si las necesitas, en **Settings → Environment Variables**:

| Variable | Valor | Para qué |
| --- | --- | --- |
| `EDUGRID_PERMITIR_REINICIO` | `no` | Que nadie pueda usar «Restablecer datos demo». |
| `EDUGRID_SEMILLA_DEMO` | `no` | Que una base vacía no se llene con los datos de ejemplo. |
| `EDUGRID_ESCUELA` | p. ej. `montesol` | Escuela que atiende este despliegue (por omisión `demo`). |
| `EDUGRID_BASE_PRODUCCION` | el endpoint `ep-…` de la base de producción | Guarda del Mensaje 30: una vista previa que apunte a esa base se niega a conectarse. No es secreto (no lleva contraseña). |

### Cuentas reales y correos (Mensaje 10)

| Variable | Valor | Para qué |
| --- | --- | --- |
| `RESEND_API_KEY` | la llave de Resend (márcala **Sensitive**) | Mandar de verdad los correos de invitación y de recuperar contraseña. Sin ella, EDUGRID **no envía nada** y queda en modo demo: lo registra en el log (sin la liga), las invitaciones muestran su liga en pantalla (solo fuera de Production) y la recuperación de contraseña **nunca** la muestra. |
| `EDUGRID_CORREO_REMITENTE` | p. ej. `EDUGRID <no-responder@tudominio.mx>` | Remitente de los correos. Debe ser de un dominio verificado en Resend. Si falta, se usa `onboarding@resend.dev`, que solo entrega al correo dueño de la cuenta de Resend (sirve para probar). |
| `EDUGRID_URL_APP` | p. ej. `https://app.tudominio.mx` | Dirección que llevan las ligas de los correos. Si no se pone, se usa la del sitio que hizo la petición. |
| `EDUGRID_CONTACTO` | un correo o una liga | A dónde lleva el botón «Contactar para contratar» cuando termina la prueba. |
| `EDUGRID_SIMULAR_PRUEBA` | `si` | Muestra «Solo pruebas: terminar la prueba» en el tablero. En las versiones Preview ya aparece solo; nunca lo actives en Production. |
| `VITE_RECAPTCHA_SITE_KEY` | la clave **de sitio** de reCAPTCHA v3 (pública) | Protege «Registrar escuela» y la aceptación de invitaciones. Se lee al **construir** la app: después de ponerla, vuelve a desplegar. Sin ella no se carga Google y nada se bloquea (modo demo). Con ella aparece el sello de reCAPTCHA abajo a la derecha en esas dos pantallas. |
| `RECAPTCHA_SECRET` | la clave **secreta** de reCAPTCHA v3 (márcala **Sensitive**) | El servidor la usa para preguntar a Google y exige `success` y una calificación (score) de 0.5 o más; si no, responde 400 y no crea nada. Sin ella el servidor acepta sin verificar (modo demo). Pon las **dos** variables juntas. |

| `VITE_VAPID_PUBLIC_KEY` | la **Public Key** VAPID (pública) | Notificaciones push en el celular (Mensaje 28). Se lee al **construir** la app y también la usa el servidor: después de ponerla, vuelve a desplegar. |
| `VAPID_PRIVATE_KEY` | la **Private Key** VAPID (márcala **Sensitive**) | Firma cada push. Nunca va en el código, en el PR ni en el chat. |
| `VAPID_SUBJECT` | `mailto:contacto@edugrid.mx` | Contacto que Google, Apple y Mozilla ven en cada push. |

**Llaves VAPID (push):** en cualquier computadora con Node corre `npx web-push generate-vapid-keys`; muestra «Public Key» y «Private Key». Pon las tres variables en **Production** y **Preview** y vuelve a desplegar. Si falta cualquiera, el push queda **apagado** sin romper nada: Configuración → Notificaciones lo dice, las notificaciones de la campana siguen igual y `/api/salud` dice cuál falta (`push: "apagado (faltan VAPID_PRIVATE_KEY)"` y `pushDiagnostico`). Si cambias las llaves, cada dispositivo se vuelve a suscribir solo la próxima vez que abran la app. Pasos completos y prueba en teléfono: [PUSH-VAPID.md](PUSH-VAPID.md).

Las contraseñas se guardan solo como hash (scrypt) en la tabla `usuarios`; los tokens de sesión, invitación y recuperación, solo como huella (sha-256). Ninguna llave va en el código.

## Más adelante

- **Rama production de Neon:** ahora que hay inicio de sesión real, cuando entren datos de una escuela de verdad, en Vercel se pone la cadena de **production** solo para el entorno **Production**, con `EDUGRID_SEMILLA_DEMO=no`. La rama **dev** se queda para pruebas.
- **Cambiar de hosting:** la API es Node estándar. Si después prefieres un VPS con Coolify o Dokploy, se usa `npm run build:servidor` y `npm run servidor` con la misma `DATABASE_URL`, sin reescribir nada.
- **Archivos** (fotos, tareas, recibos): irán a un almacenamiento de archivos (R2/S3), no a la base de datos.

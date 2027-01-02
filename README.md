# EDUGRID — Administra tu Escuela

**La gestión escolar, en un solo lugar.**

Marca EDUGRID publicada en la Gaceta del IMPI el 14 de diciembre de 2026 (expediente 3759698, clase 42), en trámite: no se usa ® hasta la concesión.

🌐 Sitio en vivo: https://edugrid.mx

EDUGRID es una plataforma web de gestión escolar para escuelas en México, públicas y privadas, de educación inicial a superior (maternal, kínder, primaria, secundaria, preparatoria y universidad). Esta es la **primera versión demo**: funciona completa en el navegador con datos ficticios del **Colegio Demo EDUGRID**.

> ⚠️ **DEMO.** Todos los alumnos, familias, docentes, pagos y facturas son inventados. Las facturas no tienen validez fiscal.

## Qué incluye

| Módulo | Para quién | Qué hace |
| --- | --- | --- |
| **EDUGRID Admin** | Dirección y administración | Indicadores, inscripción de alumnos con consentimiento del tutor, edición y baja de alumnos y docentes, asignación de docente por materia y grupo, boleta en PDF, ciclos, trimestres, grados, grupos y materias, matriz de permisos y bitácora. |
| **Academy** | Docentes | Pase de lista por grupo, captura de calificaciones por grupo y materia con cierre de periodo, tareas y horario. |
| **Family** | Familias | Calificaciones (con boleta en PDF), asistencia, tareas, horario, pagos, estado de cuenta, avisos y calendario de **sus hijos únicamente**. |
| **Student** | Alumnos | Horario, tareas, calificaciones y avisos. En primaria la vista es más sencilla. |
| **Connect** | Todos | Avisos institucionales (escuela, nivel o grupo) y mensajes de grupo con acuse de lectura. |
| **Pay** | Administración y familias | Conceptos (inscripción, colegiatura, otros), cargos por alumno, colegiatura masiva del mes, registro de pagos (efectivo, transferencia, tarjeta; solo registro), adeudos, estado de cuenta y recordatorios. |
| **CFDI** | Administración | Facturas CFDI 4.0 en **modo demo** (XML + PDF con marca DEMO), cancelación con motivo, configuración del emisor y adaptador PAC listo para conectar un PAC real. |

## Giro de la institución y progreso (Mensajes 125 y 126)

- Tres niveles: un giro principal (obligatorio), giros complementarios y especialidades y servicios. La modalidad (presencial, en línea…) y el nivel educativo van aparte. Se elige al registrarse y se cambia en Configuración → Giro, con bitácora. Sin giro guardado, la escuela es de Educación escolar y nada cambia.
- Todo vive en `escuelas.data.giro` (sin migración). `src/lib/giro.ts` tiene las reglas de cada categoría; `src/lib/catalogoGiros.ts`, los nombres, subgiros y especialidades. Para agregar un giro: su renglón en `REGLAS` y su ficha en `CATALOGO`, con su inglés. Las claves ya publicadas no se renombran ni se quitan.
- Los giros guardados en el Mensaje 125 no llevan `v: 2` y conservan sus palabras hasta que la institución pida las nuevas.
- Las pantallas se escriben una sola vez, en escolar. `src/lib/vocabulario.ts` cambia las palabras (grupo → equipo, docente → entrenador) justo antes de verse en pantalla, PDF, correo y aviso al celular. Lo que escribió la escuela no cambia.
- «Progreso» existe solo en los giros que avanzan por niveles o módulos: quien enseña registra, la escuela valida y hasta entonces lo ven la familia y el alumnado. Se guarda en la tabla `avances`, con RLS por escuela.
- En la demo, el giro se cambia en Configuración, en «Más» o en el perfil, y solo vale en ese navegador.

## Comunicación escuela-familia

- **Credencial QR:** cada alumno tiene una credencial QR (Familia → QR, o Alumno → Mi credencial QR). El QR solo lleva un código opaco, sin nombre ni datos personales. La dirección puede generar una credencial nueva si se pierde.
- **Entradas y salidas:** la dirección (Admin → Entradas y salidas) o la docente (Escanear QR, solo sus grupos) escanean con la cámara o escriben el código. La primera lectura del día es la entrada y la siguiente, la salida. Una segunda lectura en menos de un minuto no se duplica.
- **Avisos al momento:** cada entrada y salida llega a la familia como notificación (campana), queda en «Día a día» del alumno y en el calendario.
- **Novedades con foto:** la docente envía a la familia cómo va su hija o hijo (llegó bien, comió bien, logro del día…) con foto opcional. La foto se reduce en el navegador y solo la ven su familia, sus docentes y la dirección.
- **Chat:** conversaciones privadas entre cada docente y las familias de sus grupos, con acuse «Visto».
- **Admin:** Familias (alta de mamá, papá o tutor con uno o varios hijos), Aulas (cupo y grupo que la ocupa) y Clases (materias, docentes y horario sin empalmes). Avisos sigue en Connect.

> En la demo pública las notificaciones aparecen solo dentro de la app. Con una cuenta real, cada persona puede activar las notificaciones push en su celular (Configuración → Notificaciones). El push se enciende con tres variables VAPID en Vercel; mientras falten, queda apagado sin romper nada y `/api/salud` dice cuál falta. Pasos y prueba en teléfono: [docs/PUSH-VAPID.md](docs/PUSH-VAPID.md).

## Inicio de sesión y alta de escuelas

- **Iniciar sesión** (pantalla de inicio): correo y contraseña. La contraseña solo viaja a la API y se guarda como hash; «Olvidé mi contraseña» manda una liga que vence en 1 hora.
- **Registrar mi escuela** (`#/registro-escuela`): 4 pasos (Escuela, Administrador, Cargar datos desde Excel —opcional—, Resumen). La escuela queda con **30 días de prueba**; al vencer se muestra «Tu prueba terminó».
- **Excel** en Alumnos, Docentes y Familias: «Descargar plantilla» e «Importar Excel» con vista previa y errores por fila antes de confirmar. Las columnas están en `src/lib/importar.ts` (las usan la plantilla y el importador).
- **Invitaciones**: cada persona dada de alta con correo recibe una liga para crear su contraseña. Una cuenta por correo y **una invitación por correo**: si el correo ya tiene una invitación pendiente (como familia o como alumno), el perfil nuevo se agrega a esa misma invitación. Alumnos, Docentes y Familias muestran su lista de invitaciones con estado **Pendiente / Aceptada / Expirada** y un botón «Reenviar» (liga nueva, 7 días más).
- **Correo**: con `RESEND_API_KEY` se envía de verdad por Resend (remitente `EDUGRID_CORREO_REMITENTE`; si falta, `EDUGRID <no-responder@edugrid.mx>`, que entrega solo con edugrid.mx verificado en Resend). Sin la llave, modo demo: no se envía nada, se registra en el log del servidor (sin ligas) y las invitaciones muestran su liga en pantalla fuera de producción. **Recuperar contraseña nunca muestra la liga**: siempre responde «Si el correo existe, recibirás una liga para restablecer tu contraseña», con el mismo tiempo mínimo exista o no la cuenta; la liga sirve una vez y vence a los 30 minutos. Si el correo no sale, el motivo queda en el registro de errores de /plataforma y /api/salud dice si el correo está configurado. Pasos para verificar el dominio: [docs/CORREO-RESEND.md](docs/CORREO-RESEND.md).
- **IA del campus**: apagada y sin proveedor contratado. Sin `EDUGRID_IA_LLAVE` no aparece en ninguna pantalla; condiciones para encenderla, variables y cómo probarla sin llave: [docs/IA-CAMPUS.md](docs/IA-CAMPUS.md).
- **Términos y reCAPTCHA** (Mensaje 23): crear escuela o crear cuenta desde una invitación pide marcar «He leído y acepto los términos y condiciones y el aviso de privacidad» (páginas `/terminos` y `/aviso-privacidad`, borradores pendientes de revisión legal); el servidor guarda la fecha y la versión (`TERMINOS_VERSION` en `src/lib/legal.ts`). reCAPTCHA v3 invisible con `VITE_RECAPTCHA_SITE_KEY` (navegador) y `RECAPTCHA_SECRET` (servidor); sin ellas, modo demo. Las pantallas de acceso tienen interruptor ES/EN (`src/lib/idioma.ts`).
- **Exportar** en Alumnos, Docentes, Familias, Calificaciones y Pagos (adeudos): baja un .xlsx con las columnas y los filtros de la lista.
- **Niveles**: tablero, filtros y Ciclos y grupos muestran solo los niveles que atiende la escuela. Al importar alumnos, la vista previa avisa qué grupos se van a crear antes de confirmar.
- Todo esto necesita el servidor (Vercel o `npm run servidor`); en GitHub Pages solo existe la demo.

## Cuentas demo

No hay contraseñas. En la pantalla de inicio toca **Ver demo** y elige **Entrar como Administrador / Docente / Familia / Alumno** y, si quieres, la cuenta:

| Perfil | Cuenta sugerida | Qué ve |
| --- | --- | --- |
| Administrador | Mtra. Patricia Ruiz (Dirección general) | Todo |
| Docente | Carmen Escobedo Salinas · 4° de primaria A (titular) | Solo sus grupos |
| Familia | Laura Ortega Salinas (2 hijos: Regina en 4° de primaria A y Mateo en 2° de primaria A) | Solo sus hijos |
| Alumno | Alumno de 4° de primaria (vista sencilla) o de secundaria/prepa | Solo lo suyo |

El botón **Restablecer datos demo** (en «Ver demo») pide confirmación y vuelve a cargar los datos de ejemplo. La demo simula que hoy es **martes 24 de noviembre de 2026**.

## Cómo correrlo en tu computadora

Necesitas Node.js 22 o más reciente.

```bash
npm install
npm run dev        # abre http://localhost:5173/edugrid/
```

Otros comandos:

```bash
npm run build      # revisa tipos y genera dist/
npx tsc --noEmit   # revisión de tipos
npm run lint       # lint sin advertencias
npm run preview    # sirve dist/ en http://localhost:4173/edugrid/
npm run seed       # regenera los datos demo (src/data/seed.json) con la factura CFDI-DEMO-1
```

QA visual (requiere Playwright instalado):

```bash
npm run build && npx vite preview --port 4173 &
node scripts/qa.mjs            # 390/768/1024/1440 px, claro y oscuro, contraste AA, tablas, redacción, permisos
node scripts/consistencia.mjs  # mismos datos en todas las vistas (Mateo, asistencia, horario, tareas, avisos...)
node scripts/e2e.mjs           # flujo completo: inscripción → pago → factura demo
node scripts/e2e-comunicacion.mjs  # QR con cámara simulada, novedades con foto, chat, familias, aulas y clases (requiere ffmpeg)
node scripts/e2e-fotos-colores.mjs # foto del alumno y colores de materias en todas las pantallas (requiere ffmpeg)
node scripts/e2e-marca.mjs         # marca de cada escuela: logo, colores, «by EDUGRID», PDF y lugares de entrada
node scripts/e2e-tarjeta.mjs       # tarjeta virtual de la familia: solo tarjetas de prueba, se gira, pago de un cargo
QA_MARCA=montesol node scripts/qa.mjs  # QA completo con la marca de una escuela de ejemplo aplicada
```

## Despliegue en GitHub Pages

El flujo `.github/workflows/deploy.yml` revisa tipos, lint, la prueba de la API y el build en cada PR, y publica en GitHub Pages al hacer merge a `main`. En el repositorio activa **Settings → Pages → Source: GitHub Actions**. La app se publica en `https://<usuario>.github.io/edugrid/`.

## Tecnología

- React 19 + Vite + TypeScript estricto + Tailwind CSS 4 + React Router (rutas con `#` para que funcionen en Pages).
- PWA: manifiesto, íconos y service worker para abrir sin conexión.
- **Sin CDNs en tiempo de ejecución**: ni Google Fonts ni librerías externas; todo va dentro de la app (fuente del sistema, íconos SVG propios, jsPDF empaquetado). Funciona igual en WiFi y en datos móviles.
- Mobile-first: navegación inferior en celular y tableta, barra lateral en escritorio. Modo claro, oscuro o según el dispositivo.

## Datos: en el navegador o en la base de datos (Neon)

La interfaz solo habla con el contrato `EdugridRepository` (`src/data/repository.ts`). Hay dos adaptadores y la app elige sola:

| Dónde corre | Adaptador | Dónde quedan los datos |
| --- | --- | --- |
| GitHub Pages / `npm run dev` | `LocalStorageRepository` | En el navegador de cada persona (demo) |
| Vercel, o el servidor Node (`npm run servidor`) | `ApiRepository` (`src/data/apiAdapter.ts`) | En Postgres (Neon), por la API `/api` |

La pantalla de inicio dice cuál se está usando («Datos: …»).

**API** (`api/`): dos rutas, `/api/datos` (GET trae todo; POST guarda un cambio) y `/api/salud` (revisa la conexión). La lógica está en `api/_lib/` y es Node estándar (`Request` → `Response`): los archivos `api/datos.ts` y `api/salud.ts` son solo la envoltura para Vercel, y `servidor/index.ts` la sirve igual en un VPS (Coolify, Dokploy) sin reescribir nada.

**Base de datos**: al primer uso la API crea las tablas (migraciones en `api/_lib/esquema.ts`, registradas en `edugrid_migraciones`) y, si la escuela no tiene datos, carga la semilla DEMO. Hay una tabla por cada tipo de `src/data/types.ts` (`students`, `payments`, `grade_records`…) con `school_id`, `id`, `data` (jsonb) y `actualizado`, más la tabla `escuelas` con la configuración de cada una.

**Aislamiento por escuela**: todas las tablas llevan `school_id` desde el inicio. Cada consulta filtra por la escuela y, además, Postgres lo hace cumplir con Row Level Security (`force row level security`, rol `edugrid_app`): sin escuela fijada no se ve nada y una escuela no puede leer ni escribir filas de otra. `/api/salud` dice qué protección está activa. Por ahora la escuela sale de `EDUGRID_ESCUELA` (por omisión `demo`); con el inicio de sesión real saldrá de la cuenta de la persona.

Variables del servidor (solo en el hosting, nunca en el código):

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión de Neon (obligatoria) |
| `EDUGRID_BASE_PRODUCCION` | Endpoint `ep-…` de la base de producción (obligatoria): una vista previa sin ella o con la base de producción responde 503. Ver [docs/BASES-PRUEBAS-PRODUCCION.md](docs/BASES-PRUEBAS-PRODUCCION.md) |
| `EDUGRID_ENTORNO` | Solo fuera de Vercel: `production`, `preview` o `development` (por omisión) |
| `EDUGRID_ESCUELA` | Escuela que atiende este servidor (opcional, `demo`) |
| `EDUGRID_SEMILLA_DEMO=no` | No cargar los datos de ejemplo en una base vacía |
| `EDUGRID_PERMITIR_REINICIO=no` | Apagar «Restablecer datos demo» |
| `EDUGRID_ORIGENES` | Dominios extra que pueden llamar a la API (por ejemplo `https://deocko.github.io`) |

Pruebas sin Neon ni internet (Postgres en memoria con PGlite):

```bash
npm run prueba:api                         # API, migraciones, aislamiento entre escuelas y RLS
npm run build:servidor && npm run servidor # app + API en http://localhost:3000
node scripts/e2e-base-datos.mjs            # con el servidor anterior: la app guarda y lee de la base
# Inicio de sesión (Mensaje 10) y correcciones del Mensaje 11, con un buzón local en archivo para leer los correos:
EDUGRID_SIMULAR_PRUEBA=si EDUGRID_BUZON=qa-output/buzon.jsonl npm run servidor
EDUGRID_BUZON=qa-output/buzon.jsonl node scripts/e2e-login.mjs
node scripts/e2e-mensaje-11.mjs              # capturas en qa-output/m11/
```

Las fotos se guardan por ahora dentro de los datos; más adelante irán a un almacenamiento de archivos (R2/S3).

Guía para publicar en Vercel paso a paso: [docs/GUIA-VERCEL-NEON.md](docs/GUIA-VERCEL-NEON.md). Separar la base de pruebas de la de producción: [docs/BASES-PRUEBAS-PRODUCCION.md](docs/BASES-PRUEBAS-PRODUCCION.md).

## Permisos y datos de menores

- Matriz obligatoria (`src/lib/permissions.ts`, visible en **Admin → Permisos**): Dirección ve todo; Docente solo sus grupos; Papá/Mamá solo sus hijos; Alumno solo lo suyo.
- Todas las consultas de alumnos pasan por `src/lib/scope.ts`. Si alguien intenta abrir datos que no le corresponden, ve “No tienes acceso” y el intento queda en la bitácora.
- Bitácora de accesos (inicios de sesión, consultas de expedientes y estados de cuenta) y de cambios.
- Aviso de privacidad visible desde el inicio y el menú; la inscripción exige el consentimiento del tutor y las familias sin consentimiento lo pueden otorgar desde su portal.

## Facturación CFDI 4.0: cómo funciona de verdad

En esta versión **el CFDI es solo demostración**. Para facturar de verdad hay que saber tres cosas:

1. **El timbrado no se hace directo con el SAT.** Se hace a través de un **PAC** (Proveedor Autorizado de Certificación) autorizado por el SAT. El PAC valida el XML, le pone el folio fiscal (UUID) y lo reporta al SAT.
2. **La escuela necesita su CSD vigente.** El Certificado de Sello Digital (archivos `.cer` y `.key` con su contraseña) se tramita ante el SAT y es distinto de la e.firma.
3. **Se necesita un contrato con un PAC**, que entrega las credenciales de su servicio.

Qué ya está listo en el código:

- `src/cfdi/xml.ts` arma el XML CFDI 4.0 (ingreso, PUE, IVA exento para servicios educativos, complemento de instituciones educativas **IEDU** con nombre, CURP, nivel y RVOE del alumno).
- `src/cfdi/pdf.ts` genera la representación impresa en PDF con marca de agua **DEMO**.
- `src/cfdi/pac.ts` define la interfaz `PacAdapter` con `timbrar`, `cancelar` y `consultar`. Hoy se usa `DemoPacAdapter` (no se conecta a nada). Para un PAC real se implementa esa misma interfaz llamando a **un servidor propio** (por ejemplo una función de Supabase) que guarde el CSD y las llaves del PAC cifradas. **Nunca** se deben poner credenciales en el navegador ni en este repositorio.
- La pantalla **Facturación → Configuración** guarda solo datos públicos del emisor (RFC, razón social, régimen, CP, serie). Los campos del CSD están deshabilitados en la demo.

## Marca

Paleta del Manual de Identidad v2.0: marino `#101D32`, azul eléctrico `#1769D2`, cian `#35C5D9`, nube `#F3F6FA`, blanco `#FFFFFF`, texto `#243247`. En claro, el fondo general es «Brisa turquesa» `#E6F4F7` (turquesa grisáceo tenue derivado del cian) y las tarjetas van en `#F9FBFD`. El menú lateral es sólido y contrasta con el tema (tokens `--c-menu*`, calculados en `src/lib/menuColor.ts`): marino `#101D32` en modo claro y `#F9FBFD` en modo oscuro. Cada escuela lo cambia en Marca → «Color del menú»: «Contraste», «Según el tema» o «Color propio». El logotipo (`src/brand/Logo.tsx`, `public/logo.svg`) no se recolorea: en modo oscuro se muestra sobre una placa blanca.

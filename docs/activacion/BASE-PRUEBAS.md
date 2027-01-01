# Separar la base de pruebas de la de producción — pantalla por pantalla

**Para qué:** que ninguna vista previa (Preview) de Vercel —la de cada PR— toque la base de producción. Las vistas previas aplican
migraciones y crean escuelas de prueba; con la base compartida, lo harían sobre datos reales.

**Qué hace el código (Mensajes 30 y 60):** una vista previa se **detiene** (503) sin mandar ni una consulta a la base si apunta a la
base de producción **o si falta `EDUGRID_BASE_PRODUCCION`** y no puede comprobarlo. Producción nunca se detiene por esto; sin la
variable, `/api/salud` marca una **alerta crítica** y el flujo «Salud de producción» de GitHub queda en rojo.

> ⚠️ **Orden:** haz estos pasos **antes** de fusionar el PR del Mensaje 60 (#58). No dependen de él. Si lo fusionas primero, la app en
> producción sigue funcionando igual, pero el monitor queda en rojo (con correo de GitHub) y todas las vistas previas responden 503
> hasta que termines.

**Tiempo:** unos 15 minutos. **Necesitas:** acceso a Neon y a Vercel.

> 🔒 Las **cadenas de conexión** (`postgresql://…`) son contraseñas: se pegan **solo** en Vercel. El **endpoint** `ep-…` no lleva
> usuario ni contraseña y sí puede anotarse.

---

## Pantalla 1 · Identificar la base de producción (Vercel)

1. `vercel.com` → **Bluedatagrid** → **edugrid** → **Settings** → **Environment Variables** → busca `DATABASE_URL`.
2. Fíjate en qué **Environments** tiene marcados (hoy probablemente Production **y** Preview: ese es el problema).
3. Toca el ojo de la de **Production** y mira **solo el host**: empieza con `ep-`, por ejemplo `ep-nombre-123456-pooler.us-east-2.aws.neon.tech`.
   Anota solo `ep-nombre-123456` (**sin** `-pooler` ni lo que sigue). No copies la cadena a ningún lado.
   - Si la variable está guardada como **Sensitive**, Vercel ya no deja ver su valor. Entonces: **Deployments** → el último de
     **Production** → **Logs** (Runtime Logs) → busca `edugrid-base`. La línea dice `entorno=production base=ep-…/neondb`: ese `ep-…` es.

## Pantalla 2 · Crear la rama de pruebas (Neon)

`console.neon.tech` → proyecto **edugrid**.

4. **Branches** → abre cada rama → pestaña **Computes**: la que tenga el `ep-…` del paso 3 es **producción**. No la toques.
5. **Branches** → **New branch**:
   - **Name:** `preview`
   - **Parent branch:** la de producción.
   - **Include data:** elige **Schema only** (nace con las tablas, **sin** datos de familias). Si tu plan no lo ofrece, crea la rama
     vacía: EDUGRID crea las tablas en la primera visita.
   - Si ya existe una rama de pruebas (por ejemplo `dev`), puedes usarla solo si su `ep-…` **no** es el del paso 3 y no tiene datos reales.
   - ⚠️ No uses una copia con datos («Current data» / «Head»): llevaría datos personales reales a las vistas previas.
   - **Create branch**.
6. En la rama `preview` → **Connect** → base `neondb` → copia la cadena. Vas a pegarla directo en el paso 9.

## Pantalla 3 · Variables por entorno (Vercel)

`vercel.com` → **edugrid** → **Settings** → **Environment Variables**:

7. `DATABASE_URL` actual (la de producción) → **⋯ → Edit** → en **Environments** deja **solo Production** → **Save**.
8. Si existía otra `DATABASE_URL` para Preview con la cadena de producción, bórrala (**⋯ → Remove**).
9. **Add New** → **Key** `DATABASE_URL` → **Value** la cadena del paso 6 → **Environments** solo **Preview** → **Sensitive** →
   **Save**. (Solo si usas `vercel dev`: agrega otra igual para **Development**; Vercel no permite marcar esa como Sensitive.)
10. **Add New** → **Key** `EDUGRID_BASE_PRODUCCION` → **Value** el endpoint del paso 3 (`ep-nombre-123456`, sin `postgresql://`, sin
    `-pooler`, sin contraseña) → **Environments** **Production, Preview y Development** → **Save**. Un texto que no sea un endpoint
    (por ejemplo `production`) cuenta como si faltara.
11. **Deployments** → el último de **Production** → **⋯ → Redeploy**. Luego haz Redeploy de la vista previa de un PR abierto (por ejemplo
    el #58 o el #62) para que tome las variables nuevas.

## Pantalla 4 · Comprobar

12. **edugrid.mx/plataforma → Activación → Base de pruebas separada** → **Revisar de nuevo** → **Listo**
    («Producción usa la base que indica EDUGRID_BASE_PRODUCCION»). Anota la **huella** que muestra.
13. Abre `/api/salud` en la **vista previa** del PR (`https://edugrid-git-<rama>-bluedatagrid.vercel.app/api/salud`):
    `base.entorno: "preview"`, `base.separacion: "separada"` y una `huella` **distinta** de la de producción.
    El host solo se muestra con el token de monitoreo (`EDUGRID_TOKEN_SALUD`): la página es pública.
14. Prueba cruzada: registra en la vista previa una escuela de prueba («Escuela Preview DEMO»). En producción, ese correo no debe existir.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| Panel: **Pendiente** «Sin EDUGRID_BASE_PRODUCCION…» | Falta el paso 10 en **Production**, o el Redeploy. |
| Panel: **Revisar** «Producción usa una base distinta…» | El endpoint del paso 10 no es el de la `DATABASE_URL` de Production. Repite el paso 3. |
| Producción: alerta crítica «Falta EDUGRID_BASE_PRODUCCION en producción…» | Falta el paso 10 en **Production**, o el Redeploy. |
| Vista previa: 503 con `codigo: "base-sin-comprobar"` | Falta el paso 10 en **Preview**, el valor no es un endpoint `ep-…`, o falta el Redeploy de esa vista previa. |
| Vista previa: 503 con `codigo: "base-produccion-en-vista-previa"` | La guarda funcionó: Preview sigue con la cadena de producción. Revisa los pasos 7 a 9 y Redeploy de la vista previa. |
| La vista previa está vacía | Es lo esperado con «Schema only»: carga los datos DEMO o registra una escuela de prueba. |

Detalle técnico (tabla de comportamiento, `/api/salud` y pruebas): [docs/BASES-PRUEBAS-PRODUCCION.md](../BASES-PRUEBAS-PRODUCCION.md).

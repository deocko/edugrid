# Separar la base de pruebas de la de producción — pantalla por pantalla

**Para qué:** que ninguna vista previa (Preview) de Vercel —la de cada PR— toque la base de producción. Las vistas previas aplican
migraciones y crean escuelas de prueba; con la base compartida, lo harían sobre datos reales.

**Qué hace ya el código en `main`:** si una vista previa apunta a la base que dice `EDUGRID_BASE_PRODUCCION`, se **detiene**
(503) sin tocar nada. Sin esa variable no se puede comprobar, y el panel lo marca **Pendiente**. El PR #58 (sin fusionar) además
detendrá las vistas previas que no tengan la variable; los pasos de abajo son los mismos con o sin ese PR.

**Tiempo:** unos 15 minutos. **Necesitas:** acceso a Neon y a Vercel.

> 🔒 Las **cadenas de conexión** (`postgresql://…`) son contraseñas: se pegan **solo** en Vercel. El **endpoint** `ep-…` no lleva
> usuario ni contraseña y sí puede anotarse.

---

## Pantalla 1 · Identificar la base de producción (Vercel)

1. `vercel.com` → **Bluedatagrid** → **edugrid** → **Settings** → **Environment Variables** → busca `DATABASE_URL`.
2. Fíjate en qué **Environments** tiene marcados (hoy probablemente Production **y** Preview: ese es el problema).
3. Toca el ojo de la de **Production** y mira **solo el host**: empieza con `ep-`, por ejemplo `ep-nombre-123456-pooler.us-east-2.aws.neon.tech`.
   Anota solo `ep-nombre-123456` (**sin** `-pooler` ni lo que sigue). No copies la cadena a ningún lado.

## Pantalla 2 · Crear la rama de pruebas (Neon)

`console.neon.tech` → proyecto **edugrid**.

4. **Branches** → abre cada rama → pestaña **Computes**: la que tenga el `ep-…` del paso 3 es **producción**. No la toques.
5. **Branches** → **New branch**:
   - **Name:** `preview`
   - **Parent branch:** la de producción.
   - **Include data:** elige **Schema only** (nace con las tablas, **sin** datos de familias). Si tu plan no lo ofrece, crea la rama
     vacía: EDUGRID crea las tablas en la primera visita.
   - ⚠️ No uses una copia con datos («Current data» / «Head»): llevaría datos personales reales a las vistas previas.
   - **Create branch**.
6. En la rama `preview` → **Connect** → base `neondb` → copia la cadena. Vas a pegarla directo en el paso 9.

## Pantalla 3 · Variables por entorno (Vercel)

`vercel.com` → **edugrid** → **Settings** → **Environment Variables**:

7. `DATABASE_URL` actual (la de producción) → **⋯ → Edit** → en **Environments** deja **solo Production** → **Save**.
8. Si existía otra `DATABASE_URL` para Preview con la cadena de producción, bórrala (**⋯ → Remove**).
9. **Add New** → **Key** `DATABASE_URL` → **Value** la cadena del paso 6 → **Environments** solo **Preview** (y **Development** si usas
   `vercel dev`) → **Sensitive** → **Save**.
10. **Add New** → **Key** `EDUGRID_BASE_PRODUCCION` → **Value** el endpoint del paso 3 (`ep-nombre-123456`, sin `postgresql://`, sin
    `-pooler`, sin contraseña) → **Environments** **Production, Preview y Development** → **Save**.
11. **Deployments** → el último de **Production** → **⋯ → Redeploy**. Luego haz Redeploy de la vista previa de un PR abierto (por ejemplo
    el #58 o el #62) para que tome las variables nuevas.

## Pantalla 4 · Comprobar

12. **edugrid.mx/plataforma → Activación → Base de pruebas separada** → **Revisar de nuevo** → **Listo**
    («Producción usa la base que indica EDUGRID_BASE_PRODUCCION»). Anota la **huella** que muestra.
13. Abre `/api/salud` en la **vista previa** del PR (`https://edugrid-git-<rama>-bluedatagrid.vercel.app/api/salud`):
    `base.entorno: "preview"`, `base.separacion: "separada"` y una `huella` **distinta** de la de producción.
14. Prueba cruzada: registra en la vista previa una escuela de prueba («Escuela Preview DEMO»). En producción, ese correo no debe existir.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| Panel: **Pendiente** «Sin EDUGRID_BASE_PRODUCCION…» | Falta el paso 10 en **Production**, o el Redeploy. |
| Panel: **Revisar** «Producción usa una base distinta…» | El endpoint del paso 10 no es el de la `DATABASE_URL` de Production. Repite el paso 3. |
| Vista previa: 503 «…apunta a la base de PRODUCCIÓN y se detuvo…» | La guarda funcionó: Preview sigue con la cadena de producción. Revisa los pasos 7 a 9 y Redeploy de la vista previa. |
| La vista previa está vacía | Es lo esperado con «Schema only»: carga los datos DEMO o registra una escuela de prueba. |

Detalle técnico: [docs/GUIA-VERCEL-NEON.md](../GUIA-VERCEL-NEON.md) (sección «Separar la vista previa de producción»).

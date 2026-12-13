# Base de pruebas separada de producción (Mensaje 60)

Objetivo: que **ninguna vista previa (Preview) de Vercel toque la base de producción**. Las vistas previas pueden aplicar migraciones y crear escuelas de prueba; si comparten base con producción, lo hacen sobre datos reales.

> 🔒 **Las cadenas de conexión son contraseñas.** Solo se pegan en Vercel, en `DATABASE_URL`. Nunca en el chat, en GitHub, en un correo ni en un archivo. Esta guía **no** las necesita en ningún otro lugar. El endpoint `ep-…` de Neon **no** es secreto (no lleva usuario ni contraseña) y sí puede anotarse.

## Qué hace el código (ya está en el repositorio)

| Entorno | `EDUGRID_BASE_PRODUCCION` | `DATABASE_URL` apunta a… | Resultado |
| --- | --- | --- | --- |
| Preview / Development de Vercel | falta | cualquiera | **Detenido**: 503, código `base-sin-comprobar`. No manda ni una consulta a la base. |
| Preview / Development de Vercel | puesta | la base de producción | **Detenido**: 503, código `base-produccion-en-vista-previa`. No manda ni una consulta a la base. |
| Preview / Development de Vercel | puesta | otra base | Funciona. `/api/salud` → `separacion: "separada"`. |
| Production | puesta | la base de producción | Funciona igual que antes. `separacion: "produccion"`. |
| Production | falta | cualquiera | Funciona igual que antes, **pero** `/api/salud` trae una **alerta crítica** y el flujo «Salud de producción» de GitHub se pone en rojo hasta que la agregues. |
| Production | puesta | otra base | Funciona, con **alerta crítica** «Producción usa una base distinta…». |
| Servidor propio (`npm run servidor`) | — | — | Su entorno sale de `EDUGRID_ENTORNO` (por omisión `development`). Con `EDUGRID_ENTORNO=preview` se comporta como la vista previa de Vercel; un servidor de producción se arranca con `EDUGRID_ENTORNO=production`. Un servidor local de desarrollo sin la variable sigue funcionando (solo avisa en el log). |

La guarda corre **antes** de conectarse: un entorno detenido responde 503 en toda la API (`/api/datos`, `/api/cuenta/*`, `/api/push/*`, `/api/salud`) con un mensaje claro y el campo `codigo`, y no lee ni escribe nada.

`/api/salud` trae ahora, en `base`:

```json
"base": {
  "entorno": "preview",
  "host": "ep-nombre-654321.us-east-2.aws.neon.tech",
  "nombre": "neondb",
  "huella": "3f9c0a1b2d",
  "separacion": "separada"
}
```

- `entorno`: `production`, `preview` o `development`.
- `host`: el host de la base **sin usuario ni contraseña** y sin `-pooler` (el pooler es la misma base).
- `huella`: resumen corto de host + base, útil para comparar de un vistazo.
- `separacion`: `produccion`, `separada`, `sin-comprobar` (solo producción), `produccion-no-coincide` o `bloqueada` (con `codigo` y `motivo`).

## Pasos en Neon (una sola vez, unos 5 minutos)

En **console.neon.tech** → proyecto **edugrid**:

1. **Identifica la base de producción.** En Vercel → proyecto **edugrid** → **Settings → Environment Variables** → `DATABASE_URL` del entorno **Production** → toca el ojo. Fíjate **solo en el host**: empieza con `ep-` (por ejemplo `ep-nombre-123456-pooler.us-east-2.aws.neon.tech`). No copies la cadena a ningún lado.
2. En Neon → **Branches** → abre cada rama → **Computes**: la que muestre ese mismo `ep-…` es **producción**. No la toques. Anota su endpoint sin `-pooler`, por ejemplo `ep-nombre-123456`.
3. **Crea la rama de pruebas** (si ya tienes una `dev` que NO es la de producción, puedes usarla y saltar al paso 4):
   - **Branches → New branch** → nombre `preview`.
   - Rama madre: la de producción.
   - Elige **Schema only** si aparece: la rama nace con las tablas pero **sin datos de familias**. Si no aparece, usa **Head** y después, en esa rama nueva, vacíala desde el **SQL Editor** o crea en su lugar una rama vacía: EDUGRID crea las tablas solo en la primera visita.
   - ⚠️ Una rama con datos copiados de producción contiene datos personales reales: evítalo.
4. En la rama de pruebas toca **Connect**, elige la base `neondb` y copia la cadena (empieza con `postgresql://`). Pégala directamente en Vercel en el paso 6; no la guardes en otro lugar que no sea tu gestor de contraseñas.

## Pasos en Vercel (unos 5 minutos)

En **vercel.com** → proyecto **edugrid** → **Settings → Environment Variables**:

5. Edita `DATABASE_URL` (la de producción) → en **Environments** deja marcado **solo Production** (quita Preview y Development) → **Save**.
6. **Add New** → Key `DATABASE_URL` → Value: la cadena de la rama de pruebas (paso 4) → Environments: **solo Preview** (y **Development** si usas `vercel dev`) → marca **Sensitive** → **Save**.
7. **Add New** → Key `EDUGRID_BASE_PRODUCCION` → Value: el endpoint de producción del paso 2, por ejemplo `ep-nombre-123456` (sin `-pooler`, sin `postgresql://`, sin contraseña) → Environments: **Production, Preview y Development** → **Save**.
   - Es obligatoria: sin ella las vistas previas no arrancan y producción muestra una alerta crítica.
8. **Deployments** → el último de **Production** → los tres puntos → **Redeploy**. Repite con la vista previa de un PR abierto (o empuja un commit) para que tome las variables nuevas.

## Comprobar (3 minutos)

9. Abre `https://edugrid.mx/api/salud`. Debe decir:
   - `"ok": true`
   - `base.entorno: "production"`, `base.host` = el host de producción (paso 2), `base.separacion: "produccion"`
   - Ninguna alerta que mencione `EDUGRID_BASE_PRODUCCION`.
10. Abre `/api/salud` en la vista previa de un PR (por ejemplo `https://edugrid-git-<rama>-bluedatagrid.vercel.app/api/salud`). Debe decir:
    - `"ok": true`
    - `base.entorno: "preview"`, `base.host` = el host de la **rama de pruebas**, `base.separacion: "separada"`
    - Una `huella` **distinta** de la de producción.
11. Si la vista previa responde `503` con `"codigo": "base-sin-comprobar"`, falta el paso 7 en Preview. Si dice `"codigo": "base-produccion-en-vista-previa"`, el paso 5 o 6 no quedó bien: la vista previa sigue con la cadena de producción. En ambos casos `base.host` dice a qué base apunta.
12. Prueba de punta a punta: en la vista previa registra una escuela de prueba (por ejemplo «Escuela Preview M60»). En producción intenta entrar con ese correo: debe decir que no existe. Y al revés: una cuenta de producción no entra en la vista previa.
13. En el log de Vercel (**Deployments → Logs**), cada arranque escribe `[edugrid-base] entorno=… base=ep-…/neondb huella=… separacion=…`. Nunca escribe la cadena ni la contraseña.

## Si algo sale mal

| Lo que ves | Qué hacer |
| --- | --- |
| Vista previa: «…se detuvo para no tocar datos reales: falta EDUGRID_BASE_PRODUCCION…» | Paso 7, marcando **Preview**. Luego **Redeploy** de esa vista previa. |
| Vista previa: «…apunta a la base de PRODUCCIÓN y se detuvo…» | Pasos 5 y 6: Preview debe tener su propia `DATABASE_URL`. **Redeploy**. |
| Producción: alerta «Falta EDUGRID_BASE_PRODUCCION en producción» | Paso 7, marcando **Production**. **Redeploy**. |
| Producción: alerta «Producción usa una base distinta…» | Revisa que `EDUGRID_BASE_PRODUCCION` sea el endpoint de la `DATABASE_URL` de Production (paso 2). |
| La vista previa está vacía | Es lo esperado con una rama «Schema only» o vacía: carga los datos DEMO en la primera visita o registra una escuela de prueba. |

## Pruebas automáticas

`npm run prueba:api` incluye `scripts/prueba-mensaje-60.ts`: comprueba la tabla de arriba, que un entorno detenido no manda ni una consulta a la base (datos, restablecer datos, registro de escuela, sesión y salud), lo que `/api/salud` muestra en cada caso (sin contraseñas ni cadenas) y el servidor real (`npm run servidor`) con `EDUGRID_ENTORNO=preview` y la base de producción.

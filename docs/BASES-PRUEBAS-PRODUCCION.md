# Base de pruebas separada de producción (Mensaje 60)

Objetivo: que **ninguna vista previa (Preview) de Vercel toque la base de producción**. Las vistas previas pueden aplicar migraciones y crear escuelas de prueba; si comparten base con producción, lo hacen sobre datos reales.

> 🔒 **Las cadenas de conexión son contraseñas.** Solo se pegan en Vercel, en `DATABASE_URL`. Nunca en el chat, en GitHub, en un correo ni en un archivo. Esta guía **no** las necesita en ningún otro lugar. El endpoint `ep-…` de Neon **no** es secreto (no lleva usuario ni contraseña) y sí puede anotarse.

## Qué hace el código

| Entorno | `EDUGRID_BASE_PRODUCCION` | `DATABASE_URL` apunta a… | Resultado |
| --- | --- | --- | --- |
| Preview / Development de Vercel | falta o no es un endpoint | cualquiera | **Detenido**: 503, código `base-sin-comprobar`. No manda ni una consulta a la base. |
| Preview / Development de Vercel | puesta | la base de producción | **Detenido**: 503, código `base-produccion-en-vista-previa`. No manda ni una consulta a la base. |
| Preview / Development de Vercel | puesta | otra base | Funciona. `/api/salud` → `separacion: "separada"`. |
| Production | puesta | la base de producción | Funciona igual que antes. `separacion: "produccion"`. |
| Production | falta | cualquiera | Funciona igual que antes, **pero** `/api/salud` trae una **alerta crítica** y el flujo «Salud de producción» de GitHub se pone en rojo hasta que la agregues. |
| Production | puesta | otra base | Funciona, con **alerta crítica** «Producción usa una base distinta…». |
| Servidor propio (`npm run servidor`) | — | — | Su entorno sale de `EDUGRID_ENTORNO` (por omisión `development`). Con `EDUGRID_ENTORNO=preview` se comporta como la vista previa de Vercel; un servidor de producción se arranca con `EDUGRID_ENTORNO=production`. Un servidor local de desarrollo sin la variable sigue funcionando (solo avisa en el log). |

La guarda corre **antes** de conectarse: un entorno detenido responde 503 en toda la API (`/api/datos`, `/api/cuenta/*`, `/api/push/*`, `/api/salud`) con un mensaje claro y el campo `codigo`, y no lee ni escribe nada.

`/api/salud` trae en `base`:

```json
"base": { "entorno": "preview", "huella": "3f9c0a1b2d", "separacion": "separada" }
```

- `entorno`: `production`, `preview` o `development`.
- `huella`: resumen corto de endpoint + base. La de producción y la de la vista previa deben ser **distintas**.
- `separacion`: `produccion`, `separada`, `sin-comprobar`, `produccion-no-coincide` o `bloqueada` (con `codigo` y `motivo`).
- `host` y `nombre` de la base (sin usuario, contraseña ni `-pooler`): **solo** con el token de monitoreo `EDUGRID_TOKEN_SALUD`. La ruta es pública y no muestra a qué servidor se conecta.

En el log de Vercel cada arranque escribe `[edugrid-base] entorno=… base=ep-…/neondb huella=… separacion=…`. Nunca escribe la cadena ni la contraseña.

**Límite de la guarda:** compara con el endpoint que se escribió en `EDUGRID_BASE_PRODUCCION`. Si ese endpoint está mal escrito, la vista previa no puede saberlo; por eso producción revisa el suyo y da alerta crítica «Producción usa una base distinta…». La variable debe tener el **mismo valor** en Production y en Preview.

## Pasos en Neon y Vercel, comprobación y solución de problemas

Están, pantalla por pantalla, en **[docs/activacion/BASE-PRUEBAS.md](activacion/BASE-PRUEBAS.md)** (la misma guía que abre el panel **Plataforma → Activación**).

## Pruebas automáticas

`npm run prueba:api` incluye `scripts/prueba-mensaje-60.ts`: comprueba la tabla de arriba, que un entorno detenido no manda ni una consulta a la base (datos, restablecer datos, registro de escuela, sesión y salud), lo que `/api/salud` muestra en cada caso (sin contraseñas ni cadenas, y el host solo con token) y el servidor real (`npm run servidor`) con `EDUGRID_ENTORNO=preview` y la base de producción.

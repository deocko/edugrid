# Seguridad de EDUGRID (Mensaje 107)

Qué protege la app, dónde está y cómo se prueba. Ninguna medida es absoluta: esto se revisa cada vez que cambia.

| Punto | Dónde vive | Prueba |
| --- | --- | --- |
| Cabeceras (CSP, nosniff, Referrer-Policy, Permissions-Policy, HSTS, embebido) | `vercel.json`; `servidor/index.ts` lee las mismas | `prueba-mensaje-107` (a), `prueba:seguridad-navegador` (a) |
| Límite de peticiones | `api/_lib/limites.ts`, tabla `limites_uso` (migración 25) | `prueba-mensaje-107` (b) |
| Sesión en cookie HttpOnly y CSRF | `api/_lib/sesionCookie.ts`, `src/data/llaveSesion.ts`, `public/tema.js` | `prueba-mensaje-107` (c), `prueba:seguridad-navegador` (b, c, e) |
| Validación de lo que se guarda | `api/_lib/entradas.ts` | `prueba-mensaje-107` (d) |
| Aislamiento por escuela | RLS forzado en cada tabla | `prueba-mensaje-107` (e) |

## Reglas para lo nuevo

- Una pantalla que llame a la API usa `cuentaApi`, `ApiRepository` o `encabezadosSesion(token)`; nunca arma «Authorization» a mano. `cuenta.token` es una marca, no una llave.
- Un cambio en `encabezadosSesion` se repite en `public/tema.js`.
- Una acción nueva que adivine o revise un secreto (contraseña, liga, código) lleva su tope con `reservar`.
- Una cámara, un micrófono, un iframe o un sitio externo nuevo necesita su permiso en `vercel.json`.

## Topes

Los valores están en `TOPES` y `TOPES_GENERALES`. El límite general cuenta en la memoria de cada instancia del servidor: frena ráfagas, pero no es una suma exacta entre instancias. Los de acceso, recuperación, registro, ligas y segundo factor sí se comparten en la base.

## Variables

- `EDUGRID_PROXY_CONFIABLE=si`: solo en un servidor propio detrás de Nginx, Coolify o similar, para tomar la IP que agrega ese proxy. En Vercel no hace falta.
- `EDUGRID_LIMITES=no` y `EDUGRID_SESION_EN_COOKIE=no`: solo para pruebas en la computadora (las pruebas de navegador de mensajes anteriores que leen la llave de `localStorage` necesitan la segunda). En la producción de Vercel no tienen efecto.

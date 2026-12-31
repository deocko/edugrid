# Seguridad de EDUGRID (Mensajes 107 y 115)

Qué protege la app, dónde está y cómo se prueba. Ninguna medida es absoluta: esto se revisa cada vez que cambia.

| Punto | Dónde vive | Prueba |
| --- | --- | --- |
| Cabeceras (CSP, nosniff, Referrer-Policy, Permissions-Policy, HSTS, embebido) | `vercel.json`; `servidor/index.ts` lee las mismas | `prueba-mensaje-107` (a), `prueba:seguridad-navegador` (a) |
| Límite de peticiones | `api/_lib/limites.ts`, tabla `limites_uso` (migración 25) | `prueba-mensaje-107` (b) |
| Sesión en cookie HttpOnly y CSRF | `api/_lib/sesionCookie.ts`, `src/data/llaveSesion.ts`, `public/tema.js` | `prueba-mensaje-107` (c), `prueba:seguridad-navegador` (b, c, e) |
| Validación de lo que se guarda | `api/_lib/entradas.ts` | `prueba-mensaje-107` (d) |
| Aislamiento por escuela | RLS forzado en cada tabla | `prueba-mensaje-107` (e) |
| Qué ve y cambia cada perfil | `api/_lib/perfiles.ts` (docente, familia, estudiante), `src/lib/roles.ts` y `api/_lib/roles.ts` (dirección y personal con rol) | `prueba-perfiles`, `prueba-mensaje-115` (b, c) |
| Quién firma mensajes, avisos y bitácora | `api/_lib/firma.ts` | `prueba-mensaje-115` (d) |
| Correos por escuela y día | `CUPOS_CORREO` en `api/_lib/limites.ts` | `prueba-mensaje-115` (a) |
| Ligas, salida, archivos, panel de plataforma y registros | `cuentas.ts`, `entregas.ts`, `cobro.ts`, `campus.ts`, `registro.ts` | `prueba-mensaje-115` (e, f, g) |

## Reglas para lo nuevo

- Una pantalla que llame a la API usa `cuentaApi`, `ApiRepository` o `encabezadosSesion(token)`; nunca arma «Authorization» a mano. `cuenta.token` es una marca, no una llave.
- Un cambio en `encabezadosSesion` se repite en `public/tema.js`.
- Una acción nueva que adivine o revise un secreto (contraseña, liga, código) lleva su tope con `reservar`.
- Una cámara, un micrófono, un iframe o un sitio externo nuevo necesita su permiso en `vercel.json`.

- Un campo nuevo con datos de una persona se agrega al recorte de quien no lo usa: `ALCANCE` (perfiles fijos) y `recortarPersonas` (personal con rol).
- Una acción nueva que mande correos con la sesión de una escuela aparta su cupo con `tomarCupo`.
- Un `console` o un mensaje de error nunca lleva nombres, correos ni identificadores de personas; el error original pasa por `limpiar`.

## Topes

Los valores están en `TOPES` y `TOPES_GENERALES`. El límite general cuenta en la memoria de cada instancia del servidor: frena ráfagas, pero no es una suma exacta entre instancias. Los de acceso, recuperación, registro, ligas y segundo factor sí se comparten en la base.

Correos por escuela y día (fecha de México), contando solo los que salen:

| | Prueba gratis | Contratada |
| --- | --- | --- |
| Invitaciones | 300 | 5,000 |
| Recibos y recordatorios de pago | 500 | 10,000 |

Una misma invitación se reenvía hasta 5 veces en 24 horas. Al llegar al tope de invitaciones, las que faltan quedan registradas sin enviarse y se mandan al día siguiente con «Reenviar». Una suscripción suspendida usa los topes de la prueba.

## Variables

- `EDUGRID_PROXY_CONFIABLE=si`: solo en un servidor propio detrás de Nginx, Coolify o similar, para tomar la IP que agrega ese proxy. En Vercel no hace falta.
- `EDUGRID_LIMITES=no` y `EDUGRID_SESION_EN_COOKIE=no`: solo para pruebas en la computadora (las pruebas de navegador de mensajes anteriores que leen la llave de `localStorage` necesitan la segunda). En la producción de Vercel no tienen efecto.

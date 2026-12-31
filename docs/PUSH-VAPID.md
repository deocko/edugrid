# Notificaciones push: cómo activarlas (Mensaje 69)

> **Mensaje 74:** el estado en vivo está en **/plataforma → Activación**, y el paso a paso por pantallas en [docs/activacion/VAPID.md](activacion/VAPID.md).

El código del push ya está completo (Mensaje 28 y Mensaje 69). Mientras falten las llaves VAPID, el push está
**apagado** y la app funciona igual: las notificaciones siguen llegando a la campana de la app, solo no salen al
celular. Activarlo es generar un par de llaves, pegar **tres variables** en Vercel y volver a desplegar.

> Ninguna llave va en el código, en un PR, en un issue ni en el chat. La privada solo se pega en Vercel.

## 1. Generar el par VAPID (una sola vez)

En cualquier computadora con Node 18 o más reciente:

```bash
npx web-push generate-vapid-keys
```

Muestra dos valores:

- **Public Key**: unos 87 caracteres, empieza con `B`. Es pública (viaja dentro de la app).
- **Private Key**: unos 43 caracteres. Es secreta: firma cada notificación.

Guarda la privada en tu gestor de contraseñas. Si la pierdes o se filtra, genera un par nuevo (ver «Cambiar las
llaves» al final).

## 2. Variables en Vercel (nombres exactos)

Vercel → el proyecto → **Settings → Environment Variables**. Marca **Production** y **Preview** en las tres:

| Variable | Valor | Notas |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | la **Public Key** | Se integra a la app **al compilar** y también la lee el servidor. |
| `VAPID_PRIVATE_KEY` | la **Private Key** | Márcala **Sensitive**. |
| `VAPID_SUBJECT` | `mailto:` + un correo que revises, p. ej. `mailto:contacto@edugrid.mx` | Google, Apple y Mozilla lo usan si necesitan avisar de un problema. También vale una liga `https://…`. |

No hace falta `VAPID_PUBLIC_KEY` (sin `VITE_`). Si la pones, tiene que ser idéntica a `VITE_VAPID_PUBLIC_KEY`;
si no, el diagnóstico la marca como error.

## 3. Volver a desplegar

**Deployments → el último → ⋯ → Redeploy.** Es obligatorio: la llave pública entra a la app cuando se compila.
Sin redeploy, el servidor ya tiene las llaves pero la app no muestra el interruptor.

## 4. Revisar el diagnóstico

Abre `https://<tu-dominio>/api/salud`:

- `"push": "activo"` y `"pushDiagnostico": { "configurado": true, "estado": "activo", ... }` → listo.
- `"push": "apagado (faltan VAPID_PRIVATE_KEY, VAPID_SUBJECT)"` → dice exactamente qué variable falta.
- `"estado": "invalido"` con `"invalidas": [{ "variable": "...", "motivo": "..." }]` → alguna no sirve. Motivos
  posibles: la llave está cortada, la privada no es pareja de la pública (salieron de dos corridas distintas),
  el contacto no empieza con `mailto:` o `https://`.
- `"pasos"` repite lo que hay que hacer.

Nunca se muestra ningún valor ni parte de las llaves. Si hay llaves a medias (alguna puesta y otra no, o una
inválida), además aparece un **aviso** en `alertas`. Sin ninguna llave no hay aviso: es el estado normal antes de
activarlo.

El mismo diagnóstico está en **/plataforma → Notificaciones push** (con tu segundo factor).

## 5. Probar en un teléfono

1. **Android (Chrome, Edge, Samsung Internet, Firefox):** abre la app, entra con tu cuenta (no la demo), ve a
   **Configuración → Notificaciones** y activa **«Recibir notificaciones en este dispositivo»**. Acepta el
   permiso del navegador.
2. **iPhone o iPad (iOS 16.4 o más reciente):** primero abre la app en Safari, toca **Compartir → Agregar a
   inicio**, abre EDUGRID **desde ese ícono**, entra y activa el interruptor igual que arriba. En Safari sin
   instalar no hay push (es una regla de Apple).
3. En una computadora, entra a **/plataforma** con tu cuenta de administración de la plataforma y tu segundo
   factor → pestaña **Notificaciones push** → elige la escuela, escribe el **correo de la cuenta** con la que
   entraste en el teléfono → **Mandar prueba**.
4. En unos segundos llega al teléfono **«Prueba de notificaciones de EDUGRID»**. Al tocarla abre
   Configuración → Notificaciones.
5. El panel muestra cada dispositivo de esa cuenta con su resultado:
   - **Entregado (201)**: el servicio push (Google, Apple, Mozilla) la aceptó.
   - **Suscripción vencida (404/410)**: ese dispositivo ya no existe para el servicio push; se borra sola. La
     persona debe volver a activar el interruptor ahí.
   - **Error del servicio**: el servicio push rechazó el envío (por ejemplo, llaves cambiadas). Revisa el
     diagnóstico.
6. Revisa **Bitácora**: queda una entrada `push-prueba` con la escuela, el perfil y los totales. Nunca el correo.

Si dice «Esa cuenta no tiene ningún dispositivo con las notificaciones activas», el interruptor no quedó prendido
en el teléfono (o se activó con otro perfil/escuela).

## Cómo funciona la renovación

- El navegador puede vencer o cambiar una suscripción. El service worker (`public/sw.js`) atiende
  `pushsubscriptionchange`, pide una nueva con la misma llave y avisa a la app.
- Cada vez que la persona abre la app con su sesión, `sincronizarPush` (en `src/lib/push.ts`) revisa la
  suscripción de **ese** dispositivo y la renueva sin volver a pedir permiso si: el navegador la perdió, vence en
  menos de 3 días, cambiaron las llaves VAPID, o el servidor la borró porque el servicio respondió 404/410. La
  anterior se borra del servidor (`anterior` en `/api/push/suscribir`).
- No se renueva si la persona apagó el interruptor, quitó el permiso en el navegador o si el dispositivo ya lo
  activó otra persona (celular compartido).

## Cambiar las llaves

Genera un par nuevo, reemplaza las tres variables y haz Redeploy. Las suscripciones viejas quedaron firmadas con
la llave anterior: al abrir la app, cada dispositivo con el interruptor prendido se vuelve a suscribir solo con la
llave nueva. Los que no abran la app no reciben push hasta que la abran.

## Pruebas automáticas

`npm run prueba:api` incluye `scripts/prueba-mensaje-69.ts`, que no usa llaves reales ni internet:

- diagnóstico de llaves ausentes, incompletas, inválidas y válidas;
- `/api/salud` con y sin llaves;
- envío **real** con `web-push` y un par generado en el momento a un servicio push local por https: comprueba la
  firma VAPID y descifra el mensaje como lo haría el teléfono;
- suscripción, renovación y baja con los cuatro perfiles;
- envío de prueba del panel: entregado, suscripción vencida, error, sin dispositivos, sin cuenta y push apagado,
  con su entrada en la bitácora sin datos personales.

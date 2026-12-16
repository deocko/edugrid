# Notificaciones push: cómo activarlas (Mensajes 69 y 74)

El código del push ya está completo (Mensaje 28 y Mensaje 69). Mientras falten las llaves VAPID, el push está
**apagado** y la app funciona igual: las notificaciones siguen llegando a la campana de la app, solo no salen al
celular. Activarlo es generar un par de llaves, pegar **tres variables** en Vercel y volver a desplegar.

> Ninguna llave va en el código, en un PR, en un issue ni en el chat. La privada solo se pega en Vercel.

## Estado actual (15 de diciembre de 2026)

**Pendiente.** Faltan las 3 variables en Vercel y el redeploy. `/api/salud` dice
`push: "apagado (faltan VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT)"` y el panel `/plataforma` →
**Activación** → *Notificaciones push (VAPID)* dice **Pendiente** con el paso exacto. Al terminar la pantalla 5,
cambia solo a **Listo** y la bitácora anota `activacion-listo`.

## Pantalla por pantalla

### Pantalla 1 · Generar el par VAPID (en tu computadora, una sola vez)

En una terminal con Node 18 o más reciente:

```bash
npx web-push generate-vapid-keys
```

Muestra dos valores:

- **Public Key**: unos 87 caracteres, empieza con `B`. Es pública (viaja dentro de la app).
- **Private Key**: unos 43 caracteres. Es secreta: firma cada notificación.

Copia las dos a tu gestor de contraseñas **ahora**, desde la misma corrida: si generas otra vez, la privada ya no
es pareja de la pública y el panel lo marca como error. Si la privada se pierde o se filtra, genera un par nuevo
(ver «Cambiar las llaves» al final).

### Pantalla 2 · Vercel → Environment Variables (nombres exactos)

**vercel.com** → proyecto **edugrid** → **Settings → Environment Variables** → **Add New**. Una variable a la vez;
en cada una marca **Production** y **Preview**:

| Key | Value | Notas |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | la **Public Key** | Se integra a la app **al compilar** y también la lee el servidor. |
| `VAPID_PRIVATE_KEY` | la **Private Key** | Activa **Sensitive**. |
| `VAPID_SUBJECT` | `mailto:contacto@edugrid.mx` | Google, Apple y Mozilla lo usan si necesitan avisar de un problema. También vale una liga `https://…`. |

No hace falta `VAPID_PUBLIC_KEY` (sin `VITE_`). Si la pones, tiene que ser idéntica a `VITE_VAPID_PUBLIC_KEY`;
si no, el diagnóstico la marca como error.

Al pegar, revisa que no se cuele un salto de línea ni falte el último carácter: el panel detecta una llave
cortada («No parece una llave … VAPID»).

### Pantalla 3 · Redeploy (obligatorio)

**Deployments** → el último despliegue de **Production** → **⋯ → Redeploy**. En el diálogo, desmarca
**Use existing Build Cache** y confirma. La llave pública entra a la app cuando se compila: sin redeploy, el
servidor ya tiene las llaves pero la app no muestra el interruptor.

### Pantalla 4 · Panel de activación

**/plataforma → Activación → Volver a revisar.** *Notificaciones push (VAPID)* debe decir **Listo**. Si dice:

- **Pendiente** con «faltan …» → esa variable no está en Production, o falta el redeploy.
- **Con error** → la tarjeta dice qué variable no sirve y por qué: llave cortada, privada que no es pareja de la
  pública (salieron de dos corridas distintas) o contacto sin `mailto:`/`https://`.

El detalle completo (faltantes, inválidas y pasos) también está en **/plataforma → Notificaciones push** y en
`https://edugrid.mx/api/salud` (`push`, `pushDiagnostico` y `activacion.servicios.push`). Nunca se muestra ningún
valor ni parte de las llaves. Con llaves a medias aparece además un **aviso** en `alertas`; sin ninguna llave no
hay aviso: es el estado normal antes de activarlo.

### Pantalla 5 · Probar en un teléfono

Sigue «Probar en un teléfono», abajo. Con el primer envío **Entregado (201)**, el push queda activado de punta a punta.

## Probar en un teléfono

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

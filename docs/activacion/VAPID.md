# Activar las notificaciones push (VAPID) — pantalla por pantalla

**Para qué:** que los avisos, mensajes y pagos lleguen al **celular** (no solo a la campana de la app).

**Dónde vas:** el código está completo desde el Mensaje 69; faltan **3 variables en Vercel** y un **Redeploy**.

**Tiempo:** unos 10 minutos más la prueba en un teléfono. **Necesitas:** una computadora con Node 18+ y acceso a Vercel.

> 🔒 La **Private Key** es secreta: solo va en Vercel (Sensitive) y en tu gestor de contraseñas. La **Public Key** no es secreta.

---

## Pantalla 1 · Generar el par (tu terminal)

1. En cualquier carpeta:

   ```sh
   npx web-push generate-vapid-keys
   ```

   Si pregunta `Ok to proceed? (y)`, escribe `y`.
2. Aparecen dos bloques:
   - **Public Key:** unos 87 caracteres, empieza con `B`.
   - **Private Key:** unos 43 caracteres.
3. Copia **los dos** a tu gestor de contraseñas como una sola entrada («EDUGRID VAPID»). Tienen que ser **de la misma corrida**:
   si generas otra vez, usa el par nuevo completo.

## Pantalla 2 · Variables en Vercel

`vercel.com` → equipo **Bluedatagrid** → proyecto **edugrid** → **Settings** → **Environment Variables** → **Add New**.
En **Environments** marca **Production** y **Preview** en las tres.

| Key | Value | Sensitive |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | la **Public Key** | no (va dentro de la app) |
| `VAPID_PRIVATE_KEY` | la **Private Key** | **sí** |
| `VAPID_SUBJECT` | `mailto:contacto@edugrid.mx` (o otro correo que revises) | no |

4. Pega cada valor **sin espacios ni saltos de línea** al final (el servidor los tolera, pero así es más claro).
5. **No** agregues `VAPID_PUBLIC_KEY` (sin `VITE_`): no hace falta y, si no es idéntica, el diagnóstico la marca como error.

## Pantalla 3 · Redeploy (obligatorio)

6. **Deployments** → el último de **Production** → **⋯** → **Redeploy** → **Redeploy**.
   La llave pública entra a la app **al compilar**: sin redeploy el servidor tiene las llaves pero la app no muestra el interruptor.

## Pantalla 4 · Comprobar en el panel

7. **edugrid.mx/plataforma → Activación → Notificaciones push (VAPID)** debe decir **Listo** («completas y pareja válida»).
8. Si dice **Revisar**, el panel nombra la variable y el motivo, sin mostrar ningún valor:

   | Motivo | Qué hacer |
   | --- | --- |
   | «faltan VAPID_SUBJECT» (u otra) | Agrega la que falta (paso 2) y Redeploy. |
   | «no es pareja de la pública» | Las llaves salieron de dos corridas distintas: repite el paso 1 y reemplaza **las dos**. |
   | «debe tener 65 bytes» / «32 bytes» | Se copió cortada: vuelve a pegarla completa. |
   | «debe empezar con mailto: o https://» | Corrige `VAPID_SUBJECT`. |

9. `edugrid.mx/api/salud` → `"push": "activo"` y `activacion.estados.push: "listo"`.

## Pantalla 5 · Probar en un teléfono

10. **Android:** abre edugrid.mx en Chrome, entra con tu cuenta (no la demo) → **Configuración → Notificaciones** → activa
    **«Recibir notificaciones en este dispositivo»** → acepta el permiso.
    **iPhone (iOS 16.4+):** Safari → **Compartir → Agregar a inicio** → abre EDUGRID **desde ese ícono** → entra y activa el interruptor.
11. En la computadora: **/plataforma → Notificaciones push** → elige la escuela, escribe el correo de la cuenta del teléfono →
    **Mandar prueba**. En segundos llega «Prueba de notificaciones de EDUGRID».
12. **Bitácora** muestra `push-prueba` (escuela, perfil y totales; nunca el correo) y `activacion-push` con el cambio a **[Listo]**.

Renovación de suscripciones y cambio de llaves: [docs/PUSH-VAPID.md](../PUSH-VAPID.md).

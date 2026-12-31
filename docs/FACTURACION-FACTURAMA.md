# Facturación CFDI 4.0 con Facturama (Mensaje 67)

EDUGRID timbra un CFDI 4.0 por cada pago de suscripción confirmado, con los datos fiscales
que la escuela capturó en **Suscripción → Facturación (CFDI)**. El timbre lo pone Facturama
(PAC autorizado); EDUGRID nunca presenta como válido un comprobante sin UUID del PAC.

Las credenciales viven **solo** en variables de entorno de Vercel. No van en el código, en el
repositorio ni en el chat.

## Variables de entorno

| Variable | Obligatoria | Valor |
|---|---|---|
| `EDUGRID_FACTURAMA_USUARIO` | sí | Usuario de la API de Facturama (marcar como *Sensitive*). |
| `EDUGRID_FACTURAMA_CONTRASENA` | sí | Contraseña de la API de Facturama (*Sensitive*). |
| `EDUGRID_CFDI_LUGAR_EXPEDICION` | sí | Código postal (5 dígitos) del domicilio fiscal del emisor. |
| `EDUGRID_FACTURAMA_MODO` | no | `sandbox` (por omisión) o `produccion`. |
| `EDUGRID_FACTURACION_REAL_AUTORIZADO` | solo producción | `si`. Sin ella, en producción no se timbra nada. |
| `EDUGRID_CFDI_SERIE` | no | Serie de los comprobantes (por ejemplo `EDU`). |
| `EDUGRID_CFDI_FORMA_PAGO` | no | `04` tarjeta de crédito (por omisión) o `28` tarjeta de débito. |

Sin usuario, contraseña o código postal, el módulo se reporta **no configurado**: los pagos se
cobran igual, el comprobante queda «Facturación sin configurar» y no se llama a Facturama.

Reglas de seguridad del modo:

- `produccion` solo timbra si además existe `EDUGRID_FACTURACION_REAL_AUTORIZADO=si`.
- `produccion` no timbra en un despliegue de Vercel que no sea el de producción (`VERCEL_ENV`).
  En Preview, deja siempre `sandbox`.
- En `produccion` solo se facturan pagos cobrados en modo real; los pagos de prueba quedan como
  «Pago de prueba (no se factura)».

## 1. Probar en sandbox

1. Crea una cuenta en el sandbox de Facturama: <https://dev.facturama.mx> (API Web, un solo emisor).
2. En el perfil fiscal del sandbox usa el RFC de pruebas del SAT `EKU9003173C9` y sube el CSD de
   pruebas que Facturama publica para ese RFC.
3. En Vercel, entorno **Preview** (y si quieres también Production mientras no haya CSD real):
   - `EDUGRID_FACTURAMA_USUARIO` y `EDUGRID_FACTURAMA_CONTRASENA` del sandbox (*Sensitive*).
   - `EDUGRID_CFDI_LUGAR_EXPEDICION` con el código postal del perfil del sandbox.
   - `EDUGRID_FACTURAMA_MODO=sandbox`.
4. Redeploy.
5. Revisa `/api/salud`: el bloque `facturacion` debe decir `configurada: true`, `modo: "sandbox"`,
   `lista: true`.
6. Ciclo completo desde la terminal, sin tocar la base:

   ```bash
   EDUGRID_FACTURAMA_USUARIO=… EDUGRID_FACTURAMA_CONTRASENA=… EDUGRID_CFDI_LUGAR_EXPEDICION=… \
     npm run facturama:sandbox
   ```

   Timbra un CFDI de prueba al receptor de pruebas `URE180429TM6`, descarga XML y PDF a
   `node_modules/.tmp/facturama-sandbox/`, revisa el TimbreFiscalDigital y lo cancela con motivo 02.
   Se niega a correr con `EDUGRID_FACTURAMA_MODO=produccion`.
7. Ciclo dentro de la app (preview):
   - La escuela captura sus datos fiscales en Suscripción → Facturación (en sandbox usa el
     receptor de pruebas: `URE180429TM6`, «UNIVERSIDAD ROBOTICA ESPAÑOLA», CP `86991`, régimen 601,
     uso G03).
   - Contrata con tarjeta de prueba de Conekta. Al confirmarse el pago se timbra solo.
   - Descarga PDF y XML desde la escuela y desde **Plataforma → Facturas (CFDI)**.
   - Cancela desde Plataforma → Facturas con un motivo SAT. Queda en la bitácora.

## 2. Activar producción (solo con autorización del dueño)

1. Tramitar el CSD (Certificado de Sello Digital) en el SAT con la e.firma.
2. Contratar Facturama API Web y comprar folios.
3. En la cuenta de producción de Facturama, capturar el perfil fiscal del emisor y subir el CSD
   (`.cer`, `.key` y contraseña). El CSD se sube a Facturama, **no** a EDUGRID.
4. En Vercel, entorno **Production** únicamente:
   - Usuario y contraseña de producción (*Sensitive*).
   - `EDUGRID_CFDI_LUGAR_EXPEDICION` con el CP del domicilio fiscal real.
   - `EDUGRID_FACTURAMA_MODO=produccion`.
   - `EDUGRID_FACTURACION_REAL_AUTORIZADO=si`.
5. Redeploy y revisar `/api/salud` (`modo: "produccion"`, `lista: true`).

## Qué se timbra

- Tipo I (ingreso), PUE, moneda MXN, exportación 01.
- Forma de pago `04` (o la de `EDUGRID_CFDI_FORMA_PAGO`).
- Concepto: clave SAT `81112106` (servicios de software en línea), unidad `E48` (unidad de servicio),
  objeto de impuesto 02.
- Descripción: «Suscripción EDUGRID mensual|anual: producto, N alumnos, del … al …. Licencia EDU-…».
- Importes: los **mismos del pago** guardado. IVA = total × 16/116 redondeado al centavo (regla
  canónica del Mensaje 45); subtotal = total − IVA. No se recalculan precios. Si subtotal + IVA no
  da el total, no se timbra.
- Receptor: RFC, razón social (sin régimen societario, como en la constancia), CP, régimen y uso
  CFDI de la escuela. Los usos permitidos son G03 (gastos en general) y S01 (sin efectos fiscales).

## Estados del comprobante

| Estado | Significa | Válido |
|---|---|---|
| Timbrado | Tiene UUID del PAC | sí |
| Faltan datos fiscales | La escuela no ha capturado sus datos; puede pedirlo después | no |
| Facturación sin configurar | No hay llaves configuradas | no |
| Pago de prueba (no se factura) | Pago de prueba con facturación en producción | no |
| Error del PAC | Facturama rechazó o no respondió; reintento manual desde Plataforma | no |
| Timbrando | Petición en curso | no |
| Cancelado / Cancelación en proceso | Cancelado ante el SAT (o esperando aceptación del receptor) | no |

Solo los comprobantes timbrados (o cancelados, para conservar el acuse) tienen PDF y XML
descargables.

## Errores, reintentos y bitácora

- Cada error se guarda con su tipo (`datos`, `credenciales`, `caido`, `rechazo`) y un texto limpio
  (sin RFC, correos ni tokens) y se anota en la bitácora de la plataforma (`cfdi-error`).
- **Reintentar timbrado** en Plataforma → Facturas vuelve a intentar los comprobantes en error,
  sin datos o no configurados (`cfdi-reintento`).
- Cancelación: `cfdi-cancelar` o `cfdi-cancelar-error`. El motivo 01 exige el UUID que lo sustituye.
- La bitácora solo muestra el UUID abreviado.

**Ojo con los tiempos agotados:** si Facturama tardó más de 15 s, el comprobante queda en «Error
del PAC (caído)», pero el timbre pudo haberse hecho. Antes de reintentar, busca en el panel de
Facturama si ya existe un CFDI con esa licencia; si existe, no reintentes.

## Base de datos

Migración 22: tablas `datos_fiscales` (una fila por escuela) y `cfdi_suscripcion` (una por pago),
ambas con RLS por escuela y lectura de plataforma. Una restricción impide guardar un comprobante
timbrado o cancelado sin UUID.

## Pruebas

- `scripts/prueba-mensaje-67.ts` (dentro de `npm run prueba:api`): Facturama simulado. Cubre
  timbrado correcto, datos fiscales inválidos, PAC caído (sin conexión, 503, sin UUID), cancelación,
  modo producción, aislamiento entre escuelas y `/api/salud`.
- `npm run facturama:sandbox`: ciclo real contra el sandbox con tus credenciales de prueba.

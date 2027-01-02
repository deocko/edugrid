import type { Consulta, Ejecutor } from './db.js'
import { NOMBRES_TABLAS, TABLAS, tablaSql } from './tablas.js'

/** Rol sin privilegios especiales con el que corren las consultas de datos, para que Postgres aplique RLS. */
export const ROL_APP = 'edugrid_app'

const TODAS = ['"escuelas"', ...NOMBRES_TABLAS.map(tablaSql)]

/** Tablas de cuentas (Mensaje 10). También llevan school_id y la misma política RLS. */
export const TABLAS_CUENTAS = ['"usuarios"', '"perfiles"', '"invitaciones"', '"sesiones"', '"recuperaciones"']

/**
 * Aislamiento por escuela con Row Level Security: cada tabla solo deja ver y
 * cambiar las filas cuyo school_id es la escuela de la transacción
 * (`edugrid.escuela`). Si nadie la fijó, no se ve nada.
 */
const rls = (tabla: string): string[] => [
  `alter table ${tabla} enable row level security`,
  `alter table ${tabla} force row level security`,
  `drop policy if exists solo_su_escuela on ${tabla}`,
  `create policy solo_su_escuela on ${tabla}
  using (school_id = current_setting('edugrid.escuela', true))
  with check (school_id = current_setting('edugrid.escuela', true))`,
]

/**
 * Migraciones en orden. Nunca se edita una que ya se aplicó: los cambios nuevos
 * van en una migración nueva con el siguiente número.
 */
export const MIGRACIONES: { version: number; nombre: string; sql: string[] }[] = [
  {
    version: 1,
    nombre: 'Tablas iniciales de EDUGRID con school_id y RLS',
    sql: [
      // Una fila por escuela, con su configuración (nombre, marca, CFDI…). Todas las
      // demás tablas llevan school_id: cada escuela solo ve sus propios datos.
      `create table if not exists "escuelas" (
  school_id text primary key,
  data jsonb not null,
  creada timestamptz not null default now(),
  actualizado timestamptz not null default now()
)`,
      ...NOMBRES_TABLAS.map(
        (t) => `create table if not exists ${tablaSql(t)} (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
      ),
      ...TODAS.flatMap(rls),
    ],
  },
  {
    version: 2,
    nombre: 'Función edugrid_exigir para cancelar un lote si un registro no existe',
    sql: [
      `create or replace function edugrid_exigir(n bigint, mensaje text) returns void language plpgsql as $$
begin
  if n = 0 then
    raise exception using errcode = 'P0002', message = mensaje;
  end if;
end $$`,
    ],
  },
  {
    version: 3,
    nombre: 'Cuentas reales: escuelas con prueba de 30 días, usuarios, perfiles, invitaciones y sesiones',
    sql: [
      // Solo se agregan columnas: la escuela demo y todo lo del Mensaje 9 sigue igual.
      // El id de la escuela es school_id y su fecha de alta, «creada» (created_at la repite).
      `alter table "escuelas"
  add column if not exists nombre text,
  add column if not exists niveles text[] not null default '{}',
  add column if not exists marca jsonb,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists created_at timestamptz generated always as (creada) stored`,
      // Una cuenta por correo en cada escuela. La contraseña solo se guarda como hash (scrypt) y la pone la persona.
      `create table if not exists "usuarios" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  correo text not null check (correo = lower(correo)),
  hash_contrasena text,
  nombre text not null,
  estado text not null default 'invitado' check (estado in ('invitado', 'activo')),
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  unique (school_id, correo)
)`,
      // Una cuenta puede tener varios perfiles (por ejemplo docente y familia). Cada perfil apunta a su ficha.
      `create table if not exists "perfiles" (
  school_id text not null,
  id text not null,
  usuario_id text not null,
  tipo text not null check (tipo in ('administrador', 'docente', 'familia', 'alumno')),
  personal_id text,
  docente_id text,
  alumno_id text,
  tutor_id text,
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  foreign key (school_id, usuario_id) references "usuarios" (school_id, id) on delete cascade,
  check (num_nonnulls(personal_id, docente_id, alumno_id, tutor_id) = 1)
)`,
      `create unique index if not exists perfiles_unico on "perfiles" (school_id, usuario_id, tipo, coalesce(personal_id, docente_id, alumno_id, tutor_id))`,
      // Del token solo se guarda su huella (sha-256): quien lea la base no puede usar las ligas.
      `create table if not exists "invitaciones" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  correo text not null,
  nombre text not null,
  tipo text not null check (tipo in ('administrador', 'docente', 'familia', 'alumno')),
  personal_id text,
  docente_id text,
  alumno_id text,
  tutor_id text,
  token text not null unique,
  expira_at timestamptz not null,
  usada_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
)`,
      `create table if not exists "sesiones" (
  school_id text not null,
  id text not null,
  usuario_id text not null,
  perfil_id text,
  token text not null unique,
  expira_at timestamptz not null,
  cerrada_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  foreign key (school_id, usuario_id) references "usuarios" (school_id, id) on delete cascade
)`,
      `create table if not exists "recuperaciones" (
  school_id text not null,
  id text not null,
  usuario_id text not null,
  token text not null unique,
  expira_at timestamptz not null,
  usada_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  foreign key (school_id, usuario_id) references "usuarios" (school_id, id) on delete cascade
)`,
      ...TABLAS_CUENTAS.flatMap(rls),
      // Para iniciar sesión solo con correo y contraseña: la transacción fija `edugrid.correo`
      // y ve únicamente las cuentas con ESE correo (y sus escuelas), nada más.
      `drop policy if exists por_correo on "usuarios"`,
      `create policy por_correo on "usuarios" for select
  using (correo = current_setting('edugrid.correo', true))`,
      `drop policy if exists por_correo on "escuelas"`,
      `create policy por_correo on "escuelas" for select
  using (school_id in (select u.school_id from "usuarios" u where u.correo = current_setting('edugrid.correo', true)))`,
    ],
  },
  {
    version: 4,
    nombre: 'Una invitación por correo: perfiles adicionales dentro de la misma invitación',
    sql: [
      // Si un correo ya tiene invitación pendiente (por ejemplo, la mamá como familia),
      // los demás perfiles para ese correo (sus hijos como alumnos) se agregan aquí: [{tipo, ref}].
      `alter table "invitaciones" add column if not exists extra jsonb not null default '[]'::jsonb`,
      `create index if not exists invitaciones_correo on "invitaciones" (school_id, correo)`,
    ],
  },
  {
    version: 5,
    nombre: 'Subdominio propio por escuela (<subdominio>.edugrid.mx)',
    sql: [
      `alter table "escuelas" add column if not exists subdominio text`,
      // Escuelas existentes: la parte del slug del school_id (sin el sufijo hex); si choca, -2, -3…
      // La escuela demo queda con «demo». Corre como el dueño de la base (que en Neon y en Postgres local
      // no pasa por RLS). Si no pudiera ver todas las escuelas, el «set not null» de abajo falla y la
      // migración entera se revierte: nunca queda a medias.
      `with base as (
  select school_id, creada,
    case when school_id = 'demo' then 'demo' else regexp_replace(school_id, '-[0-9a-f]{6}(-1)?$', '') end as b
  from "escuelas" where subdominio is null
), corta as (
  select school_id, creada, case when length(b) < 3 then b || '-escuela' else left(b, 40) end as b from base
), num as (
  select school_id, b, row_number() over (partition by b order by creada, school_id) as n from corta
)
update "escuelas" e
set subdominio = case when num.n = 1 then num.b else rtrim(left(num.b, 40 - length('-' || num.n)), '-') || '-' || num.n end
from num where num.school_id = e.school_id`,
      `alter table "escuelas" alter column subdominio set not null`,
      `create unique index if not exists escuelas_subdominio on "escuelas" (subdominio)`,
      // Buscar la escuela por su dirección web (sin saber su school_id): con «edugrid.subdominio»
      // la consulta solo ve LA escuela de ese subdominio, igual que «por_correo» para iniciar sesión.
      `drop policy if exists por_subdominio on "escuelas"`,
      `create policy por_subdominio on "escuelas" for select
  using (subdominio = current_setting('edugrid.subdominio', true))`,
    ],
  },
  {
    version: 6,
    nombre: 'Cobro a las familias: recibos con folio único, depósitos por validar y comprobantes adjuntos',
    sql: [
      // Las dos tablas nuevas tienen la forma de todas las demás (en una base nueva ya las creó la migración 1).
      ...['"payment_receipts"', '"payment_reviews"'].flatMap((t) => [
        `create table if not exists ${t} (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
        ...rls(t),
      ]),
      // Un folio no se repite dentro de la escuela (la serie lleva el ciclo: R2627-00001).
      `create unique index if not exists payment_receipts_folio on "payment_receipts" (school_id, (data->>'folio'))`,
      // Comprobantes que suben las familias. Hoy el archivo (ya comprimido, ≤ 2 MB) va en «datos»;
      // para pasarlo a R2/S3 basta con subirlo, poner almacen = 'r2' y su clave, y vaciar «datos».
      `create table if not exists "adjuntos" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  usuario_id text,
  persona_id text,
  nombre text not null,
  tipo text not null,
  tamano integer not null check (tamano > 0 and tamano <= 2097152),
  datos text,
  almacen text not null default 'db' check (almacen in ('db', 'r2', 's3')),
  clave text,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
)`,
      ...rls('"adjuntos"'),
    ],
  },
  {
    version: 7,
    nombre: 'Roles del personal por escuela (staff_roles) y rol de cada persona (role_assignments)',
    sql: [
      // Misma forma que todas las tablas de datos (en una base nueva ya las creó la migración 1).
      ...['"staff_roles"', '"role_assignments"'].flatMap((t) => [
        `create table if not exists ${t} (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
        ...rls(t),
      ]),
    ],
  },
  {
    version: 8,
    nombre: 'Respaldo y almacenamiento por escuela: destino, programación e historial con el paquete',
    sql: [
      // Destino y programación de cada escuela (nombre de la cuenta conectada, nunca contraseñas ni llaves).
      `create table if not exists "respaldo_config" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  data jsonb not null,
  proximo timestamptz,
  actualizado timestamptz not null default now()
)`,
      ...rls('"respaldo_config"'),
      // El cron de respaldos automáticos (sin sesión) necesita saber qué escuelas tocan: con
      // «edugrid.cron» solo puede LEER esta tabla (escuela y hora), nunca los datos de las escuelas.
      `drop policy if exists para_cron on "respaldo_config"`,
      `create policy para_cron on "respaldo_config" for select using (current_setting('edugrid.cron', true) = 'si')`,
      // Historial. «paquete» es la exportación completa de UNA escuela; los más viejos se depuran.
      `create table if not exists "respaldos" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  data jsonb not null,
  paquete jsonb,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
)`,
      ...rls('"respaldos"'),
    ],
  },
  {
    version: 9,
    nombre: 'Carreras del nivel Universidad (cada una con sus semestres)',
    sql: [
      // Misma forma que todas las tablas de datos (en una base nueva ya la creó la migración 1).
      `create table if not exists "carreras" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
      ...rls('"carreras"'),
    ],
  },
  {
    version: 10,
    nombre: 'Notificaciones push: una suscripción por dispositivo de cada persona (push_subscriptions)',
    sql: [
      // Solo se agrega una tabla. Una persona (user_key, el mismo de sus notificaciones en la app)
      // puede tener varias: su celular, una tablet, una computadora. Un dispositivo (endpoint) es
      // de UNA persona por escuela. Las llaves p256dh y auth son públicas del navegador, no secretos.
      `create table if not exists "push_subscriptions" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  user_key text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  dispositivo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (school_id, id),
  unique (school_id, endpoint)
)`,
      `create index if not exists push_subscriptions_persona on "push_subscriptions" (school_id, user_key)`,
      `alter table "push_subscriptions" enable row level security`,
      `alter table "push_subscriptions" force row level security`,
      // RLS por escuela Y por persona: cada transacción fija `edugrid.usuario` y solo ve (y borra)
      // las suscripciones de esa persona. Al enviar, el servidor fija la del destinatario.
      `drop policy if exists solo_sus_suscripciones on "push_subscriptions"`,
      `create policy solo_sus_suscripciones on "push_subscriptions"
  using (school_id = current_setting('edugrid.escuela', true) and user_key = current_setting('edugrid.usuario', true))
  with check (school_id = current_setting('edugrid.escuela', true) and user_key = current_setting('edugrid.usuario', true))`,
      // Celular compartido: quien suscribe ESTE dispositivo (tiene su endpoint) puede quitárselo a otra
      // persona de la escuela, para que a ella ya no le lleguen avisos en un celular que no tiene.
      `drop policy if exists mismo_dispositivo_ver on "push_subscriptions"`,
      `create policy mismo_dispositivo_ver on "push_subscriptions" for select
  using (school_id = current_setting('edugrid.escuela', true) and endpoint = current_setting('edugrid.endpoint', true))`,
      `drop policy if exists mismo_dispositivo_borrar on "push_subscriptions"`,
      `create policy mismo_dispositivo_borrar on "push_subscriptions" for delete
  using (school_id = current_setting('edugrid.escuela', true) and endpoint = current_setting('edugrid.endpoint', true))`,
    ],
  },
  // La 10 la usa el Mensaje 28 (push_subscriptions): esta va con el siguiente número libre.
  {
    version: 11,
    nombre: 'Tarjeta en terminal física y llaves de Conekta (de cada escuela y de EDUGRID), cifradas',
    sql: [
      // Proveedor de la terminal (Clip, Mercado Pago Point, otra) como columna opcional que sale sola del
      // pago guardado: no cambia cómo se escribe nada y un proveedor nuevo es solo otro valor de texto.
      `alter table "payments" add column if not exists terminal_proveedor text generated always as (data->>'terminalProveedor') stored`,
      // Cuenta Conekta de cada escuela para las colegiaturas. La llave privada va CIFRADA (AES-256-GCM con
      // EDUGRID_CLAVE_CIFRADO); «data» solo lleva estado, modo, llave pública y últimos 4 de la privada.
      `create table if not exists "conekta_escuela" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  data jsonb not null,
  llave_privada text not null,
  actualizado timestamptz not null default now()
)`,
      ...rls('"conekta_escuela"'),
      // Cuenta Conekta de EDUGRID (suscripción de las escuelas). No es de ninguna escuela: una sola fila
      // y RLS que solo la deja ver con «edugrid.plataforma» (lo fija la API para el administrador de la plataforma).
      `create table if not exists "conekta_plataforma" (
  id text primary key check (id = 'edugrid'),
  data jsonb not null,
  llave_privada text not null,
  actualizado timestamptz not null default now()
)`,
      `alter table "conekta_plataforma" enable row level security`,
      `alter table "conekta_plataforma" force row level security`,
      `drop policy if exists solo_plataforma on "conekta_plataforma"`,
      `create policy solo_plataforma on "conekta_plataforma"
  using (current_setting('edugrid.plataforma', true) = 'si')
  with check (current_setting('edugrid.plataforma', true) = 'si')`,
    ],
  },
  {
    version: 12,
    nombre: 'Monitoreo por escuela: último respaldo automático (y su copia externa) y tiempo de /api/datos',
    sql: [
      // Sin datos personales: solo fechas, estados, motivos de falla, milisegundos y bytes.
      `create table if not exists "monitoreo_escuelas" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  respaldo jsonb,
  datos jsonb,
  actualizado timestamptz not null default now()
)`,
      ...rls('"monitoreo_escuelas"'),
      // /api/salud (con su token) y el cron leen el estado de TODAS las escuelas con «edugrid.monitoreo»:
      // solo esta tabla, solo lectura. Los datos de las escuelas siguen cerrados.
      `drop policy if exists para_monitoreo on "monitoreo_escuelas"`,
      `create policy para_monitoreo on "monitoreo_escuelas" for select using (current_setting('edugrid.monitoreo', true) = 'si')`,
    ],
  },
  {
    version: 13,
    nombre: 'Índices por escuela para leer rápido con 50 escuelas en la misma base',
    sql: [
      // /api/datos lee cada tabla con «where school_id = $1 … order by orden»: con este índice Postgres
      // recorre solo las filas de esa escuela y ya en orden (sin ordenar en memoria).
      ...NOMBRES_TABLAS.map((t) => `create index if not exists "${TABLAS[t]}_escuela_orden" on ${tablaSql(t)} (school_id, orden)`),
      // Archivo de ciclos cerrados: asistencia y tareas por fecha; calificaciones y cierres por periodo.
      `create index if not exists "attendance_escuela_fecha" on "attendance" (school_id, (data->>'date'))`,
      `create index if not exists "homework_escuela_entrega" on "homework" (school_id, (data->>'dueDate'))`,
      `create index if not exists "grade_records_escuela_periodo" on "grade_records" (school_id, (data->>'periodId'))`,
      `create index if not exists "closures_escuela_periodo" on "closures" (school_id, (data->>'periodId'))`,
      // Comprobantes y respaldos por escuela, del más nuevo al más viejo; sesiones por persona.
      `create index if not exists "adjuntos_escuela_fecha" on "adjuntos" (school_id, created_at)`,
      `create index if not exists "respaldos_escuela_fecha" on "respaldos" (school_id, created_at desc)`,
      `create index if not exists "sesiones_usuario" on "sesiones" (school_id, usuario_id)`,
      `create index if not exists "perfiles_usuario" on "perfiles" (school_id, usuario_id)`,
    ],
  },
  {
    version: 14,
    nombre: 'Contratación de EDUGRID: suscripciones con licencia, aceptaciones con evidencia (inmutables) y avisos',
    sql: [
      // Un periodo pagado por fila (historial de pagos). La licencia lleva folio EDU-AAAA-NNNN único y la
      // orden de Conekta es única: confirmar dos veces el mismo pago nunca crea dos licencias.
      `create table if not exists "suscripciones" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden_id text not null unique,
  plan text not null check (plan in ('mensual', 'anual')),
  alumnos integer not null check (alumnos > 0),
  tramo text not null,
  periodo_inicio timestamptz not null,
  periodo_fin timestamptz not null check (periodo_fin > periodo_inicio),
  subtotal numeric(12, 2) not null,
  descuento numeric(12, 2) not null default 0,
  iva numeric(12, 2) not null,
  total numeric(12, 2) not null,
  metodo text not null default 'tarjeta',
  modo text not null check (modo in ('pruebas', 'real')),
  licencia_folio text not null unique,
  usuario_id text not null,
  nombre text not null,
  correo text not null,
  version_terminos text not null,
  aceptaciones text[] not null default '{}',
  correo_estado text not null default 'pendiente' check (correo_estado in ('enviado', 'pendiente')),
  correo_motivo text,
  correo_intentos integer not null default 0,
  correo_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
)`,
      `create index if not exists "suscripciones_escuela_fin" on "suscripciones" (school_id, periodo_fin desc)`,
      ...rls('"suscripciones"'),
      // Estado de la Escuela frente a EDUGRID: fundadora (Piloto Fundador; hoy ninguna), cancelación pedida y
      // los avisos ya mandados (por periodo), para no repetirlos.
      `create table if not exists "suscripcion_estado" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  fundadora boolean not null default false,
  cancelada_at timestamptz,
  avisos jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
)`,
      ...rls('"suscripcion_estado"'),
      // El cron de avisos (sin sesión) solo puede LEER qué escuelas tienen suscripción y sus fechas.
      `drop policy if exists para_cron on "suscripciones"`,
      `create policy para_cron on "suscripciones" for select using (current_setting('edugrid.cron', true) = 'si')`,
      `drop policy if exists para_cron on "suscripcion_estado"`,
      `create policy para_cron on "suscripcion_estado" for select using (current_setting('edugrid.cron', true) = 'si')`,
      // Evidencia de aceptación: quién (nombre y correo), qué documento, qué versión, el hash del texto,
      // cuándo, la confirmación de lectura hasta abajo y la IP que vio el servidor. Sin llave foránea a la
      // escuela a propósito: la evidencia no se borra aunque se eliminen los datos de la escuela.
      `create table if not exists "aceptaciones_contrato" (
  school_id text not null,
  id text not null,
  usuario_id text not null,
  nombre text not null,
  correo text not null,
  documento text not null check (documento in ('terminos', 'aviso-privacidad', 'acuerdo-tratamiento')),
  version text not null,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  scroll_confirmado boolean not null check (scroll_confirmado),
  scroll jsonb not null,
  ip text,
  agente text,
  orden_id text,
  aceptada_at timestamptz not null default now(),
  primary key (school_id, id)
)`,
      `create index if not exists "aceptaciones_escuela_version" on "aceptaciones_contrato" (school_id, version, documento)`,
      ...rls('"aceptaciones_contrato"'),
      // Nunca se edita ni se borra (ni la app ni el dueño de la base sin quitar antes este candado).
      `create or replace function edugrid_inmutable() returns trigger language plpgsql as $$
begin
  raise exception using errcode = '42501', message = 'El registro de aceptación es evidencia: no se puede editar ni borrar.';
end $$`,
      `drop trigger if exists aceptaciones_inmutables on "aceptaciones_contrato"`,
      `create trigger aceptaciones_inmutables before update or delete on "aceptaciones_contrato" for each row execute function edugrid_inmutable()`,
      `drop trigger if exists aceptaciones_sin_truncate on "aceptaciones_contrato"`,
      `create trigger aceptaciones_sin_truncate before truncate on "aceptaciones_contrato" for each statement execute function edugrid_inmutable()`,
      // Consecutivo de licencias por año (EDU-2026-0001…). Solo números: no lleva datos de ninguna escuela.
      `create table if not exists "licencia_consecutivos" (
  anio integer primary key,
  ultimo integer not null
)`,
    ],
  },
  {
    version: 15,
    nombre: 'Entregas de tareas (entregas_tarea) y archivos de entrega en «adjuntos» (foto, audio, video o archivo)',
    sql: [
      // Misma forma que todas las tablas de datos (en una base nueva ya la creó la migración 1), más columnas
      // calculadas para buscar rápido por tarea, por alumna o alumno y por estado.
      `create table if not exists "entregas_tarea" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
      `alter table "entregas_tarea" add column if not exists tarea text generated always as (data->>'homeworkId') stored`,
      `alter table "entregas_tarea" add column if not exists alumno text generated always as (data->>'studentId') stored`,
      `alter table "entregas_tarea" add column if not exists tipo text generated always as (data->>'kind') stored`,
      `alter table "entregas_tarea" add column if not exists estado text generated always as (data->>'status') stored`,
      `alter table "entregas_tarea" add column if not exists adjunto text generated always as (data#>>'{file,attachmentId}') stored`,
      `create index if not exists "entregas_tarea_tarea" on "entregas_tarea" (school_id, tarea, alumno)`,
      ...rls('"entregas_tarea"'),
      // Los archivos de entrega usan la misma tabla «adjuntos» que los comprobantes (lista para R2/S3).
      // Tope por archivo: 25 MB (video); el tope de cada formato lo revisa la API (foto 5, audio 10, archivo 10).
      // Un archivo grande llega en partes (una petición a Vercel no pasa de 4.5 MB): «completo» queda en false
      // hasta que llega la última parte y se revisa el tipo real.
      `alter table "adjuntos" drop constraint if exists adjuntos_tamano_check`,
      `alter table "adjuntos" add constraint adjuntos_tamano_check check (tamano > 0 and tamano <= 26214400)`,
      `alter table "adjuntos" add column if not exists uso text not null default 'comprobante'`,
      `alter table "adjuntos" add column if not exists completo boolean not null default true`,
      `alter table "adjuntos" add column if not exists partes integer not null default 0`,
    ],
  },
  {
    version: 16,
    nombre: 'Derecho de producto de la suscripción (Mensaje 48): base, campus o ambos; pago del campus prorrateado',
    sql: [
      // Lo que la Escuela tiene contratado ahora (lo que cobra la siguiente renovación). Las escuelas que ya
      // existían quedan en «base» (solo gestión), como hasta hoy.
      `alter table "suscripcion_estado" add column if not exists producto text not null default 'base'`,
      `alter table "suscripcion_estado" drop constraint if exists suscripcion_estado_producto_check`,
      `alter table "suscripcion_estado" add constraint suscripcion_estado_producto_check check (producto in ('base', 'campus', 'ambos'))`,
      // Cuándo deja de verse el campus si la Escuela lo quitó (fin del ciclo pagado). Solo informativo.
      `alter table "suscripcion_estado" add column if not exists campus_baja_at timestamptz`,
      // Cada periodo pagado guarda su derecho (activación y renovación) y cuánto fue de campus.
      // concepto «campus» = pago del campus añadido a mitad del ciclo (prorrateado hasta el fin del periodo).
      `alter table "suscripciones" add column if not exists producto text not null default 'base'`,
      `alter table "suscripciones" drop constraint if exists suscripciones_producto_check`,
      `alter table "suscripciones" add constraint suscripciones_producto_check check (producto in ('base', 'campus', 'ambos'))`,
      `alter table "suscripciones" add column if not exists concepto text not null default 'periodo'`,
      `alter table "suscripciones" drop constraint if exists suscripciones_concepto_check`,
      `alter table "suscripciones" add constraint suscripciones_concepto_check check (concepto in ('periodo', 'campus'))`,
      `alter table "suscripciones" add column if not exists campus numeric(12, 2) not null default 0`,
    ],
  },
  // La 17 (Mensaje 45) se fusionó antes que la 16: las migraciones se aplican por número faltante, así que una base
  // que ya tenía la 17 aplica la 16 después sin problema.
  {
    version: 17,
    nombre: 'Versión de la tabla de tarifas en cada pago de la suscripción (Mensaje 45: precio Fundador congelado 24 meses)',
    sql: [
      // Con qué tabla de tarifas (src/lib/planes.ts, TARIFAS) se cotizó cada periodo. La del primer pago es la
      // que se congela para una escuela Fundadora durante 24 meses. Los pagos anteriores a esta migración se
      // cotizaron con la única tabla que ha existido en producción (2026-12-05, Mensaje 43 v3).
      `alter table "suscripciones" add column if not exists version_tarifas text not null default '2026-12-05'`,
    ],
  },
  // Mensaje 47 (campus virtual, Fase 1). Es la 18: la 16 la reserva el PR #47 (Mensaje 48, todavía abierto) y la
  // 17 es del Mensaje 45. Como cada migración se aplica por número faltante, la 16 puede llegar después sin problema
  // (al fusionar, dejarla antes de la 17 en esta lista).
  {
    version: 18,
    nombre: 'Campus virtual: cursos (cursos) y materiales de cada curso (materiales_curso), con RLS por escuela',
    sql: [
      // Misma forma que todas las tablas de datos (en una base nueva ya las creó la migración 1). No cambia ninguna
      // tabla que ya existía: la tarea del curso es una fila de «homework» con courseId y su calificación vive en la
      // entrega («entregas_tarea».data.score), las dos en jsonb.
      ...['"cursos"', '"materiales_curso"'].flatMap((t) => [
        `create table if not exists ${t} (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
        ...rls(t),
      ]),
      `create index if not exists "cursos_escuela_orden" on "cursos" (school_id, orden)`,
      `create index if not exists "materiales_curso_escuela_orden" on "materiales_curso" (school_id, orden)`,
      `create index if not exists "cursos_grupo" on "cursos" (school_id, (data->>'groupId'))`,
      `create index if not exists "materiales_curso_curso" on "materiales_curso" (school_id, (data->>'courseId'))`,
    ],
  },
  // Mensaje 54.
  {
    version: 19,
    nombre: 'Prueba de 30 días del campus virtual (Mensaje 54): fin de la prueba del campus por escuela',
    sql: [
      // Fin de la prueba gratis del campus (alta + 30 días). Al vencer sin campus pagado, el campus queda en solo
      // lectura. Las escuelas de antes de este mensaje quedan en null: sin prueba de campus, todo sigue como estaba.
      `alter table "suscripcion_estado" add column if not exists campus_prueba_fin timestamptz`,
    ],
  },
  // Mensaje 49. Va después de la 19 del campus en prueba (Mensaje 54).
  {
    version: 20,
    nombre: 'Panel de plataforma (Mensaje 49): registro de errores con folio (90 días), bitácora del panel, segundo factor y métricas por escuela',
    sql: [
      // Un error del API por fila. Sin datos personales: escuela (id), folio, endpoint sin consulta, código, capa,
      // severidad, diagnóstico y el mensaje técnico ya limpio (api/_lib/registro.ts). Sin llave foránea a la escuela:
      // el error de una escuela que se dio de baja también sirve para soporte (y se borra solo a los 90 días).
      `create table if not exists "registro_errores" (
  folio text primary key,
  at timestamptz not null default now(),
  school_id text,
  endpoint text not null,
  metodo text not null,
  estado integer not null,
  codigo text,
  capa text not null check (capa in ('usuario', 'aplicacion', 'base_de_datos', 'proveedor')),
  severidad text not null check (severidad in ('aviso', 'error', 'critico')),
  mensaje text not null,
  traza text,
  diagnostico text not null,
  ms integer
)`,
      `create index if not exists "registro_errores_fecha" on "registro_errores" (at desc)`,
      `create index if not exists "registro_errores_escuela" on "registro_errores" (school_id, at desc)`,
      `alter table "registro_errores" enable row level security`,
      `alter table "registro_errores" force row level security`,
      // Cualquier petición puede ANOTAR su error; solo el panel de la plataforma lo lee; nadie lo edita; y borrar
      // solo se puede lo que ya pasó de 90 días (retención).
      `drop policy if exists anotar on "registro_errores"`,
      `create policy anotar on "registro_errores" for insert with check (true)`,
      `drop policy if exists leer_plataforma on "registro_errores"`,
      `create policy leer_plataforma on "registro_errores" for select using (current_setting('edugrid.plataforma', true) = 'si')`,
      `drop policy if exists retencion on "registro_errores"`,
      `create policy retencion on "registro_errores" for delete
  using (current_setting('edugrid.plataforma', true) = 'si' and at < now() - interval '90 days')`,
      // Bitácora del panel: qué administrador (huella de su correo, nunca el correo), cuándo, qué escuela y qué
      // vio; el acceso de emergencia lleva su justificación escrita. Nunca se edita ni se borra.
      `create table if not exists "bitacora_plataforma" (
  id text primary key,
  at timestamptz not null default now(),
  admin text not null,
  accion text not null,
  school_id text,
  detalle text,
  justificacion text
)`,
      `create index if not exists "bitacora_plataforma_fecha" on "bitacora_plataforma" (at desc)`,
      `alter table "bitacora_plataforma" enable row level security`,
      `alter table "bitacora_plataforma" force row level security`,
      `drop policy if exists solo_plataforma_anotar on "bitacora_plataforma"`,
      `create policy solo_plataforma_anotar on "bitacora_plataforma" for insert with check (current_setting('edugrid.plataforma', true) = 'si')`,
      `drop policy if exists solo_plataforma_leer on "bitacora_plataforma"`,
      `create policy solo_plataforma_leer on "bitacora_plataforma" for select using (current_setting('edugrid.plataforma', true) = 'si')`,
      `create or replace function edugrid_bitacora_inmutable() returns trigger language plpgsql as $$
begin
  raise exception using errcode = '42501', message = 'La bitácora del panel de la plataforma no se puede editar ni borrar.';
end $$`,
      `drop trigger if exists bitacora_plataforma_inmutable on "bitacora_plataforma"`,
      `create trigger bitacora_plataforma_inmutable before update or delete on "bitacora_plataforma" for each row execute function edugrid_bitacora_inmutable()`,
      `drop trigger if exists bitacora_plataforma_sin_truncate on "bitacora_plataforma"`,
      `create trigger bitacora_plataforma_sin_truncate before truncate on "bitacora_plataforma" for each statement execute function edugrid_bitacora_inmutable()`,
      // Segundo factor (TOTP) de cada administrador de la plataforma: el secreto va CIFRADO (EDUGRID_CLAVE_CIFRADO),
      // los códigos de respaldo solo como hash. «ultimo_paso» evita reusar un código; «fallos» bloquea por 15 min.
      `create table if not exists "plataforma_2fa" (
  admin text primary key,
  secreto text,
  pendiente text,
  activo boolean not null default false,
  respaldo jsonb not null default '[]'::jsonb,
  ultimo_paso bigint not null default 0,
  fallos integer not null default 0,
  bloqueado_hasta timestamptz,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
)`,
      // Pase del panel tras el segundo factor: huella del pase, ligado a la huella de la sesión, con vencimiento.
      `create table if not exists "plataforma_pases" (
  token text primary key,
  admin text not null,
  sesion text not null,
  expira_at timestamptz not null,
  created_at timestamptz not null default now()
)`,
      ...['"plataforma_2fa"', '"plataforma_pases"'].flatMap((t) => [
        `alter table ${t} enable row level security`,
        `alter table ${t} force row level security`,
        `drop policy if exists solo_plataforma on ${t}`,
        `create policy solo_plataforma on ${t}
  using (current_setting('edugrid.plataforma', true) = 'si')
  with check (current_setting('edugrid.plataforma', true) = 'si')`,
      ]),
      // Tablero: el panel LEE metadatos de todas las escuelas (nombre, subdominio, fechas y suscripción).
      // Nunca los datos de alumnos: el conteo sale de la función de abajo, escuela por escuela con su RLS.
      ...['"escuelas"', '"suscripciones"', '"suscripcion_estado"'].flatMap((t) => [
        `drop policy if exists para_plataforma on ${t}`,
        `create policy para_plataforma on ${t} for select using (current_setting('edugrid.plataforma', true) = 'si')`,
      ]),
      // Conteo de alumnos activos y último inicio de sesión por escuela: solo números y fechas. Fija
      // «edugrid.escuela» en cada vuelta, así RLS sigue aplicando como en cualquier consulta de esa escuela.
      `create or replace function edugrid_metricas_plataforma()
returns table (escuela text, alumnos integer, ultima_sesion timestamptz) language plpgsql as $$
declare e text;
begin
  for e in select x.school_id from "escuelas" x order by x.school_id loop
    perform set_config('edugrid.escuela', e, true);
    escuela := e;
    select count(*)::int into alumnos from "students" s where s.school_id = e and coalesce(s.data->>'status', 'activo') <> 'baja';
    select max(ss.created_at) into ultima_sesion from "sesiones" ss where ss.school_id = e;
    return next;
  end loop;
  perform set_config('edugrid.escuela', '', true);
end $$`,
    ],
  },
  // Mensaje 67. Es la 22 y no la 21 a propósito: la 21 se apartó para el cotizador (PR #62), que quedó
  // en la 27. Las migraciones se aplican por número faltante, así que el hueco no importa.
  {
    version: 22,
    nombre: 'CFDI 4.0 de la suscripción con Facturama (Mensaje 67): datos fiscales de la escuela y comprobantes timbrados',
    sql: [
      // Datos fiscales de la escuela como RECEPTORA del CFDI de su suscripción (no son los de la escuela como emisora
      // de las facturas a familias, que viven en cfdiConfig). Una fila por escuela.
      `create table if not exists "datos_fiscales" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  rfc text not null,
  razon_social text not null,
  codigo_postal text not null check (codigo_postal ~ '^[0-9]{5}$'),
  regimen text not null,
  uso_cfdi text not null,
  actualizado timestamptz not null default now()
)`,
      ...rls('"datos_fiscales"'),
      // Un comprobante por pago de la suscripción. Solo «timbrado» (con UUID del PAC) es un CFDI válido; el XML y el
      // PDF solo existen si hubo timbre. El error se guarda ya limpio (sin RFC, correos ni llaves). Sin llave foránea
      // al pago a propósito: un CFDI timbrado se conserva aunque cambie el historial de pagos.
      `create table if not exists "cfdi_suscripcion" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  pago_id text not null,
  licencia_folio text not null,
  total numeric(12, 2) not null,
  estado text not null check (estado in ('timbrado', 'sin-datos', 'no-configurado', 'no-aplica', 'error', 'timbrando', 'cancelado', 'cancelacion-en-proceso')),
  modo text check (modo in ('sandbox', 'produccion')),
  facturama_id text,
  uuid text,
  serie text,
  folio text,
  xml text,
  pdf text,
  acuse text,
  timbrado_at timestamptz,
  intentos integer not null default 0,
  error_tipo text,
  error_texto text,
  cancelacion jsonb,
  created_at timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  primary key (school_id, id),
  unique (school_id, pago_id),
  check (estado not in ('timbrado', 'cancelado', 'cancelacion-en-proceso') or uuid is not null)
)`,
      `create unique index if not exists "cfdi_suscripcion_uuid" on "cfdi_suscripcion" (uuid) where uuid is not null`,
      ...rls('"cfdi_suscripcion"'),
      // El panel de la plataforma LEE los comprobantes de todas las escuelas (para descargar, reintentar y cancelar,
      // que luego escriben con la escuela fijada, como cualquier otra consulta).
      `drop policy if exists para_plataforma on "cfdi_suscripcion"`,
      `create policy para_plataforma on "cfdi_suscripcion" for select using (current_setting('edugrid.plataforma', true) = 'si')`,
    ],
  },
  {
    version: 23,
    nombre: 'Contador de visitas del sitio público (Mensaje 84): un solo total agregado',
    sql: [
      // Una sola fila, de la plataforma y no de una escuela (por eso sin school_id). Sin IP, navegador, página ni fila
      // por visita: el total y, para el tope contra abusos, cuántas van en el minuto en curso.
      `create table if not exists "visitas_publicas" (
  id text primary key check (id = 'sitio'),
  total bigint not null default 0,
  minuto timestamptz,
  en_minuto integer not null default 0
)`,
      // Antes de activar RLS: después nadie puede agregar ni borrar filas.
      `insert into "visitas_publicas" (id) values ('sitio') on conflict (id) do nothing`,
      `alter table "visitas_publicas" enable row level security`,
      `alter table "visitas_publicas" force row level security`,
      `drop policy if exists leer on "visitas_publicas"`,
      `create policy leer on "visitas_publicas" for select using (true)`,
      `drop policy if exists contar on "visitas_publicas"`,
      `create policy contar on "visitas_publicas" for update
  using (current_setting('edugrid.visitas', true) = 'si') with check (current_setting('edugrid.visitas', true) = 'si')`,
    ],
  },
  {
    version: 24,
    nombre: 'Mensaje 99: IA del campus (interruptor y tope por escuela, uso con costo estimado y borradores del docente)',
    sql: [
      // Sin fila, la IA está apagada. Solo la administración la enciende (api/_lib/ia.ts).
      `create table if not exists "ia_escuela" (
  school_id text primary key references "escuelas" (school_id) on delete cascade,
  activa boolean not null default false,
  tope_mxn numeric(10,2) not null default 200 check (tope_mxn > 0),
  apagada_mes text,
  cambiado_por text,
  cambiado_at timestamptz
)`,
      // Cada petición al proveedor, sin su texto: quién, qué tipo, tokens y costo estimado en pesos.
      `create table if not exists "ia_uso" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  mes text not null,
  creado timestamptz not null,
  docente_id text not null,
  docente text not null,
  tipo text not null check (tipo in ('tarea', 'rubrica', 'retroalimentacion')),
  proveedor text not null,
  modelo text not null,
  tokens_entrada integer not null default 0,
  tokens_salida integer not null default 0,
  costo_mxn numeric(12,4) not null default 0,
  estado text not null check (estado in ('en-curso', 'lista', 'sin-respuesta', 'error')),
  primary key (school_id, id)
)`,
      `create index if not exists "ia_uso_mes" on "ia_uso" (school_id, mes)`,
      // Los borradores NO están en TABLAS (tablas.ts): nunca viajan por /api/datos. Solo los lee quien los pidió.
      `create table if not exists "ia_borradores" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  docente_id text not null,
  curso_id text not null,
  tipo text not null check (tipo in ('tarea', 'rubrica', 'retroalimentacion')),
  tema text not null,
  nivel text not null,
  titulo text not null,
  contenido text not null,
  estado text not null default 'propuesta' check (estado in ('propuesta', 'aprobada', 'descartada')),
  generado_por text not null,
  generado_at timestamptz not null,
  editado_por text,
  editado_at timestamptz,
  aprobado_por text,
  aprobado_at timestamptz,
  descartado_por text,
  descartado_at timestamptz,
  destino_id text,
  primary key (school_id, id)
)`,
      `create index if not exists "ia_borradores_docente" on "ia_borradores" (school_id, docente_id, curso_id)`,
      ...rls('"ia_escuela"'),
      ...rls('"ia_uso"'),
      ...rls('"ia_borradores"'),
    ],
  },
  {
    version: 25,
    nombre: 'Mensaje 107: conteo de intentos para el límite de peticiones (acceso, contraseña, registro y ligas)',
    sql: [
      // De la plataforma, no de una escuela (por eso sin school_id): se cuenta antes de saber quién es. La clave es una
      // huella; nunca la IP ni el correo. Sin «edugrid.limites» en la transacción, nadie la lee ni la cambia.
      `create table if not exists "limites_uso" (
  clave text primary key,
  cuenta integer not null default 0,
  vence timestamptz not null
)`,
      `create index if not exists "limites_uso_vence" on "limites_uso" (vence)`,
      `alter table "limites_uso" enable row level security`,
      `alter table "limites_uso" force row level security`,
      `drop policy if exists contar on "limites_uso"`,
      `create policy contar on "limites_uso" for all
  using (current_setting('edugrid.limites', true) = 'si') with check (current_setting('edugrid.limites', true) = 'si')`,
    ],
  },
  {
    version: 26,
    nombre: 'Mensaje 113: datos de contacto que se dejan en el chat de ayuda',
    sql: [
      // De la plataforma, no de una escuela (por eso sin school_id): quien escribe casi siempre todavía no tiene cuenta.
      // Dejar los datos solo permite insertar; leerlos, marcarlos o borrarlos, solo el panel de la plataforma.
      `create table if not exists "contactos_ayuda" (
  id text primary key,
  creado timestamptz not null default now(),
  nombre text not null,
  escuela text not null,
  correo text not null default '',
  telefono text not null default '',
  mensaje text not null default '',
  atendido timestamptz,
  check (correo <> '' or telefono <> '')
)`,
      `create index if not exists "contactos_ayuda_creado" on "contactos_ayuda" (creado desc)`,
      `alter table "contactos_ayuda" enable row level security`,
      `alter table "contactos_ayuda" force row level security`,
      `drop policy if exists dejar on "contactos_ayuda"`,
      `create policy dejar on "contactos_ayuda" for insert with check (current_setting('edugrid.contactos', true) = 'si' and atendido is null)`,
      `drop policy if exists solo_plataforma on "contactos_ayuda"`,
      `create policy solo_plataforma on "contactos_ayuda"
  using (current_setting('edugrid.plataforma', true) = 'si')
  with check (current_setting('edugrid.plataforma', true) = 'si')`,
    ],
  },
  {
    version: 27,
    nombre: 'Solicitudes de prueba gratuita desde el sitio público (solo las lee la administración de la plataforma)',
    sql: [
      // Mensaje 61. Se iba a numerar 21; ese número quedó sin usar y no se reutiliza. No es de ninguna escuela (la
      // escuela todavía no existe), así que no lleva school_id. Cualquiera puede dejar una solicitud nueva desde el
      // sitio; solo la administración de la plataforma («edugrid.plataforma») puede leerlas.
      `create table if not exists "solicitudes_prueba" (
  id text primary key,
  data jsonb not null,
  estado text not null default 'nueva' check (estado in ('nueva', 'contactada', 'cerrada')),
  creada timestamptz not null default now()
)`,
      `create index if not exists "solicitudes_prueba_creada" on "solicitudes_prueba" (creada desc)`,
      `create index if not exists "solicitudes_prueba_correo" on "solicitudes_prueba" ((data->>'correo'), creada)`,
      `alter table "solicitudes_prueba" enable row level security`,
      `alter table "solicitudes_prueba" force row level security`,
      `drop policy if exists alta_publica on "solicitudes_prueba"`,
      `create policy alta_publica on "solicitudes_prueba" for insert with check (estado = 'nueva')`,
      `drop policy if exists solo_plataforma on "solicitudes_prueba"`,
      `create policy solo_plataforma on "solicitudes_prueba" for select using (current_setting('edugrid.plataforma', true) = 'si')`,
    ],
  },
  {
    version: 28,
    nombre: 'Progreso por niveles: avances de cada estudiante (avances), con RLS por escuela',
    sql: [
      // Mensaje 125. Misma forma que todas las tablas de datos (en una base nueva ya la creó la migración 1). El giro de la
      // escuela vive en «escuelas».data.giro: las que ya existían no lo tienen y siguen en escolar.
      `create table if not exists "avances" (
  school_id text not null references "escuelas" (school_id) on delete cascade,
  id text not null,
  orden bigint generated always as identity,
  data jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (school_id, id)
)`,
      ...rls('"avances"'),
      `create index if not exists "avances_escuela_orden" on "avances" (school_id, orden)`,
      `create index if not exists "avances_estudiante" on "avances" (school_id, (data->>'studentId'))`,
    ],
  },
]

const CREAR_CONTROL = `create table if not exists "edugrid_migraciones" (
  version integer primary key,
  nombre text not null,
  aplicada timestamptz not null default now()
)`

/**
 * Crea el rol edugrid_app y le da permiso sobre las tablas. Si el usuario de la
 * base no puede crear roles, no falla: el aislamiento queda a cargo del filtro
 * por school_id que llevan todas las consultas (y de RLS si el rol no lo omite).
 */
const PERMISOS = `do $$
begin
  if not exists (select 1 from pg_roles where rolname = '${ROL_APP}') then
    create role ${ROL_APP} nologin;
  end if;
  grant usage on schema public to ${ROL_APP};
  grant select, insert, update, delete on all tables in schema public to ${ROL_APP};
  grant usage, select on all sequences in schema public to ${ROL_APP};
  if not pg_has_role(current_user, '${ROL_APP}', 'SET') then
    execute format('grant %I to %I', '${ROL_APP}', current_user);
  end if;
exception when others then
  raise notice 'EDUGRID: no se pudo preparar el rol ${ROL_APP}: %', sqlerrm;
end $$`

const PUEDE_ROL = `case when exists (select 1 from pg_roles where rolname = '${ROL_APP}') then pg_has_role(current_user, '${ROL_APP}', 'SET') else false end`

/**
 * Prepara la base y dice si las consultas pueden usar el rol edugrid_app.
 * Camino rápido (lo normal en cada arranque del servidor): una sola consulta
 * confirma que no falta ninguna migración. Si falta algo, aplica lo que falte.
 */
export async function prepararEsquema(db: Ejecutor): Promise<{ aplicadas: number[]; puedeUsarRol: boolean }> {
  const ultima = MIGRACIONES.at(-1)?.version ?? 0
  try {
    const [f] = await db.consulta(`select coalesce(max(version), 0)::int as v, count(*)::int as n, ${PUEDE_ROL} as puede from "edugrid_migraciones"`)
    if (Number(f?.v) === ultima && Number(f?.n) === MIGRACIONES.length) return { aplicadas: [], puedeUsarRol: f?.puede === true }
  } catch {
    // La tabla de control todavía no existe: base nueva.
  }
  const aplicadas = await migrar(db)
  return { aplicadas, puedeUsarRol: await puedeUsarRol(db) }
}

/** Aplica las migraciones que falten. Se puede llamar muchas veces sin problema. */
export async function migrar(db: Ejecutor): Promise<number[]> {
  await db.consulta(CREAR_CONTROL)
  const hechas = new Set((await db.consulta('select version from "edugrid_migraciones"')).map((r) => Number(r.version)))
  const aplicadas: number[] = []
  for (const m of MIGRACIONES) {
    if (hechas.has(m.version)) continue
    const consultas: Consulta[] = [
      ...m.sql.map((text) => ({ text })),
      { text: 'insert into "edugrid_migraciones" (version, nombre) values ($1, $2) on conflict (version) do nothing', params: [m.version, m.nombre] },
    ]
    await db.transaccion(consultas)
    aplicadas.push(m.version)
  }
  // Los permisos se repasan después de migrar, así cubren también las tablas nuevas.
  await db.consulta(PERMISOS)
  return aplicadas
}

/** ¿Puede este usuario cambiarse al rol edugrid_app? Entonces RLS se aplica aunque sea dueño de las tablas. */
export async function puedeUsarRol(db: Ejecutor): Promise<boolean> {
  const [fila] = await db.consulta(
    `select ${PUEDE_ROL} as puede`,
  )
  return fila?.puede === true
}

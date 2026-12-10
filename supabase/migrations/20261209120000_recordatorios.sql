-- =============================================================================
-- Fase 6 · 6.1 — Recordatorios: ajustes, el tipo «recordatorio» y qué cita toca
-- =============================================================================
-- Decidido por Mariana el 09/12/2026 (PN-01 a PN-10):
--
--   · PN-01/PN-02: cada negocio enciende o apaga los recordatorios (de serie,
--     encendidos) y elige cuántas horas antes salen (de serie, 24).
--   · PN-09: el email del negocio, para que las respuestas de la clienta le
--     lleguen a él («responder a»), y su dominio propio si lo pidió (lo pone
--     Mariana después de verificarlo en el proveedor; NULL = el nuestro).
--   · PN-08: «no quiero recibir recordatorios», por clienta y negocio (la
--     ficha ya es de un solo negocio). NULL = sí los recibe.
--   · email_messages admite el tipo 'recordatorio', con la hora de inicio a la
--     que se refiere y cuántas veces se intentó mandar. Un índice único por
--     cita y hora de inicio es el seguro contra los duplicados (D-: el seguro
--     va en la base, no en el código): dos pasadas a la vez no pueden crear
--     dos recordatorios de la misma cita a la misma hora. Si la cita se mueve,
--     la hora nueva tiene el suyo.
--   · app.recordatorios_pendientes(negocio, ahora): las citas a las que toca
--     mandar (o reintentar) el recordatorio en este momento. Es la regla de
--     PN-01 en un solo sitio:
--       - sale `horas` antes, pero nunca después de 2 h antes de que se cierre
--         el plazo de cancelación (PR-07): sale max(horas, plazo + 2) antes;
--       - nunca de noche: si cae entre las 21:00 y las 9:00 (hora del
--         negocio), se adelanta a las 20:00 de la tarde anterior;
--       - si la cita se reservó (o se le mandó la confirmación de su hora
--         nueva) después de ese momento, no sale: acaba de recibirla;
--       - no sale si faltan 2 h o menos para la cita (ya no sirve), ni de
--         citas canceladas, ni sin email (PN-07), ni a quien pidió no
--         recibirlos (PN-08), ni de negocios pausados o con los recordatorios
--         apagados;
--       - un envío fallido se reintenta hasta 3 veces; uno que se quedó
--         «pendiente» más de 15 minutos (la pasada se cortó) cuenta como
--         fallido.
--     SECURITY INVOKER y filtrando por el negocio que se pasa (T-03).
--
-- No se toca ninguna migración anterior.
-- =============================================================================

set search_path = public;

-- -----------------------------------------------------------------------------
-- businesses — ajustes de los recordatorios y del remitente
-- -----------------------------------------------------------------------------
alter table public.businesses
  add column recordatorios_activos boolean not null default true,
  add column recordatorio_horas integer not null default 24
    constraint businesses_recordatorio_horas_rango check (recordatorio_horas between 1 and 168),
  add column email_negocio text
    constraint businesses_email_negocio_formato
      check (email_negocio is null or (email_negocio = lower(email_negocio) and email_negocio ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  add column dominio_remitente text
    constraint businesses_dominio_remitente_formato
      check (dominio_remitente is null or dominio_remitente ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$');

comment on column public.businesses.recordatorios_activos is
  'PN-02: si el negocio manda recordatorios por email antes de cada cita. De serie, sí.';
comment on column public.businesses.recordatorio_horas is
  'PN-01: cuántas horas antes sale el recordatorio (de serie 24). Nunca después de 2 h antes de que se cierre el plazo de cancelación, y nunca de noche.';
comment on column public.businesses.email_negocio is
  'PN-09: el email del negocio. Los emails a sus clientas salen con «responder a» este email, para que las respuestas le lleguen a él. NULL = sin «responder a».';
comment on column public.businesses.dominio_remitente is
  'PN-09 (B): el dominio propio del negocio (p. ej. esteticaaurora.com), verificado en el proveedor de email. Si está, los emails salen de citas@ese dominio; NULL = del dominio de MAZZMKT. Lo pone Mariana (el cliente no lo ve).';

-- -----------------------------------------------------------------------------
-- customers — «no quiero recibir recordatorios» (PN-08)
-- -----------------------------------------------------------------------------
alter table public.customers add column sin_recordatorios_en timestamptz;

comment on column public.customers.sin_recordatorios_en is
  'PN-08: cuándo pidió no recibir recordatorios de este negocio. NULL = los recibe. Las confirmaciones le siguen llegando. Se puede deshacer.';

-- -----------------------------------------------------------------------------
-- email_messages — el tipo «recordatorio»
-- -----------------------------------------------------------------------------
alter table public.email_messages
  drop constraint email_messages_tipo_check,
  add constraint email_messages_tipo_check check (tipo in ('confirmacion', 'cancelacion', 'codigo', 'recordatorio')),
  add column cita_inicio timestamptz,
  add column intentos integer not null default 1 constraint email_messages_intentos_rango check (intentos between 1 and 3),
  add constraint email_messages_recordatorio_con_cita
    check (tipo <> 'recordatorio' or (appointment_id is not null and cita_inicio is not null));

create unique index email_messages_un_recordatorio_por_hora
  on public.email_messages (business_id, appointment_id, cita_inicio)
  where tipo = 'recordatorio';

comment on column public.email_messages.cita_inicio is
  'Fase 6: en un recordatorio, la hora de inicio de la cita a la que se refiere. Si la cita se mueve, la hora nueva tiene su propio recordatorio.';
comment on column public.email_messages.intentos is
  'Fase 6: cuántas veces se intentó mandar (un recordatorio fallido se reintenta hasta 3).';
comment on index public.email_messages_un_recordatorio_por_hora is
  'Fase 6: el seguro contra los duplicados. Un solo recordatorio por cita y hora de inicio, aunque dos pasadas corran a la vez.';

-- -----------------------------------------------------------------------------
-- app.recordatorio_envio — cuándo sale el recordatorio de una cita (PN-01)
-- -----------------------------------------------------------------------------
create or replace function app.recordatorio_envio(
  p_inicio timestamptz,
  p_timezone text,
  p_horas integer,
  p_plazo_cancelacion integer
)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  with bruto as (
    select (p_inicio - make_interval(hours => greatest(p_horas, case when p_plazo_cancelacion > 0 then p_plazo_cancelacion + 2 else 0 end)))
             at time zone p_timezone as local
  )
  select (case
            when extract(hour from local) >= 21 then date_trunc('day', local) + interval '20 hours'
            when extract(hour from local) < 9  then date_trunc('day', local) - interval '4 hours'
            else local
          end) at time zone p_timezone
    from bruto
$$;

comment on function app.recordatorio_envio(timestamptz, text, integer, integer) is
  'PN-01: el momento en que sale el recordatorio de una cita: max(horas, plazo de cancelación + 2) antes y, si cae entre las 21:00 y las 9:00 (hora del negocio), a las 20:00 de la tarde anterior.';

-- -----------------------------------------------------------------------------
-- app.recordatorios_pendientes — las citas a las que toca mandarlo ahora
-- -----------------------------------------------------------------------------
create or replace function app.recordatorios_pendientes(p_business_id uuid, p_ahora timestamptz default now())
returns table (appointment_id uuid, start_at timestamptz, envio_at timestamptz, email_id uuid, intentos integer)
language sql
stable
set search_path = ''
as $$
  select a.id, a.start_at, x.envio, m.id, coalesce(m.intentos, 0)
    from public.appointments a
    join public.businesses b on b.id = a.business_id
    join public.customers c  on c.business_id = a.business_id and c.id = a.customer_id
    cross join lateral (
      select app.recordatorio_envio(a.start_at, b.timezone, b.recordatorio_horas, b.cancelacion_plazo_horas) as envio
    ) x
    left join public.email_messages m
      on m.business_id = a.business_id and m.appointment_id = a.id
     and m.tipo = 'recordatorio' and m.cita_inicio = a.start_at
   where a.business_id = p_business_id
     and b.estado <> 'pausado'
     and b.recordatorios_activos
     and a.estado = 'confirmada'
     and c.email is not null
     and c.sin_recordatorios_en is null
     and x.envio <= p_ahora
     and a.start_at > p_ahora + interval '2 hours'
     and a.created_at <= x.envio
     and not exists (
       select 1 from public.email_messages conf
        where conf.business_id = a.business_id and conf.appointment_id = a.id
          and conf.tipo = 'confirmacion' and conf.created_at > x.envio)
     and (m.id is null
          or (m.intentos < 3
              and (m.estado = 'fallido' or (m.estado = 'pendiente' and m.created_at < p_ahora - interval '15 minutes'))))
   order by a.start_at, a.id
$$;

comment on function app.recordatorios_pendientes(uuid, timestamptz) is
  'PN-01, PN-07, PN-08: las citas de UN negocio a las que toca mandar (email_id NULL) o reintentar (email_id del fallido) el recordatorio en p_ahora.';

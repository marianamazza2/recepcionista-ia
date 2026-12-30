-- =============================================================================
-- Portal nuevo · N.3 — Los datos del Inicio (PC-24)
-- =============================================================================
-- El Inicio cuenta qué ha hecho Tiqsi: lo reservado desde el último cierre y,
-- en la semana, cuánto se reservó con el local cerrado. Las dos cosas las
-- decide la base, con el horario y los festivos del LOCAL (staff_id null),
-- nunca el navegador.
--
--   · appointments.prueba: la cita se reservó desde «Probar el chat» (PI-13).
--     Sigue siendo una cita de verdad en la agenda, pero no la reservó una
--     clienta: no cuenta en el Inicio. Las de antes se quedan en false.
--   · app.abierto_del_local: los ratos en que abre el local entre dos días,
--     con los festivos ya quitados.
--   · app.ultimo_cierre: la última vez que el local cerró DEL TODO ese día. La
--     pausa del mediodía no es un cierre: a las 17:00, «desde que cerraste»
--     sigue siendo desde ayer por la noche.
--   · app.reservas_de_tiqsi: las citas que reservó el agente y siguen en pie.
--     Mover una cita crea otra fila (D-114): cuenta la primera de la cadena,
--     así mover una reserva desde la agenda no la vuelve a contar.
--
-- No se toca ninguna migración anterior.
-- =============================================================================

set search_path = public;

alter table public.appointments add column prueba boolean not null default false;
comment on column public.appointments.prueba is
  'PI-13 + PC-24: reservada desde «Probar el chat» del panel. No cuenta en el Inicio del portal.';

-- -----------------------------------------------------------------------------
-- Cuándo abre el local
-- -----------------------------------------------------------------------------
create function app.abierto_del_local(p_business_id uuid, p_desde date, p_hasta date)
returns tstzmultirange
language sql
stable
set search_path = ''
as $$
  select coalesce(
           (select pg_catalog.range_agg(pg_catalog.tstzrange((d.dia + bh.hora_apertura) at time zone b.timezone,
                                                             (d.dia + bh.hora_cierre)   at time zone b.timezone))
              from public.businesses b
              join public.business_hours bh on bh.business_id = b.id and bh.staff_id is null
              cross join lateral (
                select p_desde + n as dia from pg_catalog.generate_series(0, p_hasta - p_desde) n) d
             where b.id = p_business_id
               and bh.weekday = extract(dow from d.dia)),
           '{}'::tstzmultirange)
       - coalesce(
           (select pg_catalog.range_agg(pg_catalog.tstzrange(t.desde, t.hasta))
              from public.time_off t
             where t.business_id = p_business_id and t.staff_id is null),
           '{}'::tstzmultirange);
$$;

comment on function app.abierto_del_local(uuid, date, date) is
  'PC-24: los ratos en que abre el local entre dos días locales (incluidos), en UTC, sin los festivos del local. No mira el horario de cada profesional.';

create function app.ultimo_cierre(p_business_id uuid, p_ahora timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  -- Cada día, su último cierre; de esos, el último que ya pasó. El microsegundo
  -- es para que cerrar a medianoche sea del día que termina.
  select max(c.cierre)
    from (select max(upper(r)) as cierre
            from public.businesses b
            cross join lateral unnest(app.abierto_del_local(
                   b.id,
                   (p_ahora at time zone b.timezone)::date - 60,
                   (p_ahora at time zone b.timezone)::date + 1)) as r
           where b.id = p_business_id
           group by ((upper(r) - interval '1 microsecond') at time zone b.timezone)::date) c
   where c.cierre <= p_ahora;
$$;

comment on function app.ultimo_cierre(uuid, timestamptz) is
  'PC-24: la última vez que el local cerró al acabar el día. Null si no ha cerrado en 60 días o no tiene horario.';

-- -----------------------------------------------------------------------------
-- Lo que ha reservado Tiqsi
-- -----------------------------------------------------------------------------
create function app.reservas_de_tiqsi(p_business_id uuid, p_desde timestamptz, p_hasta timestamptz)
returns table (appointment_id uuid, reservada_at timestamptz, con_local_cerrado boolean)
language sql
stable
set search_path = ''
as $$
  with recursive cadena as (
    -- La primera de cada cadena: la reserva de verdad.
    select a.id, a.id as raiz, a.estado, a.created_at
      from public.appointments a
     where a.business_id = p_business_id
       and a.reprogramada_desde is null
       and a.origen = 'agente'
       and not a.prueba
       and a.created_at >= p_desde and a.created_at < p_hasta
    union
    select h.id, c.raiz, h.estado, c.created_at
      from cadena c
      join public.appointments h on h.business_id = p_business_id and h.reprogramada_desde = c.id
  ), abierto as (
    select app.abierto_del_local(b.id, (p_desde at time zone b.timezone)::date, (p_hasta at time zone b.timezone)::date) as ratos
      from public.businesses b
     where b.id = p_business_id
  )
  select c.id, c.created_at, not (abierto.ratos @> c.created_at)
    from cadena c cross join abierto
   where c.estado <> 'cancelada';
$$;

comment on function app.reservas_de_tiqsi(uuid, timestamptz, timestamptz) is
  'PC-24: las citas en pie que reservó el agente entre dos instantes, y si el local estaba cerrado al reservar. Ni las cargadas a mano, ni las de prueba (PI-13), ni las canceladas; una cita movida cuenta una vez, cuando se reservó.';

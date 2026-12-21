-- =============================================================================
-- Fase 7 · 7.1 — Las citas en el Google Calendar del negocio
-- =============================================================================
-- Decidido por Mariana el 15/12/2026 (PG-01 a PG-11). La agenda sigue siendo
-- la de Tiqsi; Google es un ESPEJO (D-112): todo lo que pasa en Tiqsi se
-- copia en el calendario «Citas · …» del negocio, y de Google vuelven solo
-- borrar (cancela, PG-06) y mover o cambiar la duración (PG-10).
--
--   · integrations (Fase 0) gana su estado: conectada / desconectada, desde
--     cuándo, por qué se desconectó y el último error (PG-04, PG-08). Las
--     credenciales siguen en `credenciales`, SIEMPRE cifradas por la
--     aplicación (D-115); el id del calendario, el sync token y el canal de
--     avisos van en `config`.
--   · businesses.google_bloquear_ocupado (PG-05): ajuste por negocio, de serie
--     APAGADO.
--   · appointments.reprogramada_desde (D-114): mover una cita crea otra fila
--     (D-36); la nueva apunta a la anterior para heredar su entrada de Google
--     en vez de borrarla y crear otra. appointments.cancelada_desde (PG-06):
--     la marca «cancelada desde Google Calendar».
--   · google_conexiones: el `state` de OAuth, de un solo uso y solo su hash
--     (como los demás tokens del proyecto), con el verificador de PKCE.
--   · calendario_entradas: qué entrada de Google tiene cada cita (una por
--     cita, nunca dos: UNIQUE por cita y por entrada) y lo último que Tiqsi
--     escribió en ella (para reconocer su propio eco, PG-10).
--   · calendario_cola (D-113): «pendiente de copiar», una fila por cita. La
--     escribe un TRIGGER de appointments, así que entra en la MISMA
--     transacción que la cita, venga de donde venga (chat, portal, panel,
--     enlace del email, chat del alta). Solo si el negocio tiene Google
--     conectado: sin Google no se escribe nada (DoD 10).
--   · calendario_ocupado (PG-05): lo «ocupado» del calendario principal de la
--     cuenta conectada, sin títulos (puede ser algo personal).
--   · calendario_avisos: lo que el portal y el panel tienen que contarle al
--     negocio (PG-10 «no se pudo mover…», PG-05 «hay algo ocupado encima de
--     una cita», PG-06 borrados en masa, PG-08 desconexión).
--   · El motor: app.slot_es_valido acepta una duración propia de la cita
--     (PG-10: cambiar la duración en Google) y, si el negocio tiene PG-05
--     encendido, rechaza con RA012 lo que pisa algo ocupado en Google. Solo
--     para las clientas (p_manual = false): PG-05 dice «deja de ofrecerse a
--     las clientas»; recepción y Google mismo deciden a conciencia.
--     book_appointment acepta la misma duración.
--
-- No se toca ninguna migración anterior.
-- =============================================================================

set search_path = public;

-- -----------------------------------------------------------------------------
-- businesses — PG-05
-- -----------------------------------------------------------------------------
alter table public.businesses
  add column google_bloquear_ocupado boolean not null default false;

comment on column public.businesses.google_bloquear_ocupado is
  'PG-05: si lo «ocupado» del calendario principal de la cuenta de Google conectada deja de ofrecerse a las clientas (para todo el local). De serie, apagado. Lo «disponible» y lo de todo el día no bloquea.';

-- -----------------------------------------------------------------------------
-- integrations — el estado de la conexión (PG-04, PG-08)
-- -----------------------------------------------------------------------------
alter table public.integrations
  add column estado text not null default 'conectada'
    constraint integrations_estado_valido check (estado in ('conectada', 'desconectada')),
  add column conectada_at timestamptz,
  add column desconexion_motivo text
    constraint integrations_desconexion_motivo_valido
      check (desconexion_motivo is null or desconexion_motivo in ('negocio', 'mariana', 'permiso', 'calendario_borrado')),
  add column ultimo_error text,
  add column ultimo_error_at timestamptz,
  add column sincronizada_at timestamptz;

comment on column public.integrations.estado is
  'Fase 7: conectada (se copia) o desconectada (no se copia nada; lo que hay en Google se queda, PG-08).';
comment on column public.integrations.desconexion_motivo is
  'PG-08: negocio o mariana (a propósito), permiso (Google ya no deja: retiró el permiso o cambió la contraseña) o calendario_borrado (borraron «Citas · …» entero: no cancela nada, PG-06).';
comment on column public.integrations.ultimo_error is
  'PG-08: el último fallo hablando con Google (solo lo ve Mariana en su panel). Se borra al volver a ir bien.';
comment on column public.integrations.credenciales is
  'Credenciales de la integración, SIEMPRE cifradas por la aplicación (Fase 7: AES-256-GCM con INTEGRACIONES_CLAVE, D-115). Nunca en claro.';

-- El canal de avisos de Google se busca por su id sin conocer el negocio
-- (la ruta pública de los avisos, D-117).
create index integrations_canal_google_idx
  on public.integrations ((config -> 'canal' ->> 'id'))
  where tipo = 'google_calendar';

-- -----------------------------------------------------------------------------
-- appointments — de dónde viene una cita movida y quién la canceló
-- -----------------------------------------------------------------------------
alter table public.appointments
  add column reprogramada_desde uuid,
  add column cancelada_desde text
    constraint appointments_cancelada_desde_valido
      check (cancelada_desde is null or cancelada_desde in ('google_calendar')),
  add constraint appointments_reprogramada_desde_fkey
    foreign key (business_id, reprogramada_desde)
    references public.appointments (business_id, id)
    on delete set null (reprogramada_desde);

create index appointments_reprogramada_desde_idx
  on public.appointments (reprogramada_desde)
  where reprogramada_desde is not null;

comment on column public.appointments.reprogramada_desde is
  'D-114 (Fase 7): si esta cita es la hora nueva de otra (mover = cancelar + crear, D-36), cuál era. Así hereda su entrada de Google Calendar y el .ics de la clienta se actualiza en vez de duplicarse.';
comment on column public.appointments.cancelada_desde is
  'PG-06: google_calendar si se canceló porque el negocio borró su entrada en Google. NULL en los demás casos.';

-- -----------------------------------------------------------------------------
-- google_conexiones — el `state` de OAuth (de un solo uso, solo su hash)
-- -----------------------------------------------------------------------------
create table public.google_conexiones (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  state_hash  text not null unique,
  verificador text not null,
  quien       text not null,
  expira_at   timestamptz not null,
  usado_at    timestamptz,
  created_at  timestamptz not null default now(),
  constraint google_conexiones_state_hash_formato check (state_hash ~ '^[0-9a-f]{64}$')
);

comment on table public.google_conexiones is
  'Fase 7 (PG-04): cada «Conectar Google Calendar» deja aquí su state (solo el hash SHA-256) y el verificador de PKCE. De un solo uso y caduca a los 15 minutos. El negocio sale de aquí al volver de Google, nunca de la URL (PC-02).';

-- -----------------------------------------------------------------------------
-- calendario_entradas — una entrada de Google por cita
-- -----------------------------------------------------------------------------
create table public.calendario_entradas (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id) on delete cascade,
  appointment_id uuid not null,
  evento_id      text not null,
  -- Lo último que Tiqsi escribió (PG-10: lo que vuelve igual es su eco).
  inicio         timestamptz,
  fin            timestamptz,
  etag           text,
  escrita_at     timestamptz,
  -- Tiqsi la borró (la cita se canceló aquí): si Google la da por borrada, no es un cambio.
  borrada_at     timestamptz,
  -- PG-06: la borraron en Google. Con la cita todavía en pie = espera la pregunta de los borrados en masa.
  borrada_en_google_at timestamptz,
  created_at     timestamptz not null default now(),
  unique (business_id, appointment_id),
  unique (business_id, evento_id),
  foreign key (business_id, appointment_id) references public.appointments (business_id, id) on delete cascade,
  constraint calendario_entradas_evento_formato check (evento_id ~ '^[a-v0-9]+$' and length(evento_id) between 5 and 1024)
);

create index calendario_entradas_borradas_en_google_idx
  on public.calendario_entradas (business_id, borrada_en_google_at)
  where borrada_en_google_at is not null;

comment on table public.calendario_entradas is
  'Fase 7 (DoD 4): qué entrada de Google tiene cada cita. Una por cita y una cita por entrada (dos UNIQUE): nunca dos entradas para la misma cita. Al mover una cita, la fila pasa a la nueva (D-114).';
comment on column public.calendario_entradas.evento_id is
  'El id de la entrada en Google. Sale del id de la cita (base32hex), así que reintentar nunca crea otra: Google responde «ya existe» y se actualiza (D-114).';

-- -----------------------------------------------------------------------------
-- calendario_cola — «pendiente de copiar» (D-113)
-- -----------------------------------------------------------------------------
create table public.calendario_cola (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id) on delete cascade,
  appointment_id uuid not null,
  cambiada_at    timestamptz not null default clock_timestamp(),
  proximo_at     timestamptz not null default now(),
  intentos       integer not null default 0 check (intentos between 0 and 10),
  reclamada_hasta timestamptz,
  ultimo_error   text,
  unique (business_id, appointment_id),
  foreign key (business_id, appointment_id) references public.appointments (business_id, id) on delete cascade
);

create index calendario_cola_pendientes_idx on public.calendario_cola (proximo_at) where intentos < 10;

comment on table public.calendario_cola is
  'D-113: citas cuya entrada de Google hay que poner al día. Una fila por cita (lo que se copia es cómo está la cita AL COPIARLA, no cada cambio). La escribe el trigger app.encolar_calendario en la misma transacción que la cita. Se procesa en seguida y, si falla, la tarea de cada 15 minutos la reintenta (hasta 10 veces, PG-08).';
comment on column public.calendario_cola.cambiada_at is
  'Cuándo cambió la cita por última vez. Si cambia mientras se copia, la fila no se borra al terminar: se copia otra vez.';

-- -----------------------------------------------------------------------------
-- calendario_ocupado — PG-05
-- -----------------------------------------------------------------------------
create table public.calendario_ocupado (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  desde       timestamptz not null,
  hasta       timestamptz not null,
  constraint calendario_ocupado_rango check (hasta > desde)
);

create index calendario_ocupado_negocio_idx on public.calendario_ocupado (business_id, desde);

comment on table public.calendario_ocupado is
  'PG-05: las horas «ocupadas» del calendario principal de la cuenta de Google conectada (freebusy), para las próximas semanas. Sin títulos: puede ser algo personal. Se rehace entera en cada pasada.';

-- -----------------------------------------------------------------------------
-- calendario_avisos — lo que el negocio tiene que saber
-- -----------------------------------------------------------------------------
create table public.calendario_avisos (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id) on delete cascade,
  tipo           text not null
    constraint calendario_avisos_tipo_valido
      check (tipo in ('no_cabe', 'ocupado_encima', 'borrados_en_masa', 'desconectada')),
  texto          text not null check (length(trim(texto)) > 0),
  appointment_id uuid,
  created_at     timestamptz not null default now(),
  resuelto_at    timestamptz,
  foreign key (business_id, appointment_id) references public.appointments (business_id, id) on delete cascade
);

create index calendario_avisos_abiertos_idx on public.calendario_avisos (business_id, created_at) where resuelto_at is null;
create unique index calendario_avisos_uno_por_cita
  on public.calendario_avisos (business_id, tipo, appointment_id)
  where resuelto_at is null and appointment_id is not null;

comment on table public.calendario_avisos is
  'Fase 7: avisos para el portal y el panel. no_cabe (PG-10: un cambio hecho en Google no cabía y se devolvió), ocupado_encima (PG-05: algo ocupado en Google pisa una cita ya reservada; no se anula), borrados_en_masa (PG-06: más de 5 borradas en pocos minutos esperan respuesta), desconectada (PG-08).';

-- -----------------------------------------------------------------------------
-- RLS en lo nuevo (maestro §3.3), igual que en …120600_rls.sql
-- -----------------------------------------------------------------------------
do $do$
declare
  v_tabla text;
begin
  foreach v_tabla in array array['google_conexiones', 'calendario_entradas', 'calendario_cola', 'calendario_ocupado', 'calendario_avisos'] loop
    execute format('alter table public.%I enable row level security', v_tabla);
    execute format(
      'create policy tenant_isolation on public.%I
         for all
         using      (business_id = app.current_business_id())
         with check (business_id = app.current_business_id())',
      v_tabla
    );
    execute format(
      'comment on policy tenant_isolation on public.%I is %L',
      v_tabla,
      'Aislamiento por tenant. El backend (service_role) hace BYPASSRLS; esta política cubre el resto de accesos.'
    );
  end loop;
end
$do$;

-- -----------------------------------------------------------------------------
-- app.encolar_calendario — la cola en la misma transacción que la cita (D-113)
-- -----------------------------------------------------------------------------
-- Se dispara al crear una cita o al cambiarle la hora, el estado, la
-- profesional o el servicio. Solo encola si el negocio tiene Google
-- CONECTADO; y una cita ya pasada solo si tiene entrada (PG-07: las pasadas
-- no se copian). Si la cita ya estaba en la cola, se marca como cambiada otra
-- vez y vuelve a intentarse ya.
create function app.encolar_calendario()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.integrations i
     where i.business_id = new.business_id
       and i.tipo = 'google_calendar'
       and i.activa
       and i.estado = 'conectada'
  ) then
    return null;
  end if;

  if new.end_at <= now() and not exists (
    select 1 from public.calendario_entradas e
     where e.business_id = new.business_id and e.appointment_id = new.id
  ) then
    return null;
  end if;

  insert into public.calendario_cola (business_id, appointment_id)
  values (new.business_id, new.id)
  on conflict (business_id, appointment_id) do update
    set cambiada_at = clock_timestamp(),
        proximo_at  = now(),
        intentos    = 0,
        reclamada_hasta = null,
        ultimo_error = null;
  return null;
end;
$$;

comment on function app.encolar_calendario() is
  'D-113: apunta la cita en calendario_cola en la misma transacción que el cambio, si el negocio tiene Google Calendar conectado. Las pasadas sin entrada no se copian (PG-07).';

create trigger appointments_encolar_calendario
  after insert or update of start_at, end_at, estado, staff_id, service_id
  on public.appointments
  for each row
  execute function app.encolar_calendario();

-- -----------------------------------------------------------------------------
-- app.slot_es_valido — duración propia (PG-10) y lo ocupado en Google (PG-05)
-- -----------------------------------------------------------------------------
-- Mismo orden de comprobaciones que en …20261119120000_portal_cliente. Dos
-- cosas nuevas:
--   · p_duracion_min: la cita dura eso en vez de lo de su servicio (PG-10:
--     el negocio la estiró o la acortó en Google). El margen sigue siendo el
--     del servicio.
--   · RA012 (PG-05): con google_bloquear_ocupado, un hueco que pisa algo
--     ocupado en Google no vale. Solo para las clientas (p_manual = false).
-- Se añade un argumento con valor de serie: se borra la firma anterior en la
-- misma migración (supabase/AGENTS.md §9).
drop function app.slot_es_valido(uuid, uuid, uuid, timestamptz, boolean);

create function app.slot_es_valido(
  p_business_id  uuid,
  p_service_id   uuid,
  p_staff_id     uuid,
  p_start_at     timestamptz,
  p_manual       boolean default false,
  p_duracion_min integer default null
)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_neg        record;
  v_duracion   interval;
  v_buffer     interval;
  v_fin        timestamptz;   -- fin de la cita (lo que se guarda en end_at)
  v_fin_margen timestamptz;   -- fin de la cita + el margen del servicio
  v_fin_jornada timestamptz;  -- lo que tiene que caber dentro del horario
  v_dia        date;
  v_suelto     boolean;       -- PC-06: el hueco cabe en un turno suelto de ella
begin
  -- --- Estructura: negocio, servicio, profesional ------------------------------
  select b.timezone, b.antelacion_min_horas, b.intervalo_huecos_min, b.margen_dentro_horario, b.google_bloquear_ocupado
    into v_neg
    from public.businesses b
   where b.id = p_business_id;

  if not found then
    return '23503';
  end if;

  select make_interval(mins => coalesce(p_duracion_min, s.duracion_min)), make_interval(mins => s.buffer_min)
    into v_duracion, v_buffer
    from public.services s
   where s.id = p_service_id
     and s.business_id = p_business_id
     and s.activo;

  if not found then
    return '23503';
  end if;

  if not exists (
    select 1 from public.staff st
     where st.id = p_staff_id and st.business_id = p_business_id and st.activo
  ) then
    return '23503';
  end if;

  if not exists (
    select 1 from public.staff_services ss
     where ss.staff_id = p_staff_id and ss.service_id = p_service_id
  ) then
    return '23514';
  end if;

  v_fin        := p_start_at + v_duracion;
  v_fin_margen := v_fin + v_buffer;
  v_fin_jornada := case when v_neg.margen_dentro_horario then v_fin_margen else v_fin end;

  v_dia := (p_start_at at time zone v_neg.timezone)::date;

  -- --- RA001 · horario, rejilla y cierre (PD-01, PR-01, PR-02) ----------------
  if not exists (
    select 1
      from app.tramos_efectivos(p_business_id, p_staff_id, v_dia) t
     where p_start_at >= t.desde
       and v_fin_jornada <= t.hasta
       and (p_manual
            or mod(extract(epoch from (p_start_at - t.desde))::numeric,
                   v_neg.intervalo_huecos_min * 60) = 0)
  ) then
    return 'RA001';
  end if;

  -- --- RA002 · festivos y ausencias -------------------------------------------
  v_suelto := exists (
    select 1
      from app.tramos_efectivos(p_business_id, p_staff_id, v_dia) t
     where t.suelto
       and p_start_at >= t.desde
       and v_fin_jornada <= t.hasta
  );

  if exists (
    select 1 from public.time_off o
     where o.business_id = p_business_id
       and (case when v_suelto then o.staff_id = p_staff_id
                 else (o.staff_id is null or o.staff_id = p_staff_id) end)
       and tstzrange(o.desde, o.hasta) && tstzrange(p_start_at, v_fin_jornada)
  ) then
    return 'RA002';
  end if;

  -- --- RA003 · antelación mínima (PD-05) --------------------------------------
  if not p_manual
     and p_start_at < now() + make_interval(hours => v_neg.antelacion_min_horas) then
    return 'RA003';
  end if;

  -- --- RA012 · ocupado en el Google del negocio (PG-05) -----------------------
  -- Solo a las clientas: a mano (recepción, o el negocio moviendo en Google)
  -- se decide a conciencia.
  if not p_manual
     and v_neg.google_bloquear_ocupado
     and exists (
       select 1 from public.calendario_ocupado o
        where o.business_id = p_business_id
          and tstzrange(o.desde, o.hasta) && tstzrange(p_start_at, v_fin)
     ) then
    return 'RA012';
  end if;

  -- --- 23P01 · otra cita en el mismo tramo de servicio ------------------------
  if exists (
    select 1 from public.appointments a
     where a.staff_id = p_staff_id
       and a.estado <> 'cancelada'
       and tstzrange(a.start_at, a.end_at) && tstzrange(p_start_at, v_fin)
  ) then
    return '23P01';
  end if;

  -- --- RA004 · margen con otra cita (PD-02) -----------------------------------
  if exists (
    select 1 from public.appointments a
      join public.services sa on sa.id = a.service_id
     where a.staff_id = p_staff_id
       and a.estado <> 'cancelada'
       and tstzrange(a.start_at, a.end_at + make_interval(mins => sa.buffer_min))
           && tstzrange(p_start_at, v_fin_margen)
  ) then
    return 'RA004';
  end if;

  return null;
end;
$$;

comment on function app.slot_es_valido(uuid, uuid, uuid, timestamptz, boolean, integer) is
  'Única fuente de verdad de "¿es un hueco válido?". NULL si lo es; si no, el SQLSTATE del motivo (23503, 23514, RA001–RA004, RA012, 23P01). p_manual (PR-04, PI-14): sin rejilla, antelación ni lo ocupado en Google. PC-06: un turno suelto abre el festivo del local solo para esa profesional. PG-10: p_duracion_min, la duración propia de la cita. PG-05: RA012, ocupado en el Google del negocio.';

-- -----------------------------------------------------------------------------
-- app.rechazar_hueco — RA012
-- -----------------------------------------------------------------------------
create or replace function app.rechazar_hueco(p_motivo text, p_staff_id uuid, p_start_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  case p_motivo
    when '23503' then
      raise exception 'La profesional % no existe, no está activa o no pertenece al negocio', p_staff_id
        using errcode = '23503';
    when '23514' then
      raise exception 'La profesional % no presta ese servicio', p_staff_id
        using errcode = '23514', hint = 'Proponé otra profesional.';
    when 'RA001' then
      raise exception 'A las % no hay un hueco en el horario de esa profesional o del local', p_start_at
        using errcode = 'RA001', hint = 'Ofrecé los huecos más cercanos (PD-04).';
    when 'RA002' then
      raise exception 'El % cae en un festivo o en una ausencia de esa profesional', p_start_at
        using errcode = 'RA002', hint = 'Ofrecé los huecos más cercanos (PD-04).';
    when 'RA003' then
      raise exception 'El % no respeta la antelación mínima del negocio', p_start_at
        using errcode = 'RA003', hint = 'Explicá la antelación y ofrecé el primer hueco válido.';
    when '23P01' then
      raise exception 'El hueco de las % ya está ocupado para esa profesional', p_start_at
        using errcode = '23P01', hint = 'Consultá la disponibilidad y ofrecé otro hueco.';
    when 'RA004' then
      raise exception 'A las % no se respeta el margen con otra cita de esa profesional', p_start_at
        using errcode = 'RA004', hint = 'Ofrecé otro hueco.';
    when 'RA012' then
      raise exception 'El hueco de las % está ocupado en el Google Calendar del negocio', p_start_at
        using errcode = 'RA012', hint = 'Consultá la disponibilidad y ofrecé otro hueco.';
    else
      raise exception 'Motivo de rechazo desconocido: %', p_motivo
        using errcode = 'internal_error';
  end case;
end;
$$;

-- -----------------------------------------------------------------------------
-- book_appointment — la duración propia de la cita (PG-10)
-- -----------------------------------------------------------------------------
-- El cuerpo es el de …20261028120000_panel_interno con p_duracion_min. Se
-- borra la firma de 9 argumentos por lo mismo que arriba.
drop function public.book_appointment(uuid, uuid, uuid, uuid, timestamptz, text, public.appointment_origen, text, boolean);

create function public.book_appointment(
  p_business_id  uuid,
  p_service_id   uuid,
  p_staff_id     uuid,
  p_customer_id  uuid,
  p_start_at     timestamptz,
  p_notas        text                      default null,
  p_origen       public.appointment_origen default 'agente',
  p_external_id  text                      default null,
  p_manual       boolean                   default false,
  p_duracion_min integer                   default null
)
returns public.appointments
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_tz           text;
  v_duracion_min integer;
  v_staff_id     uuid;
  v_motivo       text;
  v_motivos      text[];
  v_cita         public.appointments;
  v_restriccion  text;
begin
  if p_duracion_min is not null and (p_duracion_min < 1 or p_duracion_min > 720) then
    raise exception 'La duración de una cita va de 1 a 720 minutos (llegó %)', p_duracion_min
      using errcode = 'check_violation';
  end if;

  -- --- Pertenencia: servicio y cliente ----------------------------------------
  select b.timezone into v_tz from public.businesses b where b.id = p_business_id;

  select coalesce(p_duracion_min, s.duracion_min)
    into v_duracion_min
    from public.services s
   where s.id = p_service_id
     and s.business_id = p_business_id
     and s.activo;

  if v_tz is null or not found then
    raise exception 'El servicio % no existe, no está activo o no pertenece al negocio %',
      p_service_id, p_business_id
      using errcode = 'foreign_key_violation';
  end if;

  if not exists (
    select 1 from public.customers c
     where c.id = p_customer_id
       and c.business_id = p_business_id
  ) then
    raise exception 'El cliente % no pertenece al negocio %', p_customer_id, p_business_id
      using errcode = 'foreign_key_violation';
  end if;

  -- --- PR-08: la clienta no puede tener dos citas que se pisen ---------------
  perform app.lock_clienta(p_customer_id);

  if exists (
    select 1
      from public.appointments a
     where a.business_id = p_business_id
       and a.customer_id = p_customer_id
       and a.estado <> 'cancelada'
       and tstzrange(a.start_at, a.end_at)
           && tstzrange(p_start_at, p_start_at + make_interval(mins => v_duracion_min))
  ) then
    raise exception 'La clienta % ya tiene una cita que se solapa con las %', p_customer_id, p_start_at
      using errcode = 'RA006', hint = 'Decile qué cita tiene; puede mover o anular la anterior.';
  end if;

  if p_staff_id is not null then
    -- --- Profesional elegida ---------------------------------------------------
    perform app.lock_profesional(p_staff_id);

    v_motivo := app.slot_es_valido(p_business_id, p_service_id, p_staff_id, p_start_at, p_manual, p_duracion_min);
    if v_motivo is not null then
      perform app.rechazar_hueco(v_motivo, p_staff_id, p_start_at);
    end if;

    v_staff_id := p_staff_id;
  else
    -- --- Asignación automática (PD-03, tarea 1.4) -----------------------------
    for v_staff_id in
      select st.id
        from public.staff st
        join public.staff_services ss on ss.staff_id = st.id and ss.service_id = p_service_id
       where st.business_id = p_business_id
         and st.activo
       order by st.id
    loop
      perform app.lock_profesional(v_staff_id);
    end loop;
    v_staff_id := null;

    select st.id
      into v_staff_id
      from public.staff st
      join public.staff_services ss on ss.staff_id = st.id and ss.service_id = p_service_id
     where st.business_id = p_business_id
       and st.activo
       and app.slot_es_valido(p_business_id, p_service_id, st.id, p_start_at, p_manual, p_duracion_min) is null
     order by (
              select count(*) from public.appointments a
               where a.staff_id = st.id
                 and a.estado <> 'cancelada'
                 and (a.start_at at time zone v_tz)::date = (p_start_at at time zone v_tz)::date
            ),
            st.nombre,
            st.id
     limit 1;

    if v_staff_id is null then
      select array_agg(distinct app.slot_es_valido(p_business_id, p_service_id, st.id, p_start_at, p_manual, p_duracion_min))
        into v_motivos
        from public.staff st
        join public.staff_services ss on ss.staff_id = st.id and ss.service_id = p_service_id
       where st.business_id = p_business_id
         and st.activo;

      if v_motivos is null then
        raise exception 'Ninguna profesional activa presta ese servicio'
          using errcode = 'check_violation';
      end if;

      if cardinality(v_motivos) = 1 and v_motivos[1] in ('RA001', 'RA002', 'RA003') then
        perform app.rechazar_hueco(v_motivos[1], null, p_start_at);
      end if;

      raise exception 'Ninguna profesional tiene libre el hueco de las %', p_start_at
        using errcode = 'RA005', hint = 'Ofrecé otros huecos.';
    end if;
  end if;

  -- --- Inserción --------------------------------------------------------------
  begin
    insert into public.appointments (
      business_id, staff_id, service_id, customer_id,
      start_at, end_at, estado, origen, external_id, notas
    )
    values (
      p_business_id, v_staff_id, p_service_id, p_customer_id,
      p_start_at, p_start_at + make_interval(mins => v_duracion_min),
      'confirmada', p_origen, p_external_id, p_notas
    )
    returning * into v_cita;
  exception
    when exclusion_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      if v_restriccion = 'no_overlap_cliente' then
        raise exception 'La clienta % ya tiene una cita que se solapa con las %', p_customer_id, p_start_at
          using errcode = 'RA006';
      end if;
      perform app.rechazar_hueco('23P01', v_staff_id, p_start_at);
  end;

  return v_cita;
end;
$$;

comment on function public.book_appointment(uuid, uuid, uuid, uuid, timestamptz, text, public.appointment_origen, text, boolean, integer) is
  'Reserva atómica. Valida el hueco con app.slot_es_valido(), serializa por profesional con advisory lock, asigna profesional si p_staff_id es NULL (PD-03) y rechaza con RA006 si la clienta ya tiene una cita que se pisa (PR-08). p_manual (PR-04, PI-14): cita a mano, sin rejilla, antelación ni lo ocupado en Google. p_duracion_min (PG-10): la cita dura eso en vez de lo de su servicio.';

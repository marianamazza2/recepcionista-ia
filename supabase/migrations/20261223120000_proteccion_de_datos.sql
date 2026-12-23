-- =============================================================================
-- RGPD · R.1, R.2, R.2b — Protección de datos (PL-01, PL-05, PL-06, PL-07, PL-10)
-- =============================================================================
-- Decidido por Mariana el 23/12/2026 (PL-01 a PL-10). Lo que no se puede
-- romper va aquí, en la base, y no solo en el panel:
--
--   · PL-01: businesses.contrato_firmado_el, el día en que la clínica firmó el
--     contrato de encargado. No puede ser futuro ni anterior al producto.
--   · PL-01 + PL-07: negocio_lo_que_falta() suma 'contrato' y 'privacidad'.
--     Como siempre (PI-03), solo se mira al PASAR a activo: los negocios que ya
--     estaban activos no se paran.
--   · PL-05 + PL-09: accesos_conversacion, quién leyó qué conversación y cuándo.
--     Nadie lo edita ni lo borra antes de un año (RA014): ni el panel, ni el
--     portal, ni una consulta a mano.
--   · PL-06: el borrado de cada noche (app.borrado_nocturno) se lleva también el
--     contenido de los emails y SMS y el resumen que se pasó al equipo. La FILA
--     del email se queda: el índice único de los recordatorios
--     (email_messages_un_recordatorio_por_hora) y el recuento de envíos (PN-10)
--     dependen de ella.
--   · PL-06: app.borrar_clienta limpia también sus emails, SMS, enlaces,
--     códigos, notas y derivaciones, y deja constancia sin datos de ella
--     (borrados_clientas). Los emails que estaban por salir no salen.
--   · PL-10: con citas por venir, app.borrar_clienta se niega (RA013): primero
--     se cancelan, con su email, y después se borra.
--   · PL-07: panel.textos, los textos comunes (el de privacidad que la clínica
--     añade a su web). En la base y no en el código: es un texto legal que
--     cambia el abogado, y el repositorio es público.
--
-- No se toca ninguna migración anterior. app.borrar_conversaciones_vencidas y
-- app.borrar_clienta cambian lo que devuelven, así que se borra su firma vieja.
-- =============================================================================

set search_path = public;

-- -----------------------------------------------------------------------------
-- PL-01 · La fecha de firma del contrato
-- -----------------------------------------------------------------------------
alter table public.businesses add column contrato_firmado_el date;

comment on column public.businesses.contrato_firmado_el is
  'PL-01: el día en que el negocio firmó el contrato de encargado del tratamiento. Sin él no se activa (RA008). Lo pone Mariana en el panel; el portal solo lo enseña. También dice qué negocios son clínicas de verdad (PL-09).';

-- «Hoy» es el del negocio. Va en un trigger y no en un CHECK porque depende
-- del reloj: un CHECK con now() se vuelve a evaluar al restaurar una copia.
create or replace function app.comprobar_contrato()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.contrato_firmado_el is not null
     and (new.contrato_firmado_el > (now() at time zone new.timezone)::date
          or new.contrato_firmado_el < date '2026-01-01') then
    raise exception 'La fecha de firma no puede ser futura ni anterior a 2026 (PL-01)'
      using errcode = '23514', constraint = 'businesses_contrato_fecha';
  end if;
  return new;
end;
$$;

comment on function app.comprobar_contrato() is
  'PL-01: rechaza una fecha de firma futura (en la zona del negocio) o anterior a 2026, cuando empezó el producto.';

create trigger businesses_comprobar_contrato
  before insert or update of contrato_firmado_el on public.businesses
  for each row execute function app.comprobar_contrato();

-- -----------------------------------------------------------------------------
-- PI-03 + PL-01 + PL-07 · «Lo que falta» pide también contrato y privacidad
-- -----------------------------------------------------------------------------
create or replace function public.negocio_lo_que_falta(p_business_id uuid)
returns text[]
language sql
stable
set search_path = ''
as $$
  select array_remove(array[
    case when not exists (
      select 1 from public.services s
       where s.business_id = p_business_id and s.activo) then 'servicio' end,
    case when not exists (
      select 1 from public.staff st
        join public.staff_services ss on ss.staff_id = st.id and ss.business_id = st.business_id
        join public.services s on s.id = ss.service_id and s.business_id = st.business_id and s.activo
       where st.business_id = p_business_id and st.activo
         -- PI-20: si no trabaja ningún día, no tiene huecos: no cuenta.
         and app.profesional_trabaja_algun_dia(p_business_id, st.id)) then 'profesional' end,
    case when not exists (
      select 1 from public.business_hours bh
       where bh.business_id = p_business_id and bh.staff_id is null) then 'horario' end,
    case when (select coalesce(trim(b.telefono_humano), '') = '' from public.businesses b
                where b.id = p_business_id) then 'telefono' end,
    case when (select cardinality(b.widget_dominios) = 0 from public.businesses b
                where b.id = p_business_id) then 'dominio' end,
    case when (select b.contrato_firmado_el is null from public.businesses b
                where b.id = p_business_id) then 'contrato' end,
    case when (select coalesce(trim(b.privacidad_url), '') = '' from public.businesses b
                where b.id = p_business_id) then 'privacidad' end
  ], null);
$$;

comment on function public.negocio_lo_que_falta(uuid) is
  'PI-03: lo mínimo que le falta a un negocio para activarse (servicio, profesional, horario, telefono, dominio y, desde el RGPD, contrato —PL-01— y privacidad —PL-07—). Vacío = se puede activar. PI-20: una profesional que no trabaja ningún día no cuenta.';

-- El trigger de activación corre ANTES de guardar: si en el mismo UPDATE se
-- pone algo de `businesses` y se activa, negocio_lo_que_falta() lee la fila
-- vieja. El panel lo hace en dos pasos, así que no hace falta más.

-- -----------------------------------------------------------------------------
-- PL-05 · Quién leyó cada conversación
-- -----------------------------------------------------------------------------
create table public.accesos_conversacion (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses(id) on delete cascade,
  conversation_id uuid not null,
  persona         text not null check (length(trim(persona)) > 0),
  origen          text not null default 'panel'
                  constraint accesos_conversacion_origen check (origen in ('panel', 'base')),
  -- PL-09: qué incidencia hizo falta mirar. Obligatorio al leer la base.
  motivo          text,
  created_at      timestamptz not null default now(),
  constraint accesos_conversacion_motivo check (origen <> 'base' or length(trim(coalesce(motivo, ''))) > 0),
  foreign key (business_id, conversation_id) references public.conversations(business_id, id) on delete cascade
);

create index accesos_conversacion_negocio_idx on public.accesos_conversacion (business_id, created_at desc);
create index accesos_conversacion_conversacion_idx on public.accesos_conversacion (conversation_id);

comment on table public.accesos_conversacion is
  'PL-05 y PL-09: cada vez que alguien de MAZZMKT abre una conversación (panel) o la lee en la base. Lo ve la clínica en su portal. Dura un año; antes no se edita ni se borra (RA014).';

-- -----------------------------------------------------------------------------
-- PL-06 · Constancia de cada borrado, sin datos de la clienta
-- -----------------------------------------------------------------------------
create table public.borrados_clientas (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id) on delete cascade,
  customer_id    uuid not null,
  origen         text not null constraint borrados_clientas_origen check (origen in ('portal', 'panel', 'comando')),
  -- Quién lo pidió en el programa (la cuenta del negocio o de MAZZMKT), nunca la clienta.
  hecho_por      text,
  mensajes       integer not null,
  conversaciones integer not null,
  citas          integer not null,
  envios         integer not null,
  created_at     timestamptz not null default now(),
  -- Una ficha se borra una sola vez.
  constraint borrados_clientas_una_vez unique (business_id, customer_id),
  foreign key (business_id, customer_id) references public.customers(business_id, id) on delete cascade
);

comment on table public.borrados_clientas is
  'PL-06: constancia de que se borró a una clienta que lo pidió: cuándo, desde dónde y cuánto. Sin ningún dato de ella (customer_id apunta a su ficha, ya anónima). No se edita (RA014).';

-- -----------------------------------------------------------------------------
-- Los dos registros no se tocan (RA014)
-- -----------------------------------------------------------------------------
create or replace function app.registro_inalterable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Se borran solos con lo suyo (el negocio que se va) o al cumplir el año.
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.businesses b where b.id = old.business_id) then
      return old;
    end if;
    if tg_table_name = 'accesos_conversacion' then
      if old.created_at < now() - interval '12 months'
         or not exists (select 1 from public.conversations c where c.id = old.conversation_id) then
        return old;
      end if;
    elsif not exists (select 1 from public.customers c where c.id = old.customer_id) then
      return old;
    end if;
  end if;
  raise exception 'Este registro no se puede cambiar ni borrar (PL-05, PL-06)'
    using errcode = 'RA014';
end;
$$;

comment on function app.registro_inalterable() is
  'PL-05/PL-06: RA014 al editar o borrar accesos_conversacion o borrados_clientas. Solo se van con su negocio (o su conversación o ficha) y, los accesos, al cumplir un año.';

create trigger accesos_conversacion_inalterable
  before update or delete on public.accesos_conversacion
  for each row execute function app.registro_inalterable();

create trigger borrados_clientas_inalterable
  before update or delete on public.borrados_clientas
  for each row execute function app.registro_inalterable();

-- -----------------------------------------------------------------------------
-- RLS en lo nuevo (maestro §3.3), igual que en …120600_rls.sql
-- -----------------------------------------------------------------------------
do $do$
declare
  v_tabla text;
begin
  foreach v_tabla in array array['accesos_conversacion', 'borrados_clientas'] loop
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
-- PL-07 · Los textos comunes que se le dan a la clínica
-- -----------------------------------------------------------------------------
create table panel.textos (
  clave          text primary key,
  texto          text not null check (length(trim(texto)) > 0),
  actualizado_at timestamptz not null default now()
);

alter table panel.textos enable row level security;

comment on table panel.textos is
  'PL-07: textos iguales para todos los negocios que no van en el código (el repositorio es público): «privacidad», el que la clínica añade a su política. Lo carga npm run texto:privacidad. Sin política RLS: solo lo lee el servidor.';

-- -----------------------------------------------------------------------------
-- PL-06 · Marcas de lo ya borrado
-- -----------------------------------------------------------------------------
alter table public.customers add column borrada_at timestamptz;
comment on column public.customers.borrada_at is
  'PL-06: cuándo se borró a esta clienta porque lo pidió. La ficha queda anónima porque sus citas la referencian.';

alter table public.email_messages add column contenido_borrado_at timestamptz;
comment on column public.email_messages.contenido_borrado_at is
  'PL-06: cuándo se borraron el destinatario, el asunto y el texto (a los 6 meses, o al borrar a la clienta). Un email marcado no se manda ni se reintenta.';

alter table public.sms_messages add column contenido_borrado_at timestamptz;
comment on column public.sms_messages.contenido_borrado_at is
  'PL-06: cuándo se borraron el teléfono y el texto. Un SMS marcado no se manda.';

create index email_messages_por_caducar_idx on public.email_messages (created_at) where contenido_borrado_at is null;
create index sms_messages_por_caducar_idx on public.sms_messages (created_at) where contenido_borrado_at is null;

-- -----------------------------------------------------------------------------
-- R.2b · Del resumen que se pasó al equipo queda solo el motivo
-- -----------------------------------------------------------------------------
create or replace function app.motivo_sin_resumen(p_motivo text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- «salud: está embarazada y pregunta por el láser» → «salud». Lo que no
  -- empieza por un código conocido (minúsculas y guiones bajos) → «otro».
  select case
           when p_motivo is null then null
           when split_part(p_motivo, ':', 1) ~ '^[a-z_]{1,40}$' then split_part(p_motivo, ':', 1)
           else 'otro'
         end
$$;

comment on function app.motivo_sin_resumen(text) is
  'PL-06: el código de una derivación (salud, queja…) sin el resumen de lo que contó la clienta.';

-- -----------------------------------------------------------------------------
-- PD-13 + PL-06 · Lo que caduca a los 6 meses
-- -----------------------------------------------------------------------------
drop function app.borrar_conversaciones_vencidas(int);

create function app.borrar_conversaciones_vencidas(p_meses int default 6)
returns table (conversaciones int, mensajes int, envios int, resumenes int)
language plpgsql
set search_path = ''
as $$
declare
  v_corte timestamptz := now() - make_interval(months => p_meses);
  v_convs uuid[];
  v_mensajes int;
  v_emails int;
  v_sms int;
  v_resumenes int;
begin
  if p_meses < 1 then
    raise exception 'Los meses de retención tienen que ser 1 o más (PD-13)'
      using errcode = 'RA009';
  end if;

  -- Las conversaciones que ya vencieron Y todavía tienen texto (o adjuntos) que borrar.
  select coalesce(array_agg(c.id), '{}')
    into v_convs
    from public.conversations c
   where c.ultimo_mensaje_at < v_corte
     and (exists (select 1 from public.messages m where m.conversation_id = c.id)
          or exists (select 1 from portal.adjuntos a where a.conversation_id = c.id));

  delete from public.messages m where m.conversation_id = any(v_convs);
  get diagnostics v_mensajes = row_count;

  -- PC-21: sus adjuntos, y los que se subieron y nunca se mandaron.
  delete from portal.adjuntos a where a.conversation_id = any(v_convs);
  delete from portal.adjuntos a where a.conversation_id is null and a.created_at < now() - interval '1 day';

  -- Los códigos de verificación (PA-16) duran 10 minutos: los vencidos no
  -- hacen falta para nada. Se limpian con la misma pasada.
  delete from public.codigos_verificacion where expira_at < now() - interval '30 days';

  -- PL-06: el contenido de los envíos, no la fila.
  update public.email_messages e
     set email = 'borrado@borrado.invalid', asunto = '[borrado]', texto = '[borrado]',
         error = null, proveedor_id = null, contenido_borrado_at = now()
   where e.contenido_borrado_at is null and e.created_at < v_corte;
  get diagnostics v_emails = row_count;

  update public.sms_messages s
     set telefono = '+00000000', texto = '[borrado]',
         error = null, proveedor_id = null, contenido_borrado_at = now()
   where s.contenido_borrado_at is null and s.created_at < v_corte;
  get diagnostics v_sms = row_count;

  -- PL-06 (R.2b): del resumen que se pasó al equipo queda el motivo.
  update public.escalations e
     set motivo = app.motivo_sin_resumen(e.motivo)
   where e.created_at < v_corte
     and e.motivo is distinct from app.motivo_sin_resumen(e.motivo);
  get diagnostics v_resumenes = row_count;

  return query select cardinality(v_convs), v_mensajes, v_emails + v_sms, v_resumenes;
end;
$$;

comment on function app.borrar_conversaciones_vencidas(int) is
  'PD-13 y PL-06: a los p_meses (6 de serie) borra el TEXTO del chat y sus adjuntos (PC-21), el contenido de los emails y SMS y el resumen de las derivaciones. La conversación, la ficha, las citas, el consumo y la fila de cada envío se quedan. Idempotente.';

create function app.borrar_accesos_vencidos()
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_accesos int;
begin
  delete from public.accesos_conversacion where created_at < now() - interval '12 months';
  get diagnostics v_accesos = row_count;
  return v_accesos;
end;
$$;

comment on function app.borrar_accesos_vencidos() is
  'PL-05: borra los accesos a conversaciones con más de un año.';

create function app.borrado_nocturno()
returns table (conversaciones int, mensajes int, envios int, resumenes int, accesos int)
language sql
set search_path = ''
as $$
  select v.conversaciones, v.mensajes, v.envios, v.resumenes, app.borrar_accesos_vencidos()
    from app.borrar_conversaciones_vencidas(6) v
$$;

comment on function app.borrado_nocturno() is
  'PL-06: lo que corre solo cada noche (pg_cron, npm run borrado -- --programar): lo de 6 meses y los accesos de más de un año.';

-- -----------------------------------------------------------------------------
-- PD-13 + PL-06 + PL-10 · Borrar a una clienta porque lo pide
-- -----------------------------------------------------------------------------
drop function app.borrar_clienta(uuid, uuid);

create function app.borrar_clienta(
  p_business_id uuid,
  p_customer_id uuid,
  p_origen text default 'comando',
  p_hecho_por text default null
)
returns table (mensajes int, conversaciones int, citas int, envios int, ya_borrada boolean)
language plpgsql
set search_path = ''
as $$
declare
  v_clienta public.customers%rowtype;
  v_convs uuid[];
  v_citas_ids uuid[];
  v_mensajes int;
  v_emails int;
  v_sms int;
  v_cifras text;
  v_nombre text;
  v_del_portal uuid[];
begin
  select * into v_clienta from public.customers c
   where c.id = p_customer_id and c.business_id = p_business_id;
  if not found then
    raise exception 'Esa clienta no es de ese negocio'
      using errcode = 'RA010', hint = 'PD-13: se borra con --negocio y --clienta del mismo negocio.';
  end if;

  -- Si está escribiendo en el chat en este momento, se espera a que acabe su
  -- turno (el mismo lock que src/db/widget.ts, conLockDeConversacion): si no,
  -- la respuesta se guardaría después de borrar. Va antes que cualquier otro
  -- bloqueo, para no esperarse mutuamente con el turno.
  perform pg_advisory_xact_lock(hashtextextended('widget:conversation:' || c.id::text, 0))
     from (select c0.id from public.conversations c0
            where c0.business_id = p_business_id and c0.customer_id = p_customer_id
              and c0.ultimo_mensaje_at > now() - interval '15 minutes'
            order by c0.id) c;
  -- Y nadie le reserva nada mientras tanto (PR-08).
  perform app.lock_clienta(p_customer_id);

  select * into v_clienta from public.customers c
   where c.id = p_customer_id and c.business_id = p_business_id
     for update;

  -- Dos personas a la vez, o dos clics: la segunda no hace nada y no falla.
  if v_clienta.borrada_at is not null then
    return query select 0, 0, 0, 0, true;
    return;
  end if;

  -- PL-10: primero se cancelan, con su email.
  if exists (
    select 1 from public.appointments a
     where a.business_id = p_business_id and a.customer_id = p_customer_id
       and a.estado = 'confirmada' and a.start_at > now()
  ) then
    raise exception 'Esa clienta tiene citas por venir: primero hay que cancelarlas (PL-10)'
      using errcode = 'RA013';
  end if;

  -- Sus conversaciones: las ligadas a su ficha y las que se quedaron sin
  -- identificar pero llevan su email o su teléfono. Nunca las de otra clienta.
  v_cifras := right(regexp_replace(v_clienta.telefono, '[^0-9]', '', 'g'), 9);
  select coalesce(array_agg(c.id), '{}')
    into v_convs
    from public.conversations c
   where c.business_id = p_business_id
     and not c.alta
     and (c.customer_id = p_customer_id
          or (c.customer_id is null and exists (
                select 1 from public.messages m
                 where m.business_id = p_business_id and m.conversation_id = c.id
                   and ((v_clienta.email is not null
                         and position(v_clienta.email in lower(coalesce(m.contenido, '') || ' ' || coalesce(m.tool_calls::text, ''))) > 0)
                        or (length(v_cifras) = 9
                            and position(v_cifras in regexp_replace(coalesce(m.contenido, ''), '[^0-9]', '', 'g')) > 0)))));

  delete from public.messages m where m.business_id = p_business_id and m.conversation_id = any(v_convs);
  get diagnostics v_mensajes = row_count;

  update public.escalations e
     set motivo = app.motivo_sin_resumen(e.motivo)
   where e.business_id = p_business_id and e.conversation_id = any(v_convs);

  -- Sin su sesión, su navegador empieza de cero (PW-03).
  update public.conversations c
     set customer_id = null, session_token_hash = null, ip_hash = null, verificada_at = null
   where c.business_id = p_business_id and c.id = any(v_convs);

  delete from public.codigos_verificacion v
   where v.business_id = p_business_id
     and (v.customer_id = p_customer_id or v.conversation_id = any(v_convs));

  -- Las citas se quedan, sin notas y sin el enlace que llevaba a ellas.
  select coalesce(array_agg(a.id), '{}') into v_citas_ids
    from public.appointments a
   where a.business_id = p_business_id and a.customer_id = p_customer_id;
  update public.appointments a set notas = null
   where a.business_id = p_business_id and a.id = any(v_citas_ids) and a.notas is not null;
  delete from public.appointment_links l
   where l.business_id = p_business_id and l.appointment_id = any(v_citas_ids);

  -- Sus envíos. Uno que estaba por salir ya no sale (lo mira citas/confirmacion.ts).
  update public.email_messages e
     set email = 'borrado@borrado.invalid', asunto = '[borrado]', texto = '[borrado]',
         error = null, proveedor_id = null, contenido_borrado_at = now(),
         estado = case when e.estado = 'pendiente' then 'fallido' else e.estado end
   where e.business_id = p_business_id and e.contenido_borrado_at is null
     and (e.customer_id = p_customer_id or e.appointment_id = any(v_citas_ids)
          or (v_clienta.email is not null and e.email = v_clienta.email));
  get diagnostics v_emails = row_count;
  update public.sms_messages s
     set telefono = '+00000000', texto = '[borrado]',
         error = null, proveedor_id = null, contenido_borrado_at = now(),
         estado = case when s.estado = 'pendiente' then 'fallido' else s.estado end
   where s.business_id = p_business_id and s.contenido_borrado_at is null
     and (s.appointment_id = any(v_citas_ids) or s.telefono = v_clienta.telefono);
  get diagnostics v_sms = row_count;

  -- El chat del portal (el negocio con su asistente) puede haber enseñado su
  -- nombre en la lista de citas afectadas por un festivo (PI-21). Ahí no se
  -- borra la conversación, que es del negocio: se tapa el nombre, y solo en los
  -- chats donde salió como clienta.
  v_nombre := nullif(trim(v_clienta.nombre), '');
  if v_nombre is not null then
    select coalesce(array_agg(distinct m.conversation_id), '{}') into v_del_portal
      from public.messages m
      join public.conversations c on c.id = m.conversation_id and c.business_id = m.business_id
     where m.business_id = p_business_id and c.alta
       and position('clienta' in m.tool_calls::text) > 0
       and position(v_nombre in m.tool_calls::text) > 0;
    update public.messages m
       set contenido  = replace(m.contenido, v_nombre, '[clienta borrada]'),
           tool_calls = replace(m.tool_calls::text, v_nombre, '[clienta borrada]')::jsonb
     where m.business_id = p_business_id and m.conversation_id = any(v_del_portal)
       and (position(v_nombre in coalesce(m.contenido, '')) > 0 or position(v_nombre in coalesce(m.tool_calls::text, '')) > 0);
  end if;

  -- La ficha se queda anónima: las citas la referencian y el histórico de la
  -- agenda es del negocio. El teléfono es obligatorio y único entre las fichas
  -- sin email, así que se le pone uno imposible y reconocible.
  update public.customers c
     set nombre = null, email = null, telefono = 'borrada-' || c.id::text, notas = null,
         sin_recordatorios_en = null, borrada_at = now()
   where c.id = p_customer_id and c.business_id = p_business_id;

  insert into public.borrados_clientas (business_id, customer_id, origen, hecho_por, mensajes, conversaciones, citas, envios)
  values (p_business_id, p_customer_id, p_origen, p_hecho_por, v_mensajes, cardinality(v_convs), cardinality(v_citas_ids), v_emails + v_sms);

  return query select v_mensajes, cardinality(v_convs), cardinality(v_citas_ids), v_emails + v_sms, false;
end;
$$;

comment on function app.borrar_clienta(uuid, uuid, text, text) is
  'PD-13, PL-06, PL-10: borra a una clienta que lo pide. Texto de chat, resúmenes, códigos, enlaces, notas y contenido de sus emails y SMS; su ficha queda anónima y sus citas, sin nombre. Deja constancia en borrados_clientas. RA010 si es de otro negocio, RA013 si tiene citas por venir. Repetirla no hace nada.';

-- -----------------------------------------------------------------------------
-- Lo que dejaron los borrados hechos antes de esta migración
-- -----------------------------------------------------------------------------
update public.customers set borrada_at = now() where telefono = 'borrada-' || id::text;

update public.email_messages e
   set email = 'borrado@borrado.invalid', asunto = '[borrado]', texto = '[borrado]',
       error = null, proveedor_id = null, contenido_borrado_at = now(),
       estado = case when e.estado = 'pendiente' then 'fallido' else e.estado end
  from public.customers c
 where c.borrada_at is not null and c.business_id = e.business_id
   and (e.customer_id = c.id
        or e.appointment_id in (select a.id from public.appointments a where a.customer_id = c.id));

update public.sms_messages s
   set telefono = '+00000000', texto = '[borrado]', error = null, proveedor_id = null, contenido_borrado_at = now(),
       estado = case when s.estado = 'pendiente' then 'fallido' else s.estado end
  from public.appointments a
  join public.customers c on c.id = a.customer_id and c.borrada_at is not null
 where s.appointment_id = a.id;

delete from public.appointment_links l
 using public.appointments a, public.customers c
 where a.id = l.appointment_id and c.id = a.customer_id and c.borrada_at is not null;

-- El resumen de una conversación que ya no tiene texto tampoco se queda.
update public.escalations e
   set motivo = app.motivo_sin_resumen(e.motivo)
 where not exists (select 1 from public.messages m where m.conversation_id = e.conversation_id)
   and e.motivo is distinct from app.motivo_sin_resumen(e.motivo);

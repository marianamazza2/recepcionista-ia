-- =============================================================================
-- Test 21 — Protección de datos (RGPD: PL-01, PL-05, PL-06, PL-07, PL-09, PL-10)
-- =============================================================================
-- Se comprueba, en la base:
--   · PL-01/PL-07: sin fecha de contrato o sin enlace de privacidad no se
--     activa; una fecha futura o imposible se rechaza; los ya activos siguen;
--   · PL-05/PL-09: el registro de accesos no se edita ni se borra antes de un
--     año, y aísla por negocio;
--   · PL-06: qué caduca a los 6 meses exactos y qué no; la fila del email se
--     queda, así que no se repite ningún recordatorio;
--   · PL-06/PL-10: borrar a una clienta no deja su nombre, email, teléfono ni
--     lo que contó de su salud en NINGUNA tabla; con citas por venir se niega.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

\echo '21 — protección de datos'

\set n1 '21212121-2121-4121-8121-000000000001'
\set n2 '21212121-2121-4121-8121-000000000002'
\set maria '21212121-2121-4121-8121-0000000000c1'
\set bea '21212121-2121-4121-8121-0000000000c2'

insert into public.businesses (id, nombre, slug, telefono_humano, widget_dominios, estado) values
  (:'n1', 'RGPD A', 'test-rgpd-a', '+34910000001', array['a.test'], 'trial'),
  (:'n2', 'RGPD B', 'test-rgpd-b', '+34910000002', array['b.test'], 'activo');
insert into public.services (id, business_id, nombre, duracion_min) values
  ('21212121-2121-4121-8121-0000000000a1', :'n1', 'Láser', 60);
insert into public.staff (id, business_id, nombre) values
  ('21212121-2121-4121-8121-0000000000b1', :'n1', 'Núria');
insert into public.staff_services (business_id, staff_id, service_id) values
  (:'n1', '21212121-2121-4121-8121-0000000000b1', '21212121-2121-4121-8121-0000000000a1');
insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre)
select :'n1', d, '00:00', '24:00' from generate_series(0, 6) d;

-- -----------------------------------------------------------------------------
-- PL-01 y PL-07 · activar
-- -----------------------------------------------------------------------------
select test.ok(public.negocio_lo_que_falta(:'n1') = array['contrato', 'privacidad'],
  'PL-01/PL-07: con todo lo demás puesto, faltan el contrato y la privacidad');
update public.businesses set privacidad_url = 'https://a.test/privacidad' where id = :'n1';
select test.throws($q$update public.businesses set estado = 'activo' where slug = 'test-rgpd-a'$q$, 'RA008',
  'PL-01: sin fecha de contrato, la base no deja activar');
select test.throws($q$update public.businesses set contrato_firmado_el = current_date + 2 where slug = 'test-rgpd-a'$q$, '23514',
  'PL-01: una fecha de firma futura se rechaza');
select test.throws($q$update public.businesses set contrato_firmado_el = date '1026-12-01' where slug = 'test-rgpd-a'$q$, '23514',
  'PL-01: una fecha de firma imposible se rechaza');
select test.throws($q$update public.businesses set contrato_firmado_el = '2026-02-30' where slug = 'test-rgpd-a'$q$, '22008',
  'PL-01: el 30 de febrero no existe');
update public.businesses set contrato_firmado_el = (now() at time zone 'Europe/Madrid')::date, privacidad_url = null where id = :'n1';
select test.throws($q$update public.businesses set estado = 'activo' where slug = 'test-rgpd-a'$q$, 'RA008',
  'PL-07: sin enlace de privacidad, la base no deja activar');
update public.businesses set privacidad_url = 'https://a.test/privacidad' where id = :'n1';
select test.succeeds($q$update public.businesses set estado = 'activo' where slug = 'test-rgpd-a'$q$,
  'PL-01/PL-07: con las dos cosas (firmado hoy) se activa');
select test.succeeds($q$update public.businesses set nombre = 'RGPD B2' where slug = 'test-rgpd-b'$q$,
  'PL-01: un negocio que ya estaba activo sin contrato se sigue pudiendo editar');
select test.ok((select estado = 'activo' from public.businesses where id = :'n2'), 'PL-01: y sigue activo');

-- -----------------------------------------------------------------------------
-- Clientas, chats, citas y envíos
-- -----------------------------------------------------------------------------
insert into public.customers (id, business_id, telefono, nombre, email, notas) values
  (:'maria', :'n1', '+34600555111', 'María Quintanilla', 'maria.q@x.test', 'alérgica al látex'),
  (:'bea',   :'n1', '+34600555222', 'Bea', 'bea@x.test', null);
insert into public.conversations (id, business_id, customer_id, ultimo_mensaje_at, session_token_hash, alta) values
  ('21212121-2121-4121-8121-0000000000e1', :'n1', :'maria', now(), repeat('a', 64), false),
  -- Sin identificar, pero escribió su teléfono: también es de María.
  ('21212121-2121-4121-8121-0000000000e2', :'n1', null, now(), null, false),
  ('21212121-2121-4121-8121-0000000000e3', :'n1', :'bea', now(), null, false),
  -- El chat del negocio con el asistente del portal.
  ('21212121-2121-4121-8121-0000000000e4', :'n1', null, now(), null, true),
  -- Los límites de los 6 meses.
  ('21212121-2121-4121-8121-0000000000e5', :'n1', :'bea', now() - interval '6 months' - interval '1 day', null, false),
  ('21212121-2121-4121-8121-0000000000e6', :'n1', :'bea', now() - interval '6 months' + interval '1 day', null, false);
insert into public.messages (business_id, conversation_id, rol, contenido, tool_calls) values
  (:'n1', '21212121-2121-4121-8121-0000000000e1', 'user', 'soy María Quintanilla y estoy embarazada', null),
  (:'n1', '21212121-2121-4121-8121-0000000000e2', 'user', 'llámame al 600 555 111, estoy embarazada', null),
  (:'n1', '21212121-2121-4121-8121-0000000000e3', 'user', 'hola, soy Bea', null),
  (:'n1', '21212121-2121-4121-8121-0000000000e4', 'tool', null, '{"mensajes": [{"content": [{"type": "tool_result", "content": "{\"citas\":[{\"clienta\":\"María Quintanilla\"}]}"}]}]}'),
  (:'n1', '21212121-2121-4121-8121-0000000000e4', 'assistant', 'Ese día tienes a María Quintanilla a las 10:00.', null),
  (:'n1', '21212121-2121-4121-8121-0000000000e5', 'user', 'texto viejo', null),
  (:'n1', '21212121-2121-4121-8121-0000000000e6', 'user', 'texto casi viejo', null);
insert into public.escalations (id, business_id, conversation_id, motivo, created_at) values
  ('21212121-2121-4121-8121-0000000000f1', :'n1', '21212121-2121-4121-8121-0000000000e1', 'salud: María está embarazada', now()),
  ('21212121-2121-4121-8121-0000000000f2', :'n1', '21212121-2121-4121-8121-0000000000e5', 'salud: toma medicación', now() - interval '6 months' - interval '1 day'),
  ('21212121-2121-4121-8121-0000000000f3', :'n1', '21212121-2121-4121-8121-0000000000e6', 'queja: no le gustó', now() - interval '6 months' + interval '1 day');
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at, notas) values
  ('21212121-2121-4121-8121-0000000000d1', :'n1', '21212121-2121-4121-8121-0000000000b1', '21212121-2121-4121-8121-0000000000a1', :'maria',
   now() - interval '10 days', now() - interval '10 days' + interval '1 hour', 'María viene con su hija'),
  ('21212121-2121-4121-8121-0000000000d2', :'n1', '21212121-2121-4121-8121-0000000000b1', '21212121-2121-4121-8121-0000000000a1', :'maria',
   now() + interval '30 hours', now() + interval '31 hours', null),
  ('21212121-2121-4121-8121-0000000000d3', :'n1', '21212121-2121-4121-8121-0000000000b1', '21212121-2121-4121-8121-0000000000a1', :'bea',
   now() + interval '20 hours', now() + interval '21 hours', null);
update public.appointments set created_at = now() - interval '8 months' where business_id = :'n1';
insert into public.appointment_links (business_id, appointment_id, token_hash, expira_at) values
  (:'n1', '21212121-2121-4121-8121-0000000000d2', repeat('b', 64), now() + interval '31 hours');
insert into public.codigos_verificacion (business_id, conversation_id, customer_id, codigo_hash, expira_at) values
  (:'n1', '21212121-2121-4121-8121-0000000000e1', :'maria', repeat('c', 64), now());
insert into public.email_messages (id, business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, cita_inicio, created_at, error) values
  ('21212121-2121-4121-8121-000000000101', :'n1', '21212121-2121-4121-8121-0000000000d1', :'maria', 'confirmacion', 'maria.q@x.test', 'Tu cita', 'Hola, María Quintanilla:', 'fallido', 'prueba', null, now(), 'maria.q@x.test rechazado'),
  ('21212121-2121-4121-8121-000000000102', :'n1', null, :'maria', 'codigo', 'maria.q@x.test', 'Código', 'Hola, María:', 'pendiente', 'prueba', null, now(), null),
  -- Un recordatorio de Bea de hace más de 6 meses para una cita todavía por venir: el caso raro
  -- en que perder la fila haría que se mandara otra vez.
  ('21212121-2121-4121-8121-000000000103', :'n1', '21212121-2121-4121-8121-0000000000d3', :'bea', 'recordatorio', 'bea@x.test', 'Recordatorio', 'Hola, Bea:', 'enviado', 'prueba', now() + interval '20 hours', now() - interval '6 months' - interval '1 day', null),
  ('21212121-2121-4121-8121-000000000104', :'n1', null, :'bea', 'codigo', 'bea@x.test', 'Código', 'Hola, Bea:', 'enviado', 'prueba', null, now() - interval '6 months' + interval '1 day', null);
insert into public.sms_messages (business_id, appointment_id, telefono, texto, estado, proveedor) values
  (:'n1', '21212121-2121-4121-8121-0000000000d1', '+34600555111', 'Hola, María', 'enviado', 'prueba');
insert into public.usage_events (business_id, tipo, cantidad, coste_estimado) values (:'n1', 'mensaje', 1, 0.01);

-- -----------------------------------------------------------------------------
-- PL-05 y PL-09 · el registro de accesos
-- -----------------------------------------------------------------------------
insert into public.accesos_conversacion (business_id, conversation_id, persona, created_at) values
  (:'n1', '21212121-2121-4121-8121-0000000000e3', 'mariana@test', now()),
  (:'n1', '21212121-2121-4121-8121-0000000000e3', 'mariana@test', now() - interval '12 months' + interval '1 day'),
  (:'n1', '21212121-2121-4121-8121-0000000000e3', 'mariana@test', now() - interval '12 months' - interval '1 day');
select test.throws($q$update public.accesos_conversacion set persona = 'otra' where persona = 'mariana@test'$q$, 'RA014', 'PL-05: un acceso no se cambia');
select test.throws($q$delete from public.accesos_conversacion where persona = 'mariana@test' and created_at > now() - interval '1 day'$q$, 'RA014', 'PL-05: ni se borra antes del año');
select test.throws(format($q$insert into public.accesos_conversacion (business_id, conversation_id, persona) values (%L, '21212121-2121-4121-8121-0000000000e3', 'x')$q$, :'n2'),
  '23503', 'PL-05: no se apunta una conversación de otro negocio');
select test.throws(format($q$insert into public.accesos_conversacion (business_id, conversation_id, persona, origen) values (%L, '21212121-2121-4121-8121-0000000000e3', 'x', 'base')$q$, :'n1'),
  '23514', 'PL-09: leer la base exige decir por qué');

-- PL-14: el motivo, de la lista; y nada de texto libre en ningún otro sitio.
create function pg_temp.apuntar(p_negocio uuid, p_persona text, p_origen text, p_motivo text) returns text language sql as $f$
  select format('insert into public.accesos_conversacion (business_id, conversation_id, persona, origen, motivo) values (%L, ''21212121-2121-4121-8121-0000000000e3'', %L, %L, %L)',
                p_negocio, p_persona, p_origen, p_motivo)
$f$;
select test.throws(pg_temp.apuntar(:'n1', 'MAZZMKT (consulta directa)', 'base', 'María no puede reservar'), '23514', 'PL-14: un motivo fuera de la lista no entra');
select test.throws(pg_temp.apuntar(:'n1', 'MAZZMKT, por lo de María', 'base', 'Fallo al reservar'), '23514', 'PL-14: ni texto libre en quién lo leyó');
select test.throws(pg_temp.apuntar(:'n1', 'mariana@test', 'panel', 'Fallo al reservar'), '23514', 'PL-14: el panel no lleva motivo');
savepoint lista;
insert into public.accesos_conversacion (business_id, conversation_id, persona, origen, motivo)
  select :'n1', '21212121-2121-4121-8121-0000000000e3', 'MAZZMKT (consulta directa)', 'base', m
    from unnest(array['Fallo al reservar', 'Fallo al cambiar o cancelar', 'Respuesta incorrecta', 'Consulta de la clínica']) m;
select test.ok((select count(*) = 4 from public.accesos_conversacion where business_id = :'n1' and origen = 'base'), 'PL-14: los cuatro de la lista sí');
rollback to savepoint lista;

-- -----------------------------------------------------------------------------
-- PL-06 · la pasada de cada noche
-- -----------------------------------------------------------------------------
create temp table antes as select
  (select count(*) from public.email_messages where business_id = :'n1') as emails,
  (select count(*) from public.appointments where business_id = :'n1') as citas,
  (select count(*) from public.usage_events where business_id = :'n1') as consumo;
select test.ok((select accesos >= 1 and mensajes >= 1 and envios >= 1 and resumenes >= 1 from app.borrado_nocturno()),
  'PL-06: la pasada de la noche borra de todo lo caducado');
select test.ok(not exists (select 1 from public.messages where conversation_id = '21212121-2121-4121-8121-0000000000e5'), 'PL-06: un chat de 6 meses y un día se borra');
select test.ok(exists (select 1 from public.messages where conversation_id = '21212121-2121-4121-8121-0000000000e6'), 'PL-06: uno al que le falta un día, no');
select test.ok((select texto = '[borrado]' and asunto = '[borrado]' and email = 'borrado@borrado.invalid' and contenido_borrado_at is not null
  from public.email_messages where id = '21212121-2121-4121-8121-000000000103'), 'PL-06: el contenido de un email de 6 meses y un día se borra');
select test.ok((select texto = 'Hola, Bea:' from public.email_messages where id = '21212121-2121-4121-8121-000000000104'), 'PL-06: el de uno al que le falta un día, no');
select test.ok((select motivo = 'salud' from public.escalations where id = '21212121-2121-4121-8121-0000000000f2'), 'PL-06: del resumen caducado queda solo «salud»');
select test.ok((select motivo = 'queja: no le gustó' from public.escalations where id = '21212121-2121-4121-8121-0000000000f3'), 'PL-06: el resumen reciente sigue');
select test.ok((select count(*) from public.accesos_conversacion where business_id = :'n1') = 2, 'PL-05: solo se va el acceso de más de un año');
select test.ok((select a.emails = (select count(*) from public.email_messages where business_id = :'n1')
  and a.citas = (select count(*) from public.appointments where business_id = :'n1')
  and a.consumo = (select count(*) from public.usage_events where business_id = :'n1') from antes a), 'PL-06: las citas, el consumo y el recuento de emails no cambian');
select test.ok(not exists (select 1 from app.recordatorios_pendientes(:'n1') where appointment_id = '21212121-2121-4121-8121-0000000000d3'),
  'PL-06: después de borrar no se repite ningún recordatorio');
select test.ok((select conversaciones = 0 and mensajes = 0 and envios = 0 and resumenes = 0 and accesos = 0 from app.borrado_nocturno()), 'PL-06: una segunda pasada no hace nada');

-- -----------------------------------------------------------------------------
-- PL-10 y PL-06 · borrar a María
-- -----------------------------------------------------------------------------
select test.throws(format($q$select app.borrar_clienta(%L, %L)$q$, :'n1', :'maria'), 'RA013', 'PL-10: con una cita por venir, la base se niega');
select test.ok((select nombre = 'María Quintanilla' from public.customers where id = :'maria'), 'PL-10: y no cambia nada');
select test.throws(format($q$select app.borrar_clienta(%L, %L)$q$, :'n2', :'maria'), 'RA010', 'PC-02: otro negocio no puede borrarla');
update public.appointments set estado = 'cancelada' where id = '21212121-2121-4121-8121-0000000000d2';
select test.ok((select citas = 2 and conversaciones = 2 and mensajes = 2 and envios = 3 and not ya_borrada
  from app.borrar_clienta(:'n1', :'maria', 'portal', 'olea@x.test')), 'PL-06: cancelada la cita, se borra y dice cuánto');

-- La prueba de verdad: buscarla en TODAS las tablas del negocio, sea cual sea la columna.
create function pg_temp.donde_aparece(p_texto text) returns text language plpgsql as $f$
declare t record; v_n int; v_out text := '';
begin
  for t in select c.table_schema, c.table_name from information_schema.columns c
            join information_schema.tables x using (table_schema, table_name)
           where c.table_schema in ('public', 'portal') and c.column_name = 'business_id' and x.table_type = 'BASE TABLE' loop
    execute format('select count(*) from %I.%I f where f.business_id = $1 and position(lower($2) in lower(f::text)) > 0', t.table_schema, t.table_name)
       into v_n using '21212121-2121-4121-8121-000000000001'::uuid, p_texto;
    if v_n > 0 then v_out := v_out || t.table_name || ' '; end if;
  end loop;
  return v_out;
end $f$;
select test.ok(pg_temp.donde_aparece('Bea') like '%customers%', 'PL-06: (la búsqueda en todas las tablas funciona: encuentra a Bea)');
select test.ok(pg_temp.donde_aparece('María') = '', 'PL-06: el nombre de María no queda en ninguna tabla');
select test.ok(pg_temp.donde_aparece('Quintanilla') = '', 'PL-06: ni su apellido');
select test.ok(pg_temp.donde_aparece('maria.q@x.test') = '', 'PL-06: ni su email');
select test.ok(pg_temp.donde_aparece('600555111') = '' and pg_temp.donde_aparece('600 555 111') = '', 'PL-06: ni su teléfono');
select test.ok(pg_temp.donde_aparece('embarazada') = '' and pg_temp.donde_aparece('látex') = '', 'PL-06: ni lo que contó de su salud');

select test.ok((select count(*) from public.appointments where customer_id = :'maria') = 2, 'PL-06: sus citas siguen en la agenda, sin nombre');
select test.ok((select estado = 'fallido' and contenido_borrado_at is not null from public.email_messages where id = '21212121-2121-4121-8121-000000000102'), 'PL-06: el email que estaba por salir ya no sale');
select test.ok(not exists (select 1 from public.appointment_links where appointment_id = '21212121-2121-4121-8121-0000000000d2'), 'PL-06: el enlace de sus emails ya no lleva a nada');
select test.ok((select session_token_hash is null from public.conversations where id = '21212121-2121-4121-8121-0000000000e1'), 'PL-06: su navegador empieza de cero');
select test.ok((select count(*) from public.messages where conversation_id = '21212121-2121-4121-8121-0000000000e3') = 1
  and (select nombre = 'Bea' from public.customers where id = :'bea'), 'PL-06: a Bea no se le toca nada');
select test.ok((select contenido = 'Ese día tienes a [clienta borrada] a las 10:00.' from public.messages
  where conversation_id = '21212121-2121-4121-8121-0000000000e4' and rol = 'assistant'), 'PL-06: en el chat del portal su nombre queda tapado');
select test.ok((select count(*) = 1 and bool_and(origen = 'portal' and hecho_por = 'olea@x.test') from public.borrados_clientas where business_id = :'n1'), 'PL-06: queda constancia, sin datos de ella');
select test.ok((select ya_borrada from app.borrar_clienta(:'n1', :'maria')), 'PL-06: borrarla otra vez no falla');
select test.ok((select count(*) = 1 from public.borrados_clientas where business_id = :'n1'), 'PL-06: ni deja otra constancia');
select test.throws($q$delete from public.borrados_clientas where hecho_por = 'olea@x.test'$q$, 'RA014', 'PL-06: la constancia no se borra');
select test.succeeds(format($q$insert into public.customers (business_id, telefono, nombre, email) values (%L, '+34600555111', 'María Q', 'maria.q@x.test')$q$, :'n1'),
  'PL-06: si vuelve con el mismo email y teléfono, es una clienta nueva');

-- -----------------------------------------------------------------------------
-- Aislamiento (RLS) y baja del negocio
-- -----------------------------------------------------------------------------
create role rol_rgpd nologin;
-- Quien hace SET ROLE tiene que ser miembro (Postgres 16+, Supabase). En local no hace daño.
grant rol_rgpd to current_user;
grant usage on schema public, app to rol_rgpd;
grant select on public.accesos_conversacion, public.borrados_clientas to rol_rgpd;
grant execute on all functions in schema app to rol_rgpd;
select app.set_business_id(:'n2');
set local role rol_rgpd;
select count(*) as accesos_ajenos from public.accesos_conversacion \gset
select count(*) as borrados_ajenos from public.borrados_clientas \gset
reset role;
select test.ok(:accesos_ajenos = 0 and :borrados_ajenos = 0, 'PC-02: otro negocio no ve ni los accesos ni los borrados');
select test.succeeds(format($q$delete from public.businesses where id = %L$q$, :'n1'), 'PL-01: el negocio que se va se borra entero, registros incluidos');
select test.ok(not exists (select 1 from public.accesos_conversacion where business_id = :'n1'), 'PL-01: no queda nada suyo');

select test.resumen();
rollback;

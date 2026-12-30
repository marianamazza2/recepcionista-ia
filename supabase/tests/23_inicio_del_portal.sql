-- =============================================================================
-- Test 23 — Los datos del Inicio del portal (PC-24, portal nuevo · N.3)
-- =============================================================================
--   · El último cierre: por la mañana, el de ayer; de noche, el de hoy; la pausa
--     del mediodía no cuenta; un festivo y el fin de semana se saltan.
--   · «Con el local cerrado»: por horario, por pausa y por festivo del local; la
--     ausencia de una profesional no cierra el local.
--   · Solo cuenta lo que reservó el agente y sigue en pie: ni a mano, ni de
--     prueba, ni cancelado, ni de otro negocio; una cita movida, una vez.
-- Semana fija: lunes 14/10/2030. Local de 9 a 14 y de 16 a 20, de lunes a viernes.
-- =============================================================================

\set ON_ERROR_STOP on

begin;
\ir _helpers.sql

\echo '23 — inicio del portal'

\set n '\'23232323-2323-4323-8323-0000000000a1\''
\set otro '\'23232323-2323-4323-8323-0000000000a2\''
\set p '\'23232323-2323-4323-8323-0000000000b1\''
\set p2 '\'23232323-2323-4323-8323-0000000000b2\''
\set s '\'23232323-2323-4323-8323-0000000000c1\''
\set s2 '\'23232323-2323-4323-8323-0000000000c2\''
\set c '\'23232323-2323-4323-8323-0000000000d1\''
\set c2 '\'23232323-2323-4323-8323-0000000000d2\''

insert into public.businesses (id, nombre, slug, timezone) values
  (:n, 'Test inicio', 'test-23-inicio', 'Europe/Madrid'),
  (:otro, 'Test inicio otro', 'test-23-inicio-otro', 'Europe/Madrid');
insert into public.staff (id, business_id, nombre) values (:p, :n, 'Núria'), (:p2, :otro, 'Olga');
insert into public.services (id, business_id, nombre, duracion_min) values (:s, :n, 'Peeling', 30), (:s2, :otro, 'Peeling', 30);
insert into public.customers (id, business_id, telefono) values (:c, :n, '+34999000231'), (:c2, :otro, '+34999000232');
insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre)
  select :n, d, h.a::time, h.b::time from generate_series(1, 5) d, (values ('09:00', '14:00'), ('16:00', '20:00')) h(a, b);
-- Festivo del local, el miércoles 16. El martes 15 falta Núria: eso no cierra nada.
insert into public.time_off (business_id, staff_id, desde, hasta) values
  (:n, null, '2030-10-16 00:00 Europe/Madrid', '2030-10-17 00:00 Europe/Madrid'),
  (:n, :p, '2030-10-15 00:00 Europe/Madrid', '2030-10-16 00:00 Europe/Madrid');

-- --- El último cierre ---------------------------------------------------------
select test.ok(app.ultimo_cierre(:n, '2030-10-15 10:05 Europe/Madrid') = '2030-10-14 20:00 Europe/Madrid', 'por la mañana, el cierre de ayer');
select test.ok(app.ultimo_cierre(:n, '2030-10-15 15:00 Europe/Madrid') = '2030-10-14 20:00 Europe/Madrid', 'la pausa del mediodía no es un cierre');
select test.ok(app.ultimo_cierre(:n, '2030-10-15 17:00 Europe/Madrid') = '2030-10-14 20:00 Europe/Madrid', 'por la tarde, tampoco');
select test.ok(app.ultimo_cierre(:n, '2030-10-15 21:00 Europe/Madrid') = '2030-10-15 20:00 Europe/Madrid', 'de noche, el cierre de hoy');
select test.ok(app.ultimo_cierre(:n, '2030-10-17 09:30 Europe/Madrid') = '2030-10-15 20:00 Europe/Madrid', 'tras un festivo, el cierre de antes del festivo');
select test.ok(app.ultimo_cierre(:n, '2030-10-14 09:30 Europe/Madrid') = '2030-10-11 20:00 Europe/Madrid', 'el lunes, el cierre del viernes');
select test.ok(app.ultimo_cierre(:n, '2030-10-28 09:30 Europe/Madrid') = '2030-10-25 20:00 Europe/Madrid', 'con el cambio de hora por medio, la hora local');
select test.ok(app.ultimo_cierre(:otro, '2030-10-15 10:05 Europe/Madrid') is null, 'sin horario no hay cierre');
insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre) select :otro, d, '00:00', '24:00' from generate_series(0, 6) d;
select test.ok(app.ultimo_cierre(:otro, '2030-10-15 10:05 Europe/Madrid') is null, 'abierto siempre: nunca cierra');

-- --- Lo reservado -------------------------------------------------------------
create function pg_temp.cita(n int, reservada text, origen text default 'agente', estado text default 'confirmada', prueba boolean default false) returns uuid
language sql as $$
  insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, created_at, origen, estado, prueba)
  values ('23232323-2323-4323-8323-0000000000a1', '23232323-2323-4323-8323-0000000000b1', '23232323-2323-4323-8323-0000000000c1', '23232323-2323-4323-8323-0000000000d1',
          timestamptz '2030-11-04 09:00 Europe/Madrid' + n * interval '1 hour', timestamptz '2030-11-04 09:30 Europe/Madrid' + n * interval '1 hour',
          (reservada || ' Europe/Madrid')::timestamptz, origen::public.appointment_origen, estado::public.appointment_estado, prueba)
  returning id
$$;
create temp table r as select 'abierto' as k, pg_temp.cita(1, '2030-10-14 10:00') as id
  union all select 'pausa', pg_temp.cita(2, '2030-10-14 15:00')
  union all select 'noche', pg_temp.cita(3, '2030-10-14 22:14')
  union all select 'ausencia', pg_temp.cita(4, '2030-10-15 11:00')
  union all select 'festivo', pg_temp.cita(5, '2030-10-16 11:00')
  union all select 'manual', pg_temp.cita(6, '2030-10-14 22:00', 'manual')
  union all select 'prueba', pg_temp.cita(7, '2030-10-14 22:00', 'agente', 'confirmada', true)
  union all select 'cancelada', pg_temp.cita(8, '2030-10-14 22:00', 'agente', 'cancelada')
  union all select 'antes', pg_temp.cita(9, '2030-10-13 22:00')
  union all select 'movida', pg_temp.cita(10, '2030-10-14 23:00', 'agente', 'cancelada')
  union all select 'nueva', pg_temp.cita(11, '2030-10-15 12:00');
update public.appointments set reprogramada_desde = (select id from r where k = 'movida') where id = (select id from r where k = 'nueva');
insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, created_at)
  values (:otro, :p2, :s2, :c2, '2030-11-04 09:00 Europe/Madrid', '2030-11-04 09:30 Europe/Madrid', '2030-10-14 22:00 Europe/Madrid');

create temp table t as
  select r.k, x.* from app.reservas_de_tiqsi(:n, '2030-10-14 00:00 Europe/Madrid', '2030-10-17 00:00 Europe/Madrid') x left join r on r.id = x.appointment_id;
select test.ok((select array_agg(k order by k) from t) = array['abierto', 'ausencia', 'festivo', 'noche', 'nueva', 'pausa'],
  'solo lo del agente y en pie: ni a mano, ni de prueba, ni cancelado, ni de antes, ni de otro negocio');
select test.ok((select array_agg(k order by k) from t where con_local_cerrado) = array['festivo', 'noche', 'nueva', 'pausa'],
  'cerrado: de noche, en la pausa y en festivo; que falte una profesional no cierra el local');
select test.ok((select reservada_at from t where k = 'nueva') = '2030-10-14 23:00 Europe/Madrid', 'una cita movida cuenta una vez y cuando se reservó');

select test.resumen();
rollback;

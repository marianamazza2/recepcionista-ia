-- =============================================================================
-- Test 20 — Google Calendar (Fase 7 · 7.1: PG-05, PG-06, PG-10, D-113, D-114)
-- =============================================================================
--   · La cola (D-113): el trigger apunta la cita en la MISMA transacción (un
--     rollback no deja nada), solo con Google conectado, una fila por cita, y
--     una cita pasada sin entrada no se copia (PG-07).
--   · Una entrada por cita (DoD 4): ni dos entradas para la misma cita ni la
--     misma entrada para dos citas.
--   · El motor: la duración propia de la cita (PG-10) y lo ocupado en Google
--     (PG-05, RA012): solo con el ajuste encendido y solo a las clientas.
--   · Ajustes: PG-05 de serie apagado; estados y motivos válidos.
--   · Aislamiento: RLS en todo lo nuevo; un negocio no ve lo de otro.
-- Fechas fijas de 2030 (el 15 de enero de 2030 es martes).
-- =============================================================================

\set ON_ERROR_STOP on

begin;
\ir _helpers.sql

\echo '20 — google calendar'

\set aurora '\'20202020-2020-4020-8020-000000000001\''
\set olea   '\'20202020-2020-4020-8020-000000000002\''
\set nuria  '\'20202020-2020-4020-8020-0000000000a1\''
\set olga   '\'20202020-2020-4020-8020-0000000000a2\''
\set lim    '\'20202020-2020-4020-8020-0000000000b1\''
\set limo   '\'20202020-2020-4020-8020-0000000000b2\''
\set lucia  '\'20202020-2020-4020-8020-0000000000c1\''
\set olgac  '\'20202020-2020-4020-8020-0000000000c2\''
\set c1     '\'20202020-2020-4020-8020-0000000000d1\''
\set c2     '\'20202020-2020-4020-8020-0000000000d2\''
\set cpas   '\'20202020-2020-4020-8020-0000000000d3\''
\set colea  '\'20202020-2020-4020-8020-0000000000d4\''

insert into public.businesses (id, nombre, slug, timezone) values
  (:aurora, 'Aurora 20', 'aurora-20', 'Europe/Madrid'),
  (:olea,   'Olea 20',   'olea-20',   'Europe/Madrid');
insert into public.staff (id, business_id, nombre) values (:nuria, :aurora, 'Núria'), (:olga, :olea, 'Olga');
insert into public.services (id, business_id, nombre, duracion_min, buffer_min) values
  (:lim, :aurora, 'Limpieza', 60, 0), (:limo, :olea, 'Limpieza', 60, 0);
insert into public.staff_services (staff_id, service_id, business_id) values (:nuria, :lim, :aurora), (:olga, :limo, :olea);
insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre)
select b, d, '09:00', '14:00' from unnest(array[:aurora::uuid, :olea::uuid]) b, generate_series(1, 5) d;
insert into public.customers (id, business_id, telefono, nombre, email) values
  (:lucia, :aurora, '+34611200001', 'Lucía', 'lucia@ejemplo.com'),
  (:olgac, :olea,   '+34611200002', 'Clienta Olea', 'olea@ejemplo.com');

-- --- Ajustes de serie ----------------------------------------------------------
select test.ok((select not google_bloquear_ocupado from public.businesses where id = :aurora), 'PG-05: de serie apagado');
select test.throws(
  format($q$insert into public.integrations (business_id, tipo, estado) values (%L, 'google_calendar', 'rota')$q$, :aurora),
  '23514', 'El estado de la integración es conectada o desconectada');
select test.throws(
  format($q$insert into public.integrations (business_id, tipo, estado, desconexion_motivo) values (%L, 'google_calendar', 'desconectada', 'porque si')$q$, :aurora),
  '23514', 'El motivo de la desconexión es uno de los de PG-08');

-- --- La cola (D-113) -----------------------------------------------------------
-- Sin Google conectado no se encola nada (DoD 10).
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at)
values (:c1, :aurora, :nuria, :lim, :lucia, '2030-01-15 10:00+01', '2030-01-15 11:00+01');
select test.ok((select count(*) = 0 from public.calendario_cola where business_id = :aurora), 'Sin Google conectado, la cola sigue vacía');

-- Desconectada, tampoco.
insert into public.integrations (business_id, tipo, estado, desconexion_motivo, config)
values (:aurora, 'google_calendar', 'desconectada', 'negocio', '{"calendarioId": "cal-aurora"}');
update public.appointments set start_at = '2030-01-15 10:30+01', end_at = '2030-01-15 11:30+01' where id = :c1;
select test.ok((select count(*) = 0 from public.calendario_cola where business_id = :aurora), 'Con Google desconectado, tampoco (PG-08)');

update public.integrations set estado = 'conectada', desconexion_motivo = null where business_id = :aurora;

-- En una transacción que se deshace, la cola se deshace con la cita.
savepoint antes;
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at)
values (:c2, :aurora, :nuria, :lim, :lucia, '2030-01-16 10:00+01', '2030-01-16 11:00+01');
select test.ok((select count(*) = 1 from public.calendario_cola where business_id = :aurora and appointment_id = :c2), 'Al crear la cita, entra en la cola en la misma transacción');
rollback to savepoint antes;
select test.ok((select count(*) = 0 from public.calendario_cola where business_id = :aurora), 'Si la cita se deshace, la cola también: nunca una copia de algo que no existe');

-- Una fila por cita: cambiarla dos veces no crea dos.
update public.appointments set notas = 'nota' where id = :c1;
select test.ok((select count(*) = 0 from public.calendario_cola where business_id = :aurora), 'Cambiar solo las notas no copia nada (no sale en Google)');
update public.appointments set start_at = '2030-01-15 11:00+01', end_at = '2030-01-15 12:00+01' where id = :c1;
update public.calendario_cola set intentos = 4, ultimo_error = 'Google no responde' where appointment_id = :c1;
update public.appointments set estado = 'cancelada' where id = :c1;
select test.ok((select count(*) = 1 from public.calendario_cola where business_id = :aurora and appointment_id = :c1), 'Mover y cancelar la misma cita: una sola fila en la cola');
select test.ok((select intentos = 0 and ultimo_error is null from public.calendario_cola where appointment_id = :c1), 'Un cambio nuevo vuelve a intentarse desde cero');

-- PG-07: una cita pasada sin entrada no se copia; con entrada, sí (para mantenerla al día).
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at)
values (:cpas, :aurora, :nuria, :lim, :lucia, '2020-01-14 10:00+01', '2020-01-14 11:00+01');
select test.ok((select count(*) = 0 from public.calendario_cola where appointment_id = :cpas), 'PG-07: una cita pasada no se copia');
insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (:aurora, :cpas, 'tq20202020pasada');
update public.appointments set estado = 'no_show' where id = :cpas;
select test.ok((select count(*) = 1 from public.calendario_cola where appointment_id = :cpas), 'Una pasada que ya tiene entrada sí se pone al día');

-- --- Una entrada por cita (DoD 4) ----------------------------------------------
insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (:aurora, :c1, 'tq20202020c1');
select test.throws(
  format($q$insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (%L, %L, 'tq20202020otra')$q$, :aurora, :c1),
  '23505', 'Una cita no puede tener dos entradas en Google');
select test.throws(
  format($q$insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (%L, %L, 'tq20202020c1')$q$, :aurora, :cpas),
  '23505', 'Una entrada no puede ser de dos citas');
select test.throws(
  format($q$insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (%L, %L, 'Con-Guiones')$q$, :aurora, :cpas),
  '23514', 'El id de la entrada es base32hex, como lo pide Google');
select test.throws(
  format($q$insert into public.calendario_entradas (business_id, appointment_id, evento_id) values (%L, %L, 'tq20202020cruce')$q$, :olea, :c1),
  '23503', 'Una entrada de Olea no puede apuntar a una cita de Aurora (FK compuesta)');

-- --- reprogramada_desde y cancelada_desde ---------------------------------------
select test.throws(
  format($q$update public.appointments set cancelada_desde = 'whatsapp' where id = %L$q$, :c1),
  '23514', 'cancelada_desde solo admite google_calendar');
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at, estado)
values (:colea, :olea, :olga, :limo, :olgac, '2030-01-15 10:00+01', '2030-01-15 11:00+01', 'confirmada');
select test.throws(
  format($q$update public.appointments set reprogramada_desde = %L where id = %L$q$, :c1, :colea),
  '23503', 'Una cita de Olea no puede venir de una de Aurora');

-- --- El motor: duración propia (PG-10) ----------------------------------------
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-15 12:00+01', true) is null, 'La Limpieza (60 min) a las 12:00 cabe');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-15 12:00+01', true, 150) = 'RA001', 'Alargada a 150 min, a las 12:00 se pasa del cierre (14:00)');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-15 12:00+01', true, 120) is null, 'A 120 min termina justo al cerrar: cabe');

select test.succeeds(
  format($q$select public.book_appointment(%L, %L, %L, %L, '2030-01-17 09:00+01', p_manual => true, p_duracion_min => 90)$q$, :aurora, :lim, :nuria, :lucia),
  'book_appointment con una duración propia');
select test.ok(
  (select end_at - start_at = interval '90 minutes' from public.appointments where business_id = :aurora and start_at = '2030-01-17 09:00+01'),
  'La cita guarda su propio fin (90 min, no los 60 del servicio)');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-17 10:00+01', true) = '23P01', 'La cita alargada tapa su hora de más: a las 10:00 ya no cabe');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-17 10:30+01', true) is null, 'A las 10:30, cuando termina, sí');
select test.throws(
  format($q$select public.book_appointment(%L, %L, %L, %L, '2030-01-18 09:00+01', p_manual => true, p_duracion_min => 0)$q$, :aurora, :lim, :nuria, :lucia),
  '23514', 'Una duración de 0 minutos no vale');

-- --- El motor: lo ocupado en Google (PG-05, RA012) ------------------------------
insert into public.calendario_ocupado (business_id, desde, hasta) values (:aurora, '2030-01-22 10:00+01', '2030-01-22 12:00+01');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-22 10:00+01') is null, 'Con PG-05 apagado, lo ocupado en Google no bloquea');
update public.businesses set google_bloquear_ocupado = true where id = :aurora;
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-22 10:00+01') = 'RA012', 'Encendido: las 10:00 (médico de 10 a 12) ya no valen');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-22 09:00+01') is null, 'Las 9:00 (termina a las 10:00) sí: los bordes no se pisan');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-22 12:00+01') is null, 'Las 12:00, también');
select test.ok(app.slot_es_valido(:aurora, :lim, :nuria, '2030-01-22 10:00+01', true) is null, 'A mano (recepción o Google mismo) no se aplica: PG-05 es para las clientas');
select test.ok(
  (select count(*) = 0 from public.available_slots(:aurora, :lim, '2030-01-22 00:00+01', '2030-01-23 00:00+01') where start_at < '2030-01-22 12:00+01' and end_at > '2030-01-22 10:00+01'),
  'available_slots no ofrece nada que pise lo ocupado');
select test.ok(
  (select count(*) > 0 from public.available_slots(:aurora, :lim, '2030-01-22 00:00+01', '2030-01-23 00:00+01')),
  'El resto del día sí se ofrece');
select test.throws(
  format($q$select public.book_appointment(%L, %L, %L, %L, '2030-01-22 11:00+01')$q$, :aurora, :lim, :nuria, :lucia),
  'RA012', 'book_appointment rechaza con RA012 lo que pisa algo ocupado en Google');
select test.ok(app.slot_es_valido(:olea, :limo, :olga, '2030-01-22 10:00+01') is null, 'Lo ocupado de Aurora no bloquea a Olea');

-- --- Avisos -----------------------------------------------------------------------
insert into public.calendario_avisos (business_id, tipo, texto, appointment_id) values (:aurora, 'ocupado_encima', 'Algo ocupado', :c1);
select test.throws(
  format($q$insert into public.calendario_avisos (business_id, tipo, texto, appointment_id) values (%L, 'ocupado_encima', 'Otra vez', %L)$q$, :aurora, :c1),
  '23505', 'Un mismo aviso abierto no se repite para la misma cita');

-- --- Aislamiento (RLS) -------------------------------------------------------------
select test.ok(
  (select bool_and(c.relrowsecurity) from pg_class c
    where c.oid in ('public.google_conexiones'::regclass, 'public.calendario_entradas'::regclass, 'public.calendario_cola'::regclass,
                    'public.calendario_ocupado'::regclass, 'public.calendario_avisos'::regclass)),
  'RLS activo en las cinco tablas nuevas');

set client_min_messages = warning;
drop role if exists test_tenant20;
set client_min_messages = notice;
create role test_tenant20 nologin;
grant test_tenant20 to current_user;
grant usage on schema public, app to test_tenant20;
grant select, insert, update, delete on all tables in schema public to test_tenant20;
insert into public.calendario_ocupado (business_id, desde, hasta) values (:olea, '2030-01-22 10:00+01', '2030-01-22 11:00+01');

set local role test_tenant20;
select app.set_business_id(:aurora);
select test.ok((select count(*) = 0 from public.calendario_ocupado where business_id = :olea), 'Aurora no ve lo ocupado de Olea');
select test.ok((select count(*) > 0 from public.calendario_entradas), 'Aurora ve sus entradas');
select test.throws(
  format($q$insert into public.calendario_cola (business_id, appointment_id) values (%L, %L)$q$, :olea, :colea),
  '42501', 'Aurora no puede encolar una cita de Olea');
reset role;

select test.resumen();
rollback;

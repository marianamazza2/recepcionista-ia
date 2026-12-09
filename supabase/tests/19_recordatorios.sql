-- =============================================================================
-- Test 19 — Los recordatorios (Fase 6 · 6.1: PN-01, PN-02, PN-07, PN-08, PN-09)
-- =============================================================================
--   · PN-01: cuándo sale (24 h, el plazo de cancelación + 2, la noche, el
--     cambio de hora) y que no salga si la cita se reservó después.
--   · Qué cita toca: confirmada, con email, sin «no quiero recordatorios»,
--     negocio activo y con los recordatorios encendidos, más de 2 h antes.
--   · Nunca dos: el índice único por cita y hora; mover la cita da otro.
--   · Reintentos: un fallido vuelve (hasta 3); un pendiente viejo, también.
--   · Aislamiento: la función solo devuelve citas del negocio que se pasa.
--   · Ajustes: de serie encendidos y 24 h; rangos y formatos.
-- Fechas fijas de 2030 (el 15 de enero de 2030 es martes).
-- =============================================================================

\set ON_ERROR_STOP on

begin;
\ir _helpers.sql

\echo '19 — recordatorios'

\set aurora '\'19191919-1919-4919-8919-000000000001\''
\set olea   '\'19191919-1919-4919-8919-000000000002\''
\set nuria  '\'19191919-1919-4919-8919-0000000000a1\''
\set olga   '\'19191919-1919-4919-8919-0000000000a2\''
\set lim    '\'19191919-1919-4919-8919-0000000000b1\''
\set limo   '\'19191919-1919-4919-8919-0000000000b2\''
\set lucia  '\'19191919-1919-4919-8919-0000000000c1\''
\set sinem  '\'19191919-1919-4919-8919-0000000000c2\''
\set baja   '\'19191919-1919-4919-8919-0000000000c3\''
\set olgac  '\'19191919-1919-4919-8919-0000000000c4\''
\set c_mar  '\'19191919-1919-4919-8919-0000000000d1\''
\set c_tar  '\'19191919-1919-4919-8919-0000000000d2\''
\set c_sin  '\'19191919-1919-4919-8919-0000000000d3\''
\set c_baj  '\'19191919-1919-4919-8919-0000000000d4\''
\set c_can  '\'19191919-1919-4919-8919-0000000000d5\''
\set c_tard '\'19191919-1919-4919-8919-0000000000d6\''
\set c_olea '\'19191919-1919-4919-8919-0000000000d7\''

insert into public.businesses (id, nombre, slug, timezone) values
  (:aurora, 'Aurora 19', 'aurora-19', 'Europe/Madrid'),
  (:olea,   'Olea 19',   'olea-19',   'Europe/Madrid');

-- --- Ajustes de serie (PN-01, PN-02, PN-09) -----------------------------------
select test.ok(
  (select recordatorios_activos and recordatorio_horas = 24 and email_negocio is null and dominio_remitente is null
     from public.businesses where id = :aurora),
  'De serie: recordatorios encendidos, 24 h antes, sin email ni dominio propio');
select test.throws(format($q$update public.businesses set recordatorio_horas = 0 where id = %L$q$, :aurora), '23514', 'Las horas antes van de 1 a 168');
select test.throws(format($q$update public.businesses set email_negocio = 'Hola@Aurora.es' where id = %L$q$, :aurora), '23514', 'El email del negocio va en minúsculas y con formato');
select test.throws(format($q$update public.businesses set dominio_remitente = 'https://aurora.es' where id = %L$q$, :aurora), '23514', 'El dominio propio es solo el dominio');
select test.succeeds(format($q$update public.businesses set email_negocio = 'hola@aurora.es', dominio_remitente = 'esteticaaurora.com' where id = %L$q$, :aurora), 'Email y dominio válidos se guardan');

-- --- PN-01: cuándo sale --------------------------------------------------------
select test.ok(app.recordatorio_envio('2030-01-15 17:00+01', 'Europe/Madrid', 24, 0) = '2030-01-14 17:00+01', 'Sin plazo de cancelación: 24 h antes');
select test.ok(app.recordatorio_envio('2030-01-15 17:00+01', 'Europe/Madrid', 24, 24) = '2030-01-14 15:00+01', 'Con plazo de 24 h: 26 h antes (martes 17:00 → lunes 15:00)');
select test.ok(app.recordatorio_envio('2030-01-15 10:00+01', 'Europe/Madrid', 24, 24) = '2030-01-13 20:00+01', 'Cae de noche (lunes 8:00) → domingo a las 20:00');
select test.ok(app.recordatorio_envio('2030-01-15 22:30+01', 'Europe/Madrid', 24, 0) = '2030-01-14 20:00+01', 'Cae a las 22:30 → ese día a las 20:00');
select test.ok(app.recordatorio_envio('2030-01-15 21:00+01', 'Europe/Madrid', 24, 0) = '2030-01-14 20:00+01', 'Las 21:00 ya es de noche');
select test.ok(app.recordatorio_envio('2030-01-15 09:00+01', 'Europe/Madrid', 24, 0) = '2030-01-14 09:00+01', 'Las 9:00 ya no es de noche');
select test.ok(app.recordatorio_envio('2030-01-15 17:00+01', 'Europe/Madrid', 48, 24) = '2030-01-13 17:00+01', 'Si el negocio pide 48 h, manda 48 h (más que el plazo + 2)');
-- El 31 de marzo de 2030 cambia la hora en España (a las 2:00 pasan a ser las 3:00).
select test.ok(app.recordatorio_envio('2030-04-01 10:00+02', 'Europe/Madrid', 24, 24) = '2030-03-30 20:00+01', 'Con el cambio de hora por medio: el sábado a las 20:00 (hora de invierno)');
select test.ok(app.recordatorio_envio('2030-04-01 18:00+02', 'Europe/Madrid', 24, 0) = '2030-03-31 18:00+02', 'Después del cambio de hora: 18:00 locales, no 17:00');
select test.ok(app.recordatorio_envio('2030-01-15 10:00-05', 'America/New_York', 24, 0) = '2030-01-14 10:00-05', 'En la hora del negocio, no en la de Madrid');

-- --- Fixture de citas ---------------------------------------------------------
insert into public.staff (id, business_id, nombre) values (:nuria, :aurora, 'Núria'), (:olga, :olea, 'Olga');
insert into public.services (id, business_id, nombre, duracion_min, buffer_min) values
  (:lim, :aurora, 'Limpieza', 60, 0), (:limo, :olea, 'Limpieza', 60, 0);
insert into public.customers (id, business_id, telefono, nombre, email) values
  (:lucia, :aurora, '+34611190001', 'Lucía', 'lucia@ejemplo.com'),
  (:sinem, :aurora, '+34611190002', 'Sin email', null),
  (:baja,  :aurora, '+34611190003', 'Baja', 'baja@ejemplo.com'),
  (:olgac, :olea,   '+34611190004', 'Clienta Olea', 'olea@ejemplo.com');
update public.customers set sin_recordatorios_en = '2030-01-01' where id = :baja;

-- Reservadas el 1 de enero. Aurora tiene el plazo de serie (24 h).
insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at, estado, created_at) values
  (:c_mar,  :aurora, :nuria, :lim, :lucia, '2030-01-15 10:00+01', '2030-01-15 11:00+01', 'confirmada', '2030-01-01'),
  (:c_tar,  :aurora, :nuria, :lim, :lucia, '2030-01-15 17:00+01', '2030-01-15 18:00+01', 'confirmada', '2030-01-01'),
  (:c_sin,  :aurora, :nuria, :lim, :sinem, '2030-01-15 12:00+01', '2030-01-15 13:00+01', 'confirmada', '2030-01-01'),
  (:c_baj,  :aurora, :nuria, :lim, :baja,  '2030-01-15 13:00+01', '2030-01-15 14:00+01', 'confirmada', '2030-01-01'),
  (:c_can,  :aurora, :nuria, :lim, :lucia, '2030-01-15 14:00+01', '2030-01-15 15:00+01', 'cancelada',  '2030-01-01'),
  -- Reservada el lunes a las 16:00, cuando su recordatorio ya tocaba (lunes 15:00).
  (:c_tard, :aurora, :nuria, :lim, :lucia, '2030-01-15 15:00+01', '2030-01-15 16:00+01', 'confirmada', '2030-01-14 16:00+01'),
  (:c_olea, :olea,   :olga,  :limo, :olgac, '2030-01-15 10:00+01', '2030-01-15 11:00+01', 'confirmada', '2030-01-01');

-- El domingo a las 19:59, todavía nada.
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-13 19:59+01')), 'Antes de su hora no sale ninguno');
-- El domingo a las 20:00: la de las 10:00 del martes.
select test.ok(
  (select array_agg(appointment_id::text) = array[:c_mar::text] from app.recordatorios_pendientes(:aurora, '2030-01-13 20:00+01')),
  'Domingo 20:00: solo la del martes a las 10:00');
-- El lunes a las 16:30: las que están en su hora y valen.
select test.ok(
  (select array_agg(appointment_id::text order by start_at) = array[:c_mar::text, :c_tar::text]
     from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01')),
  'Lunes 16:30: la de las 10:00 y la de las 17:00; ni sin email (PN-07), ni la de la baja (PN-08), ni la cancelada, ni la reservada tarde');
select test.ok((select count(*) = 1 from app.recordatorios_pendientes(:olea, '2030-01-14 16:30+01')), 'Cada negocio, las suyas (T-03)');
select test.ok(
  (select bool_and(appointment_id <> :c_olea::uuid) from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01')),
  'La de Olea nunca sale al preguntar por Aurora');
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-15 08:01+01') where appointment_id = :c_mar::uuid),
  'A 2 h o menos de la cita ya no sale');

-- Apagados, o negocio pausado: ninguno.
update public.businesses set recordatorios_activos = false where id = :aurora;
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01')), 'Con los recordatorios apagados no sale ninguno (PN-02)');
update public.businesses set recordatorios_activos = true where id = :aurora;

-- PN-08 deshecho: vuelve a salir.
update public.customers set sin_recordatorios_en = null where id = :baja;
select test.ok((select count(*) = 1 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01') where appointment_id = :c_baj::uuid),
  'Quien deshace la baja vuelve a recibirlos (PN-08)');
update public.customers set sin_recordatorios_en = now() where id = :baja;

-- --- Nunca dos -----------------------------------------------------------------
insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, cita_inicio)
values (:aurora, :c_mar, :lucia, 'recordatorio', 'lucia@ejemplo.com', 'Recordatorio', 'Texto', 'prueba', 'prueba', '2030-01-15 10:00+01');
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01') where appointment_id = :c_mar::uuid),
  'Con su recordatorio mandado, ya no vuelve a salir');
select test.throws(
  format($q$insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, cita_inicio)
            values (%L, %L, %L, 'recordatorio', 'lucia@ejemplo.com', 'R', 'T', 'pendiente', 'prueba', '2030-01-15 10:00+01')$q$, :aurora, :c_mar, :lucia),
  '23505', 'Un segundo recordatorio de la misma cita a la misma hora lo rechaza la base');
select test.throws(
  format($q$insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor)
            values (%L, %L, %L, 'recordatorio', 'lucia@ejemplo.com', 'R', 'T', 'pendiente', 'prueba')$q$, :aurora, :c_mar, :lucia),
  '23514', 'Un recordatorio sin la hora de la cita no vale');

-- Mover la cita (a otro día, con su confirmación antes de la hora nueva): otro recordatorio.
update public.appointments set start_at = '2030-01-17 10:00+01', end_at = '2030-01-17 11:00+01' where id = :c_mar;
insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, created_at)
values (:aurora, :c_mar, :lucia, 'confirmacion', 'lucia@ejemplo.com', 'Tu cita', 'Texto', 'prueba', 'prueba', '2030-01-14 17:00+01');
select test.ok((select count(*) = 1 from app.recordatorios_pendientes(:aurora, '2030-01-15 20:00+01') where appointment_id = :c_mar::uuid),
  'Movida al jueves: sale el recordatorio de la hora nueva');
-- Movida cuando su recordatorio ya tocaba: la confirmación de la hora nueva es posterior → no sale.
update public.appointments set start_at = '2030-01-16 12:00+01', end_at = '2030-01-16 13:00+01' where id = :c_tar;
insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, created_at)
values (:aurora, :c_tar, :lucia, 'confirmacion', 'lucia@ejemplo.com', 'Tu cita', 'Texto', 'prueba', 'prueba', '2030-01-15 11:00+01');
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-15 11:30+01') where appointment_id = :c_tar::uuid),
  'Movida cuando ya tocaba: acaba de recibir la confirmación, no sale');

-- --- Reintentos ----------------------------------------------------------------
update public.email_messages set estado = 'fallido', intentos = 1
 where business_id = :aurora and appointment_id = :c_mar and tipo = 'recordatorio';
update public.appointments set start_at = '2030-01-15 10:00+01', end_at = '2030-01-15 11:00+01' where id = :c_mar;
delete from public.email_messages where business_id = :aurora and appointment_id = :c_mar and tipo = 'confirmacion';
select test.ok(
  (select email_id is not null and intentos = 1 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01') where appointment_id = :c_mar::uuid),
  'Un recordatorio fallido vuelve, con su email y sus intentos');
update public.email_messages set intentos = 3
 where business_id = :aurora and appointment_id = :c_mar and tipo = 'recordatorio';
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01') where appointment_id = :c_mar::uuid),
  'Después de 3 intentos ya no se reintenta');
update public.email_messages set estado = 'pendiente', intentos = 1, created_at = '2030-01-14 16:00+01'
 where business_id = :aurora and appointment_id = :c_mar and tipo = 'recordatorio';
select test.ok((select count(*) = 0 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:10+01') where appointment_id = :c_mar::uuid),
  'Un pendiente reciente no se toca (puede estar saliendo)');
select test.ok((select count(*) = 1 from app.recordatorios_pendientes(:aurora, '2030-01-14 16:30+01') where appointment_id = :c_mar::uuid),
  'Un pendiente de hace más de 15 minutos se reintenta');
select test.throws(format($q$update public.email_messages set intentos = 4 where business_id = %L and tipo = 'recordatorio'$q$, :aurora),
  '23514', 'Nunca más de 3 intentos');

select test.resumen();
rollback;

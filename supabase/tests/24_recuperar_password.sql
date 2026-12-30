-- =============================================================================
-- Test 24 — El código para recuperar la contraseña (PC-34)
-- =============================================================================
--   · Un código es de una invitación o de una cuenta: ni de las dos ni de nadie.
--   · Al borrar la cuenta se van sus códigos.
-- =============================================================================

\set ON_ERROR_STOP on

begin;
\ir _helpers.sql

\echo '24 — recuperar la contraseña'

insert into public.businesses (id, nombre, slug, timezone) values
  ('24242424-2424-4424-8424-0000000000a1', 'Clínica 24', 'clinica-24-clave', 'Europe/Madrid');
insert into portal.cuentas (id, business_id, email, password_hash) values
  ('24242424-2424-4424-8424-0000000000b1', '24242424-2424-4424-8424-0000000000a1', 'una-24@x.test', 'x');
insert into portal.invitaciones (id, business_id, email, token_hash, expira_at) values
  ('24242424-2424-4424-8424-0000000000c1', '24242424-2424-4424-8424-0000000000a1', 'otra-24@x.test', 'hash-24', now() + interval '1 day');

select test.succeeds($q$insert into portal.codigos (business_id, cuenta_id, codigo_hash, expira_at)
  values ('24242424-2424-4424-8424-0000000000a1', '24242424-2424-4424-8424-0000000000b1', 'h', now())$q$, 'PC-34: un código de una cuenta');
select test.succeeds($q$insert into portal.codigos (business_id, invitacion_id, codigo_hash, expira_at)
  values ('24242424-2424-4424-8424-0000000000a1', '24242424-2424-4424-8424-0000000000c1', 'h', now())$q$, 'PC-02: un código de una invitación');
select test.throws($q$insert into portal.codigos (business_id, codigo_hash, expira_at)
  values ('24242424-2424-4424-8424-0000000000a1', 'h', now())$q$, '23514', 'un código de nadie no se guarda');
select test.throws($q$insert into portal.codigos (business_id, invitacion_id, cuenta_id, codigo_hash, expira_at)
  values ('24242424-2424-4424-8424-0000000000a1', '24242424-2424-4424-8424-0000000000c1', '24242424-2424-4424-8424-0000000000b1', 'h', now())$q$, '23514', 'un código no sirve para las dos cosas');

delete from portal.cuentas where id = '24242424-2424-4424-8424-0000000000b1';
select test.ok((select count(*) = 1 from portal.codigos where business_id = '24242424-2424-4424-8424-0000000000a1'),
  'al borrar la cuenta se van sus códigos, y el de la invitación se queda');

select test.resumen();
rollback;

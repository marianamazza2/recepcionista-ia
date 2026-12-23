-- =============================================================================
-- Test 22 — La guía de la primera vez se guarda por cuenta (PC-23)
-- =============================================================================
--   · Una cuenta nueva empieza sin ningún recorrido visto.
--   · Marcar uno no marca el otro, ni toca la otra cuenta del negocio.
-- =============================================================================

\set ON_ERROR_STOP on

begin;
\ir _helpers.sql

\echo '22 — guía de la primera vez'

\set clinica '\'22222222-2222-4222-8222-0000000000a1\''

insert into public.businesses (id, nombre, slug, timezone) values (:clinica, 'Clínica 22', 'clinica-22-guia', 'Europe/Madrid');
insert into portal.cuentas (business_id, email, password_hash) values
  (:clinica, 'una-22@x.test', 'x'),
  (:clinica, 'otra-22@x.test', 'x');

select test.ok((select bool_and(guia_entrada_at is null and guia_portal_at is null) from portal.cuentas where business_id = :clinica),
  'PC-23: una cuenta nueva no ha visto ninguna guía');
update portal.cuentas set guia_entrada_at = now() where email = 'una-22@x.test';
select test.ok((select guia_portal_at is null from portal.cuentas where email = 'una-22@x.test'), 'PC-23: ver una no marca la otra');
select test.ok((select guia_entrada_at is null from portal.cuentas where email = 'otra-22@x.test'), 'PC-23: es de cada cuenta');

select test.resumen();
rollback;

-- =============================================================================
-- Guía para quien entra por primera vez (PC-23) — qué recorridos vio cada cuenta
-- =============================================================================
-- El portal enseña dos recorridos de carteles, una sola vez por CUENTA (no por
-- navegador): al entrar por primera vez y al terminar el alta. Aquí se guarda
-- cuándo se terminó o se saltó cada uno.
--
--   · guia_entrada_at  el de entrada (4 carteles);
--   · guia_portal_at   el del final del alta (5 carteles).
--
-- Vacío = todavía no lo ha visto entero. Las cuentas que ya existían ya
-- entraron alguna vez: el de entrada queda visto, y el del final también si
-- su alta estaba terminada.
--
-- No se toca ninguna migración anterior.
-- =============================================================================

set search_path = public;

alter table portal.cuentas
  add column guia_entrada_at timestamptz,
  add column guia_portal_at  timestamptz;

update portal.cuentas c
   set guia_entrada_at = now(),
       guia_portal_at  = case
         when exists (select 1 from portal.alta a where a.business_id = c.business_id and a.terminada_at is not null) then now()
       end;

comment on column portal.cuentas.guia_entrada_at is 'PC-23: cuándo terminó o saltó la guía de entrada. Vacío: le sale al entrar.';
comment on column portal.cuentas.guia_portal_at  is 'PC-23: cuándo terminó o saltó la guía del portal. Vacío: le sale al terminar el alta.';

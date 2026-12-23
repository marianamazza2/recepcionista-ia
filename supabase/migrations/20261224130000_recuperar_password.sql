-- =============================================================================
-- Portal nuevo · N.15 — Recuperar la contraseña con un código (PC-34)
-- =============================================================================
-- «He olvidado mi contraseña» manda un código de seis dígitos al email de la
-- cuenta. Es el mismo código de PC-02 (10 minutos, tres intentos, un solo uso,
-- solo el hash), así que vive en la misma tabla: hasta ahora solo podía ser de
-- una invitación y desde aquí también puede ser de una cuenta.
--
--   · portal.codigos.cuenta_id: de qué cuenta es, si es para la contraseña.
--   · Cada código es de una invitación O de una cuenta, nunca de las dos.
--
-- No se toca ninguna migración anterior. La tabla ya tiene RLS sin política.
-- =============================================================================

set search_path = public;

alter table portal.codigos
  alter column invitacion_id drop not null,
  add column cuenta_id uuid references portal.cuentas(id) on delete cascade,
  add constraint codigos_de_uno_solo check (num_nonnulls(invitacion_id, cuenta_id) = 1);

create index codigos_cuenta_idx on portal.codigos (cuenta_id, created_at desc) where cuenta_id is not null;

comment on column portal.codigos.cuenta_id is
  'PC-34: el código es para cambiar la contraseña de esta cuenta. Null si es para crear la cuenta con una invitación (PC-02).';
comment on constraint codigos_de_uno_solo on portal.codigos is
  'Un código sirve para crear la cuenta (invitación) o para cambiar su contraseña (cuenta), nunca para las dos cosas.';

-- =============================================================================
-- RGPD · PL-14 — El motivo de leer un chat en la base sale de una lista fija
-- =============================================================================
-- Al leer un chat en la base (PL-09), la clínica ve en su portal quién, cuándo
-- y por qué, en cuanto pasa. Para que esa línea no pueda llevar datos de la
-- clienta ni haga falta revisarla, no hay texto libre: ni en el motivo ni en
-- quién lo leyó.
--
--   · origen 'base': uno de los cuatro motivos y «MAZZMKT (consulta directa)»;
--   · origen 'panel': sin motivo (quién es sale de su cuenta).
--
-- La lista está también en src/db/accesos.ts (MOTIVOS_DE_ACCESO); que las dos
-- digan lo mismo lo comprueba tests/privacidad.test.ts. Un motivo nuevo:
-- decisión de Mariana, otra migración y esa constante.
--
-- No se toca ninguna migración anterior.
-- =============================================================================

set search_path = public;

alter table public.accesos_conversacion
  drop constraint accesos_conversacion_motivo,
  add constraint accesos_conversacion_motivo check (
    case origen
      when 'base' then motivo is not null and motivo in (
        'Fallo al reservar',
        'Fallo al cambiar o cancelar',
        'Respuesta incorrecta',
        'Consulta de la clínica'
      )
      else motivo is null
    end
  ),
  add constraint accesos_conversacion_persona_base check (origen <> 'base' or persona = 'MAZZMKT (consulta directa)');

comment on column public.accesos_conversacion.motivo is
  'PL-14: por qué se leyó desde la base, de una lista fija y sin texto libre. La clínica lo ve en su portal. Vacío si se abrió en el panel.';

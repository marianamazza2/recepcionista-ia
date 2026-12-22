// =============================================================================
// Google Calendar en la base (Fase 7): la integración, la cola, las entradas,
// lo ocupado y los avisos
// =============================================================================
// Todo dentro de inTenant y filtrando por business_id (T-03), salvo lo que
// todavía no conoce el negocio: el `state` al volver de Google (se busca por
// su hash), el canal de avisos (por su id) y qué negocios tienen Google
// conectado (la tarea de cada 15 minutos, como los recordatorios).
//
// Las credenciales entran y salen CIFRADAS (D-115): este archivo nunca las ve
// en claro.
// =============================================================================

import type { Sql, TransactionSql } from 'postgres';

import { inTenant } from './tenant.js';
import { sha256 } from './widget.js';

export type MotivoDesconexion = 'negocio' | 'mariana' | 'permiso' | 'calendario_borrado';

export interface ConfigGoogle {
  calendarioId?: string;
  syncToken?: string;
  canal?: { id: string; resourceId: string; tokenHash: string; expira: string };
  /** Cuándo se leyó lo ocupado por última vez (PG-05). */
  ocupadoAt?: string;
}

export interface IntegracionGoogle {
  id: string;
  businessId: string;
  activa: boolean;
  estado: 'conectada' | 'desconectada';
  credenciales: string | null;
  config: ConfigGoogle;
  conectadaAt: Date | null;
  desconexionMotivo: MotivoDesconexion | null;
  ultimoError: string | null;
  ultimoErrorAt: Date | null;
  sincronizadaAt: Date | null;
}

interface IntegracionRow {
  id: string;
  business_id: string;
  activa: boolean;
  estado: 'conectada' | 'desconectada';
  credenciales: string | null;
  config: ConfigGoogle;
  conectada_at: Date | null;
  desconexion_motivo: MotivoDesconexion | null;
  ultimo_error: string | null;
  ultimo_error_at: Date | null;
  sincronizada_at: Date | null;
}

function aIntegracion(r: IntegracionRow): IntegracionGoogle {
  return {
    id: r.id,
    businessId: r.business_id,
    activa: r.activa,
    estado: r.estado,
    credenciales: r.credenciales,
    config: r.config ?? {},
    conectadaAt: r.conectada_at,
    desconexionMotivo: r.desconexion_motivo,
    ultimoError: r.ultimo_error,
    ultimoErrorAt: r.ultimo_error_at,
    sincronizadaAt: r.sincronizada_at,
  };
}

export async function leerIntegracion(sql: Sql, businessId: string): Promise<IntegracionGoogle | null> {
  const [r] = await inTenant(sql, businessId, (tx) => tx<IntegracionRow[]>`
    select * from public.integrations
     where business_id = ${businessId}::uuid and tipo = 'google_calendar'`);
  return r ? aIntegracion(r) : null;
}

export async function zonaDelNegocio(sql: Sql, businessId: string): Promise<string> {
  const [r] = await inTenant(sql, businessId, (tx) => tx<{ timezone: string }[]>`select timezone from public.businesses where id = ${businessId}::uuid`);
  return r?.timezone ?? 'Europe/Madrid';
}

/** La tarea de cada 15 minutos: los negocios con Google conectado. */
export async function negociosConectados(sql: Sql): Promise<string[]> {
  const rows = await sql<{ business_id: string }[]>`
    select i.business_id from public.integrations i
      join public.businesses b on b.id = i.business_id
     where i.tipo = ${'google_calendar'} and i.activa and i.estado = 'conectada'
     order by i.business_id`;
  return rows.map((r) => r.business_id);
}

/** D-117: el negocio de un canal de avisos (la ruta pública no lo conoce). */
export async function negocioDelCanal(sql: Sql, canalId: string): Promise<{ businessId: string; tokenHash: string } | null> {
  const [r] = await sql<{ business_id: string; token_hash: string }[]>`
    select business_id, config -> 'canal' ->> 'tokenHash' as token_hash
      from public.integrations
     where tipo = 'google_calendar' and activa and estado = 'conectada'
       and config -> 'canal' ->> 'id' = ${canalId}`;
  return r ? { businessId: r.business_id, tokenHash: r.token_hash } : null;
}

/** Conectar (o reconectar): credenciales cifradas y el calendario. */
export async function guardarConexion(sql: Sql, businessId: string, p: { credenciales: string; calendarioId: string; mismoCalendario: boolean }): Promise<void> {
  await inTenant(sql, businessId, async (tx) => {
    await tx`
      insert into public.integrations (business_id, tipo, credenciales, config, activa, estado, conectada_at)
      values (${businessId}::uuid, 'google_calendar', ${p.credenciales}, ${tx.json({ calendarioId: p.calendarioId })}, true, 'conectada', now())
      on conflict (business_id, tipo) do update
        set credenciales = excluded.credenciales,
            config = case when ${p.mismoCalendario} then public.integrations.config - 'canal' || excluded.config
                          else excluded.config end,
            activa = true, estado = 'conectada', conectada_at = now(),
            desconexion_motivo = null, ultimo_error = null, ultimo_error_at = null`;
    if (!p.mismoCalendario) {
      // Un calendario nuevo: las entradas del anterior ya no son de este.
      await tx`delete from public.calendario_entradas where business_id = ${businessId}::uuid`;
    }
    await tx`
      update public.calendario_avisos set resuelto_at = now()
       where business_id = ${businessId}::uuid and tipo = 'desconectada' and resuelto_at is null`;
  });
}

export async function guardarCredenciales(sql: Sql, businessId: string, credenciales: string): Promise<void> {
  await inTenant(sql, businessId, (tx) => tx`
    update public.integrations set credenciales = ${credenciales}
     where business_id = ${businessId}::uuid and tipo = 'google_calendar'`);
}

/** Mezcla `cambios` en integrations.config (null borra la clave). */
export async function ponerConfig(sql: Sql, businessId: string, cambios: Record<string, unknown>): Promise<void> {
  const quitar = Object.entries(cambios).filter(([, v]) => v === null).map(([k]) => k);
  const poner = Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== null));
  await inTenant(sql, businessId, (tx) => tx`
    update public.integrations
       set config = (config - ${quitar}::text[]) || ${tx.json(poner as Record<string, string>)}
     where business_id = ${businessId}::uuid and tipo = 'google_calendar'`);
}

/** PG-08: deja de copiarse. Lo que hay en Google se queda; la cola se vacía. */
export async function marcarDesconectada(sql: Sql, businessId: string, motivo: MotivoDesconexion, aviso: string | null): Promise<void> {
  await inTenant(sql, businessId, async (tx) => {
    await tx`
      update public.integrations
         set estado = 'desconectada', desconexion_motivo = ${motivo}, config = config - 'canal' - 'syncToken'
       where business_id = ${businessId}::uuid and tipo = 'google_calendar'`;
    await tx`delete from public.calendario_cola where business_id = ${businessId}::uuid`;
    await tx`delete from public.calendario_ocupado where business_id = ${businessId}::uuid`;
    if (aviso) {
      await tx`
        insert into public.calendario_avisos (business_id, tipo, texto)
        select ${businessId}::uuid, 'desconectada', ${aviso}
         where not exists (select 1 from public.calendario_avisos
                            where business_id = ${businessId}::uuid and tipo = 'desconectada' and resuelto_at is null)`;
    }
  });
}

/** PG-08: el último fallo (null = fue bien). Solo lo ve Mariana. */
export async function anotarError(sql: Sql, businessId: string, error: string | null): Promise<void> {
  await inTenant(sql, businessId, (tx) => error === null
    ? tx`update public.integrations set ultimo_error = null, ultimo_error_at = null, sincronizada_at = now()
          where business_id = ${businessId}::uuid and tipo = 'google_calendar'`
    : tx`update public.integrations set ultimo_error = ${error.slice(0, 500)}, ultimo_error_at = now()
          where business_id = ${businessId}::uuid and tipo = 'google_calendar'`);
}

// -----------------------------------------------------------------------------
// El `state` de OAuth (de un solo uso, solo su hash)
// -----------------------------------------------------------------------------

export async function crearConexionPendiente(sql: Sql, businessId: string, p: { state: string; verificador: string; quien: string; ahora: Date }): Promise<void> {
  await inTenant(sql, businessId, (tx) => tx`
    insert into public.google_conexiones (business_id, state_hash, verificador, quien, expira_at)
    values (${businessId}::uuid, ${sha256(p.state)}, ${p.verificador}, ${p.quien}, ${new Date(p.ahora.getTime() + 15 * 60_000)})`);
}

/** ¿Este state existe, no se usó y solo se pasó de los 15 minutos? Para poder decirlo; no da acceso a nada. */
export async function conexionCaducada(sql: Sql, state: string, ahora: Date): Promise<boolean> {
  const [r] = await sql`
    select 1 from public.google_conexiones
     where state_hash = ${sha256(state)} and usado_at is null and expira_at <= ${ahora}`;
  return r !== undefined;
}

/** Lo marca usado en el mismo paso: dos vueltas con el mismo state, solo una vale. */
export async function usarConexionPendiente(sql: Sql, state: string, ahora: Date): Promise<{ businessId: string; verificador: string; quien: string } | null> {
  const [r] = await sql<{ business_id: string; verificador: string; quien: string }[]>`
    update public.google_conexiones
       set usado_at = ${ahora}
     where state_hash = ${sha256(state)} and usado_at is null and expira_at > ${ahora}
    returning business_id, verificador, quien`;
  return r ? { businessId: r.business_id, verificador: r.verificador, quien: r.quien } : null;
}

// -----------------------------------------------------------------------------
// La cola (D-113)
// -----------------------------------------------------------------------------

export interface FilaCola {
  appointmentId: string;
  /** Tal cual la da Postgres (microsegundos): un Date de JS los perdería y nunca casaría. */
  cambiadaAt: string;
  intentos: number;
}

/** Reclama hasta `limite` filas que tocan ya (otra pasada a la vez no las coge). */
export async function reclamarCola(sql: Sql, businessId: string, limite: number): Promise<FilaCola[]> {
  return inTenant(sql, businessId, async (tx) => {
    const rows = await tx<{ appointment_id: string; cambiada_at: string; intentos: number }[]>`
      update public.calendario_cola c
         set reclamada_hasta = now() + interval '2 minutes'
       where c.id in (
               select id from public.calendario_cola
                where business_id = ${businessId}::uuid
                  and intentos < 10
                  and proximo_at <= now()
                  and (reclamada_hasta is null or reclamada_hasta < now())
                order by cambiada_at
                limit ${limite}
                for update skip locked)
      returning c.appointment_id, c.cambiada_at::text as cambiada_at, c.intentos`;
    return rows.map((r) => ({ appointmentId: r.appointment_id, cambiadaAt: r.cambiada_at, intentos: r.intentos }));
  });
}

/** Hecho: se borra, salvo que la cita haya vuelto a cambiar mientras tanto. */
export async function terminarCola(tx: TransactionSql, businessId: string, f: FilaCola): Promise<void> {
  await tx`
    delete from public.calendario_cola
     where business_id = ${businessId}::uuid and appointment_id = ${f.appointmentId}::uuid and cambiada_at::text = ${f.cambiadaAt}::text`;
}

/** Falló: otro intento más tarde (1, 2, 4… minutos, como mucho una hora). */
export async function fallarCola(sql: Sql, businessId: string, f: FilaCola, error: string): Promise<void> {
  await inTenant(sql, businessId, (tx) => tx`
    update public.calendario_cola
       set intentos = least(intentos + 1, 10),
           proximo_at = now() + make_interval(mins => least(power(2, intentos)::int, 60)),
           reclamada_hasta = null,
           ultimo_error = ${error.slice(0, 500)}
     where business_id = ${businessId}::uuid and appointment_id = ${f.appointmentId}::uuid`);
}

/** PG-07 y PG-08: al conectar o reconectar, todas las futuras (y las que tienen entrada) a la cola. */
export async function encolarFuturas(sql: Sql, businessId: string): Promise<number> {
  return inTenant(sql, businessId, async (tx) => {
    const r = await tx`
      insert into public.calendario_cola (business_id, appointment_id)
      select a.business_id, a.id
        from public.appointments a
       where a.business_id = ${businessId}::uuid
         and a.end_at > now()
         and (a.estado = 'confirmada'
              or exists (select 1 from public.calendario_entradas e
                          where e.business_id = a.business_id and e.appointment_id = a.id and e.borrada_at is null))
      on conflict (business_id, appointment_id) do update set cambiada_at = clock_timestamp(), proximo_at = now(), intentos = 0, reclamada_hasta = null`;
    return r.count;
  });
}

export async function encolar(tx: TransactionSql, businessId: string, appointmentId: string): Promise<void> {
  await tx`
    insert into public.calendario_cola (business_id, appointment_id)
    values (${businessId}::uuid, ${appointmentId}::uuid)
    on conflict (business_id, appointment_id) do update set cambiada_at = clock_timestamp(), proximo_at = now(), intentos = 0, reclamada_hasta = null`;
}

/** Para el panel: cuántas esperan y cuántas se rindieron (10 intentos). */
export async function estadoDeLaCola(sql: Sql, businessId: string): Promise<{ pendientes: number; atascadas: number }> {
  const [r] = await inTenant(sql, businessId, (tx) => tx<{ pendientes: number; atascadas: number }[]>`
    select count(*) filter (where intentos < 10)::int as pendientes, count(*) filter (where intentos >= 10)::int as atascadas
      from public.calendario_cola where business_id = ${businessId}::uuid`);
  return r ?? { pendientes: 0, atascadas: 0 };
}

// -----------------------------------------------------------------------------
// Las citas y sus entradas
// -----------------------------------------------------------------------------

export interface CitaEspejo {
  id: string;
  estado: 'confirmada' | 'cancelada' | 'completada' | 'no_show';
  inicio: Date;
  fin: Date;
  staffId: string;
  serviceId: string;
  profesional: string;
  servicio: string;
  reprogramadaDesde: string | null;
  /** La cita que la reemplaza (si se movió) y si sigue en pie. */
  hija: { id: string; estado: string } | null;
}

export interface EntradaGuardada {
  appointmentId: string;
  eventoId: string;
  inicio: Date | null;
  fin: Date | null;
  etag: string | null;
  borradaAt: Date | null;
  borradaEnGoogleAt: Date | null;
}

interface EntradaRow {
  appointment_id: string;
  evento_id: string;
  inicio: Date | null;
  fin: Date | null;
  etag: string | null;
  borrada_at: Date | null;
  borrada_en_google_at: Date | null;
}

function aEntrada(r: EntradaRow): EntradaGuardada {
  return {
    appointmentId: r.appointment_id,
    eventoId: r.evento_id,
    inicio: r.inicio,
    fin: r.fin,
    etag: r.etag,
    borradaAt: r.borrada_at,
    borradaEnGoogleAt: r.borrada_en_google_at,
  };
}

export async function citaEspejo(tx: TransactionSql, businessId: string, appointmentId: string): Promise<CitaEspejo | null> {
  const [r] = await tx<
    { id: string; estado: CitaEspejo['estado']; start_at: Date; end_at: Date; staff_id: string; service_id: string; profesional: string; servicio: string; reprogramada_desde: string | null; hija_id: string | null; hija_estado: string | null }[]
  >`
    select a.id, a.estado, a.start_at, a.end_at, a.staff_id, a.service_id, st.nombre as profesional, s.nombre as servicio,
           a.reprogramada_desde, h.id as hija_id, h.estado as hija_estado
      from public.appointments a
      join public.staff st   on st.business_id = a.business_id and st.id = a.staff_id
      join public.services s on s.business_id = a.business_id and s.id = a.service_id
      left join lateral (
        select h.id, h.estado from public.appointments h
         where h.business_id = a.business_id and h.reprogramada_desde = a.id
         order by h.created_at desc limit 1) h on true
     where a.business_id = ${businessId}::uuid and a.id = ${appointmentId}::uuid`;
  if (!r) return null;
  return {
    id: r.id,
    estado: r.estado,
    inicio: r.start_at,
    fin: r.end_at,
    staffId: r.staff_id,
    serviceId: r.service_id,
    profesional: r.profesional,
    servicio: r.servicio,
    reprogramadaDesde: r.reprogramada_desde,
    hija: r.hija_id ? { id: r.hija_id, estado: r.hija_estado! } : null,
  };
}

export async function entradaDeCita(tx: TransactionSql, businessId: string, appointmentId: string): Promise<EntradaGuardada | null> {
  const [r] = await tx<EntradaRow[]>`
    select * from public.calendario_entradas where business_id = ${businessId}::uuid and appointment_id = ${appointmentId}::uuid`;
  return r ? aEntrada(r) : null;
}

export async function entradasPorEvento(tx: TransactionSql, businessId: string, eventoIds: string[]): Promise<Map<string, EntradaGuardada>> {
  if (eventoIds.length === 0) return new Map();
  const rows = await tx<EntradaRow[]>`
    select * from public.calendario_entradas where business_id = ${businessId}::uuid and evento_id = any(${eventoIds}::text[])`;
  return new Map(rows.map((r) => [r.evento_id, aEntrada(r)]));
}

/** D-114: la entrada de la cita anterior pasa a la nueva (al mover). */
export async function pasarEntrada(tx: TransactionSql, businessId: string, deCita: string, aCita: string): Promise<void> {
  await tx`
    update public.calendario_entradas set appointment_id = ${aCita}::uuid
     where business_id = ${businessId}::uuid and appointment_id = ${deCita}::uuid
       and not exists (select 1 from public.calendario_entradas where business_id = ${businessId}::uuid and appointment_id = ${aCita}::uuid)`;
}

/** Lo que Tiqsi acaba de escribir en Google (para reconocer su eco, PG-10). */
export async function anotarEscrita(tx: TransactionSql, businessId: string, appointmentId: string, p: { eventoId: string; inicio: Date; fin: Date; etag: string | null }): Promise<void> {
  await tx`
    insert into public.calendario_entradas (business_id, appointment_id, evento_id, inicio, fin, etag, escrita_at)
    values (${businessId}::uuid, ${appointmentId}::uuid, ${p.eventoId}, ${p.inicio}, ${p.fin}, ${p.etag}, now())
    on conflict (business_id, appointment_id) do update
      set evento_id = excluded.evento_id, inicio = excluded.inicio, fin = excluded.fin, etag = excluded.etag,
          escrita_at = now(), borrada_at = null, borrada_en_google_at = null`;
}

export async function anotarBorrada(tx: TransactionSql, businessId: string, appointmentId: string): Promise<void> {
  await tx`
    update public.calendario_entradas set borrada_at = now(), etag = null
     where business_id = ${businessId}::uuid and appointment_id = ${appointmentId}::uuid`;
}

/** PG-06: la borraron en Google. */
export async function anotarBorradaEnGoogle(tx: TransactionSql, businessId: string, appointmentId: string): Promise<void> {
  await tx`
    update public.calendario_entradas set borrada_en_google_at = now()
     where business_id = ${businessId}::uuid and appointment_id = ${appointmentId}::uuid and borrada_en_google_at is null`;
}

/** PG-06: cuántas citas se cancelaron (o esperan) por borrarlas en Google en los últimos minutos. */
export async function borradasEnGoogleRecientes(tx: TransactionSql, businessId: string, minutos: number): Promise<number> {
  const [r] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.calendario_entradas
     where business_id = ${businessId}::uuid and borrada_en_google_at > now() - make_interval(mins => ${minutos})`;
  return r?.n ?? 0;
}

/** PG-06: las citas paradas que esperan la respuesta del negocio. */
export async function borradasEnEspera(sql: Sql, businessId: string): Promise<string[]> {
  const rows = await inTenant(sql, businessId, (tx) => tx<{ appointment_id: string }[]>`
    select e.appointment_id from public.calendario_entradas e
      join public.appointments a on a.business_id = e.business_id and a.id = e.appointment_id
     where e.business_id = ${businessId}::uuid and e.borrada_en_google_at is not null and a.estado = 'confirmada'
     order by a.start_at`);
  return rows.map((r) => r.appointment_id);
}

// -----------------------------------------------------------------------------
// Lo ocupado (PG-05)
// -----------------------------------------------------------------------------

export async function reemplazarOcupado(sql: Sql, businessId: string, intervalos: { desde: Date; hasta: Date }[]): Promise<void> {
  await inTenant(sql, businessId, async (tx) => {
    await tx`delete from public.calendario_ocupado where business_id = ${businessId}::uuid`;
    for (const i of intervalos) {
      await tx`insert into public.calendario_ocupado (business_id, desde, hasta) values (${businessId}::uuid, ${i.desde}, ${i.hasta})`;
    }
  });
}

export async function vaciarOcupado(sql: Sql, businessId: string): Promise<void> {
  await inTenant(sql, businessId, (tx) => tx`delete from public.calendario_ocupado where business_id = ${businessId}::uuid`);
}

/** PG-05: las citas en pie que tienen algo ocupado encima (no se anulan: se avisa). */
export async function citasConOcupadoEncima(sql: Sql, businessId: string): Promise<{ id: string; inicio: Date; profesional: string }[]> {
  return inTenant(sql, businessId, (tx) => tx<{ id: string; inicio: Date; profesional: string }[]>`
    select distinct a.id, a.start_at as inicio, st.nombre as profesional
      from public.appointments a
      join public.staff st on st.business_id = a.business_id and st.id = a.staff_id
      join public.calendario_ocupado o on o.business_id = a.business_id
                                      and tstzrange(o.desde, o.hasta) && tstzrange(a.start_at, a.end_at)
     where a.business_id = ${businessId}::uuid and a.estado = 'confirmada' and a.end_at > now()
     order by a.start_at`);
}

/** Lo ocupado de unos días, para sombrearlo en la agenda (sin títulos). */
export async function ocupadoEntre(sql: Sql, businessId: string, desde: Date, hasta: Date): Promise<{ desde: Date; hasta: Date }[]> {
  return inTenant(sql, businessId, (tx) => tx<{ desde: Date; hasta: Date }[]>`
    select o.desde, o.hasta from public.calendario_ocupado o
      join public.businesses b on b.id = o.business_id
     where o.business_id = ${businessId}::uuid and b.google_bloquear_ocupado
       and o.hasta > ${desde} and o.desde < ${hasta}
     order by o.desde`);
}

// -----------------------------------------------------------------------------
// Avisos
// -----------------------------------------------------------------------------

export type TipoAviso = 'no_cabe' | 'ocupado_encima' | 'borrados_en_masa' | 'desconectada';

export interface AvisoCalendario {
  id: string;
  tipo: TipoAviso;
  texto: string;
  appointmentId: string | null;
  creadoAt: Date;
}

export async function crearAviso(tx: TransactionSql, businessId: string, tipo: TipoAviso, texto: string, appointmentId: string | null = null): Promise<void> {
  if (appointmentId) {
    await tx`
      insert into public.calendario_avisos (business_id, tipo, texto, appointment_id)
      values (${businessId}::uuid, ${tipo}, ${texto}, ${appointmentId}::uuid)
      on conflict (business_id, tipo, appointment_id) where resuelto_at is null and appointment_id is not null
      do update set texto = excluded.texto, created_at = now()`;
  } else {
    await tx`insert into public.calendario_avisos (business_id, tipo, texto) values (${businessId}::uuid, ${tipo}, ${texto})`;
  }
}

export async function avisosAbiertos(sql: Sql, businessId: string): Promise<AvisoCalendario[]> {
  const rows = await inTenant(sql, businessId, (tx) => tx<{ id: string; tipo: TipoAviso; texto: string; appointment_id: string | null; created_at: Date }[]>`
    select id, tipo, texto, appointment_id, created_at from public.calendario_avisos
     where business_id = ${businessId}::uuid and resuelto_at is null
     order by created_at desc limit 50`);
  return rows.map((r) => ({ id: r.id, tipo: r.tipo, texto: r.texto, appointmentId: r.appointment_id, creadoAt: r.created_at }));
}

export async function resolverAviso(sql: Sql, businessId: string, avisoId: string): Promise<boolean> {
  const r = await inTenant(sql, businessId, (tx) => tx`
    update public.calendario_avisos set resuelto_at = now()
     where business_id = ${businessId}::uuid and id = ${avisoId}::uuid and resuelto_at is null`);
  return r.count > 0;
}

export async function resolverAvisosDeTipo(tx: TransactionSql, businessId: string, tipo: TipoAviso): Promise<void> {
  await tx`update public.calendario_avisos set resuelto_at = now() where business_id = ${businessId}::uuid and tipo = ${tipo} and resuelto_at is null`;
}

/** PG-05 desde el portal: el ajuste. */
export async function guardarBloquearOcupado(sql: Sql, businessId: string, valor: boolean): Promise<void> {
  await inTenant(sql, businessId, (tx) => tx`update public.businesses set google_bloquear_ocupado = ${valor} where id = ${businessId}::uuid`);
}

export async function leerBloquearOcupado(sql: Sql, businessId: string): Promise<boolean> {
  const [r] = await inTenant(sql, businessId, (tx) => tx<{ v: boolean }[]>`select google_bloquear_ocupado as v from public.businesses where id = ${businessId}::uuid`);
  return r?.v ?? false;
}

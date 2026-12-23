// =============================================================================
// Borrado de datos y datos de una clienta (PD-13; RGPD · R.6: PL-06, PL-10)
// =============================================================================
//   · La ficha de la clienta y las citas se guardan SIEMPRE (PD-13).
//   · A los 6 meses caducan el TEXTO del chat, el contenido de los emails y SMS
//     y el resumen que se pasó al equipo; al año, los accesos (PL-05). Lo hace
//     sola cada noche la base (app.borrado_nocturno, PL-06).
//   · Si una clienta pide que la borren, se borra ella y sus citas se quedan sin
//     nombre. Con citas por venir la base se niega (RA013, PL-10): el camino
//     completo —cancelarlas con su email y borrar— es src/citas/clienta.ts.
//
// El borrado de verdad lo hacen funciones de Postgres (migraciones
// 20261113130000 y 20261223120000): así vale igual desde la Terminal, el panel,
// el portal o la tarea programada.
//
// Aunque la conexión haga BYPASSRLS, toda consulta filtra por business_id
// (regla de oro, T-03): borrar_clienta lo exige y rechaza una clienta de otro
// negocio (RA010).
// =============================================================================

import type { Sql } from 'postgres';

import { textoParaLaClienta } from '../core/guardrails.js';
import { apuntarAcceso, type QuienLee } from './accesos.js';
import { inTenant } from './tenant.js';

/** PD-13: meses que se guarda el texto del chat. */
export const MESES_RETENCION = 6;

export interface BorradoVencido {
  conversaciones: number;
  mensajes: number;
  /** PL-06: emails y SMS a los que se les borró el contenido. */
  envios: number;
  /** PL-06: resúmenes de derivaciones que se quedaron solo con su motivo. */
  resumenes: number;
}

/**
 * PD-13 y PL-06: borra lo que tiene más de `meses`. Idempotente: pasarla dos
 * veces no borra nada la segunda.
 */
export async function borrarConversacionesVencidas(sql: Sql, meses: number = MESES_RETENCION): Promise<BorradoVencido> {
  const [r] = await sql<BorradoVencido[]>`
    select conversaciones, mensajes, envios, resumenes from app.borrar_conversaciones_vencidas(${meses})`;
  return r!;
}

/** PL-05: los accesos de más de un año. */
export async function borrarAccesosVencidos(sql: Sql): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select app.borrar_accesos_vencidos() as n where ${true}`;
  return r!.n;
}

/** De dónde sale un borrado, para la constancia (PL-06). */
export type OrigenBorrado = 'portal' | 'panel' | 'comando';

export interface ClientaBorrada {
  mensajes: number;
  conversaciones: number;
  citas: number;
  envios: number;
  /** Ya estaba borrada (dos clics, dos personas a la vez): no se hizo nada. */
  yaBorrada: boolean;
}

/** PD-13, PL-06: la clienta que lo pide. Con citas por venir falla con RA013. */
export async function borrarClienta(
  sql: Sql,
  businessId: string,
  customerId: string,
  quien: { origen: OrigenBorrado; hechoPor: string | null } = { origen: 'comando', hechoPor: null },
): Promise<ClientaBorrada> {
  const [r] = await sql<{ mensajes: number; conversaciones: number; citas: number; envios: number; ya_borrada: boolean }[]>`
    select mensajes, conversaciones, citas, envios, ya_borrada
      from app.borrar_clienta(${businessId}::uuid, ${customerId}::uuid, ${quien.origen}, ${quien.hechoPor})`;
  return { mensajes: r!.mensajes, conversaciones: r!.conversaciones, citas: r!.citas, envios: r!.envios, yaBorrada: r!.ya_borrada };
}

/** Busca a una clienta de un negocio por email o por teléfono, para poder borrarla. */
export async function buscarClienta(
  sql: Sql,
  businessId: string,
  quien: { email?: string; telefono?: string },
): Promise<{ id: string; nombre: string | null; email: string | null; telefono: string } | null> {
  const email = quien.email?.trim().toLowerCase();
  const rows = await sql<{ id: string; nombre: string | null; email: string | null; telefono: string }[]>`
    select id, nombre, email, telefono
      from public.customers
     where business_id = ${businessId}
       and borrada_at is null
       and ${email ? sql`email = ${email}` : sql`telefono = ${quien.telefono ?? ''}`}
     limit 1
  `;
  return rows[0] ?? null;
}

export interface CitaPorVenir {
  id: string;
  fecha: string; // 'YYYY-MM-DD' local
  hora: string; // 'HH:MM' local
  servicio: string;
  profesional: string;
}

export interface ClientaEncontrada {
  id: string;
  nombre: string | null;
  telefono: string;
  email: string | null;
  citas: number;
  porVenir: CitaPorVenir[];
}

/** Como mucho, estas fichas por búsqueda: es para encontrar a una, no un listado. */
export const MAX_CLIENTAS_BUSCADAS = 20;

/**
 * R.6: las clientas del negocio que casan con un trozo de su nombre, su email o
 * su teléfono (sin tildes ni mayúsculas; el teléfono, escrito como sea).
 */
export async function buscarClientas(sql: Sql, businessId: string, texto: string): Promise<ClientaEncontrada[]> {
  const t = texto.trim();
  // strpos y no LIKE: un % o un _ que se escriba se busca tal cual.
  const cifras = /^[\d\s+().-]+$/.test(t) ? t.replace(/\D/g, '').replace(/^0+/, '') : '';
  return inTenant(sql, businessId, async (tx) => {
    const fichas = await tx<{ id: string; nombre: string | null; telefono: string; email: string | null; citas: number }[]>`
      select c.id, c.nombre, c.telefono, c.email,
             (select count(*)::int from public.appointments a where a.business_id = c.business_id and a.customer_id = c.id) as citas
        from public.customers c
       where c.business_id = ${businessId}::uuid and c.borrada_at is null
         and (strpos(lower(app.sin_tildes(coalesce(c.nombre, ''))), lower(app.sin_tildes(${t}))) > 0
              or strpos(coalesce(c.email, ''), lower(${t})) > 0
              or (length(${cifras}) >= 3 and strpos(regexp_replace(c.telefono, '[^0-9]', '', 'g'), ${cifras}) > 0))
       order by c.nombre nulls last, c.id
       limit ${MAX_CLIENTAS_BUSCADAS}`;
    if (fichas.length === 0) return [];
    const porVenir = await citasPorVenirDe(tx, businessId, fichas.map((f) => f.id));
    return fichas.map((f) => ({ ...f, porVenir: porVenir.filter((c) => c.customerId === f.id).map(({ customerId: _, ...c }) => c) }));
  });
}

async function citasPorVenirDe(tx: Parameters<Parameters<typeof inTenant>[2]>[0], businessId: string, ids: string[]): Promise<(CitaPorVenir & { customerId: string })[]> {
  return tx<(CitaPorVenir & { customerId: string })[]>`
    select a.id, a.customer_id as "customerId",
           to_char(a.start_at at time zone b.timezone, 'YYYY-MM-DD') as fecha,
           to_char(a.start_at at time zone b.timezone, 'HH24:MI') as hora,
           s.nombre as servicio, st.nombre as profesional
      from public.appointments a
      join public.businesses b on b.id = a.business_id
      join public.services s on s.business_id = a.business_id and s.id = a.service_id
      join public.staff st on st.business_id = a.business_id and st.id = a.staff_id
     where a.business_id = ${businessId}::uuid and a.customer_id in ${tx(ids)}
       and a.estado = 'confirmada' and a.start_at > now()
     order by a.start_at, a.id`;
}

export interface FichaClienta {
  id: string;
  nombre: string | null;
  email: string | null;
  telefono: string;
  borrada: boolean;
  porVenir: CitaPorVenir[];
}

/** La ficha y sus citas por venir (PL-10). null si no es de este negocio. */
export async function fichaDeClienta(sql: Sql, businessId: string, customerId: string): Promise<FichaClienta | null> {
  return inTenant(sql, businessId, async (tx) => {
    const [c] = await tx<{ id: string; nombre: string | null; email: string | null; telefono: string; borrada: boolean }[]>`
      select id, nombre, email, telefono, borrada_at is not null as borrada from public.customers
       where business_id = ${businessId}::uuid and id = ${customerId}::uuid`;
    if (!c) return null;
    const porVenir = await citasPorVenirDe(tx, businessId, [customerId]);
    return { ...c, porVenir: porVenir.map(({ customerId: _, ...x }) => x) };
  });
}

export interface DatosDeClienta {
  negocio: string;
  timezone: string;
  ficha: { nombre: string | null; telefono: string; email: string | null; notas: string | null; desde: Date; quiereRecordatorios: boolean };
  citas: { inicio: Date; fin: Date; servicio: string; profesional: string; estado: string; notas: string | null }[];
  conversaciones: { id: string; empezo: Date; mensajes: { cuando: Date; quien: 'clienta' | 'asistente'; texto: string }[]; alEquipo: { cuando: Date; motivo: string }[] }[];
  envios: { cuando: Date; por: 'email' | 'sms'; a: string; asunto: string | null; texto: string; borrado: boolean }[];
}

/**
 * R.6 (derecho de acceso): todo lo que se guarda de UNA clienta y nada de otra.
 * Solo entran las conversaciones ligadas a su ficha: una sin identificar que
 * mencione su email podría ser de otra persona.
 *
 * PL-05: el archivo lleva el texto de sus chats, así que si lo saca MAZZMKT
 * (`lee`) cada conversación queda apuntada como leída, en la misma transacción.
 */
export async function datosDeClienta(sql: Sql, businessId: string, customerId: string, lee: QuienLee | null): Promise<DatosDeClienta | null> {
  return inTenant(sql, businessId, async (tx) => {
    const [c] = await tx<{ nombre: string | null; telefono: string; email: string | null; notas: string | null; created_at: Date; sin_recordatorios_en: Date | null; negocio: string; timezone: string }[]>`
      select c.nombre, c.telefono, c.email, c.notas, c.created_at, c.sin_recordatorios_en, b.nombre as negocio, b.timezone
        from public.customers c join public.businesses b on b.id = c.business_id
       where c.business_id = ${businessId}::uuid and c.id = ${customerId}::uuid and c.borrada_at is null`;
    if (!c) return null;

    const citas = await tx<{ inicio: Date; fin: Date; servicio: string; profesional: string; estado: string; notas: string | null }[]>`
      select a.start_at as inicio, a.end_at as fin, s.nombre as servicio, st.nombre as profesional, a.estado, a.notas
        from public.appointments a
        join public.services s on s.business_id = a.business_id and s.id = a.service_id
        join public.staff st on st.business_id = a.business_id and st.id = a.staff_id
       where a.business_id = ${businessId}::uuid and a.customer_id = ${customerId}::uuid
       order by a.start_at, a.id`;

    const convs = await tx<{ id: string; created_at: Date }[]>`
      select id, created_at from public.conversations
       where business_id = ${businessId}::uuid and customer_id = ${customerId}::uuid and not alta
       order by created_at, id`;
    const conversaciones: DatosDeClienta['conversaciones'] = [];
    for (const conv of convs) {
      if (lee) await apuntarAcceso(tx, businessId, conv.id, lee);
      const mensajes = await tx<{ rol: 'user' | 'assistant'; contenido: string; created_at: Date }[]>`
        select rol, contenido, created_at from public.messages
         where business_id = ${businessId}::uuid and conversation_id = ${conv.id}::uuid
           and rol in ('user', 'assistant') and coalesce(contenido, '') <> ''
         order by created_at, id`;
      const alEquipo = await tx<{ cuando: Date; motivo: string }[]>`
        select created_at as cuando, coalesce(motivo, 'otro') as motivo from public.escalations
         where business_id = ${businessId}::uuid and conversation_id = ${conv.id}::uuid
         order by created_at, id`;
      conversaciones.push({
        id: conv.id,
        empezo: conv.created_at,
        mensajes: mensajes
          .map((m) => ({ cuando: m.created_at, quien: m.rol === 'user' ? ('clienta' as const) : ('asistente' as const), texto: m.rol === 'user' ? m.contenido : textoParaLaClienta(m.contenido) }))
          .filter((m) => m.texto !== ''),
        alEquipo: [...alEquipo],
      });
    }

    const envios = await tx<DatosDeClienta['envios']>`
      select created_at as cuando, 'email' as por, email as a, asunto, texto, contenido_borrado_at is not null as borrado
        from public.email_messages
       where business_id = ${businessId}::uuid and customer_id = ${customerId}::uuid
      union all
      select m.created_at, 'sms', m.telefono, null, m.texto, m.contenido_borrado_at is not null
        from public.sms_messages m
        join public.appointments a on a.business_id = m.business_id and a.id = m.appointment_id
       where m.business_id = ${businessId}::uuid and a.customer_id = ${customerId}::uuid
       order by 1`;

    return {
      negocio: c.negocio,
      timezone: c.timezone,
      ficha: { nombre: c.nombre, telefono: c.telefono, email: c.email, notas: c.notas, desde: c.created_at, quiereRecordatorios: c.sin_recordatorios_en === null },
      citas: [...citas],
      conversaciones,
      envios: [...envios],
    };
  });
}

export interface BorradoHecho {
  id: string;
  cuando: Date;
  origen: OrigenBorrado;
  hechoPor: string | null;
  citas: number;
}

/** PL-06: la constancia de los borrados, sin datos de nadie. */
export async function borradosDelNegocio(sql: Sql, businessId: string): Promise<BorradoHecho[]> {
  const rows = await inTenant(sql, businessId, (tx) => tx<BorradoHecho[]>`
    select id, created_at as cuando, origen, hecho_por as "hechoPor", citas
      from public.borrados_clientas
     where business_id = ${businessId}::uuid
     order by created_at desc, id
     limit 500`);
  return [...rows];
}

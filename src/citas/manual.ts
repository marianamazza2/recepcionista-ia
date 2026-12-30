// =============================================================================
// Agenda del panel y citas a mano (Fase 4 · 4.5, PR-04, PI-14)
// =============================================================================
//   · agendaDelDia: las citas de un negocio en un día local, con servicio,
//     profesional, clienta, estado y origen.
//   · agendaDelRango (Fase 9, PC-16): lo mismo para varios días seguidos y,
//     además, QUÉ HORAS trabaja cada profesional cada día (app.tramos_efectivos:
//     PD-01, PI-19 y los turnos sueltos de PC-06). Con eso la agenda visual
//     del portal y del panel dibuja las columnas y sombrea lo cerrado sin
//     repetir ninguna regla de horario en el navegador.
//   · cargarCitaManual: servicio, profesional, día y CUALQUIER hora, y la
//     clienta por su email (PA-17; si no existe, se crea). PN-07 (Fase 6):
//     el email es obligatorio, también a mano. Va por el mismo BookingAdapter que el agente con
//     `manual: true`: la base se salta la rejilla (PR-01) y la antelación
//     (PD-05) y sigue impidiendo salir del horario, los festivos, los solapes
//     y el margen. Le llega el mismo email de confirmación que si reservara el
//     agente (PW-18, PI-14).
//   · cancelarCitaManual: recepción puede cancelar siempre (PR-07); el email
//     de cancelación sale igual que por el chat (PW-10), solo si estaba
//     confirmada. Fase 7 (PG-06): si la canceló el negocio borrando su
//     entrada en Google, queda marcada «cancelada desde Google Calendar».
//   · moverCitaManual (Fase 7, DoD 4 y 11; PG-10): mover una cita desde la
//     agenda del portal o del panel, o porque el negocio la movió o le cambió
//     la duración en su Google. Misma profesional y servicio (PR-05), como
//     recepción (sin rejilla ni antelación, PR-04: horario, festivos, solapes
//     y margen siguen) y con el email de «cita movida» (PW-09) o, si solo
//     cambió la duración, «tu cita ha cambiado» (PG-10). Es LA función de
//     mover para todos: la vuelta de Google no tiene atajos.
// =============================================================================

import type { Sql, TransactionSql } from 'postgres';

import { SupabaseAdapter } from '../adapters/booking/supabase.js';
import type { Booking } from '../adapters/booking/types.js';
import type { EmailProvider } from '../adapters/email/types.js';
import { loadBusinessConfig, type BusinessConfig } from '../config/business.js';
import { normalizarEmail } from '../core/email.js';
import { normalizarTelefono } from '../core/phone.js';
import { inicioDelDia, localToUtc, sumarDias, utcToLocal } from '../core/time.js';
import { findOrCreateCustomer } from '../db/customers.js';
import { ordenDelEquipo } from '../db/inicio.js';
import { inTenant } from '../db/tenant.js';
import { enviarCancelacion, enviarConfirmacion, type ResultadoConfirmacion } from './confirmacion.js';

export interface CitaAgenda {
  id: string;
  inicio: Date;
  fin: Date;
  /** 'HH:MM' locales del negocio. */
  horaInicio: string;
  horaFin: string;
  estado: 'confirmada' | 'cancelada' | 'completada' | 'no_show';
  origen: 'agente' | 'manual' | 'externo';
  /** PG-06: 'google_calendar' si se canceló borrando su entrada en Google. */
  canceladaDesde: 'google_calendar' | null;
  servicio: string;
  profesional: string;
  staffId: string;
  /** PC-27: el puesto de la profesional, que decide su color (0 = la primera que se dio de alta). */
  orden: number;
  /** PL-06: `borrada` = pidió que la borraran; la cita se queda como «Clienta borrada». */
  clienta: { nombre: string | null; telefono: string; email: string | null; borrada: boolean };
  notas: string | null;
}

export async function agendaDelDia(sql: Sql, businessId: string, fecha: string): Promise<CitaAgenda[]> {
  return inTenant(sql, businessId, async (tx) => {
    const [b] = await tx<{ timezone: string }[]>`select timezone from public.businesses where id = ${businessId}::uuid`;
    if (!b) return [];
    return citasEntre(tx, businessId, fecha, sumarDias(fecha, 1), b.timezone, await ordenDelEquipo(tx, businessId));
  });
}

/** Las citas desde un día local hasta otro (sin incluirlo), ya dentro del tenant. */
async function citasEntre(tx: TransactionSql, businessId: string, primero: string, siguiente: string, timezone: string, orden: Map<string, number>): Promise<CitaAgenda[]> {
  const desde = inicioDelDia(primero, timezone);
  const hasta = inicioDelDia(siguiente, timezone);
  const rows = await tx<
    { id: string; start_at: Date; end_at: Date; estado: CitaAgenda['estado']; origen: CitaAgenda['origen']; cancelada_desde: CitaAgenda['canceladaDesde']; servicio: string; profesional: string; staff_id: string; nombre: string | null; telefono: string; email: string | null; borrada: boolean; notas: string | null }[]
  >`
    select a.id, a.start_at, a.end_at, a.estado, a.origen, a.cancelada_desde, s.nombre as servicio, st.nombre as profesional, a.staff_id,
           c.nombre, c.telefono, c.email, c.borrada_at is not null as borrada, a.notas
      from public.appointments a
      join public.services s   on s.business_id = a.business_id and s.id = a.service_id
      join public.staff st     on st.business_id = a.business_id and st.id = a.staff_id
      join public.customers c  on c.business_id = a.business_id and c.id = a.customer_id
     where a.business_id = ${businessId}::uuid
       and a.start_at >= ${desde} and a.start_at < ${hasta}
       -- Una cita movida es otra nueva: la de antes no está cancelada para nadie, y no se enseña (PC-27).
       and not (a.estado = 'cancelada' and exists (
             select 1 from public.appointments m where m.business_id = a.business_id and m.reprogramada_desde = a.id))
     order by a.start_at, st.nombre, a.id`;
  return rows.map((r) => ({
    id: r.id,
    inicio: r.start_at,
    fin: r.end_at,
    horaInicio: utcToLocal(r.start_at, timezone).hora,
    horaFin: utcToLocal(r.end_at, timezone).hora,
    estado: r.estado,
    origen: r.origen,
    canceladaDesde: r.cancelada_desde,
    servicio: r.servicio,
    profesional: r.profesional,
    staffId: r.staff_id,
    orden: orden.get(r.staff_id) ?? 0,
    clienta: r.borrada ? { nombre: 'Clienta borrada', telefono: '', email: null, borrada: true } : { nombre: r.nombre, telefono: r.telefono, email: r.email, borrada: false },
    notas: r.notas,
  }));
}

/** PC-16: un tramo trabajado, en hora local, para dibujar la columna del día. */
export interface TramoAgenda {
  staffId: string;
  /** 'HH:MM' locales; '24:00' es medianoche del día siguiente. */
  desde: string;
  hasta: string;
  /** PC-06: sale de un turno suelto (ese día manda sobre el horario de siempre). */
  suelto: boolean;
}

export interface DiaAgenda {
  fecha: string; // 'YYYY-MM-DD' local
  tramos: TramoAgenda[];
  citas: CitaAgenda[];
  /** PG-05: lo ocupado en el Google del negocio ese día, sin títulos ('HH:MM' locales). */
  ocupado: { desde: string; hasta: string }[];
}

export interface AgendaRango {
  desde: string;
  dias: DiaAgenda[];
  /** Las profesionales activas, por orden de alta (PC-27): el de las columnas y el de su color. */
  profesionales: { id: string; nombre: string; orden: number }[];
}

/**
 * PC-16: la agenda de `dias` días seguidos desde `desde`, con las citas y los
 * tramos de cada profesional. Es lo único que necesita la agenda visual.
 */
export async function agendaDelRango(sql: Sql, businessId: string, desde: string, dias: number): Promise<AgendaRango> {
  const fechas = Array.from({ length: Math.max(1, Math.min(dias, 14)) }, (_, i) => sumarDias(desde, i));
  return inTenant(sql, businessId, async (tx) => {
    const [b] = await tx<{ timezone: string }[]>`select timezone from public.businesses where id = ${businessId}::uuid`;
    if (!b) return { desde, dias: [], profesionales: [] };
    const orden = await ordenDelEquipo(tx, businessId);
    const activas = await tx<{ id: string; nombre: string }[]>`
      select id, nombre from public.staff where business_id = ${businessId}::uuid and activo`;
    const profesionales = activas.map((p) => ({ id: p.id, nombre: p.nombre, orden: orden.get(p.id) ?? 0 })).sort((x, y) => x.orden - y.orden);
    // Todo el rango en una consulta por cosa: la agenda pide siempre la semana entera (N.7).
    const tramos = await tx<{ fecha: string; staff_id: string; desde: string; hasta: string; suelto: boolean }[]>`
      select f.fecha, st.id as staff_id,
             to_char(t.desde at time zone ${b.timezone}, 'HH24:MI') as desde,
             case when (t.hasta at time zone ${b.timezone})::date > f.fecha::date
                  then '24:00' else to_char(t.hasta at time zone ${b.timezone}, 'HH24:MI') end as hasta,
             t.suelto
        from unnest(${fechas}::text[]) as f(fecha)
        join public.staff st on st.business_id = ${businessId}::uuid and st.activo
        cross join lateral app.tramos_efectivos(${businessId}::uuid, st.id, f.fecha::date) t
       order by t.desde`;
    const siguiente = sumarDias(fechas.at(-1)!, 1);
    const citas = await citasEntre(tx, businessId, fechas[0]!, siguiente, b.timezone, orden);
    // PG-05: solo con el ajuste encendido; sin el título (puede ser algo personal).
    const ocupado = await tx<{ desde: Date; hasta: Date }[]>`
      select o.desde, o.hasta
        from public.calendario_ocupado o
        join public.businesses bb on bb.id = o.business_id
       where o.business_id = ${businessId}::uuid and bb.google_bloquear_ocupado
         and o.hasta > ${inicioDelDia(fechas[0]!, b.timezone)} and o.desde < ${inicioDelDia(siguiente, b.timezone)}
       order by o.desde`;
    const out = fechas.map((fecha): DiaAgenda => {
      const empieza = inicioDelDia(fecha, b.timezone);
      const acaba = inicioDelDia(sumarDias(fecha, 1), b.timezone);
      return {
        fecha,
        tramos: tramos
          .filter((t) => t.fecha === fecha)
          .map((t) => ({ staffId: t.staff_id, desde: t.desde, hasta: t.hasta, suelto: t.suelto }))
          .sort((x, y) => (orden.get(x.staffId) ?? 0) - (orden.get(y.staffId) ?? 0) || x.desde.localeCompare(y.desde)),
        citas: citas.filter((c) => c.inicio >= empieza && c.inicio < acaba),
        ocupado: ocupado
          .filter((o) => o.hasta > empieza && o.desde < acaba)
          .map((o) => ({
            desde: utcToLocal(o.desde > empieza ? o.desde : empieza, b.timezone).hora,
            hasta: o.hasta >= acaba ? '24:00' : utcToLocal(o.hasta, b.timezone).hora,
          })),
      };
    });
    return { desde, dias: out, profesionales };
  });
}

export interface CitasManualesDeps {
  sql: Sql;
  email: EmailProvider;
  baseUrl: string;
  onError?: (e: unknown) => void;
}

/** El teléfono no se entiende: el panel lo dice con palabras. */
export class TelefonoNoValido extends Error {
  constructor() {
    super('El teléfono no es válido');
    this.name = 'TelefonoNoValido';
  }
}

/** PN-07: sin email no se carga la cita. */
export class EmailObligatorio extends Error {
  constructor() {
    super('Falta el email');
    this.name = 'EmailObligatorio';
  }
}

/** El email no se entiende (PA-17): el panel lo dice con palabras. */
export class EmailNoValido extends Error {
  constructor() {
    super('El email no es válido');
    this.name = 'EmailNoValido';
  }
}

export interface CitaManual {
  serviceId: string;
  staffId: string;
  fecha: string; // 'YYYY-MM-DD' local
  hora: string; // 'HH:MM' local, cualquiera (PR-04)
  telefono: string;
  nombre: string;
  /** PN-07: obligatorio (null o vacío → EmailObligatorio). */
  email: string | null;
  notas: string | null;
}

export async function cargarCitaManual(
  deps: CitasManualesDeps,
  businessId: string,
  c: CitaManual,
): Promise<{ cita: Booking; email: ResultadoConfirmacion | null }> {
  const telefono = normalizarTelefono(c.telefono);
  if (!telefono) throw new TelefonoNoValido();
  if (!c.email?.trim()) throw new EmailObligatorio();
  const email = normalizarEmail(c.email);
  if (!email) throw new EmailNoValido();
  const config = await loadBusinessConfig(deps.sql, { id: businessId });
  const inicio = localToUtc(c.fecha, c.hora, config.timezone);
  const { customer } = await findOrCreateCustomer(deps.sql, businessId, { telefono, nombre: c.nombre, email });
  const cita = await new SupabaseAdapter({ sql: deps.sql, businessId }).createBooking({
    businessId,
    serviceId: c.serviceId,
    staffId: c.staffId,
    customerId: customer.id,
    start: inicio,
    origin: 'manual',
    manual: true,
    ...(c.notas ? { notes: c.notas } : {}),
  });
  const aviso = await enviarConfirmacion({ sql: deps.sql, email: deps.email, baseUrl: deps.baseUrl, ...(deps.onError ? { onError: deps.onError } : {}) }, config, cita.id);
  return { cita, email: aviso };
}

/**
 * Cancela desde la agenda (o desde Google, PG-06). Devuelve si se canceló
 * ahora (false si ya lo estaba).
 */
export async function cancelarCitaManual(
  deps: CitasManualesDeps,
  businessId: string,
  appointmentId: string,
  opciones: { desde?: 'google_calendar' } = {},
): Promise<boolean> {
  if (!(await cancelarSinAviso(deps, businessId, appointmentId))) return false;
  if (opciones.desde) {
    await inTenant(deps.sql, businessId, (tx) => tx`
      update public.appointments set cancelada_desde = ${opciones.desde!}
       where business_id = ${businessId}::uuid and id = ${appointmentId}::uuid`);
  }
  const config = await loadBusinessConfig(deps.sql, { id: businessId });
  await avisarCancelacion(deps, config, appointmentId);
  return true;
}

/** Cancela en la agenda. false si no estaba confirmada (nadie espera un aviso). */
async function cancelarSinAviso(deps: CitasManualesDeps, businessId: string, appointmentId: string): Promise<boolean> {
  const [antes] = await inTenant(
    deps.sql,
    businessId,
    (tx) => tx<{ estado: string }[]>`
      select estado from public.appointments where business_id = ${businessId}::uuid and id = ${appointmentId}::uuid`,
  );
  await new SupabaseAdapter({ sql: deps.sql, businessId }).cancelBooking(appointmentId);
  return antes?.estado === 'confirmada';
}

function avisarCancelacion(deps: CitasManualesDeps, config: BusinessConfig, appointmentId: string): Promise<ResultadoConfirmacion | null> {
  return enviarCancelacion({ sql: deps.sql, email: deps.email, baseUrl: deps.baseUrl, ...(deps.onError ? { onError: deps.onError } : {}) }, config, appointmentId);
}

/**
 * PL-10: lo mismo que cancelarCitaManual, pero dice si el email salió (sin él
 * no se borra a la clienta) y vale con el negocio en pausa: recibe su config.
 */
export async function cancelarConAviso(
  deps: CitasManualesDeps,
  config: BusinessConfig,
  appointmentId: string,
): Promise<{ cancelada: boolean; email: ResultadoConfirmacion | null }> {
  if (!(await cancelarSinAviso(deps, config.id, appointmentId))) return { cancelada: false, email: null };
  return { cancelada: true, email: await avisarCancelacion(deps, config, appointmentId) };
}

/** Dónde va la cita movida: una hora local o un instante (Google), y si cambia la duración. */
export interface MovimientoCita {
  inicio: { fecha: string; hora: string } | Date;
  /** PG-10: la duración nueva. Sin ella, la que tenía. */
  duracionMin?: number;
}

/**
 * Mueve una cita (PR-05: misma profesional y servicio) como recepción
 * (PR-04). Si la hora nueva no cabe, lanza el error del motor y la cita queda
 * como estaba. Le manda a la clienta «tu cita ha cambiado: ahora es el … a
 * las …» o, si solo cambió la duración, «… ahora termina a las …» (PG-10). Devuelve la cita nueva.
 */
export async function moverCitaManual(
  deps: CitasManualesDeps,
  businessId: string,
  appointmentId: string,
  m: MovimientoCita,
): Promise<{ cita: Booking; email: ResultadoConfirmacion | null; soloDuracion: boolean }> {
  const config = await loadBusinessConfig(deps.sql, { id: businessId });
  const [antes] = await inTenant(deps.sql, businessId, (tx) => tx<{ start_at: Date }[]>`
    select start_at from public.appointments where business_id = ${businessId}::uuid and id = ${appointmentId}::uuid`);
  const inicio = m.inicio instanceof Date ? m.inicio : localToUtc(m.inicio.fecha, m.inicio.hora, config.timezone);
  const cita = await new SupabaseAdapter({ sql: deps.sql, businessId }).rescheduleBooking(appointmentId, inicio, {
    manual: true,
    ...(m.duracionMin !== undefined ? { durationMin: m.duracionMin } : {}),
  });
  const soloDuracion = antes !== undefined && antes.start_at.getTime() === inicio.getTime();
  const email = await enviarConfirmacion(
    { sql: deps.sql, email: deps.email, baseUrl: deps.baseUrl, ...(deps.onError ? { onError: deps.onError } : {}) },
    config,
    cita.id,
    soloDuracion ? 'cambiada' : 'movida',
  );
  return { cita, email, soloDuracion };
}

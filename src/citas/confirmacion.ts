// =============================================================================
// Emails de una cita: confirmación y cancelación (PW-18, PW-09, PW-10)
// =============================================================================
// Desde el 13/11/2026 (PW-18) la confirmación va por EMAIL; el SMS queda
// apagado hasta los recordatorios (Fase 6). Antes era un SMS (Fase 3 · 3.5).
//
// Al quedar confirmada una cita nueva (o la nueva hora de una cita movida,
// PW-09), si la clienta tiene email:
//   1. se crea el enlace a su página (/cita/:token), que caduca al terminar la
//      cita; en la base solo queda el hash del token;
//   2. se arma el email: día, hora, profesional, dirección, enlace, la
//      política de cancelación tal como la escribió el negocio (PR-07) y un
//      archivo .ics para añadirla al calendario. Sin el tratamiento: puede ser
//      un dato de salud (§6 del AGENTS.md; ⚠️ por confirmar con Mariana);
//   3. se guarda como `pendiente` con el enlace tapado, se "envía" con el
//      proveedor y queda `prueba`/`enviado`, o `fallido`.
//
// Al cancelarse una cita por el chat o desde el panel (PW-10): un email corto
// sin enlace, para que se entere aunque no haya sido ella. Desde la página del
// enlace no se manda: ya lo está viendo.
//
// Fase 7 (PG-10): si la cita solo cambió de duración (el negocio la estiró o
// la acortó en su Google Calendar), sale «Tu cita ha cambiado» con la hora de
// fin nueva. Y si el NEGOCIO la mueve (desde Google, su portal o el panel,
// PG-12), «Tu cita ha cambiado: ahora es el … a las …» (Mariana, 22/12/2026):
// con «está confirmada» la clienta podía no ver que la hora es otra. Si la
// mueve ella por el chat, sigue «está confirmada». Cuando una cita dura distinto que su servicio, el email dice
// también a qué hora termina. El .ics lleva siempre el mismo UID para la
// misma cita aunque se mueva (la primera de la cadena reprogramada_desde,
// D-114), así el calendario de la clienta la ACTUALIZA en vez de duplicarla.
//
// Sin email (PA-17: reservó solo con teléfono) no se manda nada.
//
// Nunca lanza: si algo falla, la reserva sigue valiendo y el email queda
// `fallido` (o no se llega a crear) para reintentar; el error va al log.
// =============================================================================

import type { Sql, TransactionSql } from 'postgres';

import type { EmailProvider } from '../adapters/email/types.js';
import type { BusinessConfig } from '../config/business.js';
import { telefonoLegible } from '../core/phone.js';
import { fechaLarga, utcToLocal } from '../core/time.js';
import { nombreProfesional } from '../core/tools/common.js';
import { inTenant } from '../db/tenant.js';
import { nuevoToken } from '../db/widget.js';
import { archivoIcs } from './ics.js';

/** Lo que el email dice en lugar del enlace al guardarlo: el token no se guarda. */
export const ENLACE_TAPADO = '[enlace]';

/** 16 bytes = 128 bits: imposible de adivinar y un enlace corto. */
const BYTES_TOKEN_ENLACE = 16;

export interface ConfirmacionDeps {
  sql: Sql;
  email: EmailProvider;
  /** URL pública del servidor, sin barra final (ej. https://…); el enlace es {baseUrl}/cita/{token}. */
  baseUrl: string;
  onError?: (e: unknown) => void;
}

/** "lunes 19 de octubre": en un aviso el año sobra. */
export function diaCorto(fecha: string): string {
  return fechaLarga(fecha).replace(/ de \d{4}$/, '');
}

export interface DatosCita {
  nombre: string | null;
  dia: string;
  hora: string;
  profesional: string;
  /** PG-10: 'HH:MM' de fin, solo si la cita dura distinto que su servicio. */
  horaFin?: string;
}

/**
 * Por qué sale la confirmación: una cita nueva (o movida por la clienta), solo
 * su duración cambió (PG-10), o el negocio la movió de hora (PG-10, PG-12).
 */
export type MotivoConfirmacion = 'confirmada' | 'cambiada' | 'movida';

/** PW-18: asunto y cuerpo de la confirmación. */
export function emailConfirmacion(
  config: Pick<BusinessConfig, 'nombre' | 'direccion' | 'politicaCancelacion' | 'telefonoHumano'>,
  cita: DatosCita,
  enlace: string,
  motivo: MotivoConfirmacion = 'confirmada',
): { asunto: string; texto: string } {
  const cambiada = motivo !== 'confirmada';
  const primera =
    motivo === 'movida'
      ? `Tu cita en ${config.nombre} ha cambiado: ahora es el ${cita.dia} a las ${cita.hora}.`
      : motivo === 'cambiada'
        ? `Tu cita en ${config.nombre} ha cambiado: ahora termina a las ${cita.horaFin ?? cita.hora}.`
        : `Tu cita en ${config.nombre} está confirmada.`;
  const lineas = [
    cita.nombre ? `Hola, ${cita.nombre}:` : 'Hola:',
    '',
    primera,
    '',
    `Día: ${cita.dia}`,
    cita.horaFin ? `Hora: de ${cita.hora} a ${cita.horaFin}` : `Hora: ${cita.hora}`,
    `Con: ${cita.profesional}`,
    ...(config.direccion ? [`Dirección: ${config.direccion}`] : []),
    '',
    `Para verla, cambiarla o cancelarla: ${enlace}`,
  ];
  if (config.politicaCancelacion) lineas.push('', `Política de cancelación: ${config.politicaCancelacion}`);
  if (config.telefonoHumano) lineas.push('', `Si lo prefieres, llámanos al ${telefonoLegible(config.telefonoHumano)}.`);
  lineas.push('', cambiada ? 'Te adjuntamos la cita actualizada para tu calendario.' : 'Te adjuntamos la cita para que la añadas a tu calendario.');
  return {
    asunto: cambiada ? `Tu cita en ${config.nombre} ha cambiado: ${cita.dia} a las ${cita.hora}` : `Tu cita en ${config.nombre}: ${cita.dia} a las ${cita.hora}`,
    texto: lineas.join('\n'),
  };
}

/** PW-10: el aviso de cancelación, sin enlace. */
export function emailCancelacion(
  config: Pick<BusinessConfig, 'nombre' | 'telefonoHumano'>,
  cita: { nombre: string | null; dia: string; hora: string },
): { asunto: string; texto: string } {
  const llama = config.telefonoHumano ? `llámanos al ${telefonoLegible(config.telefonoHumano)}` : 'llama al local';
  return {
    asunto: `Cita cancelada en ${config.nombre}`,
    texto: [
      cita.nombre ? `Hola, ${cita.nombre}:` : 'Hola:',
      '',
      `Tu cita en ${config.nombre} del ${cita.dia} a las ${cita.hora} se ha cancelado.`,
      '',
      `Si no has sido tú, ${llama}.`,
    ].join('\n'),
  };
}

export interface ResultadoConfirmacion {
  emailId: string;
  estado: 'enviado' | 'prueba' | 'fallido';
}

interface CitaParaEmail {
  start_at: Date;
  end_at: Date;
  staff_id: string;
  estado: string;
  customer_id: string;
  email: string | null;
  nombre: string | null;
  /** Lo que dura su servicio (PG-10: la cita puede durar otra cosa). */
  duracion_servicio: number;
  /** La primera cita de la cadena de movidas (D-114) y cuántas veces se movió. */
  raiz: string;
  movida_veces: number;
}

async function leerCita(tx: TransactionSql, businessId: string, appointmentId: string): Promise<CitaParaEmail | null> {
  const [cita] = await tx<CitaParaEmail[]>`
    with recursive cadena as (
      select a.id, a.reprogramada_desde, 0 as n from public.appointments a
       where a.business_id = ${businessId}::uuid and a.id = ${appointmentId}::uuid
      union all
      select p.id, p.reprogramada_desde, cadena.n + 1 from public.appointments p
        join cadena on p.id = cadena.reprogramada_desde
       where p.business_id = ${businessId}::uuid and cadena.n < 100
    )
    select a.start_at, a.end_at, a.staff_id, a.estado, c.id as customer_id, c.email, c.nombre,
           s.duracion_min as duracion_servicio,
           (select id from cadena order by n desc limit 1) as raiz,
           (select max(n) from cadena)::int as movida_veces
      from public.appointments a
      join public.customers c on c.business_id = a.business_id and c.id = a.customer_id
      join public.services s on s.business_id = a.business_id and s.id = a.service_id
     where a.business_id = ${businessId}::uuid and a.id = ${appointmentId}::uuid`;
  return cita ?? null;
}

/** PG-10: la hora de fin, solo si la cita dura distinto que su servicio. */
function horaFinSiDistinta(cita: CitaParaEmail, timezone: string): string | undefined {
  const minutos = Math.round((cita.end_at.getTime() - cita.start_at.getTime()) / 60_000);
  return minutos === cita.duracion_servicio ? undefined : utcToLocal(cita.end_at, timezone).hora;
}

export interface Preparado {
  emailId: string;
  para: string;
  asunto: string;
  texto: string;
  adjuntos?: { nombre: string; tipo: string; contenido: string }[];
}

export async function enviarConfirmacion(
  deps: ConfirmacionDeps,
  config: BusinessConfig,
  appointmentId: string,
  motivo: MotivoConfirmacion = 'confirmada',
): Promise<ResultadoConfirmacion | null> {
  const onError = deps.onError ?? (() => {});
  let emailId: string | null = null;
  try {
    const { token, hash } = nuevoToken(BYTES_TOKEN_ENLACE);
    const enlace = `${deps.baseUrl.replace(/\/+$/, '')}/cita/${token}`;

    const preparado = await inTenant(deps.sql, config.id, async (tx): Promise<Preparado | null> => {
      const cita = await leerCita(tx, config.id, appointmentId);
      if (!cita || cita.estado !== 'confirmada' || !cita.email) return null;
      await tx`
        insert into public.appointment_links (business_id, appointment_id, token_hash, expira_at)
        values (${config.id}::uuid, ${appointmentId}::uuid, ${hash}, ${cita.end_at})`;
      const l = utcToLocal(cita.start_at, config.timezone);
      const profesional = nombreProfesional(config, cita.staff_id);
      const horaFin = horaFinSiDistinta(cita, config.timezone) ?? (motivo === 'cambiada' ? utcToLocal(cita.end_at, config.timezone).hora : undefined);
      const { asunto, texto } = emailConfirmacion(
        config,
        { nombre: cita.nombre, dia: diaCorto(l.fecha), hora: l.hora, profesional, ...(horaFin ? { horaFin } : {}) },
        enlace,
        motivo,
      );
      const ics = archivoIcs({
        uid: `${cita.raiz}@recepcionista`,
        secuencia: cita.movida_veces,
        inicio: cita.start_at,
        fin: cita.end_at,
        resumen: `Cita en ${config.nombre}`,
        descripcion: `Con ${profesional}. Para verla, cambiarla o cancelarla: ${enlace}`,
        lugar: config.direccion,
      });
      const [fila] = await tx<{ id: string }[]>`
        insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor)
        values (${config.id}::uuid, ${appointmentId}::uuid, ${cita.customer_id}::uuid, 'confirmacion', ${cita.email}, ${asunto},
                ${texto.replace(enlace, ENLACE_TAPADO)}, 'pendiente', ${deps.email.nombre})
        returning id`;
      return { emailId: fila!.id, para: cita.email, asunto, texto, adjuntos: [{ nombre: 'cita.ics', tipo: 'text/calendar', contenido: ics }] };
    });
    if (!preparado) return null;
    emailId = preparado.emailId;
    return await mandar(deps, config, preparado);
  } catch (e) {
    onError(e);
    return emailId ? { emailId, estado: 'fallido' } : null;
  }
}

export async function enviarCancelacion(
  deps: ConfirmacionDeps,
  config: BusinessConfig,
  appointmentId: string,
): Promise<ResultadoConfirmacion | null> {
  const onError = deps.onError ?? (() => {});
  let emailId: string | null = null;
  try {
    const preparado = await inTenant(deps.sql, config.id, async (tx): Promise<Preparado | null> => {
      const cita = await leerCita(tx, config.id, appointmentId);
      if (!cita || cita.estado !== 'cancelada' || !cita.email) return null;
      const l = utcToLocal(cita.start_at, config.timezone);
      const { asunto, texto } = emailCancelacion(config, { nombre: cita.nombre, dia: diaCorto(l.fecha), hora: l.hora });
      const [fila] = await tx<{ id: string }[]>`
        insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor)
        values (${config.id}::uuid, ${appointmentId}::uuid, ${cita.customer_id}::uuid, 'cancelacion', ${cita.email}, ${asunto},
                ${texto}, 'pendiente', ${deps.email.nombre})
        returning id`;
      return { emailId: fila!.id, para: cita.email, asunto, texto };
    });
    if (!preparado) return null;
    emailId = preparado.emailId;
    return await mandar(deps, config, preparado);
  } catch (e) {
    onError(e);
    return emailId ? { emailId, estado: 'fallido' } : null;
  }
}

/**
 * Manda un email ya preparado y deja su estado en email_messages. Del negocio
 * solo necesita el id y el nombre (el remitente, PW-18), así que vale también
 * para los emails del portal (Fase 9), que no cargan la configuración entera.
 * PN-09 (Fase 6): si el negocio tiene email, va como «responder a»; si tiene
 * dominio propio verificado, sale de él.
 */
export async function mandar(
  deps: Pick<ConfirmacionDeps, 'sql' | 'email' | 'onError'>,
  config: Pick<BusinessConfig, 'id' | 'nombre' | 'emailNegocio' | 'dominioRemitente'>,
  preparado: Preparado,
): Promise<ResultadoConfirmacion> {
  const onError = deps.onError ?? (() => {});
  const emailId = preparado.emailId;
  try {
    // PL-06: si entre medias se borró a la clienta, este email ya no sale.
    const [borrado] = await inTenant(deps.sql, config.id, (tx) => tx<{ id: string }[]>`
      select id from public.email_messages
       where business_id = ${config.id}::uuid and id = ${emailId}::uuid and contenido_borrado_at is not null`);
    if (borrado) return { emailId, estado: 'fallido' };
    const r = await deps.email.enviar({
      para: preparado.para,
      remitente: config.nombre,
      asunto: preparado.asunto,
      texto: preparado.texto,
      ...(preparado.adjuntos ? { adjuntos: preparado.adjuntos } : {}),
      ...(config.emailNegocio ? { responderA: config.emailNegocio } : {}),
      ...(config.dominioRemitente ? { dominio: config.dominioRemitente } : {}),
    });
    await inTenant(
      deps.sql,
      config.id,
      (tx) => tx`
        update public.email_messages
           set estado = ${r.estado}, proveedor_id = ${r.proveedorId ?? null}, enviado_at = now()
         where business_id = ${config.id}::uuid and id = ${emailId}::uuid`,
    );
    return { emailId, estado: r.estado };
  } catch (e) {
    onError(e);
    const motivo = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 500);
    await inTenant(
      deps.sql,
      config.id,
      (tx) => tx`
        update public.email_messages set estado = 'fallido', error = case when contenido_borrado_at is null then ${motivo}::text end
         where business_id = ${config.id}::uuid and id = ${emailId}::uuid`,
    );
    return { emailId, estado: 'fallido' };
  }
}

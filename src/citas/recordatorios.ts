// =============================================================================
// Los recordatorios de cita (Fase 6 · 6.2; PN-01 a PN-10)
// =============================================================================
// Decidido por Mariana el 09/12/2026:
//   · PN-01: uno por cita, a la hora que calcula la base
//     (app.recordatorios_pendientes: 24 h antes de serie, a tiempo de cancelar,
//     nunca de noche). Aquí no se repite esa regla: se pregunta a la base.
//   · PN-02/PN-03: por email; día, hora, con quién, dirección, teléfono, la
//     política de cancelación del negocio y el enlace a la página de la cita
//     para CANCELAR si no puede ir. Sin el tratamiento (PD-11: puede ser un
//     dato de salud).
//   · PN-04/PN-05: solo recuerda. La cita ya está confirmada: no se pide
//     confirmar nada, y si no hace nada, sigue en pie.
//   · PN-06: cambiarla, por el chat o llamando (lo dice el email).
//   · PN-07/PN-08: sin email o con «no quiero recordatorios», no sale (lo
//     filtra la base). El pie del email lleva a la misma página, donde está el
//     botón «No quiero recibir recordatorios».
//   · PN-10: cada email queda en email_messages, que es lo que cuenta el
//     consumo del negocio (aparte de la IA).
//
// Nunca dos: el email se guarda ANTES de mandarlo y el índice único por cita y
// hora (email_messages_un_recordatorio_por_hora) hace que una segunda pasada a
// la vez no pueda crear otro. Un fallido se reintenta (hasta 3, la base dice
// cuándo) en la siguiente pasada, con un enlace nuevo: el token del anterior
// no se guarda.
//
// Nada de esto es del agente: no vive en src/core/ (regla de oro).
// =============================================================================

import type { Sql } from 'postgres';

import type { BusinessConfig } from '../config/business.js';
import { loadBusinessConfig } from '../config/business.js';
import { telefonoLegible } from '../core/phone.js';
import { fechaLarga, utcToLocal } from '../core/time.js';
import { nombreProfesional } from '../core/tools/common.js';
import { inTenant } from '../db/tenant.js';
import { nuevoToken } from '../db/widget.js';
import { diaCorto, ENLACE_TAPADO, mandar, type ConfirmacionDeps, type Preparado } from './confirmacion.js';

const BYTES_TOKEN_ENLACE = 16;

/** «martes 15»: lo que va en el asunto. */
export function diaDelAsunto(fecha: string): string {
  return fechaLarga(fecha).split(' ').slice(0, 2).join(' ');
}

/** PN-03: asunto y cuerpo del recordatorio. */
export function emailRecordatorio(
  config: Pick<BusinessConfig, 'nombre' | 'direccion' | 'politicaCancelacion' | 'telefonoHumano'>,
  cita: { nombre: string | null; fecha: string; hora: string; profesional: string },
  enlace: string,
): { asunto: string; texto: string } {
  const lugar = [config.direccion, config.telefonoHumano ? telefonoLegible(config.telefonoHumano) : null].filter(Boolean).join(' · ');
  const lineas = [
    cita.nombre ? `Hola, ${cita.nombre}:` : 'Hola:',
    '',
    `Te recordamos tu cita en ${config.nombre} el ${diaCorto(cita.fecha)} a las ${cita.hora}, con ${cita.profesional}.`,
    ...(lugar ? ['', lugar] : []),
    '',
    `¿No puedes venir? Cancélala aquí: ${enlace}`,
    'Para cambiarla, escríbenos por el chat de nuestra web o llámanos.',
  ];
  if (config.politicaCancelacion) lineas.push('', `Política de cancelación: ${config.politicaCancelacion}`);
  lineas.push('', `¿No quieres recibir recordatorios? Dínoslo aquí: ${enlace}`);
  return { asunto: `Recordatorio: tu cita del ${diaDelAsunto(cita.fecha)} a las ${cita.hora}`, texto: lineas.join('\n') };
}

export interface ResumenRecordatorios {
  negocios: number;
  enviados: number;
  fallidos: number;
  /** Otra pasada a la vez ya lo tenía, o la cita cambió entre medias. */
  saltados: number;
}

interface Pendiente {
  appointment_id: string;
  start_at: Date;
  email_id: string | null;
  intentos: number;
}

/** Una pasada: manda los recordatorios que tocan en `ahora`, negocio a negocio. */
export async function enviarRecordatorios(deps: ConfirmacionDeps, ahora: Date = new Date()): Promise<ResumenRecordatorios> {
  const onError = deps.onError ?? (() => {});
  const resumen: ResumenRecordatorios = { negocios: 0, enviados: 0, fallidos: 0, saltados: 0 };
  const negocios = await deps.sql<{ id: string }[]>`
    select id from public.businesses
     where estado <> ${'pausado'} and recordatorios_activos
     order by id`;
  for (const { id } of negocios) {
    resumen.negocios++;
    try {
      const pendientes = await inTenant(
        deps.sql,
        id,
        (tx) => tx<Pendiente[]>`
          select appointment_id, start_at, email_id, intentos
            from app.recordatorios_pendientes(${id}::uuid, ${ahora})`,
      );
      if (pendientes.length === 0) continue;
      const config = await loadBusinessConfig(deps.sql, { id });
      for (const p of pendientes) {
        const r = await recordar(deps, config, p, ahora);
        resumen[r]++;
      }
    } catch (e) {
      onError(e);
    }
  }
  return resumen;
}

async function recordar(deps: ConfirmacionDeps, config: BusinessConfig, p: Pendiente, ahora: Date): Promise<'enviados' | 'fallidos' | 'saltados'> {
  const { token, hash } = nuevoToken(BYTES_TOKEN_ENLACE);
  const enlace = `${deps.baseUrl.replace(/\/+$/, '')}/cita/${token}`;
  let preparado: Preparado | null;
  try {
    preparado = await inTenant(deps.sql, config.id, async (tx): Promise<Preparado | null> => {
      const [cita] = await tx<{ start_at: Date; end_at: Date; staff_id: string; estado: string; customer_id: string; email: string | null; nombre: string | null }[]>`
        select a.start_at, a.end_at, a.staff_id, a.estado, c.id as customer_id, c.email, c.nombre
          from public.appointments a
          join public.customers c on c.business_id = a.business_id and c.id = a.customer_id
         where a.business_id = ${config.id}::uuid and a.id = ${p.appointment_id}::uuid
         for update of a`;
      // Entre la lista y ahora la cita pudo cancelarse o moverse.
      if (!cita || cita.estado !== 'confirmada' || !cita.email || cita.start_at.getTime() !== p.start_at.getTime()) return null;
      const l = utcToLocal(cita.start_at, config.timezone);
      const { asunto, texto } = emailRecordatorio(
        config,
        { nombre: cita.nombre, fecha: l.fecha, hora: l.hora, profesional: nombreProfesional(config, cita.staff_id) },
        enlace,
      );
      const guardado = texto.split(enlace).join(ENLACE_TAPADO);
      let emailId: string | undefined;
      if (p.email_id) {
        // Reintento: se reclama el fallido (o el pendiente que se quedó a
        // medias). Si otra pasada lo reclamó antes, no se toca.
        const [r] = await tx<{ id: string }[]>`
          update public.email_messages
             set estado = 'pendiente', intentos = intentos + 1, created_at = ${ahora}, error = null,
                 email = ${cita.email}, asunto = ${asunto}, texto = ${guardado}, proveedor = ${deps.email.nombre}
           where business_id = ${config.id}::uuid and id = ${p.email_id}::uuid and intentos = ${p.intentos}
             and intentos < 3
          returning id`;
        emailId = r?.id;
      } else {
        const [r] = await tx<{ id: string }[]>`
          insert into public.email_messages
                 (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, cita_inicio, created_at)
          values (${config.id}::uuid, ${p.appointment_id}::uuid, ${cita.customer_id}::uuid, 'recordatorio', ${cita.email}, ${asunto},
                  ${guardado}, 'pendiente', ${deps.email.nombre}, ${cita.start_at}, ${ahora})
          on conflict (business_id, appointment_id, cita_inicio) where tipo = 'recordatorio' do nothing
          returning id`;
        emailId = r?.id;
      }
      if (!emailId) return null;
      await tx`
        insert into public.appointment_links (business_id, appointment_id, token_hash, expira_at)
        values (${config.id}::uuid, ${p.appointment_id}::uuid, ${hash}, ${cita.end_at})`;
      return { emailId, para: cita.email, asunto, texto };
    });
  } catch (e) {
    deps.onError?.(e);
    return 'fallidos';
  }
  if (!preparado) return 'saltados';
  const r = await mandar(deps, config, preparado);
  return r.estado === 'fallido' ? 'fallidos' : 'enviados';
}

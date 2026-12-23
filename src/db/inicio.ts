// =============================================================================
// El Inicio del portal: qué ha hecho Tiqsi (portal nuevo · N.3 y N.4; PC-24)
// =============================================================================
//   · Lo reservado desde el último cierre, las citas de hoy, quién espera una
//     llamada y la semana en tres cifras. Cuentan solo las citas que reservó el
//     agente y siguen en pie, nunca las de prueba (PI-13).
//   · El último cierre y «con el local cerrado» los decide la base, con el
//     horario y los festivos del local (app.ultimo_cierre, app.reservas_de_tiqsi).
//   · Quien espera una llamada: el nombre, el teléfono y un motivo de una lista
//     fija (PN-11). NUNCA el resumen ni lo que escribió (PL-12): de la base ya
//     sale solo el código. Quien no dejó teléfono no está en la lista.
//   · Las fechas y horas van ya en la hora del negocio, para que el navegador no
//     tenga que saber en qué zona está.
// =============================================================================

import type { Sql, TransactionSql } from 'postgres';

import { inicioDelDia, sumarDias, utcToLocal } from '../core/time.js';
import { inTenant } from './tenant.js';

export interface MomentoLocal {
  fecha: string; // 'YYYY-MM-DD'
  hora: string; // 'HH:MM'
}

export interface InicioPortal {
  ahora: MomentoLocal;
  /** Null si no ha cerrado nunca (o hace más de 60 días): se cuenta la semana. */
  cierre: MomentoLocal | null;
  desdeElCierre: { id: string; clienta: string; servicio: string; cita: MomentoLocal; reservada: MomentoLocal }[];
  hoy: { id: string; hora: string; horaFin: string; pasada: boolean; siguiente: boolean; clienta: string; servicio: string; profesional: string; orden: number }[];
  esperan: { id: string; nombre: string | null; telefono: string; motivo: string; cuando: MomentoLocal; haceMin: number }[];
  semana: { reservas: number; conLocalCerrado: number; conversaciones: number };
}

/** PN-11: el motivo, de una lista fija. Lo que no se conoce, el general. */
const MOTIVOS: Record<string, string> = {
  dato_desconocido: 'Ha preguntado algo que Tiqsi no sabe',
  la_clienta_lo_pide: 'Quiere hablar con una persona',
  insiste_en_hora_no_disponible: 'Quiere una hora que no está libre',
  salud: 'Tiene una consulta de salud',
  queja: 'Tiene una queja',
  cancelacion_bloqueada: 'Quiere cambiar su cita fuera de plazo',
  no_entiendo: 'Tiqsi no ha entendido lo que necesita',
  error: 'No se pudo terminar por un fallo del sistema',
};
export const motivoParaElNegocio = (codigo: string | null): string => (codigo && Object.hasOwn(MOTIVOS, codigo) ? MOTIVOS[codigo]! : 'Necesita hablar con el equipo');

/**
 * PC-28: el puesto de cada profesional, por orden de alta y contando a las
 * desactivadas: desactivar a una no cambia el color de las demás.
 */
export async function ordenDelEquipo(tx: TransactionSql, businessId: string): Promise<Map<string, number>> {
  const filas = await tx<{ id: string; orden: number }[]>`
    select id, (row_number() over (order by created_at, id) - 1)::int as orden
      from public.staff where business_id = ${businessId}::uuid`;
  return new Map(filas.map((f) => [f.id, f.orden]));
}

const nombreDe = (r: { nombre: string | null; borrada: boolean }): string => (r.borrada ? 'Clienta borrada' : (r.nombre ?? 'Sin nombre'));

export async function inicioDelPortal(sql: Sql, businessId: string, ahora = new Date()): Promise<InicioPortal | null> {
  return inTenant(sql, businessId, async (tx) => {
    const [b] = await tx<{ timezone: string; cierre: Date | null }[]>`
      select timezone, app.ultimo_cierre(id, ${ahora}) as cierre from public.businesses where id = ${businessId}::uuid`;
    if (!b) return null;
    const local = (d: Date): MomentoLocal => {
      const l = utcToLocal(d, b.timezone);
      return { fecha: l.fecha, hora: l.hora };
    };
    const hoy = local(ahora).fecha;
    const diaDeLaSemana = (new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
    const lunes = inicioDelDia(sumarDias(hoy, -diaDeLaSemana), b.timezone);

    const reservas = b.cierre
      ? await tx<{ id: string; reservada_at: Date; start_at: Date; servicio: string; nombre: string | null; borrada: boolean }[]>`
          select a.id, r.reservada_at, a.start_at, s.nombre as servicio, c.nombre, c.borrada_at is not null as borrada
            from app.reservas_de_tiqsi(${businessId}::uuid, ${b.cierre}, ${ahora}) r
            join public.appointments a on a.business_id = ${businessId}::uuid and a.id = r.appointment_id
            join public.services s  on s.business_id = a.business_id and s.id = a.service_id
            join public.customers c on c.business_id = a.business_id and c.id = a.customer_id
           order by a.start_at, a.id`
      : [];

    const orden = await ordenDelEquipo(tx, businessId);
    const citas = await tx<{ id: string; start_at: Date; end_at: Date; servicio: string; profesional: string; staff_id: string; nombre: string | null; borrada: boolean }[]>`
      select a.id, a.start_at, a.end_at, s.nombre as servicio, st.nombre as profesional, a.staff_id, c.nombre, c.borrada_at is not null as borrada
        from public.appointments a
        join public.services s  on s.business_id = a.business_id and s.id = a.service_id
        join public.staff st    on st.business_id = a.business_id and st.id = a.staff_id
        join public.customers c on c.business_id = a.business_id and c.id = a.customer_id
       where a.business_id = ${businessId}::uuid and a.estado <> 'cancelada'
         and a.start_at >= ${inicioDelDia(hoy, b.timezone)} and a.start_at < ${inicioDelDia(sumarDias(hoy, 1), b.timezone)}
       order by a.start_at, st.created_at, a.id`;
    const siguiente = citas.find((c) => c.start_at > ahora)?.id;

    const esperan = await tx<{ id: string; motivo: string | null; created_at: Date; nombre: string | null; telefono: string }[]>`
      select e.id, app.motivo_sin_resumen(e.motivo) as motivo, e.created_at, cu.nombre, cu.telefono
        from public.escalations e
        join public.conversations c on c.business_id = e.business_id and c.id = e.conversation_id
        join public.customers cu on cu.business_id = c.business_id and cu.id = c.customer_id
       where e.business_id = ${businessId}::uuid and not e.resuelta and not c.prueba
         and cu.borrada_at is null and cu.telefono <> ''
       order by e.created_at desc, e.id`;

    const [semana] = await tx<{ reservas: number; cerrado: number; conversaciones: number }[]>`
      select (select count(*)::int from app.reservas_de_tiqsi(${businessId}::uuid, ${lunes}, ${ahora})) as reservas,
             (select count(*)::int from app.reservas_de_tiqsi(${businessId}::uuid, ${lunes}, ${ahora}) where con_local_cerrado) as cerrado,
             (select count(*)::int from public.conversations c
               where c.business_id = ${businessId}::uuid and not c.alta and not c.prueba
                 and c.created_at >= ${lunes} and c.created_at <= ${ahora}
                 and exists (select 1 from public.messages m
                              where m.business_id = c.business_id and m.conversation_id = c.id and m.rol = 'user')) as conversaciones`;

    return {
      ahora: local(ahora),
      cierre: b.cierre ? local(b.cierre) : null,
      desdeElCierre: reservas.map((r) => ({ id: r.id, clienta: nombreDe(r), servicio: r.servicio, cita: local(r.start_at), reservada: local(r.reservada_at) })),
      hoy: citas.map((c) => ({
        id: c.id,
        hora: local(c.start_at).hora,
        horaFin: local(c.end_at).hora,
        pasada: c.start_at <= ahora,
        siguiente: c.id === siguiente,
        clienta: nombreDe(c),
        servicio: c.servicio,
        profesional: c.profesional,
        orden: orden.get(c.staff_id) ?? 0,
      })),
      esperan: esperan.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        telefono: e.telefono,
        motivo: motivoParaElNegocio(e.motivo),
        cuando: local(e.created_at),
        haceMin: Math.max(0, Math.floor((ahora.getTime() - e.created_at.getTime()) / 60_000)),
      })),
      semana: { reservas: semana!.reservas, conLocalCerrado: semana!.cerrado, conversaciones: semana!.conversaciones },
    };
  });
}

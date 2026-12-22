// =============================================================================
// De Google a Tiqsi: borrar cancela, mover o cambiar la duración cambia
// (Fase 7 · 7.3; PG-01, PG-06, PG-10, PG-11)
// =============================================================================
// Google avisa de que algo cambió en «Citas · …» (o pasa la tarea de cada 15
// minutos) y aquí se piden SOLO los cambios desde la última vez (sync token).
// Por cada entrada que cambió:
//
//   · No es de ninguna cita (la crearon a mano en Google) → nada (PG-01).
//   · Es el eco de lo que escribió Tiqsi (mismo etag) → nada.
//   · La borraron → la cita se cancela como si la cancelara el negocio desde
//     su portal (cancelarCitaManual: email a la clienta, sin plazo PR-07) y
//     queda «cancelada desde Google Calendar» (PG-06). Si son MÁS DE 5 en 10
//     minutos, no se cancelan: se paran y el portal pregunta (PG-06).
//   · La movieron o le cambiaron la duración → moverCitaManual, LA MISMA
//     función que mover desde el portal (horario, festivos, solapes y margen;
//     email «cita movida» o «tu cita ha cambiado»). Si no cabe, la entrada
//     vuelve a como estaba y el portal dice por qué (PG-10).
//   · Le cambiaron el título o la descripción → se vuelve a escribir como
//     estaba; la cita no cambia (PG-10).
//
// Nada de atajos: lo que viene de Google pasa por las funciones y reglas de
// siempre. Borrar el calendario entero o desconectar no cancela nada (eso es
// espejo.ts: CalendarioNoExiste → desconectar).
// =============================================================================

import type { EventoLeido } from '../adapters/calendario/types.js';
import { SyncTokenCaducado } from '../adapters/calendario/types.js';
import {
  BookingError,
  BufferConflictError,
  CustomerBusyError,
  OutsideHoursError,
  SlotTakenError,
  TimeOffError,
} from '../adapters/booking/errors.js';
import { cancelarCitaManual, moverCitaManual } from '../citas/manual.js';
import {
  anotarBorradaEnGoogle,
  anotarError,
  anotarEscrita,
  borradasEnGoogleRecientes,
  citaEspejo,
  crearAviso,
  encolar,
  entradasPorEvento,
  pasarEntrada,
  ponerConfig,
  type EntradaGuardada,
  zonaDelNegocio,
} from '../db/calendario.js';
import { inTenant } from '../db/tenant.js';
import { conGoogle, type EspejoAbierto, abrirEspejo } from './espejo.js';
import type { CalendarioDeps } from './deps.js';
import { cuandoEs } from './textos.js';

/** PG-06: más de tantas borradas en tantos minutos se paran y se preguntan. */
export const BORRADOS_EN_MASA = { maximo: 5, minutos: 10 } as const;

export interface ResumenVuelta {
  canceladas: number;
  movidas: number;
  devueltas: number;
  reescritas: number;
  enEspera: number;
}

/** Lee lo cambiado en Google y lo aplica. Nunca lanza (PG-08). */
export async function sincronizarDesdeGoogle(deps: CalendarioDeps, businessId: string): Promise<ResumenVuelta | null> {
  const abierto = await abrirEspejo(deps, businessId).catch(() => null);
  if (!abierto) return null;
  const r = await conGoogle(deps, businessId, () => aplicarCambios(deps, abierto, businessId));
  return r.ok ? r.valor : null;
}

async function aplicarCambios(deps: CalendarioDeps, abierto: EspejoAbierto, businessId: string): Promise<ResumenVuelta> {
  const { espejo, calendarioId } = abierto;
  const resumen: ResumenVuelta = { canceladas: 0, movidas: 0, devueltas: 0, reescritas: 0, enEspera: 0 };
  let cambios;
  try {
    cambios = await espejo.cambios(calendarioId, abierto.integracion.config.syncToken ?? null);
  } catch (e) {
    if (!(e instanceof SyncTokenCaducado)) throw e;
    cambios = await espejo.cambios(calendarioId, null);
  }

  const timezone = await zonaDelNegocio(deps.sql, businessId);
  const entradas = await inTenant(deps.sql, businessId, (tx) => entradasPorEvento(tx, businessId, cambios.eventos.map((e) => e.id)));

  const borradas: EntradaGuardada[] = [];
  const movidas: { entrada: EntradaGuardada; evento: EventoLeido }[] = [];
  const reescribir: string[] = [];
  for (const ev of cambios.eventos) {
    const ent = entradas.get(ev.id);
    if (!ent) continue; // PG-01: una entrada hecha a mano en Google no es una cita.
    if (ev.borrado) {
      if (ent.borradaAt || ent.borradaEnGoogleAt) continue; // la borró Tiqsi, o ya se sabe
      borradas.push(ent);
      continue;
    }
    if (ent.borradaAt) {
      // La recuperaron de la papelera, pero la cita ya no está: se vuelve a borrar.
      reescribir.push(ent.appointmentId);
      continue;
    }
    if (ev.etag !== null && ev.etag === ent.etag) continue; // el eco de lo que escribió Tiqsi
    const cambiaHora =
      ev.inicio !== null && ev.fin !== null && (ev.inicio.getTime() !== ent.inicio?.getTime() || ev.fin.getTime() !== ent.fin?.getTime());
    if (cambiaHora) movidas.push({ entrada: ent, evento: ev });
    else reescribir.push(ent.appointmentId); // PG-10: título o descripción, se dejan como estaban
  }

  // --- Mover o cambiar la duración (PG-10) -----------------------------------------
  for (const { entrada, evento } of movidas) {
    const r = await moverDesdeGoogle(deps, businessId, timezone, entrada, evento);
    resumen[r] += 1;
  }

  // --- Borrar (PG-06), con la protección contra borrados en masa ------------------
  if (borradas.length > 0) {
    const recientes = await inTenant(deps.sql, businessId, (tx) => borradasEnGoogleRecientes(tx, businessId, BORRADOS_EN_MASA.minutos));
    const enMasa = recientes + borradas.length > BORRADOS_EN_MASA.maximo;
    for (const ent of borradas) {
      await inTenant(deps.sql, businessId, (tx) => anotarBorradaEnGoogle(tx, businessId, ent.appointmentId));
      if (enMasa) continue;
      const cancelada = await cancelarCitaManual(deps, businessId, ent.appointmentId, { desde: 'google_calendar' }).catch((e) => {
        deps.onError?.(e);
        return false;
      });
      if (cancelada) resumen.canceladas += 1;
    }
    if (enMasa) {
      resumen.enEspera = borradas.length;
      await avisarBorradosEnMasa(deps, businessId);
    }
  }

  // --- Volver a escribir lo que se tocó sin cambiar la hora ------------------------
  if (reescribir.length > 0) {
    await inTenant(deps.sql, businessId, async (tx) => {
      for (const id of reescribir) await encolar(tx, businessId, id);
    });
    resumen.reescritas = reescribir.length;
  }

  await ponerConfig(deps.sql, businessId, { syncToken: cambios.syncToken });
  await anotarError(deps.sql, businessId, null);
  return resumen;
}

/** PG-06: el aviso con cuántas esperan (uno solo, al día). */
async function avisarBorradosEnMasa(deps: CalendarioDeps, businessId: string): Promise<void> {
  await inTenant(deps.sql, businessId, async (tx) => {
    const [r] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.calendario_entradas e
        join public.appointments a on a.business_id = e.business_id and a.id = e.appointment_id
       where e.business_id = ${businessId}::uuid and e.borrada_en_google_at is not null and a.estado = 'confirmada'`;
    const n = r?.n ?? 0;
    await tx`update public.calendario_avisos set resuelto_at = now() where business_id = ${businessId}::uuid and tipo = 'borrados_en_masa' and resuelto_at is null`;
    if (n > 0) {
      await crearAviso(
        tx,
        businessId,
        'borrados_en_masa',
        `Se han borrado ${n} citas de tu Google Calendar en pocos minutos. Por si fue sin querer, no las hemos cancelado: ¿cancelar estas ${n} citas y avisar a las clientas?`,
      );
    }
  });
}

/** El motivo de un «no cabe», en palabras del negocio (PG-10). */
function motivoNoCabe(e: unknown): string {
  if (e instanceof OutsideHoursError) return 'está fuera de su horario';
  if (e instanceof TimeOffError) return 'cae en un festivo o una ausencia';
  if (e instanceof SlotTakenError) return 'a esa hora ya tiene otra cita';
  if (e instanceof BufferConflictError) return 'no deja el margen con otra cita';
  if (e instanceof CustomerBusyError) return 'la clienta ya tiene otra cita a esa hora';
  return 'no es un hueco válido';
}

async function moverDesdeGoogle(
  deps: CalendarioDeps,
  businessId: string,
  timezone: string,
  entrada: EntradaGuardada,
  evento: EventoLeido,
): Promise<'movidas' | 'devueltas'> {
  const inicio = evento.inicio!;
  const fin = evento.fin!;
  const cita = await inTenant(deps.sql, businessId, (tx) => citaEspejo(tx, businessId, entrada.appointmentId));
  const duracion = Math.round((fin.getTime() - inicio.getTime()) / 60_000);

  const devolver = async (porque: string | null) => {
    await inTenant(deps.sql, businessId, async (tx) => {
      await encolar(tx, businessId, entrada.appointmentId);
      if (porque && cita) await crearAviso(tx, businessId, 'no_cabe', porque, cita.id);
    });
    return 'devueltas' as const;
  };

  // Una cita ya pasada o cancelada no se mueve desde Google: vuelve a como estaba.
  if (!cita || cita.estado !== 'confirmada') return devolver(null);
  const que =
    cita.inicio.getTime() === inicio.getTime()
      ? fin > cita.fin
        ? `alargar la cita de ${cita.profesional} del ${cuandoEs(cita.inicio, timezone)} hasta las ${cuandoEs(fin, timezone).split(' a las ')[1]}`
        : `acortar la cita de ${cita.profesional} del ${cuandoEs(cita.inicio, timezone)}`
      : `mover la cita de ${cita.profesional} del ${cuandoEs(cita.inicio, timezone)} al ${cuandoEs(inicio, timezone)}`;
  if (duracion < 5 || duracion > 720) return devolver(`No se pudo ${que}: la duración tiene que ir de 5 minutos a 12 horas.`);
  try {
    const r = await moverCitaManual(deps, businessId, cita.id, { inicio, duracionMin: duracion });
    // La entrada pasa a la cita nueva con lo que tiene ahora en Google: no es un cambio (eco).
    await inTenant(deps.sql, businessId, async (tx) => {
      await pasarEntrada(tx, businessId, cita.id, r.cita.id);
      await anotarEscrita(tx, businessId, r.cita.id, { eventoId: entrada.eventoId, inicio: r.cita.start, fin: r.cita.end, etag: evento.etag });
      await tx`update public.calendario_avisos set resuelto_at = now() where business_id = ${businessId}::uuid and tipo = 'no_cabe' and appointment_id = ${cita.id}::uuid and resuelto_at is null`;
    });
    return 'movidas';
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    return devolver(`No se pudo ${que}: ${motivoNoCabe(e)}. La hemos dejado como estaba en tu Google Calendar.`);
  }
}

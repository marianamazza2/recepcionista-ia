// =============================================================================
// De Tiqsi a Google: vaciar la cola (Fase 7 · 7.3, D-113, D-114, PG-08)
// =============================================================================
// Cada fila de calendario_cola dice «esta cita cambió». Copiarla es dejar su
// entrada de Google COMO ESTÁ LA CITA AHORA (no repetir cada cambio):
//
//   · confirmada (o ya pasada: completada, no_show) → la entrada existe con
//     su título (PG-02), su descripción (PG-09) y su hora. Si es la hora
//     nueva de una cita movida, hereda la entrada de la anterior (D-114).
//   · cancelada → la entrada se borra… salvo que se moviera: entonces la
//     entrada pasa a la cita nueva y se pone al día con ella.
//   · borrada en Google y esperando la respuesta de los borrados en masa
//     (PG-06) → no se vuelve a crear hasta que el negocio conteste.
//
// Idempotente: el id de la entrada sale del id de la cita, así que repetir
// (un reintento, dos pasadas a la vez) nunca crea dos (DoD 4).
//
// Si Google falla, la fila se queda y se reintenta (1, 2, 4… minutos, hasta
// 10 veces: la tarea de cada 15 minutos la recoge). Si el permiso ya no vale
// o borraron el calendario, se desconecta (espejo.ts). La cita no cambia.
// =============================================================================

import {
  anotarBorrada,
  anotarError,
  anotarEscrita,
  citaEspejo,
  encolar,
  entradaDeCita,
  fallarCola,
  pasarEntrada,
  reclamarCola,
  terminarCola,
  type FilaCola,
  zonaDelNegocio,
} from '../db/calendario.js';
import { inTenant } from '../db/tenant.js';
import { abrirEspejo, manejarFallo, type EspejoAbierto } from './espejo.js';
import type { CalendarioDeps } from './deps.js';
import { descripcionDeEntrada, idDeEntrada, tituloDeEntrada } from './textos.js';

export interface ResumenCopia {
  copiadas: number;
  fallidas: number;
  desconectada: boolean;
}

/** Vacía la cola de un negocio (hasta `limite` citas por vuelta, varias vueltas). */
export async function procesarCola(deps: CalendarioDeps, businessId: string, opciones: { vueltas?: number; limite?: number } = {}): Promise<ResumenCopia> {
  const resumen: ResumenCopia = { copiadas: 0, fallidas: 0, desconectada: false };
  const abierto = await abrirEspejo(deps, businessId).catch(async (e) => {
    const r = await manejarFallo(deps, businessId, e);
    resumen.desconectada = r.desconectada;
    return null;
  });
  if (!abierto) return resumen;
  const timezone = await zonaDelNegocio(deps.sql, businessId);

  for (let vuelta = 0; vuelta < (opciones.vueltas ?? 8); vuelta++) {
    const filas = await reclamarCola(deps.sql, businessId, opciones.limite ?? 25);
    if (filas.length === 0) break;
    for (const f of filas) {
      try {
        await copiarCita(deps, abierto, businessId, timezone, f);
        resumen.copiadas += 1;
      } catch (e) {
        const r = await manejarFallo(deps, businessId, e);
        if (r.desconectada) {
          resumen.desconectada = true;
          return resumen;
        }
        resumen.fallidas += 1;
        await fallarCola(deps.sql, businessId, f, r.error);
      }
    }
  }
  if (resumen.copiadas > 0 && resumen.fallidas === 0) await anotarError(deps.sql, businessId, null);
  return resumen;
}

async function copiarCita(deps: CalendarioDeps, abierto: EspejoAbierto, businessId: string, timezone: string, f: FilaCola): Promise<void> {
  const { espejo, calendarioId } = abierto;
  const estado = await inTenant(deps.sql, businessId, async (tx) => {
    const cita = await citaEspejo(tx, businessId, f.appointmentId);
    if (!cita) return null;
    let entrada = await entradaDeCita(tx, businessId, cita.id);
    // D-114: la hora nueva de una cita movida hereda la entrada de la anterior.
    if (!entrada && cita.estado !== 'cancelada' && cita.reprogramadaDesde) {
      await pasarEntrada(tx, businessId, cita.reprogramadaDesde, cita.id);
      entrada = await entradaDeCita(tx, businessId, cita.id);
    }
    // Cancelada porque se movió: la entrada es de la nueva (que ya está en la cola).
    if (cita.estado === 'cancelada' && entrada && !entrada.borradaAt && cita.hija && cita.hija.estado !== 'cancelada') {
      await pasarEntrada(tx, businessId, cita.id, cita.hija.id);
      await encolar(tx, businessId, cita.hija.id);
      await terminarCola(tx, businessId, f);
      return null;
    }
    return { cita, entrada };
  });
  if (!estado) {
    await inTenant(deps.sql, businessId, (tx) => terminarCola(tx, businessId, f));
    return;
  }
  const { cita, entrada } = estado;

  if (cita.estado === 'cancelada') {
    if (entrada && !entrada.borradaAt) {
      await espejo.borrarEntrada(calendarioId, entrada.eventoId);
      await inTenant(deps.sql, businessId, async (tx) => {
        await anotarBorrada(tx, businessId, cita.id);
        await terminarCola(tx, businessId, f);
      });
      return;
    }
    await inTenant(deps.sql, businessId, (tx) => terminarCola(tx, businessId, f));
    return;
  }

  // PG-06: borrada en Google y esperando que el negocio conteste: no se recrea.
  if (entrada?.borradaEnGoogleAt && cita.estado === 'confirmada') {
    await inTenant(deps.sql, businessId, (tx) => terminarCola(tx, businessId, f));
    return;
  }

  const eventoId = entrada?.eventoId ?? idDeEntrada(cita.id);
  const duracion = Math.round((cita.fin.getTime() - cita.inicio.getTime()) / 60_000);
  const { etag } = await espejo.guardarEntrada(calendarioId, {
    id: eventoId,
    titulo: tituloDeEntrada(cita.profesional, cita.servicio),
    descripcion: descripcionDeEntrada(duracion, deps.google.portalUrl),
    inicio: cita.inicio,
    fin: cita.fin,
    zona: timezone,
  });
  await inTenant(deps.sql, businessId, async (tx) => {
    await anotarEscrita(tx, businessId, cita.id, { eventoId, inicio: cita.inicio, fin: cita.fin, etag });
    await terminarCola(tx, businessId, f);
  });
}

/** Los negocios con algo en la cola que ya toca (después de cada petición que cambia algo). */
export async function negociosConColaPendiente(deps: Pick<CalendarioDeps, 'sql'>): Promise<string[]> {
  // Con parámetro a propósito (T-06, src/db/client.ts): corre tras cada petición.
  const rows = await deps.sql<{ business_id: string }[]>`
    select distinct business_id from public.calendario_cola
     where intentos < ${10}::int and proximo_at <= now() and (reclamada_hasta is null or reclamada_hasta < now())`;
  return rows.map((r) => r.business_id);
}

/** «En seguida» (D-113): lo que haya en la cola, sin esperar a la tarea. Nunca lanza. */
export async function empujarCola(deps: CalendarioDeps): Promise<void> {
  try {
    for (const businessId of await negociosConColaPendiente(deps)) await procesarCola(deps, businessId, { vueltas: 2 });
  } catch (e) {
    deps.onError?.(e);
  }
}

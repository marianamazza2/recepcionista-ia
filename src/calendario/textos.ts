// =============================================================================
// Lo que dice cada entrada de Google y los avisos al negocio (Fase 7)
// =============================================================================
//   · PG-02: el título es «Tiqsi - Núria: Limpieza facial». SIN la clienta
//     (PD-11: en Google no quedan datos de salud de nadie).
//   · PG-09 + PG-11: en la descripción, la duración, «Reservada con Tiqsi»,
//     qué pasa si se borra o se mueve y el enlace a la agenda del portal.
//     Ningún dato de la clienta.
//   · D-114: el id de la entrada sale del id de la cita (base32hex: Google
//     solo admite a-v y 0-9). Reintentar nunca crea otra.
// Textos para el negocio: español de España, de tú (lo lee el negocio).
// =============================================================================

import { diaCorto } from '../citas/confirmacion.js';
import { utcToLocal } from '../core/time.js';

export function idDeEntrada(appointmentId: string): string {
  return `tq${appointmentId.replace(/-/g, '').toLowerCase()}`;
}

export function tituloDeEntrada(profesional: string, servicio: string): string {
  return `Tiqsi - ${profesional}: ${servicio}`;
}

/** PG-11: lo que el negocio tiene que saber antes de tocar una entrada. */
export const AVISO_PG11 =
  'Si borras una cita en Google, se cancela; si la mueves o cambias su duración, cambia si cabe. En los dos casos se avisa a la clienta.';

export function descripcionDeEntrada(duracionMin: number, portalUrl: string): string {
  return [
    `Duración: ${duracionMin} minutos.`,
    'Reservada con Tiqsi.',
    '',
    'Si borras esta entrada, la cita se cancela y se avisa a la clienta.',
    'Si la mueves o cambias su duración, la cita cambia si cabe y se avisa a la clienta.',
    '',
    `Ver la cita en tu agenda: ${portalUrl.replace(/\/+$/, '')}/portal/#/agenda`,
  ].join('\n');
}

export function nombreDelCalendario(negocio: string): string {
  return `Citas · ${negocio}`;
}

/** «jueves 16 de enero a las 10:00». */
export function cuandoEs(inicio: Date, timezone: string): string {
  const l = utcToLocal(inicio, timezone);
  return `${diaCorto(l.fecha)} a las ${l.hora}`;
}

// =============================================================================
// Abrir el calendario de un negocio y qué hacer cuando Google falla (PG-08)
// =============================================================================
//   · abrirEspejo: descifra las credenciales (D-115) y devuelve el espejo; si
//     Google renueva el permiso, lo vuelve a guardar cifrado.
//   · conGoogle: corre una operación y traduce los fallos a lo que dice PG-08:
//       - PermisoRetirado → «desconectada» por permiso, aviso «vuelve a
//         conectar» en el portal y en el panel;
//       - CalendarioNoExiste → «desconectada» porque borraron «Citas · …»
//         entero: NO cancela ninguna cita (PG-06);
//       - cualquier otro → se anota el error (solo lo ve Mariana) y se
//         reintenta en la próxima pasada.
//     Las citas siguen funcionando igual en Tiqsi pase lo que pase.
// =============================================================================

import type { CalendarioEspejo, CredencialesGoogle } from '../adapters/calendario/types.js';
import { CalendarioNoExiste, PermisoRetirado } from '../adapters/calendario/types.js';
import { anotarError, guardarCredenciales, leerIntegracion, marcarDesconectada, type IntegracionGoogle } from '../db/calendario.js';
import { cifrar, descifrar } from './cifrado.js';
import type { CalendarioDeps } from './deps.js';

export interface EspejoAbierto {
  integracion: IntegracionGoogle;
  calendarioId: string;
  espejo: CalendarioEspejo;
}

export const TEXTO_PERMISO =
  'Google Calendar se ha desconectado: Google ya no nos deja escribir en tu calendario (puede que se retirara el permiso o cambiara la contraseña). Tus citas siguen igual en Tiqsi. Vuelve a conectarlo para que se copien otra vez.';
export const TEXTO_CALENDARIO_BORRADO =
  'Se borró el calendario «Citas · …» de tu Google, así que hemos desconectado Google Calendar. No se ha cancelado ninguna cita. Si quieres volver a verlas en Google, conéctalo otra vez.';

export function credencialesDe(deps: CalendarioDeps, i: IntegracionGoogle): CredencialesGoogle {
  if (!i.credenciales) throw new PermisoRetirado('No hay credenciales guardadas');
  return JSON.parse(descifrar(deps.google.clave, i.businessId, i.credenciales)) as CredencialesGoogle;
}

export function cifrarCredenciales(deps: CalendarioDeps, businessId: string, c: CredencialesGoogle): string {
  return cifrar(deps.google.clave, businessId, JSON.stringify(c));
}

export function espejoCon(deps: CalendarioDeps, businessId: string, c: CredencialesGoogle): CalendarioEspejo {
  return deps.google.fabrica(c, (nuevas) => guardarCredenciales(deps.sql, businessId, cifrarCredenciales(deps, businessId, nuevas)));
}

/** El espejo de un negocio CONECTADO, o null si no lo está. */
export async function abrirEspejo(deps: CalendarioDeps, businessId: string): Promise<EspejoAbierto | null> {
  const integracion = await leerIntegracion(deps.sql, businessId);
  if (!integracion || !integracion.activa || integracion.estado !== 'conectada' || !integracion.config.calendarioId) return null;
  return { integracion, calendarioId: integracion.config.calendarioId, espejo: espejoCon(deps, businessId, credencialesDe(deps, integracion)) };
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; desconectada: boolean; error: string };

/** PG-08: corre `fn` y, si Google falla, hace lo que toca. Nunca lanza. */
export async function conGoogle<T>(deps: CalendarioDeps, businessId: string, fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn() };
  } catch (e) {
    return { ok: false, ...(await manejarFallo(deps, businessId, e)) };
  }
}

export async function manejarFallo(deps: CalendarioDeps, businessId: string, e: unknown): Promise<{ desconectada: boolean; error: string }> {
  const error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  if (e instanceof PermisoRetirado) {
    await marcarDesconectada(deps.sql, businessId, 'permiso', TEXTO_PERMISO);
    await anotarError(deps.sql, businessId, error);
    return { desconectada: true, error };
  }
  if (e instanceof CalendarioNoExiste) {
    await marcarDesconectada(deps.sql, businessId, 'calendario_borrado', TEXTO_CALENDARIO_BORRADO);
    await anotarError(deps.sql, businessId, error);
    return { desconectada: true, error };
  }
  deps.onError?.(e);
  await anotarError(deps.sql, businessId, error);
  return { desconectada: false, error };
}

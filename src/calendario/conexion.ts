// =============================================================================
// Conectar, desconectar y el estado de Google Calendar (Fase 7 · 7.2 y 7.4)
// =============================================================================
//   · empezarConexion (PG-04): un `state` de un solo uso (solo su hash en la
//     base) y PKCE; devuelve la página de Google. El negocio sale de la
//     SESIÓN que lo pide (PC-02) y vuelve con el state, nunca por la URL.
//   · terminarConexion: canjea el código, crea «Citas · Negocio» en SU
//     cuenta (o reutiliza el de antes si sigue ahí, PG-08), guarda las
//     credenciales cifradas (D-115), copia las citas futuras (PG-07), pide
//     los avisos de Google (si hay https) y lee lo ocupado (PG-05).
//   · desconectar (PG-08): deja de copiar, retira el permiso y NO borra nada
//     de Google: «Citas · …» se queda con lo que tenía.
//   · estadoGoogle: lo que ven el portal (conectar, desconectar, estado,
//     PG-05, avisos) y el panel (además, el último error y la cola).
//   · ocupado (PG-05): lo «ocupado» del calendario principal, sin lo de todo
//     el día, y el aviso si pisa una cita ya reservada (no se anula).
//   · responderBorrados (PG-06): cancelar las paradas por borrado en masa o
//     volver a ponerlas en Google.
// =============================================================================

import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { cancelarCitaManual } from '../citas/manual.js';
import { utcToLocal } from '../core/time.js';
import {
  avisosAbiertos,
  borradasEnEspera,
  citasConOcupadoEncima,
  conexionCaducada,
  crearConexionPendiente,
  encolar,
  encolarFuturas,
  estadoDeLaCola,
  guardarBloquearOcupado,
  guardarConexion,
  leerBloquearOcupado,
  leerIntegracion,
  marcarDesconectada,
  ponerConfig,
  reemplazarOcupado,
  resolverAvisosDeTipo,
  usarConexionPendiente,
  vaciarOcupado,
  zonaDelNegocio,
  type AvisoCalendario,
  type MotivoDesconexion,
} from '../db/calendario.js';
import { sha256 } from '../db/widget.js';
import { inTenant } from '../db/tenant.js';
import { procesarCola } from './copiar.js';
import type { CalendarioDeps } from './deps.js';
import { abrirEspejo, cifrarCredenciales, conGoogle, credencialesDe, espejoCon, type EspejoAbierto } from './espejo.js';
import { AVISO_PG11, cuandoEs, nombreDelCalendario } from './textos.js';

const b64url = (b: Buffer) => b.toString('base64url');

/** PG-05: cuántos días adelante se mira lo ocupado. */
export const DIAS_OCUPADO = 56;

export class GoogleNoDisponible extends Error {
  constructor() {
    super('Google Calendar no está configurado en este servidor');
    this.name = 'GoogleNoDisponible';
  }
}

/** PG-04: la página de Google donde el negocio da permiso. */
export async function empezarConexion(deps: CalendarioDeps, businessId: string, quien: string, ahora = new Date()): Promise<string> {
  const state = b64url(randomBytes(32));
  const verificador = b64url(randomBytes(48));
  const codeChallenge = b64url(createHash('sha256').update(verificador).digest());
  await crearConexionPendiente(deps.sql, businessId, { state, verificador, quien, ahora });
  return deps.google.oauth.urlDeAutorizacion({ state, codeChallenge, redirectUri: deps.google.redirectUri });
}

export type ResultadoConexion = { ok: true; businessId: string } | { ok: false; motivo: 'enlace' | 'caducada' | 'google' };

/** Al volver de Google con el código. */
export async function terminarConexion(deps: CalendarioDeps, p: { code: string; state: string }, ahora = new Date()): Promise<ResultadoConexion> {
  const pendiente = await usarConexionPendiente(deps.sql, p.state, ahora);
  if (!pendiente) return { ok: false, motivo: (await conexionCaducada(deps.sql, p.state, ahora)) ? 'caducada' : 'enlace' };
  const { businessId } = pendiente;
  try {
    const cred = await deps.google.oauth.canjearCodigo({ code: p.code, codeVerifier: pendiente.verificador, redirectUri: deps.google.redirectUri });
    const espejo = espejoCon(deps, businessId, cred);
    const antes = await leerIntegracion(deps.sql, businessId);
    const [n] = await inTenant(deps.sql, businessId, (tx) => tx<{ nombre: string; timezone: string }[]>`
      select nombre, timezone from public.businesses where id = ${businessId}::uuid`);
    // PG-08: al reconectar con la misma cuenta, el calendario de antes sigue valiendo.
    const anterior = antes?.config.calendarioId;
    const mismo = anterior ? await espejo.existeCalendario(anterior).catch(() => false) : false;
    const calendarioId = mismo && anterior ? anterior : await espejo.crearCalendario(nombreDelCalendario(n!.nombre), n!.timezone);
    await guardarConexion(deps.sql, businessId, { credenciales: cifrarCredenciales(deps, businessId, cred), calendarioId, mismoCalendario: mismo });
    // Desde aquí, lo que cambie en Google es un cambio de verdad: lo de antes no cuenta.
    const { syncToken } = await espejo.cambios(calendarioId, null);
    await ponerConfig(deps.sql, businessId, { syncToken });
    await encolarFuturas(deps.sql, businessId); // PG-07 (y PG-08 al reconectar: las que falten)
    const abierto = await abrirEspejo(deps, businessId);
    if (abierto) {
      await vigilar(deps, businessId, abierto);
      await refrescarOcupado(deps, businessId);
    }
    // Copiar puede tardar si hay muchas: sigue después de responder.
    const copiar = procesarCola(deps, businessId, { vueltas: 40 });
    if (deps.segundoPlano) deps.segundoPlano(copiar);
    else await copiar;
    return { ok: true, businessId };
  } catch (e) {
    deps.onError?.(e);
    return { ok: false, motivo: 'google' };
  }
}

/** D-117: pide a Google que avise de cada cambio (solo con https). */
export async function vigilar(deps: CalendarioDeps, businessId: string, abierto: EspejoAbierto): Promise<void> {
  const url = deps.google.avisosUrl;
  if (!url) return;
  const anterior = abierto.integracion.config.canal;
  if (anterior && new Date(anterior.expira).getTime() - Date.now() > 24 * 3_600_000) return;
  const token = b64url(randomBytes(24));
  const r = await conGoogle(deps, businessId, async () => {
    if (anterior) await abierto.espejo.dejarDeVigilar(anterior).catch(() => undefined);
    return abierto.espejo.vigilar(abierto.calendarioId, { id: randomUUID(), token, url });
  });
  if (r.ok) {
    await ponerConfig(deps.sql, businessId, { canal: { id: r.valor.id, resourceId: r.valor.resourceId, tokenHash: sha256(token), expira: r.valor.expira.toISOString() } });
  }
}

/** PG-08: desconectar a propósito. «Citas · …» se queda en su Google. */
export async function desconectar(deps: CalendarioDeps, businessId: string, quien: Extract<MotivoDesconexion, 'negocio' | 'mariana'>): Promise<void> {
  const i = await leerIntegracion(deps.sql, businessId);
  if (!i || i.estado !== 'conectada') return;
  try {
    const cred = credencialesDe(deps, i);
    if (i.config.canal) await espejoCon(deps, businessId, cred).dejarDeVigilar(i.config.canal).catch(() => undefined);
    await deps.google.oauth.revocar(cred);
  } catch (e) {
    deps.onError?.(e);
  }
  await marcarDesconectada(deps.sql, businessId, quien, null);
  await inTenant(deps.sql, businessId, (tx) => tx`
    update public.integrations set credenciales = null
     where business_id = ${businessId}::uuid and tipo = 'google_calendar'`);
}

// -----------------------------------------------------------------------------
// PG-05: lo ocupado en Google
// -----------------------------------------------------------------------------

/** Lo de todo el día (00:00 a 00:00 del negocio) no bloquea (PG-05). */
function esDeTodoElDia(i: { desde: Date; hasta: Date }, timezone: string): boolean {
  const d = utcToLocal(i.desde, timezone);
  const h = utcToLocal(i.hasta, timezone);
  return d.hora === '00:00' && h.hora === '00:00';
}

/** Rehace lo ocupado del negocio (si tiene PG-05 encendido) y avisa si pisa una cita. Nunca lanza. */
export async function refrescarOcupado(deps: CalendarioDeps, businessId: string): Promise<void> {
  if (!(await leerBloquearOcupado(deps.sql, businessId))) {
    await vaciarOcupado(deps.sql, businessId);
    return;
  }
  const abierto = await abrirEspejo(deps, businessId).catch(() => null);
  if (!abierto) return;
  const timezone = await zonaDelNegocio(deps.sql, businessId);
  const desde = new Date();
  const r = await conGoogle(deps, businessId, () => abierto.espejo.ocupado(desde, new Date(desde.getTime() + DIAS_OCUPADO * 86_400_000)));
  if (!r.ok) return;
  await reemplazarOcupado(deps.sql, businessId, r.valor.filter((i) => !esDeTodoElDia(i, timezone)));
  await ponerConfig(deps.sql, businessId, { ocupadoAt: new Date().toISOString() });
  // Una cita ya reservada no se anula: se avisa, una vez por cita.
  const pisadas = await citasConOcupadoEncima(deps.sql, businessId);
  if (pisadas.length === 0) return;
  await inTenant(deps.sql, businessId, async (tx) => {
    for (const c of pisadas) {
      await tx`
        insert into public.calendario_avisos (business_id, tipo, texto, appointment_id)
        select ${businessId}::uuid, 'ocupado_encima',
               ${`Tienes algo ocupado en tu Google encima de la cita de ${c.profesional} del ${cuandoEs(c.inicio, timezone)}. La cita sigue en pie: si no puede ser, cámbiala o cancélala desde tu agenda.`},
               ${c.id}::uuid
         where not exists (select 1 from public.calendario_avisos
                            where business_id = ${businessId}::uuid and tipo = 'ocupado_encima' and appointment_id = ${c.id}::uuid)`;
    }
  });
}

/** PG-05 desde el portal: encender o apagar, y leer lo ocupado en seguida. */
export async function cambiarBloquearOcupado(deps: CalendarioDeps, businessId: string, activo: boolean): Promise<void> {
  await guardarBloquearOcupado(deps.sql, businessId, activo);
  await refrescarOcupado(deps, businessId);
}

// -----------------------------------------------------------------------------
// PG-06: las borradas en masa, paradas
// -----------------------------------------------------------------------------

/** Cancelarlas (con su email) o volver a ponerlas en Google. */
export async function responderBorrados(deps: CalendarioDeps, businessId: string, cancelar: boolean): Promise<number> {
  const ids = await borradasEnEspera(deps.sql, businessId);
  for (const id of ids) {
    if (cancelar) {
      await cancelarCitaManual(deps, businessId, id, { desde: 'google_calendar' });
    } else {
      await inTenant(deps.sql, businessId, async (tx) => {
        await tx`update public.calendario_entradas set borrada_en_google_at = null where business_id = ${businessId}::uuid and appointment_id = ${id}::uuid`;
        await encolar(tx, businessId, id);
      });
    }
  }
  await inTenant(deps.sql, businessId, (tx) => resolverAvisosDeTipo(tx, businessId, 'borrados_en_masa'));
  return ids.length;
}

// -----------------------------------------------------------------------------
// Lo que ven el portal y el panel
// -----------------------------------------------------------------------------

export interface EstadoGoogle {
  /** El servidor tiene las claves de Google. */
  disponible: boolean;
  estado: 'sin_conectar' | 'conectada' | 'desconectada';
  conectadaAt: string | null;
  desconexion: MotivoDesconexion | null;
  calendario: string | null;
  bloquearOcupado: boolean;
  /** PG-11: lo que el portal explica antes de conectar y mientras está conectado. */
  aviso: string;
  avisos: { id: string; tipo: AvisoCalendario['tipo']; texto: string; creado: string }[];
  /** PG-06: las paradas por borrado en masa. */
  borradosEnEspera: { id: string; cuando: string; profesional: string; servicio: string }[];
  /** Solo el panel (PG-04). */
  ultimoError?: { texto: string; cuando: string } | null;
  cola?: { pendientes: number; atascadas: number };
  sincronizadaAt?: string | null;
}

export async function estadoGoogle(deps: Omit<CalendarioDeps, 'google'> & { google: CalendarioDeps['google'] | null }, businessId: string, ver: 'panel' | 'portal'): Promise<EstadoGoogle> {
  const i = await leerIntegracion(deps.sql, businessId);
  const [n] = await inTenant(deps.sql, businessId, (tx) => tx<{ nombre: string; timezone: string; bloquear: boolean }[]>`
    select nombre, timezone, google_bloquear_ocupado as bloquear from public.businesses where id = ${businessId}::uuid`);
  const espera = await borradasEnEspera(deps.sql, businessId);
  const detalles = espera.length === 0 ? [] : await inTenant(deps.sql, businessId, (tx) => tx<{ id: string; start_at: Date; profesional: string; servicio: string }[]>`
    select a.id, a.start_at, st.nombre as profesional, s.nombre as servicio
      from public.appointments a
      join public.staff st on st.business_id = a.business_id and st.id = a.staff_id
      join public.services s on s.business_id = a.business_id and s.id = a.service_id
     where a.business_id = ${businessId}::uuid and a.id = any(${espera}::uuid[])
     order by a.start_at`);
  const base: EstadoGoogle = {
    disponible: deps.google !== null,
    estado: !i ? 'sin_conectar' : i.estado,
    conectadaAt: i?.conectadaAt?.toISOString() ?? null,
    desconexion: i?.estado === 'desconectada' ? i.desconexionMotivo : null,
    calendario: i?.config.calendarioId ? nombreDelCalendario(n?.nombre ?? '') : null,
    bloquearOcupado: n?.bloquear ?? false,
    aviso: AVISO_PG11,
    avisos: (await avisosAbiertos(deps.sql, businessId)).map((a) => ({ id: a.id, tipo: a.tipo, texto: a.texto, creado: a.creadoAt.toISOString() })),
    borradosEnEspera: detalles.map((d) => ({ id: d.id, cuando: cuandoEs(d.start_at, n?.timezone ?? 'Europe/Madrid'), profesional: d.profesional, servicio: d.servicio })),
  };
  if (ver === 'portal') return base;
  return {
    ...base,
    ultimoError: i?.ultimoError ? { texto: i.ultimoError, cuando: i.ultimoErrorAt?.toISOString() ?? '' } : null,
    cola: await estadoDeLaCola(deps.sql, businessId),
    sincronizadaAt: i?.sincronizadaAt?.toISOString() ?? null,
  };
}

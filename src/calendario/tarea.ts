// =============================================================================
// La pasada de Google Calendar (Fase 7 · 7.3): cada 15 minutos y con cada aviso
// =============================================================================
// La misma tarea programada que los recordatorios (pg_cron llama a
// POST /api/tareas/recordatorios cada 15 minutos) hace, para cada negocio con
// Google conectado:
//
//   1. vacía la cola (lo que no se pudo copiar en seguida, PG-08);
//   2. lee lo cambiado en Google, por si se perdió un aviso (PG-06, PG-10);
//   3. rehace lo ocupado si tiene PG-05 encendido;
//   4. renueva el canal de avisos si caduca en menos de un día (D-117).
//
// Un negocio que falla no para a los demás. Nunca lanza.
//
// `avisoDeGoogle` es lo que hace la ruta pública de los avisos: Google dice
// «algo cambió» (sin decir qué) y aquí se lee y se aplica.
// =============================================================================

import { timingSafeEqual } from 'node:crypto';

import { negociosConectados, negocioDelCanal } from '../db/calendario.js';
import { sha256 } from '../db/widget.js';
import { procesarCola } from './copiar.js';
import type { CalendarioDeps } from './deps.js';
import { abrirEspejo } from './espejo.js';
import { refrescarOcupado, vigilar } from './conexion.js';
import { sincronizarDesdeGoogle } from './vuelta.js';

export interface ResumenPasadaGoogle {
  negocios: number;
  copiadas: number;
  fallidas: number;
  canceladas: number;
  movidas: number;
  devueltas: number;
}

/** Lo de un negocio: vuelta de Google primero (no pisar lo que cambió allí), copia después. */
export async function pasadaDeNegocio(deps: CalendarioDeps, businessId: string, completa = true): Promise<Omit<ResumenPasadaGoogle, 'negocios'>> {
  const vuelta = await sincronizarDesdeGoogle(deps, businessId);
  const copia = await procesarCola(deps, businessId);
  if (completa) {
    await refrescarOcupado(deps, businessId);
    const abierto = await abrirEspejo(deps, businessId).catch(() => null);
    if (abierto) await vigilar(deps, businessId, abierto);
  }
  return {
    copiadas: copia.copiadas,
    fallidas: copia.fallidas,
    canceladas: vuelta?.canceladas ?? 0,
    movidas: vuelta?.movidas ?? 0,
    devueltas: vuelta?.devueltas ?? 0,
  };
}

export async function pasadaGoogle(deps: CalendarioDeps): Promise<ResumenPasadaGoogle> {
  const total: ResumenPasadaGoogle = { negocios: 0, copiadas: 0, fallidas: 0, canceladas: 0, movidas: 0, devueltas: 0 };
  for (const businessId of await negociosConectados(deps.sql)) {
    try {
      const r = await pasadaDeNegocio(deps, businessId);
      total.negocios += 1;
      total.copiadas += r.copiadas;
      total.fallidas += r.fallidas;
      total.canceladas += r.canceladas;
      total.movidas += r.movidas;
      total.devueltas += r.devueltas;
    } catch (e) {
      deps.onError?.(e);
    }
  }
  return total;
}

function mismo(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * D-117: Google avisa de un cambio. Devuelve el negocio si el canal y su
 * token son buenos (el trabajo sigue en segundo plano), o null.
 */
export async function avisoDeGoogle(deps: CalendarioDeps, canalId: string, token: string): Promise<string | null> {
  const c = await negocioDelCanal(deps.sql, canalId);
  if (!c || !token || !mismo(sha256(token), c.tokenHash)) return null;
  const trabajo = pasadaDeNegocio(deps, c.businessId, false);
  if (deps.segundoPlano) deps.segundoPlano(trabajo);
  else await trabajo;
  return c.businessId;
}

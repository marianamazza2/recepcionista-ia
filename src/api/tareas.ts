// =============================================================================
// Las tareas programadas: POST /api/tareas/recordatorios (Fase 6 · 6.2)
// =============================================================================
// La llama la nube cada 15 minutos (pg_cron + pg_net de Supabase, D- de la
// Fase 6; ver `npm run recordatorios -- --programar`) con el secreto
// TAREAS_SECRET en la cabecera Authorization: Bearer …. Sin secreto
// configurado, la ruta no existe (503); con uno equivocado, 401. Nadie de
// fuera puede disparar envíos.
//
// Es idempotente: si se llama dos veces seguidas, la segunda no manda nada
// (lo garantiza la base, email_messages_un_recordatorio_por_hora).
// =============================================================================

import { timingSafeEqual } from 'node:crypto';

import { enviarRecordatorios } from '../citas/recordatorios.js';
import { json } from './http.js';
import type { ApiDeps } from './app.js';

function mismoSecreto(dado: string, esperado: string): boolean {
  const a = Buffer.from(dado);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function tareaRecordatorios(deps: ApiDeps, req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'metodo_no_permitido' }, 405);
  const secreto = deps.tareasSecret?.trim();
  if (!secreto) return json({ error: 'no_disponible' }, 503);
  const dado = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]?.trim() ?? '';
  if (!dado || !mismoSecreto(dado, secreto)) return json({ error: 'no_autorizado' }, 401);
  const resumen = await enviarRecordatorios(
    { sql: deps.sql, email: deps.email, baseUrl: deps.baseUrl, ...(deps.onError ? { onError: deps.onError } : {}) },
    deps.now ? deps.now() : new Date(),
  );
  return json(resumen, 200);
}

// =============================================================================
// Las rutas de la API en un solo punto de entrada (Fases 3 y 4)
// =============================================================================
// Fase 4: /api/admin/… es el panel interno (admin/rutas.ts), con su propia
// autenticación (PI-01). Fase 9: /api/portal/… es el portal del cliente
// (portal/rutas.ts), con la suya (PC-11) y el negocio siempre de la sesión.
// Las rutas del widget no cambian.
// Fase 6: /api/tareas/recordatorios, la tarea que manda los recordatorios
// (tareas.ts), protegida con su propio secreto.
// Fase 7: /api/google/avisos, donde Google avisa de que algo cambió en el
// calendario de un negocio (D-117; se comprueba el token del canal). Y
// después de cada petición que puede cambiar citas (todo lo que no es GET),
// lo que quedó en la cola de Google Calendar se copia en seguida, en segundo
// plano (D-113): la respuesta no espera a Google.
// (Request, contexto) => Promise<Response>. El servidor local la usa tal cual;
// en Vercel, cada ruta será una función que llama al handler correspondiente
// (ver docs/DECISIONES.md, Fase 3).
// =============================================================================

import { empujarCola } from '../calendario/copiar.js';
import type { CalendarioDeps } from '../calendario/deps.js';
import { avisoDeGoogle } from '../calendario/tarea.js';
import { createAdminApi, type AdminDeps } from './admin/rutas.js';
import { createPortalApi } from './portal/rutas.js';
import { paginaCita } from './cita.js';
import { tareaRecordatorios } from './tareas.js';
import { ipDeCabeceras, json, preflight } from './http.js';
import { chat, historial, widgetConfig, type Contexto } from './widget.js';

export interface ApiDeps extends AdminDeps {
  /** Fase 6: el secreto de /api/tareas/… (TAREAS_SECRET). Sin él, esas rutas responden 503. */
  tareasSecret?: string;
}

export function createApi(deps: ApiDeps): (req: Request, ctx?: Partial<Contexto>) => Promise<Response> {
  const admin = createAdminApi(deps);
  const portal = createPortalApi(deps);
  const calDeps: CalendarioDeps | null = deps.google
    ? { sql: deps.sql, email: deps.email, baseUrl: deps.baseUrl, google: deps.google, ...(deps.onError ? { onError: deps.onError } : {}), ...(deps.segundoPlano ? { segundoPlano: deps.segundoPlano } : {}) }
    : null;
  const atender = rutas(deps, admin, portal, calDeps);
  return async (req, ctx = {}) => {
    const res = await atender(req, ctx);
    // D-113: copiar en seguida lo que haya cambiado (sin hacer esperar a nadie).
    if (calDeps && req.method !== 'GET' && req.method !== 'OPTIONS') {
      const p = empujarCola(calDeps);
      if (deps.segundoPlano) deps.segundoPlano(p);
      else void p;
    }
    return res;
  };
}

function rutas(
  deps: ApiDeps,
  admin: ReturnType<typeof createAdminApi>,
  portal: ReturnType<typeof createPortalApi>,
  calDeps: CalendarioDeps | null,
): (req: Request, ctx: Partial<Contexto>) => Promise<Response> {
  return async (req, ctx) => {
    const { pathname } = new URL(req.url);
    const ip = ctx.ip !== undefined ? ctx.ip : ipDeCabeceras(req);

    if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) return admin(req, { ip });
    // Fase 9: el portal del cliente, con su propia sesión (PC-11).
    if (pathname === '/api/portal' || pathname.startsWith('/api/portal/')) return portal(req, { ip });

    if (pathname === '/api/widget/config' || pathname === '/api/chat' || pathname === '/api/chat/historial') {
      if (req.method === 'OPTIONS') return preflight(req);
      if (pathname === '/api/widget/config' && req.method === 'GET') return widgetConfig(deps, req);
      if (pathname === '/api/chat' && req.method === 'POST') return chat(deps, req, { ip });
      if (pathname === '/api/chat/historial' && req.method === 'GET') return historial(deps, req);
      return json({ error: 'metodo_no_permitido' }, 405);
    }

    if (pathname === '/api/tareas/recordatorios') return tareaRecordatorios(deps, req);

    // D-117: Google avisa (sin decir qué cambió). 200 siempre: si no, Google reintenta.
    if (pathname === '/api/google/avisos') {
      if (req.method !== 'POST') return json({ error: 'metodo_no_permitido' }, 405);
      const estado = req.headers.get('x-goog-resource-state') ?? '';
      const canal = req.headers.get('x-goog-channel-id') ?? '';
      const token = req.headers.get('x-goog-channel-token') ?? '';
      if (calDeps && estado !== 'sync' && canal && canal.length <= 200 && token.length <= 200) {
        await avisoDeGoogle(calDeps, canal, token).catch((e) => deps.onError?.(e));
      }
      return new Response(null, { status: 200 });
    }

    const cita = /^\/cita\/([^/]+)\/?$/.exec(pathname);
    if (cita) {
      return paginaCita({ sql: deps.sql, ...(deps.now ? { now: deps.now } : {}), ...(deps.onError ? { onError: deps.onError } : {}) }, req, decodeURIComponent(cita[1]!));
    }

    return json({ error: 'no_encontrado' }, 404);
  };
}

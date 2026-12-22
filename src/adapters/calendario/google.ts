// =============================================================================
// CalendarioEspejo con la API de Google Calendar (Fase 7 · 7.2)
// =============================================================================
// La API REST v3 con fetch, sin dependencias (src/AGENTS.md: dependencias
// mínimas). Solo esto sabe de códigos HTTP de Google; fuera salen errores
// tipados (types.ts).
//
// Permisos (D-116), los dos NO sensibles:
//   · calendar.app.created — crear el calendario de Tiqsi y escribir SOLO en
//     él (ni ve ni toca el resto de calendarios de la cuenta);
//   · calendar.freebusy — solo libre/ocupado del calendario principal (PG-05),
//     sin títulos.
// Se piden los dos al conectar: así encender PG-05 después no obliga a
// volver a conectar.
//
// Credenciales: el accessToken dura una hora; al caducar (o con un 401) se
// renueva con el refreshToken y se guarda con `alRenovar` (cifrado, D-115).
// Si Google ya no acepta el refreshToken (invalid_grant), PermisoRetirado.
// =============================================================================

import {
  CalendarioNoExiste,
  PermisoRetirado,
  SyncTokenCaducado,
  type CalendarioEspejo,
  type Cambios,
  type Canal,
  type CredencialesGoogle,
  type EntradaCalendario,
  type EventoLeido,
  type FabricaEspejo,
  type Intervalo,
  type OAuthGoogle,
} from './types.js';

export const PERMISOS_GOOGLE = [
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.freebusy',
] as const;

const API = 'https://www.googleapis.com/calendar/v3';
const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOCAR = 'https://oauth2.googleapis.com/revoke';

/** Margen para renovar antes de que caduque de verdad. */
const MARGEN_RENOVAR_MS = 60_000;

export interface ClienteGoogle {
  clientId: string;
  clientSecret: string;
  /** Para los tests. De serie, el fetch global. */
  fetch?: typeof fetch;
}

/** Google contestó con un error que no es de permiso: se reintenta más tarde (PG-08). */
export class ErrorDeGoogle extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErrorDeGoogle';
  }
}

async function leerError(r: Response): Promise<string> {
  try {
    const j = (await r.json()) as { error?: { message?: string } | string; error_description?: string };
    if (typeof j.error === 'string') return `${j.error}${j.error_description ? `: ${j.error_description}` : ''}`;
    return j.error?.message ?? `HTTP ${r.status}`;
  } catch {
    return `HTTP ${r.status}`;
  }
}

async function pedirToken(cliente: ClienteGoogle, cuerpo: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string; scope?: string }> {
  const f = cliente.fetch ?? fetch;
  const r = await f(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cliente.clientId, client_secret: cliente.clientSecret, ...cuerpo }).toString(),
  });
  if (!r.ok) {
    const motivo = await leerError(r);
    if (r.status === 400 && /invalid_grant|unauthorized_client/.test(motivo)) throw new PermisoRetirado(`Google no acepta el permiso: ${motivo}`);
    throw new ErrorDeGoogle(r.status, `Token de Google: ${motivo}`);
  }
  return (await r.json()) as { access_token: string; expires_in: number; refresh_token?: string; scope?: string };
}

export function oauthGoogle(cliente: ClienteGoogle): OAuthGoogle {
  return {
    urlDeAutorizacion({ state, codeChallenge, redirectUri }) {
      const q = new URLSearchParams({
        client_id: cliente.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: PERMISOS_GOOGLE.join(' '),
        // offline + consent: Google da siempre un refreshToken (también al reconectar).
        access_type: 'offline',
        prompt: 'consent',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
      return `${AUTORIZAR}?${q.toString()}`;
    },
    async canjearCodigo({ code, codeVerifier, redirectUri }) {
      const t = await pedirToken(cliente, { code, code_verifier: codeVerifier, redirect_uri: redirectUri, grant_type: 'authorization_code' });
      if (!t.refresh_token) throw new ErrorDeGoogle(400, 'Google no devolvió un permiso duradero (refresh token)');
      // Con el consentimiento por partes, el negocio puede desmarcar un permiso:
      // sin el de crear el calendario no hay nada que hacer.
      if (t.scope && !t.scope.split(' ').includes(PERMISOS_GOOGLE[0])) throw new PermisoRetirado('Falta el permiso para crear el calendario de Tiqsi');
      return { accessToken: t.access_token, refreshToken: t.refresh_token, expiraAt: Date.now() + t.expires_in * 1000 };
    },
    async revocar(c) {
      const f = cliente.fetch ?? fetch;
      await f(`${REVOCAR}?${new URLSearchParams({ token: c.refreshToken }).toString()}`, { method: 'POST' }).catch(() => undefined);
    },
  };
}

interface EventoGoogle {
  id: string;
  status?: string;
  etag?: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

function aEventoLeido(e: EventoGoogle): EventoLeido {
  const fecha = (x?: { dateTime?: string; date?: string }) => (x?.dateTime ? new Date(x.dateTime) : null);
  return {
    id: e.id,
    borrado: e.status === 'cancelled',
    inicio: fecha(e.start),
    fin: fecha(e.end),
    titulo: e.summary ?? null,
    descripcion: e.description ?? null,
    etag: e.etag ?? null,
  };
}

/** Un CalendarioEspejo de Google con estas credenciales. */
export function fabricaGoogle(cliente: ClienteGoogle): FabricaEspejo {
  return (inicial, alRenovar) => {
    let cred: CredencialesGoogle = { ...inicial };
    const f = cliente.fetch ?? fetch;

    async function renovar(): Promise<void> {
      const t = await pedirToken(cliente, { refresh_token: cred.refreshToken, grant_type: 'refresh_token' });
      cred = { accessToken: t.access_token, refreshToken: t.refresh_token ?? cred.refreshToken, expiraAt: Date.now() + t.expires_in * 1000 };
      await alRenovar(cred);
    }

    /** Una llamada a la API; renueva el token si hace falta (una vez). */
    async function llamar(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response> {
      if (cred.expiraAt - MARGEN_RENOVAR_MS < Date.now()) await renovar();
      const hacer = () =>
        f(`${API}${ruta}`, {
          method: metodo,
          headers: { authorization: `Bearer ${cred.accessToken}`, ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}) },
          ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
        });
      let r = await hacer();
      if (r.status === 401) {
        await renovar();
        r = await hacer();
        if (r.status === 401) throw new PermisoRetirado('Google rechaza el permiso aun renovado');
      }
      return r;
    }

    async function fallo(r: Response, que: string): Promise<never> {
      const motivo = await leerError(r);
      if (r.status === 403 && /insufficient|forbidden|permission/i.test(motivo)) throw new PermisoRetirado(`${que}: ${motivo}`);
      throw new ErrorDeGoogle(r.status, `${que}: ${motivo}`);
    }

    function cuerpoDe(e: EntradaCalendario) {
      return {
        id: e.id,
        status: 'confirmed',
        summary: e.titulo,
        description: e.descripcion,
        start: { dateTime: e.inicio.toISOString(), timeZone: e.zona },
        end: { dateTime: e.fin.toISOString(), timeZone: e.zona },
        // Sin invitados ni recordatorios propios: es un espejo (fuera de alcance mandar invitaciones, PW-18).
        reminders: { useDefault: true },
        guestsCanModify: false,
      };
    }

    const cal = (id: string) => `/calendars/${encodeURIComponent(id)}`;

    const espejo: CalendarioEspejo = {
      async crearCalendario(nombre, zona) {
        const r = await llamar('POST', '/calendars', { summary: nombre, timeZone: zona, description: 'Las citas de Tiqsi. Se rellena solo.' });
        if (!r.ok) return fallo(r, 'Crear el calendario');
        return ((await r.json()) as { id: string }).id;
      },

      async existeCalendario(calendarioId) {
        const r = await llamar('GET', cal(calendarioId));
        if (r.ok) return true;
        if (r.status === 404 || r.status === 403 || r.status === 410) return false;
        return fallo(r, 'Leer el calendario');
      },

      async guardarEntrada(calendarioId, e) {
        // Crear con el id de la cita: si ya existe (también borrada), Google
        // da 409 y se reescribe entera (PUT la devuelve a «confirmada»).
        let r = await llamar('POST', `${cal(calendarioId)}/events`, cuerpoDe(e));
        if (r.status === 409) r = await llamar('PUT', `${cal(calendarioId)}/events/${e.id}`, cuerpoDe(e));
        if (r.status === 404 || r.status === 410) {
          // ¿Es la entrada o el calendario lo que no está?
          if (!(await espejo.existeCalendario(calendarioId))) throw new CalendarioNoExiste();
        }
        if (!r.ok) return fallo(r, 'Guardar la entrada');
        return { etag: ((await r.json()) as EventoGoogle).etag ?? null };
      },

      async borrarEntrada(calendarioId, eventoId) {
        const r = await llamar('DELETE', `${cal(calendarioId)}/events/${eventoId}`);
        if (r.ok || r.status === 410) return;
        if (r.status === 404) {
          if (!(await espejo.existeCalendario(calendarioId))) throw new CalendarioNoExiste();
          return;
        }
        return fallo(r, 'Borrar la entrada');
      },

      async cambios(calendarioId, syncToken) {
        const eventos: EventoLeido[] = [];
        let pagina: string | undefined;
        for (;;) {
          const q = new URLSearchParams({ showDeleted: 'true', maxResults: '250' });
          if (syncToken) q.set('syncToken', syncToken);
          if (pagina) q.set('pageToken', pagina);
          const r = await llamar('GET', `${cal(calendarioId)}/events?${q.toString()}`);
          if (r.status === 410) throw new SyncTokenCaducado();
          if (r.status === 404) throw new CalendarioNoExiste();
          if (!r.ok) return fallo(r, 'Leer los cambios');
          const j = (await r.json()) as { items?: EventoGoogle[]; nextPageToken?: string; nextSyncToken?: string };
          for (const e of j.items ?? []) eventos.push(aEventoLeido(e));
          if (j.nextPageToken) {
            pagina = j.nextPageToken;
            continue;
          }
          if (!j.nextSyncToken) throw new ErrorDeGoogle(500, 'Google no devolvió el sync token');
          return { eventos, syncToken: j.nextSyncToken } satisfies Cambios;
        }
      },

      async ocupado(desde, hasta) {
        const r = await llamar('POST', '/freeBusy', { timeMin: desde.toISOString(), timeMax: hasta.toISOString(), items: [{ id: 'primary' }] });
        if (!r.ok) return fallo(r, 'Leer lo ocupado');
        const j = (await r.json()) as { calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason?: string }[] }> };
        const primario = j.calendars?.primary;
        if (primario?.errors?.length) throw new ErrorDeGoogle(500, `Lo ocupado: ${primario.errors.map((e) => e.reason).join(', ')}`);
        return (primario?.busy ?? []).map((b): Intervalo => ({ desde: new Date(b.start), hasta: new Date(b.end) }));
      },

      async vigilar(calendarioId, canal) {
        const r = await llamar('POST', `${cal(calendarioId)}/events/watch`, { id: canal.id, type: 'web_hook', address: canal.url, token: canal.token });
        if (!r.ok) return fallo(r, 'Pedir los avisos');
        const j = (await r.json()) as { resourceId: string; expiration?: string };
        return { id: canal.id, resourceId: j.resourceId, expira: new Date(Number(j.expiration ?? Date.now() + 7 * 86_400_000)) } satisfies Canal;
      },

      async dejarDeVigilar(canal) {
        const r = await llamar('POST', '/channels/stop', { id: canal.id, resourceId: canal.resourceId });
        if (r.ok || r.status === 404) return;
        return fallo(r, 'Dejar de pedir los avisos');
      },
    };
    return espejo;
  };
}

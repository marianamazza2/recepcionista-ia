// =============================================================================
// Lo que necesita la copia a Google Calendar (Fase 7) y de dónde sale
// =============================================================================
// GoogleDeps se arma una vez (googleDesdeEnv) y viaja con las demás
// dependencias de la API. Sin las tres claves de Google en .env (o en
// Vercel), es null: la sección dice «no disponible», no se encola nada y todo
// funciona como antes (DoD 10).
//
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET  el cliente «Tiqsi» de Google Cloud
//   INTEGRACIONES_CLAVE                     32 bytes en base64: cifra las credenciales (D-115)
//   GOOGLE_FALSO=1                          (solo local) el Google falso en memoria, sin cuenta
//
// La dirección de vuelta es la del portal + /api/portal/google/vuelta, y
// tiene que estar registrada en Google tal cual (21/12: localhost:4312 y
// recepcionista-ia-api.vercel.app). Los avisos de Google (push) solo se
// piden con una dirección https (en la nube): en local manda la tarea o el
// botón «Sincronizar ahora».
// =============================================================================

import type { Sql } from 'postgres';

import { GoogleFalso } from '../adapters/calendario/falso.js';
import { fabricaGoogle, oauthGoogle } from '../adapters/calendario/google.js';
import type { FabricaEspejo, OAuthGoogle } from '../adapters/calendario/types.js';
import type { EmailProvider } from '../adapters/email/types.js';
import { claveDeIntegraciones } from './cifrado.js';

export interface GoogleDeps {
  oauth: OAuthGoogle;
  fabrica: FabricaEspejo;
  /** INTEGRACIONES_CLAVE, ya comprobada (32 bytes). */
  clave: Buffer;
  /** La dirección de vuelta registrada en Google. */
  redirectUri: string;
  /** Dónde avisa Google de los cambios (https). Sin ella, no se piden avisos. */
  avisosUrl?: string;
  /** Para el enlace de la descripción de cada entrada (PG-09). */
  portalUrl: string;
  /** Solo con el Google falso: para que los tests y la demo lo manejen. */
  falso?: GoogleFalso;
}

export interface CalendarioDeps {
  sql: Sql;
  email: EmailProvider;
  baseUrl: string;
  google: GoogleDeps;
  onError?: (e: unknown) => void;
  /** Lo que sigue después de responder (Vercel: waitUntil). */
  segundoPlano?: (p: Promise<unknown>) => void;
}

/** Con el Google falso: para los tests y `GOOGLE_FALSO=1 npm run dev`. */
export function googleFalso(p: { portalUrl: string; clave?: Buffer; falso?: GoogleFalso }): GoogleDeps {
  const falso = p.falso ?? new GoogleFalso();
  return {
    oauth: falso.oauth,
    fabrica: falso.fabrica,
    clave: p.clave ?? Buffer.alloc(32, 7),
    redirectUri: `${p.portalUrl.replace(/\/+$/, '')}/api/portal/google/vuelta`,
    portalUrl: p.portalUrl,
    falso,
  };
}

export function googleDesdeEnv(portalUrl: string, env: NodeJS.ProcessEnv = process.env): GoogleDeps | null {
  const base = portalUrl.replace(/\/+$/, '');
  const claveTexto = env.INTEGRACIONES_CLAVE?.trim();
  if (env.GOOGLE_FALSO === '1') {
    return googleFalso({ portalUrl: base, ...(claveTexto ? { clave: claveDeIntegraciones(claveTexto) } : {}) });
  }
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !claveTexto) return null;
  const cliente = { clientId, clientSecret };
  return {
    oauth: oauthGoogle(cliente),
    fabrica: fabricaGoogle(cliente),
    clave: claveDeIntegraciones(claveTexto),
    redirectUri: `${base}/api/portal/google/vuelta`,
    ...(base.startsWith('https://') ? { avisosUrl: `${base}/api/google/avisos` } : {}),
    portalUrl: base,
  };
}

/**
 * Deja seguir una promesa después de responder. En Vercel (Fluid Compute)
 * usa el waitUntil de la plataforma (el mismo que @vercel/functions, sin la
 * dependencia); en local, simplemente sigue. Los errores van a `onError`.
 */
export function enSegundoPlano(onError: (e: unknown) => void = () => {}): (p: Promise<unknown>) => void {
  return (p) => {
    const seguro = p.catch(onError);
    const contexto = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined>)[
      Symbol.for('@vercel/request-context')
    ]?.get?.();
    contexto?.waitUntil?.(seguro);
  };
}

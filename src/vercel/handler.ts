// =============================================================================
// La función de Vercel (Fase 3 · PW-08): la demo publicada
// =============================================================================
// Una sola función atiende todas las rutas del servidor del widget
// (/api/widget/config, /api/chat, /api/chat/historial, /cita/:token) con el
// mismo createApi que `npm run dev`. widget.js y la web de la demo son
// archivos estáticos (los arma src/cli/build-vercel.ts).
//
// Variables (en el proyecto de Vercel, nunca en el repo):
//   DATABASE_URL       Supabase por el pooler en modo transacción (6543)
//   ANTHROPIC_API_KEY  la clave de la API (nunca se muestra)
//   PUBLIC_API_URL     la URL pública de esta función, para el enlace del email
//   SUPABASE_PROJECT_REF, SUPABASE_ANON_KEY  las cuentas del panel (Fase 4,
//                      PI-01). Sin ellas, /api/admin responde 503.
//   AGENT_*            opcionales, como en local
//   RESEND_API_KEY, EMAIL_DOMINIO  Fase 6 (PN-09): el proveedor de email real.
//                      Sin ellas, el de prueba (el email sale en los logs).
//   TAREAS_SECRET      Fase 6: el secreto de /api/tareas/recordatorios (lo
//                      llama pg_cron cada 15 minutos). Sin él, la ruta da 503.
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, INTEGRACIONES_CLAVE  Fase 7: Google
//                      Calendar. Sin las tres, la sección dice «no disponible»
//                      y no se copia nada. Lo que va después de responder
//                      (copiar a Google) sigue con waitUntil (Fluid Compute).
//
// Email: emailDesdeEnv (src/adapters/email/index.ts) elige Resend o el de prueba.
//
// La IP sale de x-forwarded-for, que en Vercel pone la plataforma.
// La conexión y el cliente se crean en la primera petición y se reutilizan
// mientras la instancia siga viva.
// =============================================================================

import type { IncomingMessage, ServerResponse } from 'node:http';

import { emailDesdeEnv } from '../adapters/email/index.js';
import { authPanelDesdeEnv } from '../api/admin/auth.js';
import { createApi } from '../api/app.js';
import { enSegundoPlano, googleDesdeEnv } from '../calendario/deps.js';
import { aRequest, enviar } from '../api/node.js';
import { tituladorConIA } from '../alta/agente.js';
import { lectorDesdeEnv } from '../conocimiento/leer.js';
import { anthropicModelClient, settingsFromEnv } from '../core/agent.js';
import { createSql } from '../db/client.js';

let api: ReturnType<typeof createApi> | null = null;

function publicUrl(): string {
  const url = process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!url) throw new Error('Falta PUBLIC_API_URL en las variables del proyecto de Vercel');
  return url;
}

function crearApi(): ReturnType<typeof createApi> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('Falta ANTHROPIC_API_KEY en las variables del proyecto de Vercel');
  const settings = settingsFromEnv();
  const model = anthropicModelClient(settings);
  return createApi({
    // Pocas conexiones: el pooler de Supabase reparte; varias peticiones
    // pueden compartir instancia (Fluid Compute).
    sql: createSql(undefined, { max: 5, idle_timeout: 20 }),
    model,
    // PC-17: el título de los chats del portal, con un modelo pequeño.
    titulador: tituladorConIA(model),
    // Fase 5: leer documentos al subirlos, con más tiempo de espera.
    lector: lectorDesdeEnv(settings),
    settings,
    // PN-09: Resend si están sus variables; si no, el de prueba (va al log).
    email: emailDesdeEnv(),
    ...(process.env.TAREAS_SECRET?.trim() ? { tareasSecret: process.env.TAREAS_SECRET.trim() } : {}),
    baseUrl: publicUrl(),
    auth: authPanelDesdeEnv(),
    google: googleDesdeEnv(publicUrl()),
    segundoPlano: enSegundoPlano((e) => console.error(`[error] ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`)),
    onError: (e) => console.error(`[error] ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`),
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    api ??= crearApi();
    await enviar(res, await api(aRequest(req, publicUrl())));
  } catch (e) {
    console.error(`[error] ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"error":"no_disponible"}');
  }
}

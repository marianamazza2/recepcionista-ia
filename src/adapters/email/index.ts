// =============================================================================
// Qué proveedor de email se usa (Fase 6 · 6.5, PN-09)
// =============================================================================
// Con RESEND_API_KEY y EMAIL_DOMINIO en el entorno, Resend (los emails llegan
// de verdad). Sin ellas, el de prueba (no envía nada; los emails salen en la
// consola), como hasta ahora: los tests y el local no cambian.
// =============================================================================

import { EmailDePrueba } from './prueba.js';
import { EmailResend } from './resend.js';
import type { EmailProvider } from './types.js';

export function emailDesdeEnv(env: NodeJS.ProcessEnv = process.env): EmailProvider {
  const apiKey = env.RESEND_API_KEY?.trim();
  const dominio = env.EMAIL_DOMINIO?.trim().toLowerCase();
  if (apiKey && dominio) {
    const buzon = env.EMAIL_BUZON?.trim();
    return new EmailResend({ apiKey, dominio, ...(buzon ? { buzon } : {}) });
  }
  return new EmailDePrueba();
}

// =============================================================================
// Proveedor de email real: Resend (Fase 6 · 6.5, PN-09, PC-15)
// =============================================================================
// Decidido por Mariana el 09/12/2026 (PN-09):
//   · A, de serie: el email sale como «Nombre del negocio <citas@DOMINIO>»,
//     con DOMINIO el de MAZZMKT (EMAIL_DOMINIO, verificado una vez en Resend:
//     SPF, DKIM y DMARC), y «responder a» el email del negocio, para que las
//     respuestas de la clienta le lleguen a él.
//   · B, si el negocio lo pidió: sale de su dominio propio (verificado en
//     Resend por quien tiene acceso a ese dominio). Si Resend lo rechaza (el
//     dominio dejó de estar verificado), se manda otra vez con el de serie:
//     la clienta recibe su email igual.
//
// Llama a la API HTTP de Resend con fetch: sin dependencias. La clave
// (RESEND_API_KEY) la pone Mariana en .env y en Vercel; nunca en el código.
// `enviar` lanza si el envío falla: quien llama marca el email `fallido`.
// =============================================================================

import type { EmailEnviado, EmailProvider, EmailSaliente } from './types.js';

export interface OpcionesResend {
  apiKey: string;
  /** El dominio de MAZZMKT verificado en Resend (p. ej. avisos.mazzmkt.com). */
  dominio: string;
  /** Lo que va antes de la @ (de serie, «citas»). */
  buzon?: string;
  /** Para los tests. */
  fetch?: typeof fetch;
  url?: string;
}

export class ErrorResend extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
  ) {
    super(`Resend respondió ${status}: ${mensaje}`);
    this.name = 'ErrorResend';
  }
}

/** El nombre que se ve, sin lo que rompería la cabecera From. */
export function nombreRemitente(nombre: string): string {
  const limpio = nombre.replace(/[\r\n"<>\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return limpio || 'Recepcionista';
}

export class EmailResend implements EmailProvider {
  readonly nombre = 'resend';
  private readonly fetch: typeof fetch;
  private readonly url: string;
  private readonly buzon: string;

  constructor(private readonly opts: OpcionesResend) {
    this.fetch = opts.fetch ?? fetch;
    this.url = opts.url ?? 'https://api.resend.com/emails';
    this.buzon = opts.buzon ?? 'citas';
  }

  async enviar(email: EmailSaliente): Promise<EmailEnviado> {
    if (email.dominio && email.dominio !== this.opts.dominio) {
      try {
        return await this.post(email, email.dominio);
      } catch (e) {
        // B → A: un dominio propio que Resend no acepta (no verificado) no
        // puede dejar a la clienta sin su email.
        if (e instanceof ErrorResend && (e.status === 403 || e.status === 422)) return this.post(email, this.opts.dominio);
        throw e;
      }
    }
    return this.post(email, this.opts.dominio);
  }

  private async post(email: EmailSaliente, dominio: string): Promise<EmailEnviado> {
    const cuerpo = {
      from: `"${nombreRemitente(email.remitente)}" <${this.buzon}@${dominio}>`,
      to: [email.para],
      subject: email.asunto,
      text: email.texto,
      ...(email.responderA ? { reply_to: email.responderA } : {}),
      ...(email.adjuntos?.length
        ? {
            attachments: email.adjuntos.map((a) => ({
              filename: a.nombre,
              content: Buffer.from(a.contenido, 'utf8').toString('base64'),
              content_type: a.tipo,
            })),
          }
        : {}),
    };
    const r = await this.fetch(this.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.opts.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const texto = await r.text();
    if (!r.ok) throw new ErrorResend(r.status, texto.slice(0, 300));
    let id: string | undefined;
    try {
      id = (JSON.parse(texto) as { id?: string }).id;
    } catch {
      id = undefined;
    }
    return { estado: 'enviado', ...(id ? { proveedorId: id } : {}) };
  }
}

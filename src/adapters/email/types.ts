// =============================================================================
// EmailProvider — el contrato del envío de emails (PW-18, 13/11/2026)
// =============================================================================
// Quien manda la confirmación o el código (src/citas/confirmacion.ts,
// src/citas/codigo.ts) no sabe qué proveedor hay detrás. De momento solo
// había el de prueba (prueba.ts), que no envía nada. Fase 6 (PN-09): el real
// es Resend (resend.ts); cuál se usa lo decide emailDesdeEnv (index.ts).
//
// PN-09: el remitente que se ve es el nombre del negocio; `responderA` es el
// email del negocio (las respuestas le llegan a él) y `dominio`, su dominio
// propio si lo pidió y está verificado (si no, el de MAZZMKT).
//
// `enviar` lanza si el envío falla; el llamador marca el email como `fallido`
// y la cita sigue valiendo.
// =============================================================================

export interface Adjunto {
  /** Nombre del archivo, p. ej. "cita.ics". */
  nombre: string;
  /** Tipo MIME, p. ej. "text/calendar". */
  tipo: string;
  contenido: string;
}

export interface EmailSaliente {
  para: string;
  /** Nombre que se ve como remitente: el del negocio (PW-18). */
  remitente: string;
  asunto: string;
  texto: string;
  adjuntos?: Adjunto[];
  /** PN-09: el email del negocio, para que las respuestas le lleguen a él. */
  responderA?: string;
  /** PN-09 (B): el dominio propio del negocio, si lo tiene verificado. */
  dominio?: string;
}

export interface EmailEnviado {
  /** 'prueba' si el proveedor no lo mandó de verdad. */
  estado: 'enviado' | 'prueba';
  /** Id del mensaje en el proveedor, si lo da. */
  proveedorId?: string;
}

export interface EmailProvider {
  /** Se guarda en email_messages.proveedor. */
  readonly nombre: string;
  enviar(email: EmailSaliente): Promise<EmailEnviado>;
}

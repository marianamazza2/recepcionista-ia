// =============================================================================
// Cifrar las credenciales de una integración (Fase 7 · 7.2, D-115)
// =============================================================================
// integrations.credenciales va SIEMPRE cifrado (maestro §5.5, DoD 9): AES-256-GCM
// con INTEGRACIONES_CLAVE (32 bytes en base64, .env y Vercel; la escribe
// Mariana). Formato: `v1:<iv>:<etiqueta>:<cifrado>`, todo en base64. GCM
// también comprueba que nadie lo cambió: si alguien toca un byte, o la clave
// no es la misma, descifrar falla.
//
// El negocio va como «dato asociado»: unas credenciales copiadas a la fila
// de otro negocio no se descifran (aislamiento también aquí).
// =============================================================================

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export class ClaveNoValida extends Error {
  constructor() {
    super('INTEGRACIONES_CLAVE tiene que ser 32 bytes en base64 (openssl rand -base64 32)');
    this.name = 'ClaveNoValida';
  }
}

/** La clave de .env, comprobada. */
export function claveDeIntegraciones(base64: string): Buffer {
  const clave = Buffer.from(base64.trim(), 'base64');
  if (clave.length !== 32) throw new ClaveNoValida();
  return clave;
}

export function cifrar(clave: Buffer, businessId: string, texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave, iv);
  c.setAAD(Buffer.from(businessId));
  const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), cifrado.toString('base64')].join(':');
}

export function descifrar(clave: Buffer, businessId: string, guardado: string): string {
  const [version, iv, etiqueta, cifrado] = guardado.split(':');
  if (version !== 'v1' || !iv || !etiqueta || cifrado === undefined) throw new Error('Credenciales con un formato desconocido');
  const d = createDecipheriv('aes-256-gcm', clave, Buffer.from(iv, 'base64'));
  d.setAAD(Buffer.from(businessId));
  d.setAuthTag(Buffer.from(etiqueta, 'base64'));
  return Buffer.concat([d.update(Buffer.from(cifrado, 'base64')), d.final()]).toString('utf8');
}

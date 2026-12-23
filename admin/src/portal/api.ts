// =============================================================================
// Cliente de la API del portal (Fase 9 · 9.4)
// =============================================================================
// El portal solo habla con nuestra API (/api/portal/…), en el mismo origen.
// Su sesión NO es la del panel: es un token propio del portal (PC-11) que se
// guarda en sessionStorage (se pierde al cerrar la pestaña) y viaja en
// `Authorization`, nunca en una cookie (sin CSRF). Un 401 devuelve a "Entrar".
//
// El negocio no viaja NUNCA en la dirección: sale de la sesión en el servidor
// (PC-02). Por eso los caminos de aquí son 'negocio/…', sin ningún id.
// =============================================================================

import { cuerpoDe } from '../cuerpo';
import { ErrorApi } from '../error-api';
import type { GuiaVista } from './guia';

export interface SesionPortal {
  sessionToken: string;
  email: string;
  negocio: { id: string; nombre: string; estado: 'activo' | 'pausado' | 'trial' };
  alta: EstadoAlta;
  /** PC-23: qué guía había visto al entrar. Falta en las sesiones de antes. */
  guia?: GuiaVista;
}

/** PC-18: qué secciones del alta están hechas y cuáles faltan. */
export interface EstadoAlta {
  seccion: number;
  terminada: boolean;
  hechas: string[];
  faltan: string[];
}

/** PC-17: un chat del historial. */
export interface ChatResumido {
  id: string;
  titulo: string;
  actualizado: string;
  /** El último mensaje, en una línea (la línea gris de la búsqueda del móvil). */
  ultimo: string | null;
}

export interface Historial {
  chats: ChatResumido[];
  /** PC-19: «Buenas tardes, Clínica Aurora. ¿En qué te puedo ayudar?», con la hora del negocio. */
  saludo: string;
  alta: EstadoAlta;
  /** PC-23: qué recorridos de la guía ya terminó o saltó esta cuenta. */
  guia: GuiaVista;
  negocio: SesionPortal['negocio'];
  email: string;
}

/** PC-24: lo que cuenta el Inicio, ya en la hora del negocio. */
export interface InicioDia {
  ahora: { fecha: string; hora: string };
  cierre: { fecha: string; hora: string } | null;
  desdeElCierre: { id: string; clienta: string; servicio: string; cita: { fecha: string; hora: string }; reservada: { fecha: string; hora: string } }[];
  hoy: { id: string; hora: string; horaFin: string; pasada: boolean; siguiente: boolean; clienta: string; servicio: string; profesional: string; orden: number }[];
  esperan: { id: string; nombre: string | null; telefono: string; motivo: string; cuando: { fecha: string; hora: string }; haceMin: number }[];
  semana: { reservas: number; conLocalCerrado: number; conversaciones: number };
}

const CLAVE = 'recepcionista-portal:sesion';

export function sesionGuardada(): SesionPortal | null {
  try {
    const s = sessionStorage.getItem(CLAVE);
    return s ? (JSON.parse(s) as SesionPortal) : null;
  } catch {
    return null;
  }
}

let sesion: SesionPortal | null = sesionGuardada();
let caducada = false;
const oyentes = new Set<(s: SesionPortal | null) => void>();

export function sesionCaducada(): boolean {
  return caducada;
}

export function alCambiarSesion(f: (s: SesionPortal | null) => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

export function guardarSesion(s: SesionPortal | null): void {
  try {
    if (s) sessionStorage.setItem(CLAVE, JSON.stringify(s));
    else sessionStorage.removeItem(CLAVE);
  } catch {
    // Sin almacenamiento, la sesión vive solo en memoria.
  }
  sesion = s;
  for (const f of oyentes) f(s);
}

// La MISMA clase que el panel (admin/src/error-api.ts): así `mensajeDe()`
// reconoce el error y se enseña la frase que mandó la API, no la genérica.
export { ErrorApi } from '../error-api';

async function crudo(metodo: string, ruta: string, body?: unknown, token?: string): Promise<Response> {
  // Fase 5: un archivo (Documentos) va en binario; lo demás, en JSON.
  const c = cuerpoDe(body);
  const headers: Record<string, string> = { ...c.headers };
  if (token) headers.authorization = `Bearer ${token}`;
  return fetch(`/api/portal/${ruta}`, { method: metodo, headers, credentials: 'omit', ...(c.body !== undefined ? { body: c.body } : {}) });
}

async function leer<T>(r: Response): Promise<T> {
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new ErrorApi(r.status, typeof j.mensaje === 'string' ? j.mensaje : 'No se ha podido completar. Inténtalo de nuevo.', j);
  return j as T;
}

/** Sin sesión todavía: abrir el enlace de invitación (PC-02). */
export async function abrirInvitacion(token: string): Promise<{ negocio: string; email: string; codigoEstado: string }> {
  return leer(await crudo('POST', 'invitacion', { token }));
}

/** Sin sesión todavía: con el código del email y una contraseña, la cuenta. */
export async function crearCuenta(token: string, codigo: string, password: string): Promise<void> {
  const s = await leer<SesionPortal>(await crudo('POST', 'cuenta', { token, codigo, password }));
  caducada = false;
  guardarSesion(s);
}

export async function entrar(email: string, password: string): Promise<void> {
  const s = await leer<SesionPortal>(await crudo('POST', 'sesion', { email, password }));
  caducada = false;
  guardarSesion(s);
}

/** PC-34: manda un código a ese email. Contesta igual tenga cuenta o no. */
export async function pedirRecuperar(email: string): Promise<void> {
  await leer(await crudo('POST', 'recuperar', { email }));
}

/** PC-34: con el código, la contraseña nueva; y entra. */
export async function cambiarPassword(email: string, codigo: string, password: string): Promise<void> {
  const s = await leer<SesionPortal>(await crudo('POST', 'recuperar/cambiar', { email, codigo, password }));
  caducada = false;
  guardarSesion(s);
}

export async function salir(): Promise<void> {
  const t = sesion?.sessionToken;
  guardarSesion(null);
  caducada = false;
  if (t) await crudo('POST', 'salir', {}, t).catch(() => undefined);
}

export async function api<T>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', ruta: string, body?: unknown): Promise<T> {
  const r = await crudo(metodo, ruta, body, sesion?.sessionToken);
  if (r.status === 401) {
    if (sesion) caducada = true; // la segunda que falla a la vez ya no encuentra sesión: no borra el aviso
    guardarSesion(null);
    throw new ErrorApi(401, 'Tu sesión ha caducado. Vuelve a entrar.');
  }
  return leer<T>(r);
}

export interface MensajeChat {
  rol: 'cliente' | 'asistente';
  texto: string;
  /** PC-21: los archivos que iban con el mensaje. */
  adjuntos?: AdjuntoChat[];
  /** PC-03: el resumen que se enseñó con este mensaje. */
  resumen?: Resumen | null;
  /** Lo que se guardó justo antes de este mensaje (nombres de herramienta). */
  guardado?: string[];
}

/** PC-21: un archivo del chat (imagen o PDF). */
export interface AdjuntoChat {
  id: string;
  nombre: string;
  tipo: string;
}

/**
 * PC-21: sube un archivo (en binario, no en JSON) y devuelve su id para
 * mandarlo después con el mensaje. El tipo lo comprueba el servidor en los bytes.
 */
export async function subirAdjunto(datos: Blob, nombre: string): Promise<AdjuntoChat & { bytes: number }> {
  const r = await fetch('/api/portal/adjuntos', {
    method: 'POST',
    headers: { 'content-type': datos.type || 'application/octet-stream', 'x-nombre': encodeURIComponent(nombre), ...(sesion ? { authorization: `Bearer ${sesion.sessionToken}` } : {}) },
    credentials: 'omit',
    body: datos,
  });
  if (r.status === 401) {
    if (sesion) caducada = true; // la segunda que falla a la vez ya no encuentra sesión: no borra el aviso
    guardarSesion(null);
    throw new ErrorApi(401, 'Tu sesión ha caducado. Vuelve a entrar.');
  }
  return leer(r);
}

/**
 * PC-21: el archivo para enseñarlo. Va con la sesión en la cabecera (una
 * <img src> no la mandaría), así que se pide y se enseña como URL local.
 */
export async function urlDeAdjunto(id: string): Promise<string> {
  const r = await fetch(`/api/portal/adjuntos/${id}`, { headers: sesion ? { authorization: `Bearer ${sesion.sessionToken}` } : {}, credentials: 'omit' });
  if (!r.ok) throw new ErrorApi(r.status, 'No se ha podido abrir el archivo.');
  return URL.createObjectURL(await r.blob());
}

/** El bloque que el chat devuelve para confirmar antes de guardar (PC-03). */
export interface Resumen {
  /** Los de antes del portal nuevo no lo tienen: se ven, pero sin botones. */
  id?: string;
  seccion: string;
  titulo: string;
  lineas: { etiqueta: string; valor: string }[];
  tabla?: { columnas: string[]; filas: string[][] };
}

export interface RespuestaChat {
  respuesta: string;
  resumen: Resumen | null;
  guardado: string[];
  altaTerminada: boolean;
  seccion: number;
  faltan: string[];
  modo: 'alta' | 'portal';
  chat: { id: string; titulo: string };
  aviso?: string;
}

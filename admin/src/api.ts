// =============================================================================
// Cliente de la API del panel (Fase 4 · 4.3)
// =============================================================================
// El panel solo habla con nuestra API (/api/admin/…), en el mismo origen. La
// sesión de Supabase Auth (token de acceso y de renovación) se guarda en
// sessionStorage: se pierde al cerrar la pestaña. Si una petición da 401, se
// intenta renovar una vez; si no, vuelta a "Entrar", con un aviso de que la
// sesión caducó y el email ya puesto (aceptación Fase 4, caso 74).
// =============================================================================

import { cuerpoDe } from './cuerpo.js';
import { ErrorApi } from './error-api.js';

export interface Sesion {
  accessToken: string;
  refreshToken: string;
  email: string;
}

const CLAVE = 'recepcionista-panel:sesion';

export function sesionGuardada(): Sesion | null {
  try {
    const s = sessionStorage.getItem(CLAVE);
    return s ? (JSON.parse(s) as Sesion) : null;
  } catch {
    return null;
  }
}

function guardar(s: Sesion | null): void {
  try {
    if (s) sessionStorage.setItem(CLAVE, JSON.stringify(s));
    else sessionStorage.removeItem(CLAVE);
  } catch {
    // Sin almacenamiento la sesión vive solo en memoria.
  }
  sesion = s;
  for (const f of oyentes) f(s);
}

let sesion: Sesion | null = sesionGuardada();
/** Email de la sesión que caducó, para avisarlo en "Entrar" (caso 74). */
let caducada: string | null = null;

export function sesionCaducada(): string | null {
  return caducada;
}
const oyentes = new Set<(s: Sesion | null) => void>();

export function alCambiarSesion(f: (s: Sesion | null) => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

// Lo comparten el panel y el portal (admin/src/error-api.ts).
export { ErrorApi } from './error-api.js';

async function crudo(metodo: string, ruta: string, body?: unknown, token?: string): Promise<Response> {
  // Fase 5: un archivo (Documentos) va en binario; lo demás, en JSON.
  const c = cuerpoDe(body);
  const headers: Record<string, string> = { ...c.headers };
  if (token) headers.authorization = `Bearer ${token}`;
  return fetch(`/api/admin/${ruta}`, { method: metodo, headers, credentials: 'omit', ...(c.body !== undefined ? { body: c.body } : {}) });
}

async function leer<T>(r: Response): Promise<T> {
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new ErrorApi(r.status, typeof j.mensaje === 'string' ? j.mensaje : 'No se ha podido completar. Inténtalo de nuevo.', j);
  return j as T;
}

export async function entrar(email: string, password: string): Promise<void> {
  const s = await leer<Sesion>(await crudo('POST', 'sesion', { email, password }));
  caducada = null;
  guardar({ accessToken: s.accessToken, refreshToken: s.refreshToken, email: s.email });
}

export function salir(): void {
  caducada = null;
  guardar(null);
}

let renovando: Promise<boolean> | null = null;

async function renovar(): Promise<boolean> {
  const actual = sesion;
  if (!actual) return false;
  renovando ??= (async () => {
    try {
      const r = await crudo('POST', 'sesion/renovar', { refreshToken: actual.refreshToken });
      if (!r.ok) return false;
      const s = (await r.json()) as Sesion;
      guardar({ accessToken: s.accessToken, refreshToken: s.refreshToken, email: s.email });
      return true;
    } catch {
      return false;
    } finally {
      renovando = null;
    }
  })();
  return renovando;
}

export async function api<T>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', ruta: string, body?: unknown): Promise<T> {
  let r = await crudo(metodo, ruta, body, sesion?.accessToken);
  if (r.status === 401 && (await renovar())) r = await crudo(metodo, ruta, body, sesion?.accessToken);
  if (r.status === 401) {
    caducada = sesion?.email ?? null;
    guardar(null);
    throw new ErrorApi(401, 'Tu sesión ha caducado. Vuelve a entrar.');
  }
  return leer<T>(r);
}

// -----------------------------------------------------------------------------
// Tipos de lo que devuelve la API (src/api/README.md)
// -----------------------------------------------------------------------------

export type Estado = 'activo' | 'pausado' | 'trial';

/** PI-21: una cita que un festivo, una ausencia o un horario nuevo dejan fuera. */
export interface CitaAfectada {
  id: string;
  fecha: string;
  hora: string;
  clienta: string;
  servicio: string;
  profesional: string;
}
/** RGPD (PL-10): una cita que se cancela si se borra a la clienta. */
export interface CitaPorVenir {
  id: string;
  fecha: string;
  hora: string;
  servicio: string;
  profesional: string;
}
export interface ClientaEncontrada {
  id: string;
  nombre: string | null;
  telefono: string;
  email: string | null;
  citas: number;
  porVenir: CitaPorVenir[];
}
/** RGPD (PL-01, PL-05, PL-06, PL-07): GET privacidad. */
export interface PrivacidadNegocio {
  timezone: string;
  contratoFirmadoEl: string | null;
  /** PL-07: el texto para su web. null = todavía no se ha cargado. */
  texto: string | null;
  totalAccesos: number;
  accesos: { id: string; cuando: string; persona: string; origen: 'panel' | 'base'; motivo: string | null; conversacion: { empezo: string; clienta: string | null; prueba: boolean } }[];
  borrados: { id: string; cuando: string; origen: 'portal' | 'panel' | 'comando'; hechoPor: string | null; citas: number }[];
}
export interface Falta {
  codigo: string;
  texto: string;
}

export interface NegocioResumen {
  id: string;
  nombre: string;
  slug: string;
  estado: Estado;
  loQueFalta: Falta[];
  derivacionesPendientes: number;
}

export interface Servicio {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracionMin: number;
  bufferMin: number;
  precio: number | null;
  precioVisible: boolean;
  activo: boolean;
  citasFuturas: number;
}

export interface Profesional {
  id: string;
  nombre: string;
  activo: boolean;
  servicioIds: string[];
  citasFuturas: number;
  /** PC-27: su puesto por orden de alta, que decide su color. */
  orden: number;
}

export interface Tramo {
  staffId: string | null;
  weekday: number;
  apertura: string;
  cierre: string;
}

export interface Festivo {
  id: string;
  staffId: string | null;
  motivo: string | null;
  fechaDesde: string;
  fechaHasta: string;
  horaDesde: string | null;
  horaHasta: string | null;
  diaEntero: boolean;
}

/** PC-06: una profesional trabaja un día concreto fuera de su horario. */
export interface TurnoSuelto {
  id: string;
  staffId: string;
  fecha: string;
  apertura: string;
  cierre: string;
  motivo: string | null;
}

export interface Pregunta {
  id: string;
  pregunta: string;
  respuesta: string;
  orden: number;
}

export interface Negocio {
  id: string;
  nombre: string;
  slug: string;
  estado: Estado;
  sector: string | null;
  timezone: string;
  direccion: string | null;
  telefonoHumano: string | null;
  tonoDeVoz: string | null;
  mensajeBienvenida: string | null;
  widgetKey: string;
  widgetJs: string;
  /** PL-01: 'AAAA-MM-DD'. Solo se cambia en el panel. */
  contratoFirmadoEl: string | null;
  reglas: {
    antelacionMinHoras: number;
    intervaloHuecosMin: number;
    margenDentroHorario: boolean;
    asignacionProfesional: 'preguntar' | 'automatica';
    politicaCancelacion: string | null;
    cancelacionModo: 'informar' | 'bloquear';
    cancelacionPlazoHoras: number;
  };
  /** PC-09: `topeMensualUsd` solo llega en el panel; en el portal no viene. */
  chat: { dominios: string[]; color: string; logo: string | null; privacidadUrl: string | null; topeMensualUsd?: number; topePortalUsd?: number };
  /** Fase 6 (PN-01, PN-02, PN-09). `dominioRemitente` solo llega en el panel. */
  recordatorios: { activos: boolean; horasAntes: number; emailNegocio: string | null; dominioRemitente?: string | null };
  servicios: Servicio[];
  profesionales: Profesional[];
  horario: Tramo[];
  /** PI-19: los días de la semana que cada profesional no trabaja. */
  diasLibres: { staffId: string; weekday: number }[];
  festivos: Festivo[];
  /** PC-06: los de hoy en adelante. */
  turnosSueltos: TurnoSuelto[];
  preguntas: Pregunta[];
  loQueFalta: Falta[];
  /** PI-22: la huella de cada sección; se manda al guardarla para no pisar lo que guardó otra persona. */
  versiones: {
    datos: string;
    reglas: string;
    chat: string;
    contrato: string;
    recordatorios: string;
    servicios: Record<string, string>;
    profesionales: Record<string, string>;
    preguntas: Record<string, string>;
    horario: Record<string, string>;
  };
}

export interface Clienta {
  nombre: string | null;
  telefono: string;
  /** PA-17: lo que la identifica; la agenda lo trae (el visor todavía no). */
  email?: string | null;
}

export interface ConversacionResumen {
  id: string;
  creada: string;
  ultimoMensaje: string;
  canal: string;
  estado: 'activa' | 'escalada' | 'cerrada';
  prueba: boolean;
  clienta: Clienta | null;
  mensajes: number;
  costeUsd: number;
  derivaciones: number;
  derivacionesPendientes: number;
}

export type Linea =
  | { tipo: 'clienta'; fecha: string; texto: string }
  | { tipo: 'asistente'; fecha: string; texto: string; respuestaFija: string | null }
  | { tipo: 'herramienta'; fecha: string; nombre: string; entrada: unknown; resultado: unknown; error: boolean };

export interface ConversacionDetalle extends Omit<ConversacionResumen, 'mensajes' | 'derivaciones' | 'derivacionesPendientes'> {
  lineas: Linea[];
  derivaciones: { id: string; motivo: string | null; resuelta: boolean; creada: string; resueltaAt: string | null }[];
  tokens: number;
}

export interface Derivacion {
  id: string;
  conversationId: string;
  /** Solo el código, sin el resumen (PL-12). */
  motivo: string | null;
  creada: string;
  prueba: boolean;
  clienta: Clienta | null;
}

export interface CitaAgenda {
  id: string;
  horaInicio: string;
  horaFin: string;
  estado: 'confirmada' | 'cancelada' | 'completada' | 'no_show';
  origen: 'agente' | 'manual' | 'externo';
  servicio: string;
  profesional: string;
  staffId: string;
  orden: number;
  clienta: Clienta;
  notas: string | null;
  /** Fase 7 (PG-06): se canceló borrando su entrada en Google Calendar. */
  canceladaDesde: 'google_calendar' | null;
}

/** PC-16: un tramo trabajado ese día, para dibujar la columna. */
export interface TramoAgenda {
  staffId: string;
  desde: string;
  hasta: string;
  /** Sale de un turno suelto (PC-06). */
  suelto: boolean;
}

export interface DiaAgenda {
  fecha: string;
  tramos: TramoAgenda[];
  citas: CitaAgenda[];
  /** PG-05: lo ocupado en Google ese día, sin títulos; solo con «bloquear lo ocupado» encendido. */
  ocupado: { desde: string; hasta: string }[];
}

/** Fase 7: Google Calendar del negocio (src/calendario/conexion.ts · estadoGoogle). */
export interface EstadoGoogle {
  disponible: boolean;
  estado: 'sin_conectar' | 'conectada' | 'desconectada';
  conectadaAt: string | null;
  desconexion: 'negocio' | 'mariana' | 'permiso' | 'calendario_borrado' | null;
  calendario: string | null;
  bloquearOcupado: boolean;
  aviso: string;
  avisos: { id: string; tipo: 'no_cabe' | 'ocupado_encima' | 'borrados_en_masa' | 'desconectada'; texto: string; creado: string }[];
  borradosEnEspera: { id: string; cuando: string; profesional: string; servicio: string }[];
  /** Solo el panel. */
  ultimoError?: { texto: string; cuando: string } | null;
  cola?: { pendientes: number; atascadas: number };
  sincronizadaAt?: string | null;
}

export interface Agenda {
  desde: string;
  dias: DiaAgenda[];
  profesionales: { id: string; nombre: string; orden: number }[];
  hoy: string;
  /** 'HH:MM' en el negocio, al pedirla. */
  ahora: string;
  timezone: string;
}

/** Fase 5 (PB-04, PB-01): un dato de un documento que no coincide con la configuración. */
export interface AvisoDeValor {
  valorId: string;
  que: string;
  documento: string;
  configuracion: string;
}

/** Fase 5: un documento de Configuración → Documentos (sin su texto). */
export interface Documento {
  id: string;
  tipo: 'pdf' | 'imagen' | 'texto';
  titulo: string;
  resumen: string | null;
  origen: 'portal' | 'panel' | 'chat';
  paginas: number;
  paginasIlegibles: number[];
  sinServicio: string[];
  creado: string;
  reemplazado: string | null;
  /** PB-04: «¿cuál es el correcto?». */
  preguntas: AvisoDeValor[];
  /** PB-01: la configuración cambió y el documento dice lo de antes. */
  viejos: AvisoDeValor[];
}

export interface Documentos {
  documentos: Documento[];
  usados: { documentos: number; paginas: number };
  limites: { documentos: number; paginas: number; bytes: number };
}

export interface InformeConsumo {
  businessId: string;
  negocio: string;
  mes: string;
  mensajes: number;
  conversaciones: number;
  citas: number;
  tokens: number;
  costeUsd: number;
  pruebas: { mensajes: number; conversaciones: number; citas: number; costeUsd: number };
  /** PC-14 / PC-22: el chat del portal, aparte, con su propio tope y su aviso al 80 %. */
  portal: { mensajes: number; conversaciones: number; costeUsd: number; topeUsd: number; fraccionTope: number | null; aviso: boolean };
  /** PB-07: preparar documentos al subirlos (lo paga MAZZMKT, fuera de los topes). */
  documentos: { leidos: number; costeUsd: number };
  /** PN-10: emails del mes (de ellos, recordatorios). Fuera del tope. */
  emails: { enviados: number; recordatorios: number };
  topeUsd: number;
  fraccionTope: number | null;
  aviso: boolean;
  modelosSinPrecio: string[];
}

export interface RespuestaChat {
  sessionToken: string | null;
  respuesta: string;
  escalada: boolean;
  nuevaConversacion: boolean;
  aviso?: string;
}

// =============================================================================
// CalendarioEspejo — el calendario del negocio como espejo de la agenda (Fase 7)
// =============================================================================
// D-112: Google Calendar NO es un BookingAdapter. La agenda sigue en nuestra
// base (huecos, reglas, solapes que impide Postgres, D-15/PC-05); el
// calendario del negocio es un espejo donde se copian las citas. Esta
// interfaz es todo lo que Tiqsi necesita de él:
//
//   · crear el calendario del local (PG-03, PG-04) y comprobar que sigue ahí;
//   · guardar una entrada (crear o poner al día: idempotente por su id) y
//     borrarla;
//   · leer lo que cambió desde la última vez (sync token, PG-06, PG-10);
//   · lo ocupado del calendario principal de la cuenta (PG-05);
//   · pedir avisos de cambios (push) y dejar de pedirlos.
//
// Dos implementaciones: google.ts (la API de Google con fetch) y falso.ts (en
// memoria, para los tests y la prueba con el navegador).
//
// Errores tipados (nunca códigos de Google fuera de google.ts):
//   · PermisoRetirado: el permiso ya no vale (lo retiró, cambió la
//     contraseña) → se desconecta y se avisa (PG-08).
//   · CalendarioNoExiste: borraron «Citas · …» entero → se desconecta, sin
//     cancelar nada (PG-06).
//   · SyncTokenCaducado: Google pide leerlo todo otra vez.
//   · Cualquier otro error: Google falla → se reintenta (PG-08).
// =============================================================================

/** Lo que va en una entrada de Google. Nunca datos de la clienta (PG-02, PG-09). */
export interface EntradaCalendario {
  /** El id de la entrada (base32hex, sale del id de la cita: D-114). */
  id: string;
  titulo: string;
  descripcion: string;
  inicio: Date;
  fin: Date;
  /** Zona del negocio (Europe/Madrid), para que Google la enseñe bien. */
  zona: string;
}

/** Una entrada tal como está ahora en Google. */
export interface EventoLeido {
  id: string;
  /** La borraron (o la borró Tiqsi). */
  borrado: boolean;
  inicio: Date | null;
  fin: Date | null;
  titulo: string | null;
  descripcion: string | null;
  etag: string | null;
}

export interface Cambios {
  eventos: EventoLeido[];
  /** Para la próxima vez: solo lo cambiado desde aquí. */
  syncToken: string;
}

export interface Intervalo {
  desde: Date;
  hasta: Date;
}

export interface Canal {
  id: string;
  resourceId: string;
  expira: Date;
}

export interface CalendarioEspejo {
  /** PG-04: crea «Citas · Estética Aurora» en la cuenta conectada. Devuelve su id. */
  crearCalendario(nombre: string, zona: string): Promise<string>;
  /** ¿Sigue existiendo y lo podemos tocar? (al reconectar se reutiliza, PG-08). */
  existeCalendario(calendarioId: string): Promise<boolean>;
  /** Crea la entrada o, si ya existe (también si estaba borrada), la deja como `e`. Devuelve su etag. */
  guardarEntrada(calendarioId: string, e: EntradaCalendario): Promise<{ etag: string | null }>;
  /** Idempotente: borrar una entrada que ya no está no falla. */
  borrarEntrada(calendarioId: string, eventoId: string): Promise<void>;
  /** Sin syncToken: todo (para empezar). Con él, solo lo cambiado. Incluye lo borrado. */
  cambios(calendarioId: string, syncToken: string | null): Promise<Cambios>;
  /** PG-05: lo «ocupado» del calendario PRINCIPAL de la cuenta (no el de Tiqsi). */
  ocupado(desde: Date, hasta: Date): Promise<Intervalo[]>;
  /** D-117: Google avisa a `url` de cada cambio del calendario. */
  vigilar(calendarioId: string, canal: { id: string; token: string; url: string }): Promise<Canal>;
  dejarDeVigilar(canal: { id: string; resourceId: string }): Promise<void>;
}

/** Lo que se guarda (cifrado, D-115) en integrations.credenciales. */
export interface CredencialesGoogle {
  accessToken: string;
  refreshToken: string;
  /** Milisegundos desde 1970 en los que caduca el accessToken. */
  expiraAt: number;
}

/** Conectar con Google (OAuth 2.0 con PKCE, D-115). */
export interface OAuthGoogle {
  /** La página de Google donde el negocio da permiso. */
  urlDeAutorizacion(p: { state: string; codeChallenge: string; redirectUri: string }): string;
  /** Al volver: el código por las credenciales. Lanza si Google no lo acepta. */
  canjearCodigo(p: { code: string; codeVerifier: string; redirectUri: string }): Promise<CredencialesGoogle>;
  /** Al desconectar a propósito: el permiso deja de valer (lo mejor que se pueda). */
  revocar(credenciales: CredencialesGoogle): Promise<void>;
}

/** Cómo se fabrica un espejo con unas credenciales; `alRenovar` guarda el accessToken nuevo. */
export type FabricaEspejo = (credenciales: CredencialesGoogle, alRenovar: (c: CredencialesGoogle) => Promise<void>) => CalendarioEspejo;

export class PermisoRetirado extends Error {
  constructor(message = 'Google ya no da permiso') {
    super(message);
    this.name = 'PermisoRetirado';
  }
}

export class CalendarioNoExiste extends Error {
  constructor(message = 'El calendario de Tiqsi ya no existe en esa cuenta') {
    super(message);
    this.name = 'CalendarioNoExiste';
  }
}

export class SyncTokenCaducado extends Error {
  constructor(message = 'Google pide leer el calendario entero otra vez') {
    super(message);
    this.name = 'SyncTokenCaducado';
  }
}

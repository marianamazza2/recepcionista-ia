// =============================================================================
// Un Google falso, en memoria (Fase 7 · 7.5)
// =============================================================================
// Para `npm test` y la prueba con el navegador (sin Google de verdad y sin
// coste). Hace lo mismo que google.ts y, además, deja hacer «como el negocio»
// lo que se hace en el móvil: borrar o mover una entrada, cambiarle el título,
// apuntar algo ocupado en su calendario principal, retirar el permiso o
// borrar el calendario entero. Y fallar a propósito (PG-08).
//
// Conectar: la «página de Google» devuelve directamente a la dirección de
// vuelta con un código válido, como si el negocio hubiera dado permiso.
// =============================================================================

import { randomBytes } from 'node:crypto';

import {
  CalendarioNoExiste,
  PermisoRetirado,
  SyncTokenCaducado,
  type CalendarioEspejo,
  type CredencialesGoogle,
  type EntradaCalendario,
  type EventoLeido,
  type FabricaEspejo,
  type Intervalo,
  type OAuthGoogle,
} from './types.js';

interface EventoFalso extends EntradaCalendario {
  borrado: boolean;
  etag: string;
  version: number;
}

interface CalendarioFalso {
  nombre: string;
  zona: string;
  eventos: Map<string, EventoFalso>;
}

export class GoogleFalso {
  readonly calendarios = new Map<string, CalendarioFalso>();
  /** PG-05: lo ocupado del calendario principal. */
  ocupadoPrincipal: Intervalo[] = [];
  /** Canales de avisos abiertos. */
  readonly canales = new Map<string, { calendarioId: string; resourceId: string; token: string; url: string }>();
  /** Cuántas llamadas fallan todavía (Google no responde). */
  fallosPendientes = 0;
  /** Si es true, todo lo que use el permiso da PermisoRetirado. */
  permisoRetirado = false;
  /** Llamadas que escriben (crear, guardar, borrar), para contar en los tests. */
  escrituras = 0;
  revocados = 0;
  /** Ids de sync token anteriores a este ya no valen (SyncTokenCaducado). */
  tokenMinimo = 0;
  private reloj = 0;
  private n = 0;

  /** OAuth falso: la «página de Google» vuelve sola con un código. */
  readonly oauth: OAuthGoogle = {
    urlDeAutorizacion: ({ state, redirectUri }) => `${redirectUri}?${new URLSearchParams({ code: `falso-${randomBytes(6).toString('hex')}`, state }).toString()}`,
    canjearCodigo: async ({ code }) => {
      if (!code.startsWith('falso-')) throw new PermisoRetirado('Código no válido');
      this.permisoRetirado = false;
      return { accessToken: `acceso-${code}`, refreshToken: `refresco-${code}`, expiraAt: Date.now() + 3_600_000 };
    },
    revocar: async () => {
      this.revocados += 1;
    },
  };

  /** El CalendarioEspejo con unas credenciales (todas valen mientras no se retire el permiso). */
  readonly fabrica: FabricaEspejo = (_credenciales: CredencialesGoogle) => this.espejo();

  private antes(): void {
    if (this.permisoRetirado) throw new PermisoRetirado();
    if (this.fallosPendientes > 0) {
      this.fallosPendientes -= 1;
      throw new Error('Google no responde (falso)');
    }
  }

  private cal(id: string): CalendarioFalso {
    const c = this.calendarios.get(id);
    if (!c) throw new CalendarioNoExiste();
    return c;
  }

  private tocar(e: EventoFalso): void {
    this.reloj += 1;
    e.version = this.reloj;
    e.etag = `"${this.reloj}"`;
  }

  espejo(): CalendarioEspejo {
    return {
      crearCalendario: async (nombre, zona) => {
        this.antes();
        this.escrituras += 1;
        this.n += 1;
        const id = `calendario-${this.n}@falso`;
        this.calendarios.set(id, { nombre, zona, eventos: new Map() });
        return id;
      },
      existeCalendario: async (id) => {
        this.antes();
        return this.calendarios.has(id);
      },
      guardarEntrada: async (calendarioId, e) => {
        this.antes();
        const c = this.cal(calendarioId);
        this.escrituras += 1;
        const ev: EventoFalso = { ...e, borrado: false, etag: '', version: 0 };
        this.tocar(ev);
        c.eventos.set(e.id, ev);
        return { etag: ev.etag };
      },
      borrarEntrada: async (calendarioId, eventoId) => {
        this.antes();
        const c = this.cal(calendarioId);
        const ev = c.eventos.get(eventoId);
        if (!ev || ev.borrado) return;
        this.escrituras += 1;
        ev.borrado = true;
        this.tocar(ev);
      },
      cambios: async (calendarioId, syncToken) => {
        this.antes();
        const c = this.cal(calendarioId);
        const desde = syncToken === null ? -1 : Number(syncToken);
        if (syncToken !== null && (!Number.isFinite(desde) || desde < this.tokenMinimo)) throw new SyncTokenCaducado();
        const eventos: EventoLeido[] = [...c.eventos.values()]
          .filter((e) => e.version > desde)
          .map((e) => ({ id: e.id, borrado: e.borrado, inicio: e.inicio, fin: e.fin, titulo: e.titulo, descripcion: e.descripcion, etag: e.etag }));
        return { eventos, syncToken: String(this.reloj) };
      },
      ocupado: async (desde, hasta) => {
        this.antes();
        return this.ocupadoPrincipal.filter((o) => o.hasta > desde && o.desde < hasta).map((o) => ({ ...o }));
      },
      vigilar: async (calendarioId, canal) => {
        this.antes();
        this.cal(calendarioId);
        const resourceId = `recurso-${calendarioId}`;
        this.canales.set(canal.id, { calendarioId, resourceId, token: canal.token, url: canal.url });
        return { id: canal.id, resourceId, expira: new Date(Date.now() + 7 * 86_400_000) };
      },
      dejarDeVigilar: async (canal) => {
        this.canales.delete(canal.id);
      },
    };
  }

  // --- Lo que hace el negocio en su Google (para los tests) -----------------------

  /** Las entradas vivas de un calendario (o del único que haya). */
  entradas(calendarioId?: string): EventoFalso[] {
    const c = calendarioId ? this.cal(calendarioId) : [...this.calendarios.values()][0];
    return c ? [...c.eventos.values()].filter((e) => !e.borrado) : [];
  }

  entrada(eventoId: string): EventoFalso | undefined {
    for (const c of this.calendarios.values()) {
      const e = c.eventos.get(eventoId);
      if (e) return e;
    }
    return undefined;
  }

  /** PG-06: el negocio borra la entrada en su móvil. */
  borrarComoNegocio(eventoId: string): void {
    const e = this.entrada(eventoId);
    if (!e) throw new Error(`No hay entrada ${eventoId}`);
    e.borrado = true;
    this.tocar(e);
  }

  /** PG-10: la arrastra a otra hora o le cambia la duración. */
  moverComoNegocio(eventoId: string, inicio: Date, fin: Date): void {
    const e = this.entrada(eventoId);
    if (!e) throw new Error(`No hay entrada ${eventoId}`);
    e.inicio = inicio;
    e.fin = fin;
    this.tocar(e);
  }

  /** PG-10: cambia el título (no cambia la cita: se vuelve a escribir). */
  cambiarTituloComoNegocio(eventoId: string, titulo: string): void {
    const e = this.entrada(eventoId);
    if (!e) throw new Error(`No hay entrada ${eventoId}`);
    e.titulo = titulo;
    this.tocar(e);
  }

  /** PG-01: una entrada nueva a mano en «Citas · …» (no crea ninguna cita). */
  crearComoNegocio(calendarioId: string, titulo: string, inicio: Date, fin: Date): string {
    const c = this.cal(calendarioId);
    const id = `manual${randomBytes(4).toString('hex')}`;
    const e: EventoFalso = { id, titulo, descripcion: '', inicio, fin, zona: c.zona, borrado: false, etag: '', version: 0 };
    this.tocar(e);
    c.eventos.set(id, e);
    return id;
  }

  /** PG-06: borra el calendario «Citas · …» entero. */
  borrarCalendarioComoNegocio(calendarioId: string): void {
    this.calendarios.delete(calendarioId);
  }
}

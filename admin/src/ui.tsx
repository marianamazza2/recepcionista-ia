// =============================================================================
// Piezas comunes del panel y del portal (Fase 4 · 4.3; portal nuevo · N.1)
// =============================================================================
// Rutas por hash, cargas, avisos, formatos y las piezas del design system de
// Tiqsi: la mascota (PC-29), los iconos, los colores de cada persona (PC-27) y
// las tarjetas. Los estilos están en tiqsi.css.
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode, useRef } from 'react';

import { ErrorApi } from './api';

/** La ruta es el hash (#/negocios/…): sin dependencias de router. */
export function useRuta(): string[] {
  const leer = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [ruta, setRuta] = useState(leer);
  useEffect(() => {
    const f = () => setRuta(leer());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return ruta;
}

export function ir(ruta: string): void {
  window.location.hash = `#/${ruta}`;
}

/** Carga algo de la API y lo deja en estado; `recargar` lo vuelve a pedir. */
export function useCarga<T>(fn: () => Promise<T>, deps: unknown[]): { datos: T | null; error: string | null; recargar: () => void; poner: (t: T) => void } {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    setError(null);
    fn().then(
      (d) => vivo && setDatos(d),
      (e: unknown) => vivo && setError(mensajeDe(e)),
    );
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, vez]);
  return { datos, error, recargar: useCallback(() => setVez((v) => v + 1), []), poner: setDatos };
}

export function mensajeDe(e: unknown): string {
  return e instanceof ErrorApi ? e.message : 'No se ha podido conectar con el servidor.';
}

/** Ejecuta una acción con "guardando…", y el error o el aviso de guardado. */
export function useAccion(): { ocupado: boolean; error: string | null; ok: string | null; hacer: (f: () => Promise<unknown>, ok?: string) => Promise<boolean> } {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const hacer = useCallback(async (f: () => Promise<unknown>, textoOk = 'Guardado') => {
    setOcupado(true);
    setError(null);
    setOk(null);
    try {
      await f();
      setOk(textoOk);
      return true;
    } catch (e) {
      setError(mensajeDe(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }, []);
  return { ocupado, error, ok, hacer };
}

/** Lo que ha pasado: en negro si salió bien, en rojo si no. Siempre con texto (PC-28). */
export function Aviso({ error, ok }: { error?: string | null; ok?: string | null }) {
  if (error) return <p role="alert" className="tq-aviso tq-aviso--error mt-3"><Icono n="aviso" />{error}</p>;
  if (ok) return <p role="status" className="tq-aviso mt-3"><Icono n="hecho" tam={16} />{ok}</p>;
  return null;
}

export function Bloque({ titulo, ayuda, children, id }: { titulo: string; ayuda?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="tq-tarjeta scroll-mt-24">
      <h2 className="tq-titulo-tarjeta">{titulo}</h2>
      {ayuda ? <p className="mt-1 text-[15px] text-suave">{ayuda}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Cargando() {
  return <p className="text-suave" role="status">Cargando…</p>;
}

export const ESTADOS: Record<string, { texto: string; clase: string }> = {
  trial: { texto: 'En prueba', clase: 'tq-local' },
  activo: { texto: 'Activo', clase: 'bg-negro text-blanco' },
  pausado: { texto: 'Pausado', clase: 'border border-borde bg-blanco text-suave' },
};

export function EtiquetaEstado({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { texto: estado, clase: 'tq-local' };
  return <span className={`tq-persona ${e.clase}`}>{e.texto}</span>;
}

// -----------------------------------------------------------------------------
// Las piezas del design system (PC-25, PC-27, PC-29)
// -----------------------------------------------------------------------------

/** El ancho a partir del cual hay menú a la izquierda (el `md` de Tailwind). */
export const ANCHO_ORDENADOR = 768;

/** true en el móvil: secciones plegadas, hamburguesa y lista en la agenda. */
export function useMovil(): boolean {
  return !useAncho(ANCHO_ORDENADOR);
}
/** ¿La ventana mide al menos eso? */
export function useAncho(minimo: number): boolean {
  const consulta = `(min-width: ${minimo}px)`;
  const [cabe, setCabe] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const f = () => setCabe(m.matches);
    m.addEventListener('change', f);
    f();
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return cabe;
}

/**
 * La mascota: un timbre de recepción con pantalla de robot (PC-29). «noche» es
 * la de la banda del Inicio: al aparecer suena dos veces, como un timbre que
 * avisa, queda recta y se le dibuja la sonrisa (sin movimiento, sale ya sonriendo); «cargando» se balancea junto a «Guardando».
 */
export function Mascota({ tam, tipo = 'normal' }: { tam: number; tipo?: 'normal' | 'noche' | 'cargando' | 'contenta' }) {
  const cuerpo = (
    <>
      <g className="tq-timbre__boton">
        <rect x="112" y="54" width="16" height="34" />
        <rect x="98" y="40" width="44" height="24" rx="12" />
      </g>
      <path fillRule="evenodd" d="M26 190C26 122 64 78 120 78C176 78 214 122 214 190ZM80 110A32 32 0 0 0 80 174H160A32 32 0 0 0 160 110Z" />
    </>
  );
  const ojos = (
    <>
      <rect x="78.5" y="124.5" width="21" height="35" rx="10.5" />
      <rect x="140.5" y="124.5" width="21" height="35" rx="10.5" />
    </>
  );
  return (
    <svg className={`tq-mascota ${tipo === 'cargando' ? 'tq-mascota--cargando' : ''}`} viewBox="12 24 216 216" width={tam} height={tam} fill="currentColor" aria-hidden="true">
      {tipo === 'noche' ? (
        <g className="tq-timbre">
          {cuerpo}
          {ojos}
          <path className="tq-timbre__sonrisa" pathLength={1} d="M107 153Q120 168 133 153" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        </g>
      ) : tipo === 'contenta' ? (
        <g className="tq-mascota__campana">
          {/* La cara es un hueco: con fondo, el confeti no se ve a través. */}
          <rect x="46" y="108" width="148" height="68" rx="34" fill="var(--blanco)" />
          {cuerpo}
          <path d="M69 142Q81 120 93 142M147 142Q159 120 171 142M104 150Q120 170 136 150" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <>
          {cuerpo}
          {ojos}
        </>
      )}
      <rect x="12" y="200" width="216" height="24" rx="12" />
    </svg>
  );
}

/** El confeti: repartido como al azar, pero siempre igual (`azar` da de 0 a 1 según el papelito y el dado). */
const azar = (i: number, dado: number) => Math.abs(Math.sin((i + 1) * 12.9898 + dado * 78.233) * 43758.5453) % 1;
const CONFETI = Array.from({ length: 36 }, (_, i) => ({
  '--x': (i % 2 ? 1 : -1) * (6 + 41 * ((Math.floor(i / 2) + azar(i, 1)) / 18)),
  '--y': azar(i, 2) ** 3 * 3,
  '--alto': 20 + 130 * azar(i, 3),
  '--giro': `${Math.round(360 * azar(i, 4))}deg`,
  '--espera': `${Math.round(260 * azar(i, 5))}ms`,
}) as CSSProperties);

/** Tiqsi, contenta. Con `celebra` da saltos una vez y suelta confeti, que cae y desaparece. Es un adorno: lo que pasa va escrito al lado. */
export function TiqsiContenta({ tam, celebra }: { tam: number; celebra: boolean }) {
  return (
    <div className={`tq-contenta ${celebra ? 'tq-contenta--celebra' : ''}`} aria-hidden="true">
      <Mascota tam={tam} tipo="contenta" />
      {celebra ? CONFETI.map((estilo, i) => <i key={i} style={estilo} />) : null}
    </div>
  );
}

/** «Guardando», con la mascota balanceándose. */
export function Guardando({ texto = 'Guardando' }: { texto?: string }) {
  return <p role="status" className="tq-aviso"><Mascota tam={22} tipo="cargando" />{texto}</p>;
}

/** Los iconos, de línea y del color del texto. Siempre acompañan a un texto o a una etiqueta. */
const ICONOS = {
  inicio: <><path d="M3 9.2 10 3.5l7 5.7" /><path d="M5 8v8.5h10V8" /></>,
  agenda: <><rect x="3" y="4.5" width="14" height="12.5" rx="2" /><path d="M3 8.5h14M7 2.8v3M13 2.8v3" /></>,
  asistente: <path d="M10 3.5c3.9 0 7 2.7 7 6s-3.1 6-7 6c-.9 0-1.8-.1-2.6-.4L4 16.5l1-3c-1.2-1.1-2-2.5-2-4 0-3.3 3.1-6 7-6z" />,
  configuracion: <><path d="M8.3 4.6 8.7 2.5h2.6l.4 2.1 1 .4 1.7-1.2 1.8 1.8L15 7.3l.4 1 2.1.4v2.6l-2.1.4-.4 1 1.2 1.7-1.8 1.8-1.7-1.2-1 .4-.4 2.1H8.7l-.4-2.1-1-.4-1.7 1.2-1.8-1.8L5 12.7l-.4-1-2.1-.4V8.7l2.1-.4.4-1-1.2-1.7 1.8-1.8L7.3 5z" /><circle cx="10" cy="10" r="2.5" /></>,
  menu: <path d="M3 6h14M3 10h14M3 14h14" />,
  cerrar: <path d="M5 5l10 10M15 5 5 15" />,
  mas: <path d="M10 4v12M4 10h12" />,
  buscar: <><circle cx="8.8" cy="8.8" r="5.2" /><path d="M12.8 12.8 16.5 16.5" /></>,
  historial: <><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.6 1.8" /></>,
  enviar: <path d="M10 16V4M5 9l5-5 5 5" />,
  adelante: <path d="M7.5 4.5 13 10l-5.5 5.5" />,
  atras: <path d="M12.5 4.5 7 10l5.5 5.5" />,
  cuenta: <path d="M6 8l4-4 4 4M6 12l4 4 4-4" />,
  hecho: <path d="M4.5 10.5 8.3 14.3 15.5 6.5" />,
  aviso: <><circle cx="10" cy="10" r="7" /><path d="M10 6.2v4.6M10 13.6v.1" /></>,
  opciones: <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" />,
  llamar: <path d="M5.2 3h2.6l1.5 3.9-1.9 1.3a9 9 0 0 0 4.4 4.4l1.3-1.9 3.9 1.5v2.6A1.7 1.7 0 0 1 15.2 16.5 12.7 12.7 0 0 1 3.5 4.8 1.7 1.7 0 0 1 5.2 3z" />,
  semana: <path d="M4.5 16.5v-5M10 16.5v-12M15.5 16.5v-8" />,
} as const;
export type NombreIcono = keyof typeof ICONOS;

export function Icono({ n, tam = 20 }: { n: NombreIcono; tam?: number }) {
  const grosor = n === 'hecho' ? 2.2 : n === 'opciones' ? 2.6 : 1.7;
  return (
    <svg viewBox="0 0 20 20" width={tam} height={tam} className="shrink-0" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONOS[n]}
    </svg>
  );
}

/** PC-27: los seis colores de las personas, en su orden. Desde la séptima se repiten, siempre con el nombre a la vista. */
const COLORES_PERSONA = ['tq-azul', 'tq-melocoton', 'tq-verde', 'tq-ambar', 'tq-turquesa', 'tq-rosa'];
export function colorDePersona(orden: number | null | undefined): string {
  return orden === null || orden === undefined ? 'tq-local' : COLORES_PERSONA[orden % COLORES_PERSONA.length]!;
}

/** El nombre de alguien del equipo, en su color. */
export function Persona({ nombre, orden }: { nombre: string; orden: number | null | undefined }) {
  return <span className={`tq-persona ${colorDePersona(orden)}`}>{nombre}</span>;
}

/** Elegir una de pocas opciones: «Día | Semana», «Tiqsi pregunta | Tiqsi elige». */
export function Selector<T extends string>({ etiqueta, valor, opciones, elegir }: { etiqueta: string; valor: T | null; opciones: readonly (readonly [T, string])[]; elegir: (v: T) => void }) {
  return (
    <div role="group" aria-label={etiqueta} className="tq-selector">
      {opciones.map(([v, texto]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => elegir(v)}>{texto}</button>
      ))}
    </div>
  );
}

/** Lo que separa la ventana de lo que señala y del borde de la pantalla. */
const AIRE = 12;

/**
 * La ventana de la cita (PC-27): flota sobre el calendario, al lado de lo que
 * señala, y el calendario no se mueve ni se achica. En el móvil sube desde
 * abajo. Al abrirse toma el foco y al cerrarse lo devuelve; Esc la cierra, y
 * pinchar fuera, también (en un botón manda el botón).
 *
 * `ancla` busca lo señalado y `clave` dice cuándo ha cambiado: solo entonces se
 * recoloca, para que no salte mientras se escribe. Sin ancla, va centrada.
 */
export function Ventana({ nombre, clave, ancla, cerrar, children }: { nombre: string; clave: string; ancla: () => Element | null; cerrar: () => void; children: ReactNode }) {
  const movil = useMovil();
  const hoja = useRef<HTMLDialogElement>(null);
  const ultimo = useRef({ cerrar, ancla });
  ultimo.current = { cerrar, ancla };
  // Los tres, antes de pintar: si no, se vería un instante descolocada.
  // Primero este: guarda de dónde venía antes de que la ventana tome el foco.
  useLayoutEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    return () => {
      if (antes?.isConnected) antes.focus({ preventScroll: true });
    };
  }, []);
  // Es el mismo elemento en los dos casos: al girar la tableta no se pierde lo escrito.
  useLayoutEffect(() => {
    const d = hoja.current!;
    if (movil) d.showModal();
    else d.show();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && !movil && ultimo.current.cerrar();
    const fuera = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!movil && !d.contains(t) && !t.closest('a, button, input, select, label')) ultimo.current.cerrar();
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fuera);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('pointerdown', fuera);
      d.close();
    };
  }, [movil]);
  useLayoutEffect(() => {
    const d = hoja.current!;
    if (movil) {
      d.style.left = d.style.top = '';
      return;
    }
    const buscar = () => {
      const e = ultimo.current.ancla();
      e?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return e?.getBoundingClientRect();
    };
    let a = buscar();
    const colocar = () => {
      const { offsetWidth: w, offsetHeight: h } = d;
      const [W, H] = [window.innerWidth, window.innerHeight];
      const dentro = (x: number, max: number) => Math.max(AIRE, Math.min(x, max - AIRE));
      const x = !a ? (W - w) / 2 : a.right + AIRE + w + AIRE <= W ? a.right + AIRE : a.left - AIRE - w >= AIRE ? a.left - AIRE - w : (W - w) / 2;
      d.style.left = `${dentro(x, W - w)}px`;
      d.style.top = `${dentro(a ? a.top : (H - h) / 2, H - h)}px`;
    };
    const alCambiar = () => {
      a = buscar();
      colocar();
    };
    colocar();
    // Si crece (un aviso, una pregunta), no se sale por abajo.
    const o = new ResizeObserver(colocar);
    o.observe(d);
    window.addEventListener('resize', alCambiar);
    return () => {
      o.disconnect();
      window.removeEventListener('resize', alCambiar);
    };
  }, [movil, clave]);
  return (
    <dialog
      ref={hoja}
      aria-label={nombre}
      className={movil ? 'tq-hoja' : 'tq-ventana'}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
      onClick={(e) => movil && e.target === hoja.current && cerrar()}
    >
      {children}
    </dialog>
  );
}

/** Lunes primero, como se lee un horario en España. weekday: 0 = domingo. */
export const SEMANA: { weekday: number; nombre: string }[] = [
  { weekday: 1, nombre: 'Lunes' },
  { weekday: 2, nombre: 'Martes' },
  { weekday: 3, nombre: 'Miércoles' },
  { weekday: 4, nombre: 'Jueves' },
  { weekday: 5, nombre: 'Viernes' },
  { weekday: 6, nombre: 'Sábado' },
  { weekday: 0, nombre: 'Domingo' },
];

/** «634 555 018»: el teléfono como se escribe, sin el prefijo si es de España. */
export function telefonoEscrito(t: string): string {
  const es = /^\+34(\d{3})(\d{3})(\d{3})$/.exec(t);
  return es ? `${es[1]} ${es[2]} ${es[3]}` : t;
}

export function fechaHora(iso: string, tz?: string): string {
  return new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', ...(tz ? { timeZone: tz } : {}) });
}

/** 'AAAA-MM-DD' → '16/10/2030'. */
export function fechaCorta(f: string): string {
  const [y, m, d] = f.split('-');
  return `${d}/${m}/${y}`;
}

export function usd(n: number, dec = 4): string {
  return `${n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })} US$`;
}

/** Motivos de derivar_a_humano y de las derivaciones automáticas (core/tools/derivar.ts). */
const MOTIVOS: Record<string, string> = {
  dato_desconocido: 'No sabía la respuesta',
  la_clienta_lo_pide: 'Pidió hablar con una persona',
  insiste_en_hora_no_disponible: 'Insistía en una hora que no hay',
  salud: 'Pregunta de salud',
  queja: 'Queja o reclamación',
  cancelacion_bloqueada: 'Cancelación fuera de plazo',
  no_entiendo: 'No la entendía',
  error: 'Algo falló',
  otro: 'Otro motivo',
  limite_vueltas: 'Límite de pasos del agente',
  limite_tokens: 'Conversación demasiado larga',
};

/** "dato_desconocido: pregunta por el parking" → título y resumen. */
export function motivo(m: string | null): { titulo: string; resumen: string } {
  if (!m) return { titulo: 'Sin motivo', resumen: '' };
  const i = m.indexOf(': ');
  const codigo = i >= 0 ? m.slice(0, i) : m;
  return { titulo: MOTIVOS[codigo] ?? codigo, resumen: i >= 0 ? m.slice(i + 2) : '' };
}

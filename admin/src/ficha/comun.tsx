// =============================================================================
// Piezas de la configuración de un negocio (portal nuevo · N.9; PC-26)
// =============================================================================
// Las comparten el portal (portal/Configuracion.tsx, cuatro pantallas) y el
// panel (paginas/Ficha.tsx, todo seguido):
//
//   · Seccion: una tarjeta con su título. En el móvil del portal va plegada y
//     dice lo que hay puesto ahora; se abre una y se cierra la anterior.
//     Plegar solo esconde: lo escrito sigue ahí y la sección dice «Sin guardar».
//   · Desplegable: una fila que se abre para editarla ahí mismo.
//   · useFormulario: lo escrito, su versión (PI-22) y si falta guardar.
//   · usePreguntarCitas y CartelCitas: PI-21, qué hacer con las citas afectadas.
//   · Pregunta: «¿seguro?» dentro de la página, sin ventanas del navegador.
// =============================================================================

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { ErrorApi, type CitaAfectada, type Negocio } from '../api';
import { useApiNegocio } from '../negocio-api';
import { Guardando, Icono, fechaCorta, type useAccion } from '../ui';

export type Props = { negocio: Negocio; poner: (n: Negocio) => void };

export const nada = (s: string) => (s.trim() === '' ? null : s.trim());
/** Un número escrito; vacío o raro llega como null y la API lo rechaza con palabras. */
export const aNumero = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

// -----------------------------------------------------------------------------
// Secciones que se pliegan
// -----------------------------------------------------------------------------

/** Qué sección está abierta. Sin proveedor (el panel) no se pliega nada. */
const Acordeon = createContext<{ plegable: boolean; abierta: string | null; abrir: (id: string | null) => void }>({ plegable: false, abierta: null, abrir: () => undefined });
export const ProveedorAcordeon = Acordeon.Provider;

/** Quién tiene algo sin guardar dentro de esta sección o fila. */
const SinGuardar = createContext<(clave: string, si: boolean) => void>(() => undefined);

function useRecoger(): [boolean, (clave: string, si: boolean) => void] {
  const arriba = useContext(SinGuardar);
  const yo = useId();
  const [quienes, setQuienes] = useState<string[]>([]);
  const avisar = useCallback((clave: string, si: boolean) => setQuienes((q) => (q.includes(clave) === si ? q : si ? [...q, clave] : q.filter((x) => x !== clave))), []);
  const alguno = quienes.length > 0;
  useEffect(() => {
    arriba(yo, alguno);
    return () => arriba(yo, false);
  }, [arriba, yo, alguno]);
  return [alguno, avisar];
}
/** Un formulario avisa a su sección (y a su fila) de que le falta guardar. */
export function useSinGuardar(si: boolean): void {
  const avisar = useContext(SinGuardar);
  const yo = useId();
  useEffect(() => {
    avisar(yo, si);
    return () => avisar(yo, false);
  }, [avisar, yo, si]);
}

export function Seccion({ id, titulo, resumen, ayuda, accion, guia, children }: { id: string; titulo: string; /** Lo que hay puesto ahora: solo se ve plegada. */ resumen?: string | undefined; ayuda?: ReactNode; accion?: ReactNode; guia?: string; children: ReactNode }) {
  const { plegable, abierta, abrir } = useContext(Acordeon);
  const [sinGuardar, avisar] = useRecoger();
  const caja = useRef<HTMLElement>(null);
  const si = !plegable || abierta === id;
  // Al abrirse una se cierra la de arriba: que el título no se quede fuera de la pantalla.
  useEffect(() => {
    if (plegable && si && caja.current && caja.current.getBoundingClientRect().top < 64) caja.current.scrollIntoView();
  }, [plegable, si]);
  return (
    <section ref={caja} id={id} aria-label={titulo} data-guia={guia} className={`scroll-mt-20 ${plegable ? 'tq-seccion' : 'tq-tarjeta'}`}>
      {plegable ? (
        <h2>
          <button type="button" aria-expanded={si} aria-controls={`${id}-dentro`} onClick={() => abrir(si ? null : id)}>
            <span>
              <b>{titulo}</b>
              {sinGuardar ? <small className="!font-semibold !text-negro">Sin guardar</small> : resumen ? <small className="line-clamp-2">{resumen}</small> : null}
            </span>
            <Icono n="adelante" />
          </button>
        </h2>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="tq-titulo-tarjeta">{titulo}</h2>
          {accion}
        </div>
      )}
      <div id={`${id}-dentro`} hidden={!si} className={plegable ? 'tq-seccion__dentro' : ''}>
        {plegable && accion ? <div className="mb-3">{accion}</div> : null}
        {ayuda ? <p className={`text-suave ${plegable ? 'mb-3' : '!mt-1.5'}`}>{ayuda}</p> : null}
        <SinGuardar.Provider value={avisar}>
          <div className={plegable ? '' : 'mt-3.5'}>{children}</div>
        </SinGuardar.Provider>
      </div>
    </section>
  );
}

/** Una fila que se abre para editarla. Al cerrarla no se pierde lo escrito. */
export function Desplegable({ titulo, detalle, aviso, abierto, tocar, children }: { titulo: string; detalle?: string | undefined; /** Algo que pide atención, sin abrir. */ aviso?: string | null | undefined; abierto: boolean; tocar: () => void; children: ReactNode }) {
  const [sinGuardar, avisar] = useRecoger();
  const vista = useRef(false);
  if (abierto) vista.current = true;
  const id = useId();
  return (
    <li className="border-t border-linea">
      <button type="button" aria-expanded={abierto} aria-controls={id} className="flex min-h-[62px] w-full cursor-pointer items-center justify-between gap-4 py-2 text-left" onClick={tocar}>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-base font-semibold [overflow-wrap:anywhere]">{titulo}</span>
          {detalle ? <span className="truncate text-suave">{detalle}</span> : null}
          {sinGuardar && !abierto ? <span className="font-semibold">Sin guardar</span> : aviso ? <span className="flex items-center gap-1.5 font-semibold"><Icono n="aviso" tam={16} />{aviso}</span> : null}
        </span>
        <span className={`motion-safe:transition-transform ${abierto ? 'rotate-90' : ''}`}><Icono n="adelante" /></span>
      </button>
      <div id={id} hidden={!abierto} className="pb-5 pt-1">
        <SinGuardar.Provider value={avisar}>{vista.current ? children : null}</SinGuardar.Provider>
      </div>
    </li>
  );
}

/** Las primeras filas y «Ver los 12 servicios». */
export function useLista<T>(xs: T[], primeras: number): { visibles: T[]; verTodo: (texto: string) => ReactNode } {
  const [todas, setTodas] = useState(false);
  // Por una sola de más no se esconde nada.
  const corta = !todas && xs.length > primeras + 1;
  return {
    visibles: corta ? xs.slice(0, primeras) : xs,
    verTodo: (texto) => (corta ? <div className="border-t border-linea pt-2"><button type="button" className="tq-boton tq-boton--texto" onClick={() => setTodas(true)}>{texto}</button></div> : null),
  };
}

/** «+34 930 555 010»: como se lee. La base lo guarda sin espacios. */
export const telefonoLegible = (t: string | null) => t?.replace(/^(\+34)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4') ?? '';

// -----------------------------------------------------------------------------
// Formularios
// -----------------------------------------------------------------------------

/**
 * Lo escrito en un formulario y la versión con la que se abrió (PI-22). Cuando
 * llega otra ficha: si no hay nada escrito, se pone lo nuevo; si lo hay, se
 * queda lo escrito, y solo se toma la versión nueva si estos datos no han
 * cambiado (se guardó otra cosa de la misma sección). Si los cambió otra
 * persona, al guardar la API avisa y no pisa nada.
 */
export function useFormulario<T>(n: Negocio, leer: (n: Negocio) => T, version: (n: Negocio) => string | undefined) {
  const abrir = (x: Negocio) => ({ base: leer(x), version: version(x), f: leer(x) });
  const [e, setE] = useState(() => abrir(n));
  const igual = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);
  useEffect(() => {
    setE((x) => (igual(x.f, x.base) ? abrir(n) : igual(leer(n), x.base) ? { ...x, version: version(n) } : x));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  const sucio = !igual(e.f, e.base);
  useSinGuardar(sucio);
  return {
    f: e.f,
    sucio,
    version: e.version,
    set: (f: T) => setE((x) => ({ ...x, f })),
    /** Tras guardar: lo guardado es lo que hay. */
    guardado: (nuevo: Negocio) => setE(abrir(nuevo)),
  };
}

export function Campo({ etiqueta, ayuda, children, clase = '' }: { etiqueta: string; ayuda?: ReactNode; children: ReactNode; clase?: string }) {
  return (
    <label className={`tq-campo min-w-0 ${clase}`}>
      {etiqueta}
      {children}
      {ayuda ? <span className="tq-campo__ayuda">{ayuda}</span> : null}
    </label>
  );
}

export function Casilla({ marcada, cambiar, disabled, children }: { marcada: boolean; cambiar: (v: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className="tq-casilla">
      <input type="checkbox" checked={marcada} disabled={disabled} onChange={(e) => cambiar(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** Pastillas para elegir: una (`aria-pressed` en la elegida) o varias. */
export function Pastillas<T extends string>({ etiqueta, opciones, elegidas, tocar }: { etiqueta: string; opciones: readonly (readonly [T, string])[]; elegidas: readonly T[]; tocar: (v: T) => void }) {
  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-2">
      {opciones.map(([v, texto]) => <button key={v} type="button" className="tq-opcion" aria-pressed={elegidas.includes(v)} onClick={() => tocar(v)}>{texto}</button>)}
    </div>
  );
}

/** Los botones de un formulario y, al lado, cómo ha ido. */
export function Pie({ a, sucio, children }: { a: ReturnType<typeof useAccion>; /** Con algo escrito después, «Guardado» ya no es verdad. */ sucio?: boolean; children: ReactNode }) {
  return (
    <div className="mt-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        {children}
        {a.ocupado ? <Guardando /> : a.ok && !sucio ? <p role="status" className="tq-aviso"><Icono n="hecho" tam={16} />{a.ok}</p> : null}
      </div>
      {a.error ? <p role="alert" className="tq-aviso tq-aviso--error"><Icono n="aviso" />{a.error}</p> : null}
    </div>
  );
}

/** Elegir un archivo, con el aspecto de un botón. */
export function BotonArchivo({ texto, etiqueta, acepta, disabled, secundario, elegir }: { texto: string; etiqueta: string; acepta: string; disabled?: boolean; secundario?: boolean; elegir: (f: File) => void }) {
  return (
    <label className={`tq-boton tq-boton--archivo ${secundario ? 'tq-boton--secundario' : ''}`} aria-disabled={disabled}>
      {texto}
      <input
        type="file"
        aria-label={etiqueta}
        accept={acepta}
        disabled={disabled}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = '';
          if (archivo) elegir(archivo);
        }}
      />
    </label>
  );
}

/** Algo que hay que saber antes de seguir. */
export function Nota({ nombre, children }: { nombre?: string; children: ReactNode }) {
  return <div role="note" aria-label={nombre} className="tq-hundido flex gap-2.5"><span className="pt-px"><Icono n="aviso" /></span><div className="min-w-0">{children}</div></div>;
}

/** «¿Seguro?», en la misma página. Toma el foco al salir. */
export function Pregunta({ nombre, children, botones }: { nombre: string; children: ReactNode; botones: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    caja.current?.focus({ preventScroll: true });
    caja.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <div ref={caja} tabIndex={-1} role="alertdialog" aria-label={nombre} className="tq-hundido mt-4 flex flex-col gap-3.5 !outline-none">
      <div>{children}</div>
      <div className="tq-acciones">{botones}</div>
    </div>
  );
}

/** PC-19: en el portal, lo vacío lo dice y ofrece pedírselo al Asistente. En el panel no sale. */
export function Pideselo({ vacio, texto, seccion }: { vacio: boolean; texto: string; seccion: Parameters<NonNullable<ReturnType<typeof useApiNegocio>['pedirAlAgente']>>[0] }) {
  const { pedirAlAgente } = useApiNegocio();
  if (!vacio || !pedirAlAgente) return null;
  return (
    <div className="tq-hundido mb-4 flex flex-wrap items-center justify-between gap-3">
      <span>{texto}</span>
      <button type="button" className="tq-boton" onClick={() => pedirAlAgente(seccion)}>Pídeselo al Asistente</button>
    </div>
  );
}

// -----------------------------------------------------------------------------
// PI-21: citas afectadas por un festivo, una ausencia o un horario nuevo
// -----------------------------------------------------------------------------

export type DecisionCitas = 'dejar' | 'cancelar';

/** Envía; si la API contesta «citas_afectadas», guarda la pregunta y no enseña error. */
export function usePreguntarCitas(a: ReturnType<typeof useAccion>) {
  const [pendiente, setPendiente] = useState<{ citas: CitaAfectada[]; enviar: (d?: DecisionCitas) => Promise<void> } | null>(null);
  const enviar = (f: (d?: DecisionCitas) => Promise<void>, ok?: string) => {
    setPendiente(null);
    void a.hacer(async () => {
      try {
        await f();
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 409 && e.datos.error === 'citas_afectadas') {
          setPendiente({ citas: e.datos.citas as CitaAfectada[], enviar: f });
          throw new ErrorApi(409, ''); // sin mensaje: lo explica el cartel
        }
        throw e;
      }
    }, ok);
  };
  const decidir = (d: DecisionCitas) =>
    void a.hacer(async () => {
      await pendiente!.enviar(d);
      setPendiente(null);
    }, d === 'dejar' ? 'Guardado. Las citas siguen en pie.' : 'Guardado. Citas canceladas; a cada clienta con email le llega un aviso.');
  const n = pendiente?.citas.length ?? 0;
  const cartel = pendiente ? (
    <Pregunta
      nombre="Citas afectadas"
      botones={
        <>
          <button type="button" className="tq-boton" disabled={a.ocupado} onClick={() => decidir('dejar')}>{n === 1 ? 'Dejarla en pie' : 'Dejarlas en pie'}</button>
          <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => decidir('cancelar')}>{n === 1 ? 'Cancelarla' : 'Cancelarlas'}</button>
          <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado} onClick={() => setPendiente(null)}>No guardar</button>
        </>
      }
    >
      <p className="font-semibold">{n === 1 ? 'Hay 1 cita afectada' : `Hay ${n} citas afectadas`}</p>
      <ul className="my-2">
        {pendiente.citas.map((c) => <li key={c.id}>{fechaCorta(c.fecha)} a las {c.hora}: {c.clienta}, {c.servicio} con {c.profesional}</li>)}
      </ul>
      <p>{n === 1 ? '¿La dejamos en pie o la cancelamos? Si la cancelas' : '¿Las dejamos en pie o las cancelamos? Si las cancelas'}, a cada clienta con email le llega un aviso.</p>
    </Pregunta>
  ) : null;
  return { enviar, cartel };
}

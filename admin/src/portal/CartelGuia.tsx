// =============================================================================
// El cartel de la guía de la primera vez (PC-23)
// =============================================================================
// Oscurece la pantalla menos lo que señala y enseña un cartel con «Atrás»,
// «Siguiente» y «Saltar». Qué dice cada uno y cuándo salen: guia.ts.
//
//   · Mientras está abierto, el resto de la página queda inerte: ni el ratón,
//     ni el tabulador, ni el lector de pantalla se van detrás del cartel.
//     Esc salta. Al cerrarse, el foco vuelve a donde estaba.
//   · Lo que señala puede tardar en cargar o moverse (la ficha carga por
//     partes): se busca y se mide en cada fotograma. Si no aparece, el cartel
//     sale igual, en el centro.
//
// ⚠️ El aspecto es provisional: tomará el del diseño nuevo de Mariana.
// =============================================================================

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ANCHO_ORDENADOR, colocar, finalDe, pasosDe, type Recorrido, type Rect } from './guia';
import type { Pedido } from './pedir';
import { ir } from '../ui';

/** El aire entre lo señalado y el borde oscuro. */
const AIRE = 6;

function buscar(selectores: string[]): HTMLElement | null {
  for (const s of selectores) {
    const e = document.querySelector<HTMLElement>(s);
    if (e && e.getBoundingClientRect().width > 0) return e;
  }
  return null;
}

export function Guia({
  recorrido,
  alta,
  cerrar,
}: {
  recorrido: Recorrido;
  alta: { terminada: boolean; hechas: string[] };
  /** Terminada o saltada. Con `pedido`, además abre el chat con ese mensaje. */
  cerrar: (pedido?: Pedido) => void;
}) {
  const [i, setI] = useState(0);
  const [foco, setFoco] = useState<Rect | null>(null);
  const [sitio, setSitio] = useState<{ left: number; top: number } | null>(null);
  const cartel = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pasos = pasosDe(recorrido, alta);
  const paso = pasos[i]!;
  const ultimo = i === pasos.length - 1;
  const final = finalDe(recorrido, alta);
  const movil = window.innerWidth < ANCHO_ORDENADOR;

  useEffect(() => {
    const app = document.getElementById('app');
    const antes = document.activeElement as HTMLElement | null;
    if (app) app.inert = true;
    return () => {
      if (app) app.inert = false;
      const vuelve = antes && antes !== document.body && antes.isConnected ? antes : document.querySelector<HTMLElement>('[aria-label^="Tu cuenta"], [aria-label="Abrir el menú"]');
      vuelve?.focus();
    };
  }, []);

  useEffect(() => {
    ir(paso.ruta);
    titulo.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // Seguir a lo que señala mientras la pantalla carga, se mueve o cambia de tamaño.
  useLayoutEffect(() => {
    let vivo = 0;
    let anterior = '';
    const medir = () => {
      const c = cartel.current;
      if (c) {
        const v = { width: window.innerWidth, height: window.innerHeight };
        const e = buscar(paso.objetivo);
        let r = e?.getBoundingClientRect();
        if (e && r && (r.top < 0 || r.top > v.height * 0.4) && (r.bottom > v.height || r.top < 0)) {
          // Solo se mueve la zona de contenido: scrollIntoView arrastra la página entera y esconde la barra de arriba.
          const zona = e.closest('main');
          if (zona) zona.scrollTop += r.top - zona.getBoundingClientRect().top - 16;
          r = e.getBoundingClientRect();
        }
        let rect: Rect | null = null;
        if (r) {
          const left = Math.max(4, r.left - AIRE);
          const top = Math.max(4, r.top - AIRE);
          rect = { left, top, width: Math.min(v.width - 4, r.right + AIRE) - left, height: Math.min(v.height - 4, r.bottom + AIRE) - top };
          // Fuera de la pantalla del todo: como si no estuviera.
          if (rect.width <= 0 || rect.height <= 0) rect = null;
        }
        const donde = colocar(rect, { width: c.offsetWidth, height: c.offsetHeight }, v);
        // En el móvil, si el cartel pisa lo señalado, la luz acaba justo encima del cartel.
        if (rect && v.width < ANCHO_ORDENADOR && rect.top < donde.top && rect.top + rect.height > donde.top) rect.height = donde.top - AIRE * 2 - rect.top;
        const ahora = JSON.stringify([rect, donde]);
        if (ahora !== anterior) {
          anterior = ahora;
          setFoco(rect);
          setSitio(donde);
        }
      }
      vivo = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(vivo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, recorrido]);

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cerrar();
      return;
    }
    if (e.key !== 'Tab') return;
    const botones = [...(cartel.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const primero = botones[0];
    const fin = botones[botones.length - 1];
    const activo = document.activeElement;
    if (e.shiftKey && (activo === primero || activo === titulo.current)) {
      e.preventDefault();
      fin?.focus();
    } else if (!e.shiftKey && activo === fin) {
      e.preventDefault();
      primero?.focus();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60]" onKeyDown={alTeclear} onMouseDown={(e) => { if (!cartel.current?.contains(e.target as Node)) e.preventDefault(); }}>
      {foco ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-2xl shadow-[0_0_0_9999px_rgb(15_23_42/0.5)] motion-safe:transition-all motion-safe:duration-200"
          style={foco}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-slate-900/50" />
      )}
      <div
        ref={cartel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guia-titulo"
        aria-describedby="guia-texto"
        className="absolute w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl ring-1 ring-slate-900/15"
        style={sitio ?? { left: 16, top: 16, visibility: 'hidden' }}
      >
        <p className="text-xs font-medium text-slate-500">{i + 1} de {pasos.length}</p>
        <h2 id="guia-titulo" ref={titulo} tabIndex={-1} aria-describedby="guia-texto" className="mt-1 text-lg font-semibold focus:outline-none">{paso.titulo}</h2>
        <p id="guia-texto" className="mt-1.5 text-sm leading-relaxed text-slate-600">{movil && paso.textoMovil ? paso.textoMovil : paso.texto}</p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" className="-ml-2 mr-auto rounded-md px-2 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900" onClick={() => cerrar()}>Saltar</button>
          {i > 0 ? <button type="button" className="boton-suave" onClick={() => setI(i - 1)}>Atrás</button> : null}
          <button type="button" className="boton" onClick={() => (ultimo ? cerrar(final.pedido) : setI(i + 1))}>{ultimo ? final.boton : 'Siguiente'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

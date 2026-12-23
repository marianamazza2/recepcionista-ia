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
// =============================================================================

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ANCHO_ORDENADOR, colocar, finalDe, pasosDe, type Recorrido, type Rect } from './guia';
import type { Pedido } from './pedir';
import { ir, Mascota } from '../ui';

/** El aire entre lo señalado y el borde oscuro. */
const AIRE = 6;

function buscar(selectores: string[]): HTMLElement | null {
  for (const s of selectores) {
    // El primero que se vea: el menú está dos veces, la columna y el botón del móvil.
    const e = [...document.querySelectorAll<HTMLElement>(s)].find((x) => x.getBoundingClientRect().width > 0);
    if (e) return e;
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
          const left = Math.max(0, r.left - AIRE);
          const top = Math.max(0, r.top - AIRE);
          rect = { left, top, width: Math.min(v.width, r.right + AIRE) - left, height: Math.min(v.height, r.bottom + AIRE) - top };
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
    <div className="tq fixed inset-0 z-[60]" onKeyDown={alTeclear} onMouseDown={(e) => { if (!cartel.current?.contains(e.target as Node)) e.preventDefault(); }}>
      <div aria-hidden="true" className={foco ? 'tq-guia-luz' : 'tq-velo'} style={foco ?? undefined} />
      <div ref={cartel} role="dialog" aria-modal="true" aria-labelledby="guia-titulo" aria-describedby="guia-texto" className="tq-guia absolute !w-[min(380px,calc(100vw-2rem))]" style={sitio ?? { left: 16, top: 16, visibility: 'hidden' }}>
        {/* PC-29: la mascota sale solo en el primer cartel de la primera vez. */}
        {recorrido === 'entrada' && i === 0 ? <Mascota tam={56} /> : null}
        <h2 id="guia-titulo" ref={titulo} tabIndex={-1} aria-describedby="guia-texto" className="tq-titulo-tarjeta !outline-none">{paso.titulo}</h2>
        <p id="guia-texto">{paso.texto}</p>
        <div role="img" aria-label={`${i + 1} de ${pasos.length}`} className="tq-guia__pasos">{pasos.map((x, j) => <i key={x.titulo} className={j <= i ? 'si' : ''} />)}</div>
        <div className="tq-guia__pie">
          <button type="button" className="min-h-11 cursor-pointer text-suave underline underline-offset-4 hover:text-negro" onClick={() => cerrar()}>Saltar</button>
          <span className="flex gap-2">
            {i > 0 ? <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setI(i - 1)}>Atrás</button> : null}
            <button type="button" className="tq-boton" onClick={() => (ultimo ? cerrar(final.pedido) : setI(i + 1))}>{ultimo ? final.boton : 'Siguiente'}</button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

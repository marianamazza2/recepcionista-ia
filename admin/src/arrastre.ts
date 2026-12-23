// =============================================================================
// Arrastrar una cita en la Agenda, como en Google Calendar (PC-27)
// =============================================================================
// Coger una cita la mueve; coger su borde de abajo la alarga o la acorta, de
// cuarto en cuarto de hora. Aquí solo se sabe dónde está el ratón (o el dedo):
// no se guarda nada. Al soltar se avisa con el cambio, y la Agenda pregunta
// antes, porque a la clienta le llega un email. Si cabe o no, lo decide la base.
//
//   · cada columna lleva data-dia y, si es de una persona, data-persona: la
//     cita nunca cambia de persona (PR-05), así que esas otras no la reciben;
//   · con el dedo hay que mantener pulsado (la cita o su borde), para no estorbar al desplazarse;
//   · Esc, o soltarla donde estaba, la deja como estaba.
// =============================================================================

import { useEffect, useRef, useState, type PointerEvent as EventoPuntero } from 'react';

import type { CitaAgenda } from './api';
import { hhmm, minutos } from './huecos';

/** Dónde quedaría la cita. */
export interface Cambio {
  cita: CitaAgenda;
  /** El día en que está ahora. */
  de: string;
  fecha: string;
  hora: string;
  min: number;
}

const PASO = 15;
/** Lo que hay que mover el ratón para que no sea un clic. */
const UMBRAL = 5;
const PULSACION_MS = 350;
/** A esta distancia del borde de la pantalla, el calendario se desplaza solo. */
const BORDE = 56;

const aPaso = (m: number) => Math.round(m / PASO) * PASO;
export const duracionDe = (c: CitaAgenda) => minutos(c.horaFin) - minutos(c.horaInicio);
export const cambia = (x: Cambio) => x.fecha !== x.de || x.hora !== x.cita.horaInicio || x.min !== duracionDe(x.cita);

function desplazable(e: Element | null): Element | null {
  for (let p = e?.parentElement ?? null; p; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return document.scrollingElement;
}

export function useArrastre({ px, alEmpezar, alSoltar }: { px: number; alEmpezar: () => void; alSoltar: (x: Cambio) => void }) {
  const [enCurso, setEnCurso] = useState<Cambio | null>(null);
  const ultimo = useRef({ alEmpezar, alSoltar });
  ultimo.current = { alEmpezar, alSoltar };
  // Tras arrastrar, el navegador manda también un clic: ese no abre la cita.
  const sinClic = useRef(false);
  const parar = useRef<(() => void) | null>(null);
  useEffect(() => () => parar.current?.(), []);

  const coger = (e: EventoPuntero<HTMLElement>, cita: CitaAgenda, de: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    parar.current?.();
    sinClic.current = false;
    const bloque = e.currentTarget;
    const estirar = (e.target as Element).closest('[data-estirar]') !== null;
    const dedo = e.pointerType !== 'mouse';
    const inicio = minutos(cita.horaInicio);
    const dura = duracionDe(cita);
    const caja = bloque.getBoundingClientRect();
    // Por dónde se ha cogido, en minutos: el bloque no salta al empezar.
    const agarre = (e.clientY - (estirar ? caja.bottom : caja.top)) / px;
    const origen = { x: e.clientX, y: e.clientY };
    const punto = { ...origen };
    let activo = false;
    let cambio: Cambio = { cita, de, fecha: de, hora: cita.horaInicio, min: dura };
    let cuadro = 0;
    const columnas = [...document.querySelectorAll<HTMLElement>('[data-dia]')].filter((c) => !c.dataset.persona || c.dataset.persona === cita.staffId);
    const scroll = desplazable(bloque);

    const calcular = () => {
      const suya = columnas.find((c) => c.dataset.dia === (estirar ? de : cambio.fecha)) ?? columnas[0];
      if (!suya) return;
      const col = estirar ? suya : (columnas.find((c) => { const r = c.getBoundingClientRect(); return punto.x >= r.left && punto.x <= r.right; }) ?? suya);
      const [desde, hasta] = [Number(col.dataset.desde), Number(col.dataset.hasta)];
      const m = desde + (punto.y - col.getBoundingClientRect().top) / px - agarre;
      const nuevo: Cambio = estirar
        ? { ...cambio, min: Math.max(inicio + PASO, Math.min(aPaso(m), hasta)) - inicio }
        : { ...cambio, fecha: col.dataset.dia!, hora: hhmm(Math.max(desde, Math.min(aPaso(m), hasta - dura))) };
      if (nuevo.fecha === cambio.fecha && nuevo.hora === cambio.hora && nuevo.min === cambio.min) return;
      cambio = nuevo;
      setEnCurso(nuevo);
    };
    const rodar = () => {
      const arriba = Math.max(0, scroll && scroll !== document.scrollingElement ? scroll.getBoundingClientRect().top : 0);
      const v = punto.y < arriba + BORDE ? -8 : punto.y > window.innerHeight - BORDE ? 8 : 0;
      if (v) {
        scroll?.scrollBy(0, v);
        calcular();
      }
      cuadro = requestAnimationFrame(rodar);
    };
    const empezar = () => {
      activo = true;
      sinClic.current = true;
      ultimo.current.alEmpezar();
      document.documentElement.dataset.arrastrando = estirar ? 'estirar' : 'mover';
      setEnCurso(cambio);
      cuadro = requestAnimationFrame(rodar);
    };
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      punto.x = ev.clientX;
      punto.y = ev.clientY;
      if (!activo) {
        if (Math.hypot(punto.x - origen.x, punto.y - origen.y) < UMBRAL) return;
        // Con el dedo, moverse antes de tiempo es desplazarse por la pantalla.
        if (dedo) return fin();
        empezar();
      }
      calcular();
    };
    const soltar = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const hecho = activo && cambia(cambio);
      fin();
      if (hecho) ultimo.current.alSoltar(cambio);
    };
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && activo) {
        ev.stopPropagation();
        fin();
      }
    };
    // Con la cita ya cogida, el dedo la mueve a ella y no a la pantalla.
    const quieto = (ev: Event) => activo && ev.preventDefault();
    const pulsacion = dedo
      ? setTimeout(() => {
          navigator.vibrate?.(10);
          empezar();
        }, PULSACION_MS)
      : undefined;
    const fin = () => {
      clearTimeout(pulsacion);
      cancelAnimationFrame(cuadro);
      document.removeEventListener('pointermove', mover);
      document.removeEventListener('pointerup', soltar);
      document.removeEventListener('pointercancel', fin);
      document.removeEventListener('keydown', tecla, true);
      bloque.removeEventListener('touchmove', quieto);
      bloque.removeEventListener('contextmenu', quieto);
      delete document.documentElement.dataset.arrastrando;
      parar.current = null;
      setEnCurso(null);
      activo = false;
    };
    parar.current = fin;
    document.addEventListener('pointermove', mover);
    document.addEventListener('pointerup', soltar);
    document.addEventListener('pointercancel', fin);
    document.addEventListener('keydown', tecla, true);
    bloque.addEventListener('touchmove', quieto, { passive: false });
    bloque.addEventListener('contextmenu', quieto);
  };

  /** ¿Es el clic que sigue a un arrastre? Con el teclado (detail 0), nunca. */
  const esArrastre = (detalle: number) => detalle !== 0 && sinClic.current;
  return { enCurso, coger, esArrastre };
}

// =============================================================================
// La guía de la primera vez: qué carteles, cuándo salen y dónde (PC-23)
// =============================================================================
// Dos recorridos cortos con texto fijo (no gastan IA): el de ENTRADA (4), al
// entrar por primera vez, y el del PORTAL (5), al terminar el alta. Aquí solo
// hay datos y funciones puras (tests/guia.test.ts); el cartel es CartelGuia.tsx.
//
// Cada paso dice en qué pantalla está y qué señala: un `data-guia` del marco o
// el id de una sección de la ficha compartida, que no sabe nada de la guía.
//
// Lo lee el cliente: español de España, de tú.
// =============================================================================

import type { Pedido } from './pedir.js';

export type Recorrido = 'entrada' | 'portal';
/** Lo que ya terminó o saltó esta cuenta (lo guarda el servidor, no el navegador). */
export type GuiaVista = Record<Recorrido, boolean>;

export interface Paso {
  /** La pantalla (hash sin «#/») en la que está lo que señala. */
  ruta: string;
  /** Lo que señala: el primero de estos que se vea. */
  objetivo: string[];
  titulo: string;
  texto: string;
  /** Si en el móvil hay que decirlo de otra forma. */
  textoMovil?: string;
}

interface Alta {
  terminada: boolean;
  hechas: string[];
}

export function pasosDe(recorrido: Recorrido, alta: Alta): Paso[] {
  if (recorrido === 'entrada') {
    return [
      {
        ruta: 'asistente',
        objetivo: ['[data-guia="caja"]'],
        titulo: 'Habla con tu agente',
        texto: 'Escribe aquí como en cualquier chat. Le cuentas cómo es tu negocio y él lo carga por ti, sin formularios. Antes de guardar nada, te enseña un resumen.',
      },
      {
        ruta: 'asistente',
        objetivo: ['[data-guia="sugerencias"]'],
        titulo: '¿No sabes por dónde empezar?',
        texto: 'Toca una de estas sugerencias y el agente te va preguntando lo que necesita.',
      },
      {
        ruta: 'asistente',
        objetivo: ['[data-guia="menu"]'],
        titulo: 'Agente y Portal',
        texto: 'En Agente, hablas. En Portal, ves todo lo que vas cargando y lo cambias a mano cuando quieras.',
        textoMovil: 'Abre este menú para pasar de Agente a Portal. En Agente, hablas. En Portal, ves todo lo que vas cargando y lo cambias a mano cuando quieras.',
      },
      {
        ruta: 'inicio',
        objetivo: ['[data-guia="alta"]'],
        titulo: alta.terminada ? 'Tu alta' : 'Lo que falta de tu alta',
        texto: alta.terminada
          ? 'Aquí ves cómo está tu alta. La tuya ya está completa.'
          : 'Aquí ves lo que ya has cargado y lo que falta. Puedes hacerlo en el orden que quieras y parar cuando te venga bien.',
      },
    ];
  }
  return [
    {
      ruta: 'agenda',
      objetivo: ['[data-guia="agenda"]'],
      titulo: 'Tu agenda',
      texto: 'Aquí ves las citas del día y de la semana. Pincha un hueco libre para cargar una cita, o una cita para verla, moverla o cancelarla.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['#festivos'],
      titulo: 'Festivos y ausencias',
      texto: 'Apunta aquí los días que cierras y las vacaciones de tu equipo. En esas fechas no se ofrecen citas.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['#documentos'],
      titulo: 'Documentos y preguntas frecuentes',
      texto: 'Sube tu carta de tratamientos o tus hojas de cuidados para que tu recepcionista sepa lo que dicen. Justo encima tienes las preguntas frecuentes, para las respuestas cortas.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['#chat'],
      titulo: 'El chat en tu web',
      texto: 'Elige el color y el logo del chat que verán tus clientas en tu web.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['#google'],
      titulo: 'Google Calendar',
      texto: 'Si usas Google Calendar, conéctalo aquí y verás también allí las citas de tu agenda.',
    },
  ];
}

/** El botón que cierra el recorrido: el de entrada invita a hacer el alta. */
export function finalDe(recorrido: Recorrido, alta: Alta): { boton: string; pedido?: Pedido } {
  if (recorrido === 'portal' || alta.terminada) return { boton: 'Terminar' };
  return alta.hechas.length === 0 ? { boton: 'Empezar el alta', pedido: 'empezar' } : { boton: 'Seguir con el alta', pedido: 'seguir' };
}

/**
 * Qué recorrido toca enseñar solo, si alguno.
 *   · Dentro de una conversación, ninguno: no se tapa lo que dice el agente
 *     (la del portal espera a que salga del chat donde terminó el alta).
 *   · Nunca los dos seguidos en la misma visita si el alta ya venía terminada.
 */
export function recorridoQueToca(e: { vista: GuiaVista; terminada: boolean; pantalla: string; alEntrar: { entradaVista: boolean; terminada: boolean } }): Recorrido | null {
  if (e.pantalla === 'chat' || e.pantalla === 'nuevo') return null;
  if (!e.vista.entrada) return 'entrada';
  if (e.terminada && !e.vista.portal && (e.alEntrar.entradaVista || !e.alEntrar.terminada)) return 'portal';
  return null;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A partir de este ancho hay barra lateral (el `md` de Tailwind). */
export const ANCHO_ORDENADOR = 768;
const HUECO = 14;
const BORDE = 16;

/**
 * Dónde va el cartel. En el ordenador, junto a lo que señala (debajo, encima o
 * al lado) y, si no cabe, en la esquina de abajo. En el móvil, abajo; si lo que
 * señala está abajo, justo encima. Sin nada que señalar, en el centro.
 */
export function colocar(r: Rect | null, cartel: { width: number; height: number }, v: { width: number; height: number }): { left: number; top: number } {
  const entre = (x: number, max: number) => Math.max(BORDE, Math.min(x, max));
  const maxLeft = v.width - cartel.width - BORDE;
  const maxTop = v.height - cartel.height - BORDE;
  const centro = entre((v.width - cartel.width) / 2, maxLeft);
  if (!r) return { left: centro, top: entre((v.height - cartel.height) / 2, maxTop) };
  const encima = r.top - HUECO - cartel.height;
  const debajo = r.top + r.height + HUECO;
  if (v.width < ANCHO_ORDENADOR) {
    const tapa = r.top + r.height > maxTop - HUECO;
    return { left: centro, top: tapa && encima >= BORDE ? encima : entre(maxTop, maxTop) };
  }
  const alineado = entre(r.left + r.width / 2 - cartel.width / 2, maxLeft);
  if (debajo <= maxTop) return { left: alineado, top: debajo };
  if (encima >= BORDE) return { left: alineado, top: encima };
  const alto = entre(r.top, maxTop);
  if (r.left + r.width + HUECO <= maxLeft) return { left: r.left + r.width + HUECO, top: alto };
  if (r.left - HUECO - cartel.width >= BORDE) return { left: r.left - HUECO - cartel.width, top: alto };
  return { left: maxLeft, top: entre(maxTop, maxTop) };
}

// =============================================================================
// La guía de la primera vez: qué carteles, cuándo salen y dónde (PC-23)
// =============================================================================
// Dos recorridos cortos con texto fijo (no gastan IA): el de ENTRADA (5), al
// entrar por primera vez, y el del PORTAL (6), al terminar el alta. Los dos
// empiezan en Inicio y pasan por las cuatro opciones del menú, en su orden.
// Aquí solo hay datos y funciones puras (tests/guia.test.ts); el cartel es
// CartelGuia.tsx. Ir al Asistente enseña un chat vacío: no crea ninguno.
//
// Cada paso dice en qué pantalla está y qué señala: un `data-guia` del portal.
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
}

interface Alta {
  terminada: boolean;
  hechas: string[];
}

/** El del Asistente con el alta ya hecha: el mismo en los dos recorridos. */
const ASISTENTE: Paso = {
  ruta: 'asistente',
  objetivo: ['[data-guia="caja"]'],
  titulo: 'Y aquí hablamos',
  texto: 'Pídeme aquí cualquier cambio, como en cualquier chat. Antes de guardar, te enseño un resumen.',
};

export function pasosDe(recorrido: Recorrido, alta: Alta): Paso[] {
  if (recorrido === 'entrada') {
    const agenda: Paso = { ruta: 'agenda', objetivo: ['[data-guia="agenda"]'], titulo: 'Aquí, tus citas', texto: 'En Agenda verás las que reserve yo y las que apuntes tú, día a día.' };
    const configuracion: Paso = { ruta: 'configuracion', objetivo: ['[data-guia="config-negocio"]'], titulo: 'Y todo, a mano', texto: 'En Configuración está lo que sé de tu negocio. Puedes revisarlo y cambiarlo cuando quieras, sin pasar por el chat.' };
    if (alta.terminada) {
      return [
        { ruta: 'inicio', objetivo: ['[data-guia="banda"]'], titulo: 'Hola, soy Tiqsi', texto: 'Esto es Inicio. Aquí ves cada día lo que he reservado, tus citas y quién espera una llamada.' },
        agenda,
        ASISTENTE,
        configuracion,
      ];
    }
    return [
      {
        ruta: 'inicio',
        objetivo: ['[data-guia="banda"]'],
        titulo: 'Hola, soy Tiqsi',
        texto: 'Esto es Inicio. Aquí ves cuánto te falta para que empiece a atender a tus clientas.',
      },
      {
        ruta: 'inicio',
        objetivo: ['[data-guia="alta"]'],
        titulo: 'Son cinco pasos',
        texto: 'Hazlos en el orden que quieras: pulsa «Completar» y te voy preguntando. Puedes parar y seguir otro día.',
      },
      agenda,
      {
        ruta: 'asistente',
        objetivo: ['[data-guia="caja"]'],
        titulo: 'Y aquí hablamos',
        texto: 'Cuéntame cómo es tu negocio, como en cualquier chat, y yo voy cargando la información en la sección de Configuración.',
      },
      configuracion,
    ];
  }
  return [
    {
      ruta: 'inicio',
      objetivo: ['[data-guia="banda"]'],
      titulo: 'Tu día, en Inicio',
      texto: 'Con el alta hecha, aquí ves cada día lo que he reservado, tus citas y quién espera una llamada.',
    },
    {
      ruta: 'agenda',
      objetivo: ['[data-guia="agenda"]'],
      titulo: 'Tu agenda',
      texto: 'Cada persona tiene su color. Toca un hueco libre para apuntar una cita, o una cita para verla, moverla o cancelarla.',
    },
    ASISTENTE,
    {
      ruta: 'configuracion',
      objetivo: ['[data-guia="config-equipo"]'],
      titulo: 'Festivos y ausencias',
      texto: 'En «Días especiales» apuntas cuándo cierras y las vacaciones de tu equipo. Esos días no doy hora.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['[data-guia="config-sabe"]'],
      titulo: 'Lo que sé de tu negocio',
      texto: 'Sube tu carta o tus hojas de cuidados y escribe las preguntas de siempre. Con eso contesto a tus clientas.',
    },
    {
      ruta: 'configuracion',
      objetivo: ['[data-guia="config-web"]'],
      titulo: 'El chat en tu web',
      texto: 'Elige su color y su logo. Si usas Google Calendar, conéctalo aquí también.',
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
 * Dónde va el cartel, siempre pegado a lo que señala. En el ordenador, debajo si
 * es algo bajo y ancho (la caja del chat) y, si no, a su lado; en el móvil,
 * debajo o encima. Si no cabe en ningún sitio, en la esquina de abajo. Sin nada
 * que señalar, en el centro.
 */
export function colocar(r: Rect | null, cartel: { width: number; height: number }, v: { width: number; height: number }): { left: number; top: number } {
  const entre = (x: number, max: number) => Math.max(BORDE, Math.min(x, max));
  const maxLeft = v.width - cartel.width - BORDE;
  const maxTop = v.height - cartel.height - BORDE;
  const centro = entre((v.width - cartel.width) / 2, maxLeft);
  if (!r) return { left: centro, top: entre((v.height - cartel.height) / 2, maxTop) };
  const movil = v.width < ANCHO_ORDENADOR;
  const encima = r.top - HUECO - cartel.height;
  const debajo = r.top + r.height + HUECO;
  const derecha = r.left + r.width + HUECO;
  const izquierda = r.left - HUECO - cartel.width;
  const alineado = movil ? centro : entre(r.left, maxLeft);
  const vertical = debajo <= maxTop ? { left: alineado, top: debajo } : encima >= BORDE ? { left: alineado, top: encima } : null;
  const alto = entre(r.top, maxTop);
  const lado = movil ? null : derecha <= maxLeft ? { left: derecha, top: alto } : izquierda >= BORDE ? { left: izquierda, top: alto } : null;
  const bajoYAncho = r.width > r.height * 2.5;
  return (bajoYAncho ? (vertical ?? lado) : (lado ?? vertical)) ?? { left: movil ? centro : maxLeft, top: Math.max(BORDE, maxTop) };
}

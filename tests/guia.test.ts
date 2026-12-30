// La guía de la primera vez (PC-23): qué recorrido toca, cómo acaba y dónde va
// el cartel. Funciones puras de admin/src/portal/guia.ts: sin base ni navegador.

import { describe, expect, it } from 'vitest';

import { colocar, finalDe, pasosDe, recorridoQueToca } from '../admin/src/portal/guia.js';

const NUEVA = { terminada: false, hechas: [] };
const toca = (vista: [boolean, boolean], terminada: boolean, pantalla: string, alEntrar: [boolean, boolean]) =>
  recorridoQueToca({ vista: { entrada: vista[0], portal: vista[1] }, terminada, pantalla, alEntrar: { entradaVista: alEntrar[0], terminada: alEntrar[1] } });

describe('qué recorrido sale solo', () => {
  it('la primera vez, el de entrada; visto, ninguno', () => {
    expect(toca([false, false], false, '', [false, false])).toBe('entrada');
    expect(toca([true, false], false, '', [true, false])).toBeNull();
    expect(toca([true, true], true, '', [true, true])).toBeNull();
  });
  it('al terminar el alta, el del portal, pero no encima del chat', () => {
    expect(toca([true, false], true, 'chat', [false, false])).toBeNull();
    expect(toca([true, false], true, 'nuevo', [false, false])).toBeNull();
    expect(toca([true, false], true, 'portal', [false, false])).toBe('portal');
    // Terminó, cerró sin salir del chat y vuelve otro día.
    expect(toca([true, false], true, '', [true, true])).toBe('portal');
  });
  it('nunca los dos seguidos si el alta ya venía terminada', () => {
    expect(toca([false, false], true, '', [false, true])).toBe('entrada');
    expect(toca([true, false], true, '', [false, true])).toBeNull();
  });
});

describe('los carteles', () => {
  it('empiezan en Inicio y siguen el orden del menú; el de entrada acaba en el alta', () => {
    const rutas = (r: 'entrada' | 'portal', terminada = false) => pasosDe(r, { terminada, hechas: [] }).map((x) => x.ruta);
    expect(rutas('entrada')).toEqual(['inicio', 'inicio', 'agenda', 'asistente', 'configuracion']);
    expect(rutas('entrada', true)).toEqual(['inicio', 'agenda', 'asistente', 'configuracion']);
    expect(rutas('portal', true)).toEqual(['inicio', 'agenda', 'asistente', 'configuracion', 'configuracion', 'configuracion']);
    expect(finalDe('entrada', NUEVA)).toEqual({ boton: 'Empezar el alta', pedido: 'empezar' });
    expect(finalDe('entrada', { terminada: false, hechas: ['negocio'] })).toEqual({ boton: 'Seguir con el alta', pedido: 'seguir' });
    expect(finalDe('entrada', { terminada: true, hechas: [] })).toEqual({ boton: 'Terminar' });
    expect(finalDe('portal', NUEVA)).toEqual({ boton: 'Terminar' });
  });
  it('pasan por las cuatro opciones del menú: la primera vez, con el alta a medias y recién terminada', () => {
    const casos = [['entrada', []], ['entrada', ['negocio', 'servicios']], ['portal', ['negocio', 'servicios', 'profesionales', 'horario', 'reglas']]] as const;
    for (const [recorrido, hechas] of casos) {
      const pasos = pasosDe(recorrido, { terminada: recorrido === 'portal', hechas: [...hechas] });
      expect([...new Set(pasos.map((x) => x.ruta))], `${recorrido}, ${hechas.length} hechas`).toEqual(['inicio', 'agenda', 'asistente', 'configuracion']);
      expect(pasos.find((x) => x.ruta === 'asistente')!.objetivo).toEqual(['[data-guia="caja"]']);
    }
  });
  it('nunca se salen de la pantalla, y van pegados sin tapar lo que señalan', () => {
    const cartel = { width: 340, height: 200 };
    const movil = { width: 390, height: 800 };
    expect(colocar({ left: 330, top: 8, width: 44, height: 44 }, cartel, movil)).toEqual({ left: 25, top: 66 });
    // En el ordenador, algo bajo y ancho lo lleva debajo; una tarjeta, al lado.
    const pc = { width: 1440, height: 900 };
    expect(colocar({ left: 600, top: 370, width: 750, height: 64 }, cartel, pc)).toEqual({ left: 600, top: 448 });
    expect(colocar({ left: 300, top: 300, width: 540, height: 290 }, cartel, pc)).toEqual({ left: 854, top: 300 });
    expect(colocar({ left: 864, top: 300, width: 540, height: 290 }, cartel, pc)).toEqual({ left: 510, top: 300 });
    const caja = { left: 10, top: 720, width: 370, height: 60 };
    expect(colocar(caja, cartel, movil).top + 200).toBeLessThan(caja.top);
    for (const v of [movil, { width: 1280, height: 720 }])
      for (const r of [null, { left: 0, top: 0, width: v.width, height: v.height }, { left: v.width - 30, top: 0, width: 30, height: 30 }]) {
        const s = colocar(r, cartel, v);
        expect(s.left).toBeGreaterThanOrEqual(16);
        expect(s.top).toBeGreaterThanOrEqual(16);
        expect(s.left + 340).toBeLessThanOrEqual(v.width - 16);
        expect(s.top + 200).toBeLessThanOrEqual(v.height - 16);
      }
  });
});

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
  it('son 4 y 5, y el de entrada acaba en el alta', () => {
    expect(pasosDe('entrada', NUEVA)).toHaveLength(4);
    expect(pasosDe('portal', NUEVA)).toHaveLength(5);
    expect(finalDe('entrada', NUEVA)).toEqual({ boton: 'Empezar el alta', pedido: 'empezar' });
    expect(finalDe('entrada', { terminada: false, hechas: ['negocio'] })).toEqual({ boton: 'Seguir con el alta', pedido: 'seguir' });
    expect(finalDe('entrada', { terminada: true, hechas: [] })).toEqual({ boton: 'Terminar' });
    expect(finalDe('portal', NUEVA)).toEqual({ boton: 'Terminar' });
  });
  it('nunca se salen de la pantalla, y en el móvil van abajo sin tapar lo que señalan', () => {
    const cartel = { width: 340, height: 200 };
    const movil = { width: 390, height: 800 };
    expect(colocar({ left: 8, top: 8, width: 40, height: 40 }, cartel, movil).top).toBe(800 - 200 - 16);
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

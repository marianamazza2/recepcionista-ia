// El horario como se edita en el portal y como se guarda (portal nuevo · N.9; PC-26, PI-19).

import { describe, expect, it } from 'vitest';

import { copiarDiaEditor, escribirSemana, leerSemana, notaSemana, ponerDia, semanaEnPalabras, type TramoDia } from '../admin/src/horario.js';

const t = (weekday: number, ...horas: string[]): TramoDia[] => horas.map((h) => ({ weekday, apertura: h.split('-')[0]!, cierre: h.split('-')[1]! }));
const PARTIDO = ['09:00-14:00', '16:00-20:00'];
const orden = (xs: TramoDia[]) => [...xs].sort((a, b) => a.weekday - b.weekday || a.apertura.localeCompare(b.apertura));

describe('la pausa del mediodía, una vez para todos los días', () => {
  it('se lee una sola y se guarda como dos tramos en cada día que toca; el sábado de mañana sigue igual', () => {
    const local = [1, 2, 3, 4, 5].flatMap((w) => t(w, ...PARTIDO)).concat(t(6, '10:00-14:00'));
    const s = leerSemana(local, [], null);
    expect(s.porDia).toBe(false);
    expect(s.pausa).toEqual({ de: '14:00', a: '16:00' });
    expect(orden(escribirSemana(s, null).tramos)).toEqual(orden(local));
    const nueva = escribirSemana({ ...s, pausa: { de: '13:30', a: '15:00' } }, null).tramos;
    expect(nueva).toHaveLength(11);
    expect(nueva.filter((x) => x.weekday === 1).map((x) => `${x.apertura}-${x.cierre}`)).toEqual(['09:00-13:30', '15:00-20:00']);
    expect(escribirSemana({ ...s, pausa: null }, null).tramos).toHaveLength(6);
  });

  it('prueba 19: con pausas distintas por día no se iguala ninguna, ni al cambiar una hora', () => {
    const local = [...t(1, ...PARTIDO), ...t(2, '09:00-13:00', '15:00-20:00'), ...t(3, '09:00-11:00', '12:00-14:00', '16:00-20:00')];
    const s = leerSemana(local, [], null);
    expect(s).toMatchObject({ porDia: true, pausa: null });
    expect(orden(escribirSemana(s, null).tramos)).toEqual(orden(local));
    s.dias[2] = { ...s.dias[2]!, de: '10:00' };
    expect(escribirSemana(s, null).tramos.filter((x) => x.weekday !== 2)).toEqual(local.filter((x) => x.weekday !== 2));
    expect(escribirSemana(s, null).tramos.filter((x) => x.weekday === 2)[0]!.apertura).toBe('10:00');
  });

  it('un día seguido entre días partidos también es «por día»: no se le mete una pausa sin querer', () => {
    const local = [...t(1, ...PARTIDO), ...t(5, '09:00-20:00')];
    const s = leerSemana(local, [], null);
    expect(s.porDia).toBe(true);
    expect(orden(escribirSemana(s, null).tramos)).toEqual(orden(local));
  });
});

describe('el horario de una persona (PI-19)', () => {
  const local = [1, 2, 3, 4, 5].flatMap((w) => t(w, '09:00-20:00'));
  it('lo que no se toca sigue heredando el del local', () => {
    const s = leerSemana([], [2], local);
    expect(escribirSemana(s, local)).toEqual({ tramos: [], libres: [2] });
    const cambiado = { ...s, dias: { ...s.dias, 1: { ...s.dias[1]!, a: '14:00' } } };
    expect(escribirSemana(cambiado, local)).toEqual({ tramos: t(1, '09:00-14:00'), libres: [2] });
  });
  it('unas horas propias iguales a las del local siguen siendo propias', () => {
    expect(escribirSemana(leerSemana(t(1, '09:00-20:00'), [], local), local).tramos).toEqual(t(1, '09:00-20:00'));
  });
  it('poner horas, volver a «como el local», no trabajar y copiar', () => {
    let s = ponerDia(leerSemana([], [], local), 6, 'propias', local);
    expect(escribirSemana(s, local).tramos).toEqual(t(6, '10:00-14:00'));
    s = ponerDia(ponerDia(s, 6, 'local', local), 1, 'libre', local);
    expect(escribirSemana(s, local)).toEqual({ tramos: [], libres: [1] });
    s = copiarDiaEditor(s, 1, [2, 3], local);
    expect(escribirSemana(s, local).libres).toEqual([1, 2, 3]);
    s = copiarDiaEditor(s, 4, [1, 6], local);
    expect(escribirSemana(s, local)).toEqual({ tramos: [], libres: [2, 3] });
  });
});

it('en palabras', () => {
  expect(semanaEnPalabras([1, 2, 3, 4, 5].flatMap((w) => t(w, '09:00-20:00')).concat(t(6, '10:00-14:00')))).toBe('Lunes a viernes de 9 a 20, sábado de 10 a 14');
  expect(semanaEnPalabras([...t(1, ...PARTIDO), ...t(2, ...PARTIDO)])).toBe('Lunes y martes de 9 a 14 y de 16 a 20');
  expect(semanaEnPalabras([])).toBe('');
  const L = [1, 2, 3, 4, 5, 6].flatMap((w) => t(w, '09:00-20:00')).map((x) => ({ ...x, staffId: null as string | null }));
  expect(notaSemana(L, 'n', [6])).toBe('Libra los sábados');
  expect(notaSemana(L, 'n', [])).toBe('Como el local');
  expect(notaSemana(L, 'n', [1, 2, 3, 4, 5, 6])).toBe('No trabaja ningún día');
  expect(notaSemana([...L, ...[1, 2, 3, 4, 5, 6].flatMap((w) => t(w, '15:00-20:00')).map((x) => ({ ...x, staffId: 'n' }))], 'n', [])).toBe('Solo tardes');
});

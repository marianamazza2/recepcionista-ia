// Los huecos que se pueden pinchar en la agenda (portal nuevo · N.7; PC-27).

import { expect, it } from 'vitest';

import { hhmm, huecosLibres } from '../admin/src/huecos.js';

const ver = (xs: { desde: number; hasta: number }[]) => xs.map((h) => `${hhmm(h.desde)}-${hhmm(h.hasta)}`);
const cita = (horaInicio: string, horaFin: string) => ({ horaInicio, horaFin });

it('lo libre entre citas, sin los ratos de menos de media hora', () => {
  expect(ver(huecosLibres([{ desde: '09:00', hasta: '20:00' }], [cita('10:30', '11:15'), cita('09:00', '10:15'), cita('12:15', '13:15')], 0))).toEqual(['11:15-12:15', '13:15-20:00']);
});
it('la pausa del mediodía no es un hueco', () => {
  expect(ver(huecosLibres([{ desde: '09:00', hasta: '14:00' }, { desde: '16:00', hasta: '20:00' }], [], 0))).toEqual(['09:00-14:00', '16:00-20:00']);
});
it('hoy, solo lo que queda por delante', () => {
  expect(ver(huecosLibres([{ desde: '09:00', hasta: '20:00' }], [cita('11:00', '12:00')], 605))).toEqual(['10:15-11:00', '12:00-20:00']);
  expect(huecosLibres([{ desde: '09:00', hasta: '20:00' }], [], 1190)).toEqual([]);
});
it('una cita encima de otra no inventa huecos', () => {
  expect(ver(huecosLibres([{ desde: '09:00', hasta: '13:00' }], [cita('09:00', '12:00'), cita('10:00', '10:30')], 0))).toEqual(['12:00-13:00']);
});

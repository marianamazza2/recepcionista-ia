// =============================================================================
// Las líneas de la portada de Configuración (portal nuevo · N.9; PC-26)
// Cada una dice lo que hay puesto ahora. Funciones puras: sin base.
// =============================================================================

import { describe, expect, it } from 'vitest';

import type { Documentos, Negocio } from '../admin/src/api.js';
import { diasEspeciales, resumenChat, resumenDocumentos, resumenEspeciales, resumenRecordatorios, resumenReglas, resumenServicios } from '../admin/src/ficha/resumen.js';

const negocio = (x: object) => ({ servicios: [], profesionales: [], festivos: [], turnosSueltos: [], chat: { dominios: [] }, ...x }) as unknown as Negocio;
const servicio = (precio: number | null, activo = true) => ({ precio, activo, duracionMin: 60 });
const nuria = { id: 'n', nombre: 'Núria', activo: true, orden: 0 };

describe('lo que dice cada línea de Configuración', () => {
  it('servicios: cuántos y entre qué precios, sin contar los que no se ofrecen', () => {
    expect(resumenServicios(negocio({ servicios: [servicio(25), servicio(120), servicio(900, false)] }))).toBe('2 servicios, de 25 a 120 €');
    expect(resumenServicios(negocio({ servicios: [servicio(45.5)] }))).toBe('1 servicio, a 45,50 €');
    expect(resumenServicios(negocio({ servicios: [servicio(null)] }))).toBe('1 servicio');
    expect(resumenServicios(negocio({}))).toBe('Todavía no hay ninguno');
  });

  it('reservas, chat y recordatorios', () => {
    expect(resumenReglas(negocio({ reglas: { cancelacionPlazoHoras: 24 } }))).toBe('Se cancela hasta 24 horas antes');
    expect(resumenReglas(negocio({ reglas: { cancelacionPlazoHoras: 1 } }))).toBe('Se cancela hasta 1 hora antes');
    expect(resumenReglas(negocio({ reglas: { cancelacionPlazoHoras: 0 } }))).toBe('Se cancela en cualquier momento');
    expect(resumenChat(negocio({ chat: { dominios: ['www.olea.example', 'olea.example'] } }))).toBe('olea.example');
    expect(resumenRecordatorios(negocio({ recordatorios: { activos: false, horasAntes: 24 } }))).toBe('Apagados');
  });

  it('días especiales: festivos, ausencias y días extra en una sola lista por fecha', () => {
    const n = negocio({
      profesionales: [nuria],
      festivos: [
        { id: 'f', staffId: null, fechaDesde: '2027-03-26', fechaHasta: '2027-03-26', diaEntero: true, motivo: 'Viernes Santo' },
        { id: 'a', staffId: 'n', fechaDesde: '2027-01-21', fechaHasta: '2027-01-22', diaEntero: true, motivo: null },
        { id: 'c', staffId: null, fechaDesde: '2027-02-01', fechaHasta: '2027-02-01', diaEntero: false, horaDesde: '12:00', horaHasta: '13:30', motivo: null },
      ],
      turnosSueltos: [{ id: 't', staffId: 'n', fecha: '2027-02-06', apertura: '10:00', cierre: '14:00', motivo: null }],
    });
    expect(diasEspeciales(n).map((e) => [e.id, e.tipo, e.que])).toEqual([
      ['a', 'Ausencia', 'Núria no trabaja hasta el viernes 22 de enero'],
      ['c', 'Cierre', 'Cerrado de 12 a 13:30'],
      ['t', 'Día extra', 'Núria trabaja de 10 a 14'],
      ['f', 'Festivo', 'Cerrado por Viernes Santo'],
    ]);
    expect(resumenEspeciales(n, true)).toBe('El próximo: jue 21 ene');
    expect(resumenEspeciales(n, false)).toMatch(/^El próximo: jueves 21 de enero, Núria no trabaja/);
    expect(resumenEspeciales(negocio({}), false)).toBe('Ninguno apuntado');
  });

  it('documentos: si algo no coincide, se ve sin abrirlo', () => {
    const doc = (x: object) => ({ titulo: 'Carta', creado: '2027-01-01', reemplazado: null, preguntas: [], viejos: [], ...x });
    const d = (...documentos: object[]) => ({ documentos }) as unknown as Documentos;
    expect(resumenDocumentos(d(doc({}), doc({ titulo: 'Bonos', creado: '2027-01-05' })), false)).toBe('2 documentos, el último «Bonos»');
    expect(resumenDocumentos(d(doc({ preguntas: [{ que: 'el precio de Peeling' }] })), true)).toBe('1 documento. Hay un precio que revisar');
    expect(resumenDocumentos(d(doc({ preguntas: [{ que: 'el precio de Peeling' }], viejos: [{ que: 'la dirección' }] })), true)).toBe('1 documento. Hay 2 datos que revisar');
  });
});

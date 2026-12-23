// =============================================================================
// El color de cada persona (portal nuevo · N.8; PC-27)
// =============================================================================
// El color sale de `orden`, el puesto por orden de alta en el negocio contando
// también a las desactivadas. Así nadie cambia de color cuando alguien se va, y
// desde la séptima persona los seis colores se repiten (prueba 17 del plan).

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, it } from 'vitest';

import { agendaDelRango } from '../src/citas/manual.js';
import { createSql } from '../src/db/client.js';
import { crearNegocio, leerNegocio } from '../src/db/negocios.js';

const sql = createSql(undefined, { max: 2 });
const NOMBRES = ['Zoe', 'Blanca', 'Marta', 'Ana', 'Nora', 'Eva', 'Carla'];
let id: string;

beforeAll(async () => {
  ({ id } = await crearNegocio(sql, { nombre: `Colores ${randomUUID().slice(0, 6)}`, sector: null, timezone: 'Europe/Madrid' }));
  // De una en una: el orden es el de alta, no el del abecedario.
  for (const [i, nombre] of NOMBRES.entries()) {
    await sql`insert into public.staff (business_id, nombre, created_at) values (${id}, ${nombre}, ${new Date(Date.UTC(2026, 0, 1 + i))})`;
  }
});
afterAll(async () => {
  await sql`delete from public.businesses where id = ${id}`;
  await sql.end();
});

const enLaAgenda = async () => (await agendaDelRango(sql, id, '2030-10-14', 7)).profesionales.map((p) => [p.nombre, p.orden]);
const enLaFicha = async () => new Map((await leerNegocio(sql, id))!.profesionales.map((p) => [p.nombre, p.orden]));

it('el puesto es el de alta, igual en la agenda y en la configuración', async () => {
  expect(await enLaAgenda()).toEqual(NOMBRES.map((n, i) => [n, i]));
  expect([...(await enLaFicha())]).toEqual(NOMBRES.map((n, i) => [n, i]));
});

it('al desactivar a la segunda, nadie cambia de color', async () => {
  await sql`update public.staff set activo = false where business_id = ${id} and nombre = 'Blanca'`;
  expect(await enLaAgenda()).toEqual(NOMBRES.map((n, i) => [n, i]).filter(([n]) => n !== 'Blanca'));
  expect((await enLaFicha()).get('Blanca')).toBe(1);
  expect((await enLaFicha()).get('Carla')).toBe(6);
});

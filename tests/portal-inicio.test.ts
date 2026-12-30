// =============================================================================
// El Inicio del portal por su API (portal nuevo · N.3 y N.4; PC-24)
// =============================================================================
//   · Lo reservado desde el cierre, las citas de hoy con la siguiente, y la
//     semana, con el reloj del servidor y en la hora del negocio.
//   · Una cita hecha desde «Probar el chat» (PI-13) no cuenta.
//   · «Esperan tu llamada»: solo quien dejó teléfono, con el motivo de la lista
//     fija y NUNCA el resumen (PL-12). «Hecho» la quita, también del panel.
//   · Una cuenta no ve ni toca lo de otro negocio (PC-02).
// Qué es «cerrado» y qué reservas cuentan, a fondo: supabase/tests/23.
// Lunes 14/10/2030 a las 10:00. Los negocios se borran al terminar.
// =============================================================================

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SupabaseAdapter } from '../src/adapters/booking/supabase.js';
import { EmailDePrueba } from '../src/adapters/email/prueba.js';
import { createApi } from '../src/api/app.js';
import { AJUSTES_DE_SERIE } from '../src/core/agent.js';
import { localToUtc } from '../src/core/time.js';
import { createSql } from '../src/db/client.js';
import { motivoParaElNegocio } from '../src/db/inicio.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../src/db/portal.js';
import { derivacionesPendientes } from '../src/db/visor.js';
import { MOTIVOS_DERIVACION } from '../src/core/tools/derivar.js';
import { AuthFalsa } from './helpers/auth-falsa.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from './helpers/fixtures.js';
import { ModeloSimulado } from './helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 4 });
const madrid = (f: string, h: string) => localToUtc(f, h, 'Europe/Madrid');
const AHORA = madrid('2030-10-14', '10:00');
const api = createApi({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: new EmailDePrueba({ silencioso: true }), baseUrl: 'http://api.test', now: () => AHORA, auth: new AuthFalsa() });

let a: TestBusiness;
let b: TestBusiness;
let deA: string;
let deB: string;

async function sesionDe(n: TestBusiness): Promise<string> {
  const { token } = await crearInvitacion(sql, n.businessId, `inicio-${randomUUID().slice(0, 8)}@ejemplo.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('la invitación no vale');
  return abrirSesion(sql, (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!, AHORA);
}

async function pedir(metodo: string, camino: string, token: string | null = deA): Promise<{ status: number; body: any }> {
  const r = await api(new Request(`http://api.test/api/portal/${camino}`, { method: metodo, headers: token ? { authorization: `Bearer ${token}` } : {} }), { ip: null });
  return { status: r.status, body: await r.json() };
}

async function cita(n: TestBusiness, inicio: Date, creada: Date, origen = 'agente'): Promise<string> {
  const [r] = await sql<{ id: string }[]>`
    insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, created_at, origen)
    values (${n.businessId}, ${n.staffId}, ${n.serviceId}, ${n.customerId}, ${inicio}, ${new Date(inicio.getTime() + 3_600_000)}, ${creada}, ${origen}::public.appointment_origen) returning id`;
  return r!.id;
}

async function derivacion(n: TestBusiness, motivo: string, conTelefono = true, prueba = false): Promise<string> {
  const conv = randomUUID();
  const cuando = new Date(AHORA.getTime() - 40 * 60_000);
  await sql`insert into public.conversations (id, business_id, customer_id, prueba, created_at) values (${conv}, ${n.businessId}, ${conTelefono ? n.customerId : null}, ${prueba}, ${cuando})`;
  await sql`insert into public.messages (business_id, conversation_id, rol, contenido) values (${n.businessId}, ${conv}, 'user', 'hola')`;
  const [r] = await sql<{ id: string }[]>`insert into public.escalations (business_id, conversation_id, motivo, created_at) values (${n.businessId}, ${conv}, ${motivo}, ${cuando}) returning id`;
  return r!.id;
}

beforeAll(async () => {
  a = await createTestBusiness(sql, 'test-inicio-a');
  b = await createTestBusiness(sql, 'test-inicio-b');
  for (const n of [a, b]) {
    await sql`delete from public.business_hours where business_id = ${n.businessId}`;
    await sql`insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre) select ${n.businessId}, d, '09:00', '20:00' from generate_series(1, 5) d`;
  }
  deA = await sesionDe(a);
  deB = await sesionDe(b);
});

afterAll(async () => {
  await deleteTestBusiness(sql, a.businessId);
  await deleteTestBusiness(sql, b.businessId);
  await sql.end();
});

describe('el Inicio del portal (PC-24)', () => {
  it('vacío: el último cierre y todo a cero', async () => {
    const r = await pedir('GET', 'inicio');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      ahora: { fecha: '2030-10-14', hora: '10:00' },
      cierre: { fecha: '2030-10-11', hora: '20:00' },
      desdeElCierre: [],
      hoy: [],
      esperan: [],
      semana: { reservas: 0, conLocalCerrado: 0, conversaciones: 0 },
    });
  });

  it('cuenta lo del agente; lo cargado a mano, no; y marca la siguiente de hoy', async () => {
    await cita(a, madrid('2030-10-14', '09:00'), madrid('2030-10-10', '12:00'));
    await cita(a, madrid('2030-10-14', '12:00'), madrid('2030-10-12', '22:14'));
    await cita(a, madrid('2030-10-14', '16:00'), madrid('2030-10-14', '09:30'), 'manual');
    await cita(a, madrid('2030-10-15', '11:00'), madrid('2030-10-14', '08:10'));
    const { body } = await pedir('GET', 'inicio');
    expect(body.desdeElCierre).toMatchObject([
      { clienta: 'Clienta del negocio de test', servicio: 'Servicio 60 + 15', cita: { fecha: '2030-10-14', hora: '12:00' }, reservada: { fecha: '2030-10-12', hora: '22:14' } },
      { cita: { fecha: '2030-10-15', hora: '11:00' }, reservada: { fecha: '2030-10-14', hora: '08:10' } },
    ]);
    expect(body.hoy.map((c: any) => [c.hora, c.pasada, c.siguiente, c.orden])).toEqual([['09:00', true, false, 0], ['12:00', false, true, 0], ['16:00', false, false, 0]]);
    expect(body.semana).toEqual({ reservas: 1, conLocalCerrado: 1, conversaciones: 0 });
  });

  it('en Canarias, todo va con su hora: las 22:14 de allí son las 22:14', async () => {
    const canaria = (f: string, h: string) => localToUtc(f, h, 'Atlantic/Canary');
    await sql`update public.businesses set timezone = 'Atlantic/Canary' where id = ${b.businessId}`;
    await cita(b, canaria('2030-10-14', '12:00'), canaria('2030-10-13', '22:14'));
    const { body } = await pedir('GET', 'inicio', deB);
    expect(body.ahora).toEqual({ fecha: '2030-10-14', hora: '09:00' });
    expect(body.cierre).toEqual({ fecha: '2030-10-11', hora: '20:00' });
    expect(body.desdeElCierre).toMatchObject([{ cita: { hora: '12:00' }, reservada: { fecha: '2030-10-13', hora: '22:14' } }]);
    expect(body.hoy).toMatchObject([{ hora: '12:00', siguiente: true }]);
  });

  it('una reserva desde «Probar el chat» no cuenta (PI-13); una de verdad, sí', async () => {
    const adaptador = new SupabaseAdapter({ sql, businessId: a.businessId });
    const antes = (await pedir('GET', 'inicio')).body.semana.reservas as number;
    for (const [prueba, hora] of [[true, '10:00'], [false, '13:00']] as const) {
      const conv = randomUUID();
      await sql`insert into public.conversations (id, business_id, prueba) values (${conv}, ${a.businessId}, ${prueba})`;
      const c = await adaptador.createBooking({ businessId: a.businessId, serviceId: a.serviceId, staffId: a.staffId, customerId: a.customerId, start: madrid('2030-10-17', hora), origin: 'agente', conversationId: conv });
      await sql`update public.appointments set created_at = ${madrid('2030-10-14', '09:50')} where id = ${c.id}`;
      const [r] = await sql<{ prueba: boolean }[]>`select prueba from public.appointments where id = ${c.id}`;
      expect(r!.prueba).toBe(prueba);
    }
    expect((await pedir('GET', 'inicio')).body.semana.reservas).toBe(antes + 1);
  });

  it('sin sesión, 401', async () => expect((await pedir('GET', 'inicio', null)).status).toBe(401));
});

describe('esperan tu llamada (PC-24, PL-12)', () => {
  it('cada motivo del agente tiene su frase, y ninguna cuenta nada más', () => {
    for (const m of MOTIVOS_DERIVACION) expect(motivoParaElNegocio(m)).not.toContain('_');
    expect(motivoParaElNegocio('algo nuevo')).toBe('Necesita hablar con el equipo');
    expect(motivoParaElNegocio('constructor')).toBe('Necesita hablar con el equipo');
  });

  it('sale quien dejó teléfono, sin el resumen; «Hecho» la quita aquí y en el panel', async () => {
    const id = await derivacion(a, 'salud: está embarazada y pregunta por el láser');
    await derivacion(a, 'queja: sin teléfono', false);
    await derivacion(a, 'queja: es una prueba', true, true);
    const { body } = await pedir('GET', 'inicio');
    expect(body.esperan).toEqual([
      { id, nombre: 'Clienta del negocio de test', telefono: '+34611000000', motivo: 'Tiene una consulta de salud', cuando: { fecha: '2030-10-14', hora: '09:20' }, haceMin: 40 },
    ]);
    expect(JSON.stringify(body)).not.toContain('embarazada');

    expect((await pedir('POST', `esperan/${id}/hecho`, deB)).status).toBe(404);
    expect((await pedir('GET', 'inicio')).body.esperan).toHaveLength(1);
    expect((await pedir('GET', 'inicio', deB)).body.esperan).toEqual([]);

    expect((await pedir('POST', `esperan/${id}/hecho`)).status).toBe(200);
    expect((await pedir('GET', 'inicio')).body.esperan).toEqual([]);
    expect((await derivacionesPendientes(sql, a.businessId)).some((d) => d.id === id)).toBe(false);
    expect((await pedir('POST', `esperan/${randomUUID()}/hecho`)).status).toBe(404);
  });
});

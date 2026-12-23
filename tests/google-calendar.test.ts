// =============================================================================
// Google Calendar con un Google falso (Fase 7 · 7.5, sin coste)
// =============================================================================
// Todo por la API de verdad (createApi), como el portal y el panel, contra la
// base local y con el Google falso en memoria (src/adapters/calendario/falso.ts):
//
//   · Conectar desde el portal (PG-04): state de un solo uso, calendario
//     «Citas · …», credenciales cifradas (D-115), copiar las futuras (PG-07).
//     El panel no conecta; sin claves de Google, «no disponible» (DoD 10).
//   · De Tiqsi a Google: reservar, mover y cancelar (portal, panel y el
//     adaptador del agente) → una entrada, nunca dos; reintentos (PG-08);
//     título y descripción sin la clienta (PG-02, PG-09).
//   · De Google a Tiqsi: borrar cancela con su email (PG-06), más de 5 se
//     paran y se preguntan; mover y cambiar la duración cambian si cabe, si
//     no, vuelven (PG-10); el título no cambia la cita; el eco de Tiqsi no
//     vuelve; una entrada nueva en Google no crea cita (PG-01).
//   · Desconexiones (PG-08): permiso retirado, calendario borrado (no cancela
//     nada, PG-06), desconectar a propósito (lo de Google se queda) y
//     reconectar (mismo calendario, copia lo que falta).
//   · PG-05: lo ocupado quita huecos, se sombrea en la agenda, lo de todo el
//     día no cuenta, y una cita ya reservada no se anula (aviso).
//   · Los avisos de Google (D-117) y la tarea de cada 15 minutos.
//   · Aislamiento: un negocio no ve ni toca el Google de otro.
// =============================================================================

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleFalso } from '../src/adapters/calendario/falso.js';
import { SupabaseAdapter } from '../src/adapters/booking/supabase.js';
import { EmailDePrueba } from '../src/adapters/email/prueba.js';
import { createApi } from '../src/api/app.js';
import { descifrar } from '../src/calendario/cifrado.js';
import { googleFalso, type GoogleDeps } from '../src/calendario/deps.js';
import { idDeEntrada } from '../src/calendario/textos.js';
import { AJUSTES_DE_SERIE, type AgentSettings } from '../src/core/agent.js';
import { localToUtc, sumarDias, utcToLocal } from '../src/core/time.js';
import { createSql } from '../src/db/client.js';
import { guardarPersonaPanel } from '../src/db/personas.js';
import { AuthFalsa } from './helpers/auth-falsa.js';
import { ModeloSimulado } from './helpers/modelo-simulado.js';

vi.setConfig({ testTimeout: Number(process.env.TEST_TIMEOUT_MS ?? 120_000) }); // contra la nube, más (tests/AGENTS.md)

const sql = createSql(undefined, { max: 6 });
const AHORA = localToUtc('2030-10-14', '10:00', 'Europe/Madrid'); // lunes
const ajustes: AgentSettings = { ...AJUSTES_DE_SERIE, limits: { maxVueltas: 4, maxTokensConversacion: 1_000_000 } };
const EMAIL_PANEL = `panel-google-${randomUUID().slice(0, 8)}@example.test`;
const PORTAL = 'http://portal.test';
const auth = new AuthFalsa();
const email = new EmailDePrueba({ silencioso: true });
const creados: string[] = [];
let userId: string;
let tokenPanel: string;
let ultimaIp = 0;
const errores: unknown[] = [];

// Cada test con su Google (una cuenta de Google por negocio de prueba).
let falso: GoogleFalso;
let google: GoogleDeps | null;
let pendientes: Promise<unknown>[] = [];
const segundoPlano = (p: Promise<unknown>) => void pendientes.push(p);

/** Espera lo que quedó en segundo plano (copiar a Google después de responder). */
async function enSegundoPlano(): Promise<void> {
  while (pendientes.length > 0) await pendientes.shift();
}

const h = () =>
  createApi({ sql, model: new ModeloSimulado([]), settings: ajustes, email, baseUrl: 'http://api.test', portalUrl: PORTAL, now: () => AHORA, auth, google, segundoPlano, onError: (e) => errores.push(e) });

async function pedir(ruta: string, metodo: string, camino: string, body?: unknown, t?: string | null): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (t) headers.authorization = `Bearer ${t}`;
  const res = await h()(
    new Request(`http://api.test/api/${ruta}/${camino}`, { method: metodo, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }),
    { ip: `10.91.${(++ultimaIp >> 8) & 255}.${ultimaIp & 255}` },
  );
  const r = { status: res.status, body: await res.json().catch(() => ({})), headers: res.headers };
  await enSegundoPlano();
  return r;
}

const panel = (metodo: string, camino: string, body?: unknown) => pedir('admin', metodo, camino, body, tokenPanel);
const portal = (metodo: string, camino: string, body?: unknown, t?: string | null) => pedir('portal', metodo, camino, body, t);

const SEMANA = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, apertura: '10:00', cierre: '14:00' }));

interface Negocio {
  id: string;
  servicioId: string;
  profesionalId: string;
  sesion: string;
}

async function alta(nombre: string): Promise<Negocio> {
  const c = await panel('POST', 'negocios', { nombre, sector: 'estética' });
  expect(c.status).toBe(201);
  const id = c.body.id as string;
  creados.push(id);
  await panel('PUT', `negocios/${id}/datos`, { nombre, sector: 'estética', timezone: 'Europe/Madrid', direccion: 'Calle Inventada 1', telefonoHumano: '+34910000123', tonoDeVoz: null, mensajeBienvenida: null });
  let n = await panel('POST', `negocios/${id}/servicios`, { nombre: 'Limpieza facial', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 40, precioVisible: true, activo: true });
  const servicioId = n.body.servicios[0].id as string;
  n = await panel('POST', `negocios/${id}/profesionales`, { nombre: 'Núria', activo: true, servicioIds: [servicioId] });
  const profesionalId = n.body.profesionales[0].id as string;
  await panel('PUT', `negocios/${id}/horario`, { staffId: null, tramos: SEMANA });
  // La cuenta del portal.
  const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
  const inv = await panel('POST', `negocios/${id}/invitacion`, { email: correo });
  const token = (inv.body.enlace as string).split('/').pop()!;
  await portal('POST', 'invitacion', { token });
  const e = [...email.enviados].reverse().find((x) => x.para === correo && /\b\d{6}\b/.test(x.texto))!;
  const cuenta = await portal('POST', 'cuenta', { token, codigo: /\b(\d{6})\b/.exec(e.texto)![1], password: 'una-contraseña-larga' });
  expect(cuenta.status).toBe(201);
  return { id, servicioId, profesionalId, sesion: cuenta.body.sessionToken as string };
}

/** Una cita a mano desde el portal (PR-04). */
async function cita(n: Negocio, fecha: string, hora: string, correo = `clienta-${randomUUID().slice(0, 6)}@ejemplo.test`): Promise<string> {
  const r = await portal(
    'POST',
    'negocio/citas',
    { serviceId: n.servicioId, staffId: n.profesionalId, fecha, hora, telefono: `+3469${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`, nombre: 'Clienta Prueba', email: correo, notas: 'alergia al látex' },
    n.sesion,
  );
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id as string;
}

/** Conectar desde el portal: pide la URL de Google y «vuelve» con el código. */
async function conectar(n: Negocio): Promise<string> {
  const r = await portal('POST', 'negocio/google/conectar', undefined, n.sesion);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const vuelta = new URL(r.body.url as string);
  const res = await h()(new Request(`http://api.test${vuelta.pathname}${vuelta.search}`), { ip: '10.92.0.1' });
  await enSegundoPlano();
  expect(errores, String(errores[0])).toEqual([]);
  expect(res.status).toBe(302);
  expect(res.headers.get('location')).toBe(`${PORTAL}/portal/?google=conectado#/configuracion`);
  return vuelta.search;
}

const estado = async (n: Negocio) => (await portal('GET', 'negocio/google', undefined, n.sesion)).body;
const sincronizar = (n: Negocio) => portal('POST', 'negocio/google/sincronizar', undefined, n.sesion);
const enMadrid = (fecha: string, hora: string) => localToUtc(fecha, hora, 'Europe/Madrid');

async function citaDe(id: string) {
  const [r] = await sql<{ estado: string; start_at: Date; end_at: Date; cancelada_desde: string | null }[]>`
    select estado, start_at, end_at, cancelada_desde from public.appointments where id = ${id}::uuid`;
  return r!;
}

/** La cita en pie que viene de `id` (después de moverla, es otra fila: D-36). */
async function vigente(id: string): Promise<string> {
  const [r] = await sql<{ id: string }[]>`
    with recursive c as (select id from public.appointments where id = ${id}::uuid
                         union all select a.id from public.appointments a join c on a.reprogramada_desde = c.id)
    select a.id from public.appointments a join c on c.id = a.id where a.estado = 'confirmada' limit 1`;
  return r!.id;
}

beforeAll(async () => {
  userId = auth.crearUsuario(EMAIL_PANEL, 'da-igual');
  await guardarPersonaPanel(sql, userId, EMAIL_PANEL);
  tokenPanel = auth.tokenPara(EMAIL_PANEL);
});

beforeEach(() => {
  errores.length = 0;
  falso = new GoogleFalso();
  google = googleFalso({ portalUrl: PORTAL, falso });
  pendientes = [];
});

afterAll(async () => {
  for (const id of creados) await sql`delete from public.businesses where id = ${id}`;
  await sql`delete from panel.personas where user_id = ${userId}`;
  await sql.end();
});

// -----------------------------------------------------------------------------

describe('sin Google (DoD 10)', () => {
  it('sin las claves, la sección dice «no disponible», no se conecta y las citas no se encolan', async () => {
    google = null;
    const n = await alta('Sin Google Test');
    const e = await estado(n);
    expect(e).toMatchObject({ disponible: false, estado: 'sin_conectar' });
    expect((await portal('POST', 'negocio/google/conectar', undefined, n.sesion)).status).toBe(503);
    await cita(n, '2030-10-15', '10:00');
    const [c] = await sql<{ n: number }[]>`select count(*)::int as n from public.calendario_cola where business_id = ${n.id}::uuid`;
    expect(c!.n).toBe(0);
  });
});

describe('conectar (PG-04, PG-07, D-115)', () => {
  it('el negocio conecta desde su portal: calendario «Citas · …», credenciales cifradas y las citas futuras copiadas', async () => {
    const n = await alta('Estética Conectar');
    const futura = await cita(n, '2030-10-15', '10:00');
    const cancelada = await cita(n, '2030-10-15', '11:00');
    await portal('POST', `negocio/citas/${cancelada}/cancelar`, undefined, n.sesion);
    // Una pasada (de antes de hoy): no se copia (PG-07).
    const pasada = randomUUID();
    await sql`
      insert into public.appointments (id, business_id, staff_id, service_id, customer_id, start_at, end_at)
      select ${pasada}::uuid, a.business_id, a.staff_id, a.service_id, a.customer_id, '2020-01-14 10:00+01', '2020-01-14 11:00+01'
        from public.appointments a where a.id = ${futura}::uuid`;

    expect(await estado(n)).toMatchObject({ disponible: true, estado: 'sin_conectar' });
    await conectar(n);

    const e = await estado(n);
    expect(e).toMatchObject({ estado: 'conectada', calendario: 'Citas · Estética Conectar', bloquearOcupado: false });
    expect(e.aviso).toContain('Si borras una cita en Google, se cancela');
    expect([...falso.calendarios.values()].map((c) => c.nombre)).toEqual(['Citas · Estética Conectar']);
    // Solo la futura confirmada.
    expect(falso.entradas().map((x) => x.id)).toEqual([idDeEntrada(futura)]);

    // Cifradas: ni el token en claro, ni se descifran con otro negocio.
    const [i] = await sql<{ credenciales: string }[]>`select credenciales from public.integrations where business_id = ${n.id}::uuid`;
    expect(i!.credenciales.startsWith('v1:')).toBe(true);
    expect(i!.credenciales).not.toContain('acceso-');
    expect(JSON.parse(descifrar(google!.clave, n.id, i!.credenciales))).toMatchObject({ refreshToken: expect.stringMatching(/^refresco-/) });
    expect(() => descifrar(google!.clave, randomUUID(), i!.credenciales)).toThrow();
  });

  it('el state es de un solo uso; el panel no conecta (lo hace el negocio); Google dice que no → «cancelado»', async () => {
    const n = await alta('Estética Un Uso');
    const query = await conectar(n);
    const otra = await h()(new Request(`http://api.test/api/portal/google/vuelta${query}`), { ip: '10.92.0.2' });
    expect(otra.headers.get('location')).toContain('google=error');
    expect(falso.calendarios.size).toBe(1);

    expect((await panel('POST', `negocios/${n.id}/google/conectar`)).status).toBe(403);
    const inventado = await h()(new Request('http://api.test/api/portal/google/vuelta?code=falso-1&state=inventado'), { ip: '10.92.0.3' });
    expect(inventado.headers.get('location')).toContain('google=error');
    const no = await h()(new Request('http://api.test/api/portal/google/vuelta?error=access_denied&state=x'), { ip: '10.92.0.4' });
    expect(no.headers.get('location')).toContain('google=cancelado');
    // Sin sesión no se pide conectar.
    expect((await portal('POST', 'negocio/google/conectar', undefined, null)).status).toBe(401);
  });
});

describe('volver tarde de Google (Mariana, 22/12/2026)', () => {
  it('pasados los 15 minutos dice «caducado», no conecta nada y se puede volver a intentar', async () => {
    const n = await alta('Estética Tardona');
    const r = await portal('POST', 'negocio/google/conectar', undefined, n.sesion);
    const state = new URL(r.body.url).searchParams.get('state')!;
    await sql`update public.google_conexiones set expira_at = now() - interval '1 minute' where business_id = ${n.id}::uuid`;
    const tarde = await h()(new Request(`http://api.test/api/portal/google/vuelta?code=falso-1&state=${state}`), { ip: '10.92.0.5' });
    expect(tarde.headers.get('location')).toBe(`${PORTAL}/portal/?google=caducado#/configuracion`);
    expect(falso.calendarios.size).toBe(0);
    expect((await estado(n)).estado).toBe('sin_conectar');
    await conectar(n);
    expect((await estado(n)).estado).toBe('conectada');
  });
});

describe('de Tiqsi a Google (DoD 3 y 4)', () => {
  it('reservar, mover y cancelar desde el portal y el panel: una entrada, al día, sin la clienta', async () => {
    const n = await alta('Estética Copia');
    await conectar(n);
    const id = await cita(n, '2030-10-15', '10:00');
    const [e1] = falso.entradas();
    expect(e1).toMatchObject({ id: idDeEntrada(id), titulo: 'Tiqsi - Núria: Limpieza facial', inicio: enMadrid('2030-10-15', '10:00'), zona: 'Europe/Madrid' });
    expect(e1!.descripcion).toContain('Duración: 60 minutos.');
    expect(e1!.descripcion).toContain('Reservada con Tiqsi.');
    expect(e1!.descripcion).toContain('Si borras esta entrada, la cita se cancela y se avisa a la clienta.');
    expect(e1!.descripcion).toContain(`${PORTAL}/portal/#/agenda`);
    // PG-02, PG-09: nada de la clienta.
    for (const dato of ['Clienta Prueba', '@ejemplo.test', '+3469', 'látex']) {
      expect(e1!.titulo + e1!.descripcion).not.toContain(dato);
    }

    // Mover desde el portal: la MISMA entrada, a la hora nueva; la clienta recibe «ha cambiado: ahora es el…».
    const antes = email.enviados.length;
    const movida = await portal('POST', `negocio/citas/${id}/mover`, { fecha: '2030-10-16', hora: '12:00' }, n.sesion);
    expect(movida.status, JSON.stringify(movida.body)).toBe(200);
    expect(falso.entradas()).toHaveLength(1);
    expect(falso.entradas()[0]).toMatchObject({ id: idDeEntrada(id), inicio: enMadrid('2030-10-16', '12:00'), fin: enMadrid('2030-10-16', '13:00') });
    const aviso = email.enviados.slice(antes).find((x) => x.asunto.includes('Estética Copia'));
    expect(aviso?.asunto).toContain('ha cambiado');
    expect(aviso?.texto).toContain('ha cambiado: ahora es el miércoles 16 de octubre a las 12:00.');
    expect(aviso?.texto).not.toContain('está confirmada');
    // El .ics de la clienta es el mismo (UID de la primera cita): se actualiza, no se duplica.
    expect(aviso?.adjuntos?.[0]?.contenido).toContain(`UID:${id}@recepcionista`);
    expect(aviso?.adjuntos?.[0]?.contenido).toContain('SEQUENCE:1');

    // Repetir la copia no crea otra (idempotente).
    await sql`insert into public.calendario_cola (business_id, appointment_id) select ${n.id}::uuid, id from public.appointments where business_id = ${n.id}::uuid on conflict do nothing`;
    await sincronizar(n);
    await sincronizar(n);
    expect(falso.entradas()).toHaveLength(1);

    // Cancelar desde el panel: la entrada desaparece.
    const nueva = movida.body.id as string;
    expect((await panel('POST', `negocios/${n.id}/citas/${nueva}/cancelar`)).status).toBe(200);
    expect(falso.entradas()).toHaveLength(0);
    const [cola] = await sql<{ n: number }[]>`select count(*)::int as n from public.calendario_cola where business_id = ${n.id}::uuid`;
    expect(cola!.n).toBe(0);
  });

  it('lo que reserva el agente (el adaptador de siempre) también se copia: el núcleo no cambia', async () => {
    const n = await alta('Estética Agente');
    await conectar(n);
    const [c] = await sql<{ id: string }[]>`
      insert into public.customers (business_id, telefono, nombre, email) values (${n.id}::uuid, '+34699000111', 'Por el chat', 'chat@ejemplo.test') returning id`;
    const reserva = await new SupabaseAdapter({ sql, businessId: n.id }).createBooking({
      businessId: n.id,
      serviceId: n.servicioId,
      staffId: n.profesionalId,
      customerId: c!.id,
      start: enMadrid('2030-10-17', '11:00'),
    });
    // Cualquier petición que cambia algo empuja la cola (aquí, una cualquiera del portal).
    await portal('PUT', 'negocio/google/ocupado', { activo: false }, n.sesion);
    expect(falso.entradas().map((e) => e.id)).toEqual([idDeEntrada(reserva.id)]);
  });

  it('si Google no responde, la cita se guarda igual y se reintenta (PG-08)', async () => {
    const n = await alta('Estética Reintento');
    await conectar(n);
    falso.fallosPendientes = 1;
    const id = await cita(n, '2030-10-15', '10:00');
    expect(falso.entradas()).toHaveLength(0);
    const [f] = await sql<{ intentos: number; ultimo_error: string }[]>`select intentos, ultimo_error from public.calendario_cola where appointment_id = ${id}::uuid`;
    expect(f).toMatchObject({ intentos: 1, ultimo_error: expect.stringContaining('no responde') });
    expect((await panel('GET', `negocios/${n.id}/google`)).body.ultimoError.texto).toContain('no responde');
    // El portal no ve el error técnico (solo Mariana).
    expect((await estado(n)).ultimoError).toBeUndefined();
    // La tarea de cada 15 minutos lo recoge cuando toca.
    await sql`update public.calendario_cola set proximo_at = now() where appointment_id = ${id}::uuid`;
    await sincronizar(n);
    expect(falso.entradas().map((e) => e.id)).toEqual([idDeEntrada(id)]);
    expect((await panel('GET', `negocios/${n.id}/google`)).body).toMatchObject({ ultimoError: null, cola: { pendientes: 0, atascadas: 0 } });
  });
});

describe('de Google a Tiqsi (PG-06, PG-10, PG-01)', () => {
  it('borrar la entrada en Google cancela la cita, con su email y la marca «desde Google Calendar»', async () => {
    const n = await alta('Estética Borrar');
    await conectar(n);
    const correo = `borrar-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const id = await cita(n, '2030-10-15', '10:00', correo);
    falso.borrarComoNegocio(idDeEntrada(id));
    await sincronizar(n);
    expect(await citaDe(id)).toMatchObject({ estado: 'cancelada', cancelada_desde: 'google_calendar' });
    expect(email.enviados.filter((e) => e.para === correo).at(-1)?.asunto).toContain('Cita cancelada');
    const agenda = await portal('GET', 'negocio/agenda?fecha=2030-10-15', undefined, n.sesion);
    expect(agenda.body.dias[0].citas[0]).toMatchObject({ estado: 'cancelada', canceladaDesde: 'google_calendar' });
    // El hueco vuelve a estar libre.
    expect((await citaDe(await cita(n, '2030-10-15', '10:00'))).estado).toBe('confirmada');
  });

  it('más de 5 borradas en pocos minutos se paran y el portal pregunta; «no» las devuelve, «sí» las cancela', async () => {
    const n = await alta('Estética Masa');
    await conectar(n);
    const ids: string[] = [];
    for (const [d, h] of [['15', '10:00'], ['15', '11:00'], ['15', '12:00'], ['16', '10:00'], ['16', '11:00'], ['16', '12:00'], ['17', '10:00']] as const) {
      ids.push(await cita(n, `2030-10-${d}`, h));
    }
    for (const id of ids) falso.borrarComoNegocio(idDeEntrada(id));
    const antes = email.enviados.length;
    await sincronizar(n);
    for (const id of ids) expect((await citaDe(id)).estado).toBe('confirmada');
    expect(email.enviados.length).toBe(antes);
    const e = await estado(n);
    expect(e.borradosEnEspera).toHaveLength(7);
    expect(e.avisos.find((a: { tipo: string }) => a.tipo === 'borrados_en_masa')?.texto).toContain('¿cancelar estas 7 citas y avisar a las clientas?');

    // «No»: vuelven a Google y siguen en pie.
    await portal('POST', 'negocio/google/borrados', { cancelar: false }, n.sesion);
    expect(falso.entradas()).toHaveLength(7);
    expect((await estado(n)).borradosEnEspera).toHaveLength(0);

    // Las borran otra vez (todavía dentro de los 10 minutos): siguen paradas. «Sí»: se cancelan con su email.
    for (const id of ids) falso.borrarComoNegocio(idDeEntrada(id));
    await sincronizar(n);
    expect((await estado(n)).borradosEnEspera).toHaveLength(7);
    await portal('POST', 'negocio/google/borrados', { cancelar: true }, n.sesion);
    for (const id of ids) expect(await citaDe(id)).toMatchObject({ estado: 'cancelada', cancelada_desde: 'google_calendar' });
    expect(email.enviados.length - antes).toBe(7);
    expect((await estado(n)).avisos.filter((a: { tipo: string }) => a.tipo === 'borrados_en_masa')).toHaveLength(0);
  });

  it('mover la entrada a una hora válida mueve la cita; a una que no cabe, vuelve y el portal dice por qué', async () => {
    const n = await alta('Estética Mover');
    await conectar(n);
    const correo = `mover-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const id = await cita(n, '2030-10-15', '10:00', correo);
    const otra = await cita(n, '2030-10-16', '12:00');
    const ev = idDeEntrada(id);

    falso.moverComoNegocio(ev, enMadrid('2030-10-15', '12:00'), enMadrid('2030-10-15', '13:00'));
    await sincronizar(n);
    const nueva = await vigente(id);
    expect(await citaDe(nueva)).toMatchObject({ start_at: enMadrid('2030-10-15', '12:00'), end_at: enMadrid('2030-10-15', '13:00') });
    const movida = email.enviados.filter((e) => e.para === correo).at(-1)!;
    expect(movida.texto).toContain('ha cambiado: ahora es el martes 15 de octubre a las 12:00.');
    expect(movida.texto).toContain('Hora: 12:00');
    // La misma entrada (no se borra y se crea otra).
    expect(falso.entradas().map((e) => e.id).sort()).toEqual([ev, idDeEntrada(otra)].sort());

    // A la hora de la otra cita: no cabe → vuelve a las 12:00 y avisa.
    falso.moverComoNegocio(ev, enMadrid('2030-10-16', '12:00'), enMadrid('2030-10-16', '13:00'));
    await sincronizar(n);
    expect(await citaDe(nueva)).toMatchObject({ estado: 'confirmada', start_at: enMadrid('2030-10-15', '12:00') });
    expect(falso.entrada(ev)).toMatchObject({ inicio: enMadrid('2030-10-15', '12:00') });
    const avisos = (await estado(n)).avisos;
    expect(avisos.find((a: { tipo: string }) => a.tipo === 'no_cabe')?.texto).toMatch(/No se pudo mover la cita de Núria .* a esa hora ya tiene otra cita/);

    // Fuera del horario (a las 16:00 el local está cerrado): vuelve.
    falso.moverComoNegocio(ev, enMadrid('2030-10-15', '16:00'), enMadrid('2030-10-15', '17:00'));
    await sincronizar(n);
    expect(falso.entrada(ev)).toMatchObject({ inicio: enMadrid('2030-10-15', '12:00') });
    expect((await estado(n)).avisos.find((a: { tipo: string }) => a.tipo === 'no_cabe')?.texto).toContain('fuera de su horario');
  });

  it('cambiar la duración cambia la cita si cabe («tu cita ha cambiado») y, si pisa la siguiente, vuelve', async () => {
    const n = await alta('Estética Duración');
    await conectar(n);
    const correo = `duracion-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const id = await cita(n, '2030-10-15', '10:00', correo);
    await cita(n, '2030-10-15', '12:00');
    const ev = idDeEntrada(id);

    falso.moverComoNegocio(ev, enMadrid('2030-10-15', '10:00'), enMadrid('2030-10-15', '11:30'));
    await sincronizar(n);
    const nueva = await vigente(id);
    expect(await citaDe(nueva)).toMatchObject({ start_at: enMadrid('2030-10-15', '10:00'), end_at: enMadrid('2030-10-15', '11:30') });
    const cambio = email.enviados.filter((e) => e.para === correo).at(-1)!;
    expect(cambio.asunto).toContain('ha cambiado');
    expect(cambio.texto).toContain('ahora termina a las 11:30');
    expect(cambio.texto).toContain('Hora: de 10:00 a 11:30');
    expect(cambio.adjuntos?.[0]?.contenido).toContain('DTEND:20301015T093000Z');
    // La agenda y los huecos usan la duración nueva.
    const agenda = await portal('GET', 'negocio/agenda?fecha=2030-10-15', undefined, n.sesion);
    expect(agenda.body.dias[0].citas.find((c: { estado: string; horaInicio: string }) => c.estado === 'confirmada' && c.horaInicio === '10:00').horaFin).toBe('11:30');
    expect(falso.entrada(ev)?.descripcion).toContain('Duración: 90 minutos.');

    // Alargarla hasta las 12:30 pisa la de las 12:00: vuelve a 11:30 y avisa.
    falso.moverComoNegocio(ev, enMadrid('2030-10-15', '10:00'), enMadrid('2030-10-15', '12:30'));
    await sincronizar(n);
    expect(await citaDe(nueva)).toMatchObject({ estado: 'confirmada', end_at: enMadrid('2030-10-15', '11:30') });
    expect(falso.entrada(ev)).toMatchObject({ fin: enMadrid('2030-10-15', '11:30') });
    expect((await estado(n)).avisos.find((a: { tipo: string }) => a.tipo === 'no_cabe')?.texto).toMatch(/No se pudo alargar la cita de Núria .* hasta las 12:30/);
  });

  it('el título no cambia la cita (se reescribe); el eco de Tiqsi no vuelve; una entrada nueva no crea cita', async () => {
    const n = await alta('Estética Eco');
    await conectar(n);
    const id = await cita(n, '2030-10-15', '10:00');
    const ev = idDeEntrada(id);

    const r = await portal('POST', 'negocio/google/sincronizar', undefined, n.sesion);
    expect(r.status).toBe(200);
    expect(await citaDe(id)).toMatchObject({ estado: 'confirmada', start_at: enMadrid('2030-10-15', '10:00') });
    const escriturasAntes = falso.escrituras;
    await sincronizar(n);
    expect(falso.escrituras).toBe(escriturasAntes); // nada que hacer: lo que escribió Tiqsi no es un cambio

    falso.cambiarTituloComoNegocio(ev, 'Cosas mías');
    await sincronizar(n);
    expect(falso.entrada(ev)?.titulo).toBe('Tiqsi - Núria: Limpieza facial');
    expect(await citaDe(id)).toMatchObject({ estado: 'confirmada', start_at: enMadrid('2030-10-15', '10:00') });

    const cal = [...falso.calendarios.keys()][0]!;
    falso.crearComoNegocio(cal, 'Reunión', enMadrid('2030-10-15', '12:00'), enMadrid('2030-10-15', '13:00'));
    await sincronizar(n);
    const [c] = await sql<{ n: number }[]>`select count(*)::int as n from public.appointments where business_id = ${n.id}::uuid`;
    expect(c!.n).toBe(1);
  });
});

describe('desconexiones (PG-08)', () => {
  it('si se retira el permiso: desconectada, aviso para volver a conectar, y las citas siguen funcionando', async () => {
    const n = await alta('Estética Permiso');
    await conectar(n);
    falso.permisoRetirado = true;
    const id = await cita(n, '2030-10-15', '10:00');
    expect((await citaDe(id)).estado).toBe('confirmada');
    const e = await estado(n);
    expect(e).toMatchObject({ estado: 'desconectada', desconexion: 'permiso' });
    expect(e.avisos[0].texto).toContain('Vuelve a conectarlo');
    // Ya no se encola nada.
    await cita(n, '2030-10-16', '10:00');
    const [c] = await sql<{ n: number }[]>`select count(*)::int as n from public.calendario_cola where business_id = ${n.id}::uuid`;
    expect(c!.n).toBe(0);

    // Reconectar: el mismo calendario y las citas que faltan.
    await conectar(n);
    expect(falso.calendarios.size).toBe(1);
    expect(falso.entradas()).toHaveLength(2);
    expect((await estado(n)).avisos.filter((a: { tipo: string }) => a.tipo === 'desconectada')).toHaveLength(0);
  });

  it('borrar el calendario entero desconecta y NO cancela ninguna cita (PG-06)', async () => {
    const n = await alta('Estética Calendario');
    await conectar(n);
    const id = await cita(n, '2030-10-15', '10:00');
    falso.borrarCalendarioComoNegocio([...falso.calendarios.keys()][0]!);
    await sincronizar(n);
    expect((await citaDe(id)).estado).toBe('confirmada');
    expect(await estado(n)).toMatchObject({ estado: 'desconectada', desconexion: 'calendario_borrado' });
    // Al reconectar se crea otro y se copia.
    await conectar(n);
    expect(falso.calendarios.size).toBe(1);
    expect(falso.entradas().map((e) => e.id)).toEqual([idDeEntrada(id)]);
  });

  it('desconectar a propósito: se deja de copiar, lo de Google se queda y se retira el permiso; Mariana también puede', async () => {
    const n = await alta('Estética Desconectar');
    await conectar(n);
    await cita(n, '2030-10-15', '10:00');
    const d = await portal('POST', 'negocio/google/desconectar', undefined, n.sesion);
    expect(d.body).toMatchObject({ estado: 'desconectada', desconexion: 'negocio' });
    expect(falso.revocados).toBe(1);
    await cita(n, '2030-10-16', '10:00');
    expect(falso.entradas()).toHaveLength(1);
    const [i] = await sql<{ credenciales: string | null }[]>`select credenciales from public.integrations where business_id = ${n.id}::uuid`;
    expect(i!.credenciales).toBeNull();

    await conectar(n);
    expect(falso.entradas()).toHaveLength(2);
    const p = await panel('POST', `negocios/${n.id}/google/desconectar`);
    expect(p.body).toMatchObject({ estado: 'desconectada', desconexion: 'mariana' });
  });
});

describe('PG-05: lo ocupado en Google', () => {
  it('encendido: lo ocupado deja de ofrecerse y se sombrea; lo de todo el día no; una cita ya reservada no se anula', async () => {
    // Lo ocupado se lee para las próximas 8 semanas de verdad (no las del reloj del agente):
    // el martes y el miércoles de dentro de una o dos semanas.
    const hoy = utcToLocal(new Date(), 'Europe/Madrid').fecha;
    let D1 = sumarDias(hoy, 7);
    while (new Date(`${D1}T12:00:00Z`).getUTCDay() !== 2) D1 = sumarDias(D1, 1);
    const D2 = sumarDias(D1, 1);
    const D3 = sumarDias(D1, 2);
    const n = await alta('Estética Ocupado');
    await conectar(n);
    const reservada = await cita(n, D1, '11:00');
    falso.ocupadoPrincipal = [
      { desde: enMadrid(D1, '10:30'), hasta: enMadrid(D1, '12:00') }, // médico (pisa la reservada)
      { desde: enMadrid(D2, '00:00'), hasta: enMadrid(D3, '00:00') }, // cumpleaños, todo el día
    ];
    const adapter = new SupabaseAdapter({ sql, businessId: n.id });
    const huecos = () => adapter.getAvailability({ businessId: n.id, serviceId: n.servicioId, from: enMadrid(D1, '00:00'), to: enMadrid(D3, '00:00') });

    const antes = (await huecos()).length;
    let e = (await portal('PUT', 'negocio/google/ocupado', { activo: true }, n.sesion)).body;
    expect(e.bloquearOcupado).toBe(true);
    const ahora = await huecos();
    expect(ahora.length).toBeLessThan(antes);
    expect(ahora.some((s) => s.start < enMadrid(D1, '12:00') && s.end > enMadrid(D1, '10:30'))).toBe(false);
    expect(ahora.some((s) => s.start >= enMadrid(D2, '10:00') && s.start < enMadrid(D3, '00:00'))).toBe(true);
    expect((await citaDe(reservada)).estado).toBe('confirmada');
    expect(e.avisos.find((a: { tipo: string }) => a.tipo === 'ocupado_encima')?.texto).toContain('La cita sigue en pie');

    const agenda = await portal('GET', `negocio/agenda?fecha=${D1}&dias=7`, undefined, n.sesion);
    expect(agenda.body.dias[0].ocupado).toEqual([{ desde: '10:30', hasta: '12:00' }]);
    expect(agenda.body.dias[1].ocupado).toEqual([]);

    // El aviso, una vez: si el negocio lo da por visto, no vuelve.
    const aviso = e.avisos.find((a: { tipo: string }) => a.tipo === 'ocupado_encima');
    e = (await portal('POST', `negocio/google/avisos/${aviso.id}/visto`, undefined, n.sesion)).body;
    await sincronizar(n);
    expect((await estado(n)).avisos.filter((a: { tipo: string }) => a.tipo === 'ocupado_encima')).toHaveLength(0);

    // Apagado: vuelve a ofrecerse.
    await portal('PUT', 'negocio/google/ocupado', { activo: false }, n.sesion);
    expect((await huecos()).length).toBe(antes);
  });
});

describe('los avisos de Google y la tarea (D-117)', () => {
  it('con https se piden avisos; un aviso con su token aplica los cambios; con otro token, nada', async () => {
    google = { ...googleFalso({ portalUrl: PORTAL, falso }), avisosUrl: 'https://api.test/api/google/avisos' };
    const n = await alta('Estética Avisos');
    await conectar(n);
    const [canalId, canal] = [...falso.canales.entries()][0]!;
    expect(canal.url).toBe('https://api.test/api/google/avisos');
    const id = await cita(n, '2030-10-15', '10:00');

    falso.borrarComoNegocio(idDeEntrada(id));
    const aviso = (token: string) =>
      h()(new Request('http://api.test/api/google/avisos', { method: 'POST', headers: { 'x-goog-channel-id': canalId, 'x-goog-channel-token': token, 'x-goog-resource-state': 'exists' } }), { ip: '10.93.0.1' });
    expect((await aviso('inventado')).status).toBe(200);
    await enSegundoPlano();
    expect((await citaDe(id)).estado).toBe('confirmada');
    expect((await aviso(canal.token)).status).toBe(200);
    await enSegundoPlano();
    expect(await citaDe(id)).toMatchObject({ estado: 'cancelada', cancelada_desde: 'google_calendar' });
  });

  it('la tarea de cada 15 minutos hace también lo de Google', async () => {
    const n = await alta('Estética Tarea');
    await conectar(n);
    falso.fallosPendientes = 1;
    const id = await cita(n, '2030-10-15', '10:00');
    await sql`update public.calendario_cola set proximo_at = now() where appointment_id = ${id}::uuid`;
    const api = createApi({ sql, model: new ModeloSimulado([]), settings: ajustes, email, baseUrl: 'http://api.test', now: () => AHORA, auth, google, segundoPlano, tareasSecret: 'secreto-de-prueba' });
    const r = await api(new Request('http://api.test/api/tareas/recordatorios', { method: 'POST', headers: { authorization: 'Bearer secreto-de-prueba' } }), { ip: '10.94.0.1' });
    const body = (await r.json()) as { google: { negocios: number; copiadas: number } };
    expect(body.google.negocios).toBeGreaterThanOrEqual(1);
    expect(falso.entradas().map((e) => e.id)).toEqual([idDeEntrada(id)]);
  });
});

describe('aislamiento (DoD 9)', () => {
  it('cada negocio, su Google: el portal de uno no ve ni toca el del otro', async () => {
    const a = await alta('Estética Aislada A');
    const b = await alta('Estética Aislada B');
    await conectar(a);
    const id = await cita(a, '2030-10-15', '10:00');
    expect(await estado(b)).toMatchObject({ estado: 'sin_conectar', avisos: [], borradosEnEspera: [] });
    // B desconecta «su» Google: el de A sigue igual.
    await portal('POST', 'negocio/google/desconectar', undefined, b.sesion);
    expect((await estado(a)).estado).toBe('conectada');
    // B no puede mover ni cancelar una cita de A (sale de su sesión: no existe para él).
    expect((await portal('POST', `negocio/citas/${id}/mover`, { fecha: '2030-10-16', hora: '10:00' }, b.sesion)).status).toBe(404);
    expect((await portal('POST', `negocio/citas/${id}/cancelar`, undefined, b.sesion)).status).toBe(404);
    expect((await citaDe(id)).estado).toBe('confirmada');
  });
});

// -----------------------------------------------------------------------------
// Lo que añadió el plan de pruebas de la Fase 7 (Numi Cube, 15/12/2026)
// -----------------------------------------------------------------------------

const calendarioDe = async (n: Negocio): Promise<string> => {
  const [i] = await sql<{ id: string }[]>`select config->>'calendarioId' as id from public.integrations where business_id = ${n.id}::uuid`;
  return i!.id;
};

describe('plan de pruebas · Fase 7', () => {
  it('A6, E34, E35: conectar, desconectar y volver a conectar → un calendario; lo de mientras se copia al volver, sin duplicar', async () => {
    const n = await alta('Estética Reconecta');
    await cita(n, '2030-10-15', '10:00');
    await conectar(n);
    await portal('POST', 'negocio/google/desconectar', undefined, n.sesion);
    const mientras = await cita(n, '2030-10-16', '10:00');
    expect(falso.entradas()).toHaveLength(1); // desconectado: la nueva no va (PG-08)
    await conectar(n);
    expect(falso.calendarios.size).toBe(1);
    expect(falso.entradas()).toHaveLength(2);
    expect(falso.entradas().map((e) => e.id)).toContain(idDeEntrada(mientras));
  });

  it('B7: una cita justo después del cambio de hora (28/10/2030) va a su hora', async () => {
    const n = await alta('Estética Horario');
    await conectar(n);
    const id = await cita(n, '2030-10-28', '10:00');
    expect(falso.entrada(idDeEntrada(id))!.inicio.toISOString()).toBe('2030-10-28T09:00:00.000Z');
    const antes = await cita(n, '2030-10-25', '10:00'); // aún en horario de verano
    expect(falso.entrada(idDeEntrada(antes))!.inicio.toISOString()).toBe('2030-10-25T08:00:00.000Z');
  });

  it('B10, B11: dos profesionales a la misma hora → dos entradas; un servicio con tildes, emoji y largo se ve entero', async () => {
    const n = await alta('Estética Dos');
    const nombre = `Depilación láser 💫 ${'cuerpo completo '.repeat(6).trim()}`;
    let f = await portal('POST', 'negocio/servicios', { nombre, descripcion: null, duracionMin: 30, bufferMin: 0, precio: 50, precioVisible: true, activo: true }, n.sesion);
    expect(f.status).toBe(200);
    const servicio2 = (f.body.servicios as { id: string; nombre: string }[]).find((s) => s.nombre === nombre)!.id;
    f = await portal('POST', 'negocio/profesionales', { nombre: 'Èlia Ñúñez', activo: true, servicioIds: [n.servicioId, servicio2] }, n.sesion);
    const elia = (f.body.profesionales as { id: string; nombre: string }[]).find((p) => p.nombre === 'Èlia Ñúñez')!.id;
    await conectar(n);
    await cita(n, '2030-10-15', '10:00');
    await cita({ ...n, servicioId: servicio2, profesionalId: elia }, '2030-10-15', '10:00');
    const titulos = falso.entradas().map((e) => e.titulo).sort();
    expect(titulos).toEqual([`Tiqsi - Èlia Ñúñez: ${nombre}`, 'Tiqsi - Núria: Limpieza facial'].sort());
  });

  it('C14, C15: cancelar por cualquier camino (aquí, directo en la base, como la página del enlace o un festivo) borra la entrada', async () => {
    const n = await alta('Estética Caminos');
    await conectar(n);
    const ids = [await cita(n, '2030-10-15', '10:00'), await cita(n, '2030-10-15', '11:00')];
    await sql`update public.appointments set estado = 'cancelada' where id = any(${ids}::uuid[])`;
    await sincronizar(n);
    expect(falso.entradas()).toHaveLength(0);
  });

  it('C16: muchos cambios seguidos de la misma cita → una sola entrada, con la última hora', async () => {
    const n = await alta('Estética Muchos');
    await conectar(n);
    let id = await cita(n, '2030-10-15', '10:00');
    const original = id;
    for (const [fecha, hora] of [['2030-10-16', '10:00'], ['2030-10-16', '11:00'], ['2030-10-17', '12:00'], ['2030-10-18', '13:00']] as const) {
      const r = await portal('POST', `negocio/citas/${id}/mover`, { fecha, hora }, n.sesion);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      id = r.body.id as string;
    }
    expect(falso.entradas()).toHaveLength(1);
    expect(falso.entradas()[0]).toMatchObject({ id: idDeEntrada(original), inicio: enMadrid('2030-10-18', '13:00') });
  });

  it('D20: borrar en Google una cita que ya estaba cancelada en Tiqsi no hace nada ni manda emails', async () => {
    const n = await alta('Estética Ya Cancelada');
    await conectar(n);
    const id = await cita(n, '2030-10-15', '10:00');
    // Se cancela en Tiqsi y, antes de que Tiqsi lo copie, alguien la borra en Google.
    await sql`update public.appointments set estado = 'cancelada' where id = ${id}::uuid`;
    falso.borrarComoNegocio(idDeEntrada(id));
    const antes = email.enviados.length;
    await sincronizar(n);
    expect(email.enviados.length).toBe(antes);
    expect(await citaDe(id)).toMatchObject({ estado: 'cancelada', cancelada_desde: null });
    expect((await estado(n)).avisos).toEqual([]);
  });

  it('F38, F39: si Google sigue fallando, reintenta con espera y, a los 10 intentos, se para y el panel lo ve', async () => {
    const n = await alta('Estética Atascada');
    await conectar(n);
    falso.fallosPendientes = 1000;
    const id = await cita(n, '2030-10-15', '10:00');
    // Cada pasada solo reintenta lo que ya toca (espera creciente).
    await sql`update public.calendario_cola set intentos = 9, proximo_at = now() where appointment_id = ${id}::uuid`;
    await sincronizar(n);
    const escrituras = falso.escrituras;
    await sql`update public.calendario_cola set proximo_at = now() where appointment_id = ${id}::uuid`;
    await sincronizar(n);
    await sincronizar(n);
    expect(falso.escrituras).toBe(escrituras); // ya no lo intenta: sin bucles
    expect((await panel('GET', `negocios/${n.id}/google`)).body.cola).toEqual({ pendientes: 0, atascadas: 1 });
    expect((await citaDe(id)).estado).toBe('confirmada');
  });

  it('J54, H48: 100 citas a la vez en 5 negocios conectados → cada una con su entrada, en su calendario, ninguna repetida', async () => {
    const negocios = await Promise.all([1, 2, 3, 4, 5].map((i) => alta(`Estética Volumen ${i}`)));
    for (const n of negocios) await conectar(n);
    const huecos: [string, string][] = [];
    for (const fecha of ['2030-10-15', '2030-10-16', '2030-10-17', '2030-10-18', '2030-10-21']) for (const hora of ['10:00', '11:00', '12:00', '13:00']) huecos.push([fecha, hora]);
    const ids = await Promise.all(negocios.map(async (n) => ({ n, ids: await Promise.all(huecos.map(([f, h]) => cita(n, f, h))) })));
    for (const n of negocios) await sincronizar(n);
    for (const { n, ids: suyas } of ids) {
      const cal = falso.entradas(await calendarioDe(n));
      expect(cal.map((e) => e.id).sort()).toEqual(suyas.map(idDeEntrada).sort());
    }
    const todas = [...falso.calendarios.keys()].flatMap((c) => falso.entradas(c));
    expect(todas).toHaveLength(100);
    expect(new Set(todas.map((e) => e.id)).size).toBe(100);
  }, Number(process.env.TEST_TIMEOUT_MS ?? 120_000));
});

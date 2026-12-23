// =============================================================================
// Protección de datos por la API (RGPD: PL-01, PL-03, PL-05 a PL-07, PL-09, PL-10)
// =============================================================================
// Lo que garantiza la base está en supabase/tests/21. Aquí: las rutas del panel
// y del portal, el camino entero de borrar a una clienta (con sus emails de
// cancelación), el archivo con sus datos, el registro de accesos y el tapado de
// los chats leídos en la base. Sin coste de API.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EmailProvider } from '../src/adapters/email/types.js';
import { EmailDePrueba } from '../src/adapters/email/prueba.js';
import { HERRAMIENTAS_ALTA } from '../src/alta/herramientas.js';
import { createApi } from '../src/api/app.js';
import { textoParaPegar } from '../src/cli/texto-privacidad.js';
import { enviarConfirmacion } from '../src/citas/confirmacion.js';
import { loadBusinessConfig } from '../src/config/business.js';
import { AJUSTES_DE_SERIE } from '../src/core/agent.js';
import { buildSystemPrompt } from '../src/core/prompt.js';
import { borrarClienta } from '../src/db/borrado.js';
import { MOTIVOS_DE_ACCESO, motivoDeAcceso, type MotivoDeAcceso } from '../src/db/accesos.js';
import { createSql } from '../src/db/client.js';
import { findOrCreateCustomer } from '../src/db/customers.js';
import { guardarPersonaPanel } from '../src/db/personas.js';
import { crearInvitacion, invitacionPorToken, crearCuentaConInvitacion, abrirSesion } from '../src/db/portal.js';
import { datosEnHerramientas, tapador } from '../src/db/tapar.js';
import { leerConversacion } from '../src/db/visor.js';
import { AuthFalsa } from './helpers/auth-falsa.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from './helpers/fixtures.js';
import { ModeloSimulado } from './helpers/modelo-simulado.js';

vi.setConfig({ testTimeout: Number(process.env.TEST_TIMEOUT_MS ?? 60_000) });

const sql = createSql(undefined, { max: 8 });
const auth = new AuthFalsa();
const buzon = new EmailDePrueba({ silencioso: true });
const EMAIL_PANEL = `privacidad-${randomUUID().slice(0, 8)}@example.test`;
const errores: unknown[] = [];
let A: TestBusiness;
let B: TestBusiness;
let tokenPanel: string;
let userId: string;
let portalA: string;
let portalB: string;
let n = 0;

async function pedir(donde: 'admin' | 'portal', metodo: string, camino: string, body?: unknown, token?: string | null, email: EmailProvider = buzon): Promise<{ status: number; body: any }> {
  const h = createApi({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email, baseUrl: 'http://api.test', auth, onError: (e) => errores.push(e) });
  const r = await h(
    new Request(`http://api.test/api/${donde}/${camino}`, {
      method: metodo,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
    { ip: `10.77.0.${++n % 250}` },
  );
  return { status: r.status, body: await r.json() };
}
const panel = (metodo: string, camino: string, body?: unknown) => pedir('admin', metodo, camino, body, tokenPanel);
const portal = (metodo: string, camino: string, body?: unknown, token: string | null = portalA, email?: EmailProvider) => pedir('portal', metodo, `negocio/${camino}`, body, token, email);

async function sesionDelPortal(businessId: string): Promise<string> {
  const { token } = await crearInvitacion(sql, businessId, `duena-${randomUUID().slice(0, 8)}@example.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  return abrirSesion(sql, (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!);
}

let tel = 0;
async function clienta(negocio: TestBusiness, nombre: string, email: string | null): Promise<string> {
  const [c] = await sql<{ id: string }[]>`
    insert into public.customers (business_id, telefono, nombre, email)
    values (${negocio.businessId}, ${`+346995${String(10000 + ++tel)}`}, ${nombre}, ${email}) returning id`;
  return c!.id;
}
let dia = 0;
async function cita(negocio: TestBusiness, customerId: string, cuando: 'pasada' | 'por venir', notas: string | null = null): Promise<string> {
  const d = ++dia;
  const [a] = await sql<{ id: string }[]>`
    insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, notas)
    select ${negocio.businessId}, ${negocio.staffId}, ${negocio.serviceId}, ${customerId}, t, t + interval '1 hour', ${notas}
      from (select date_trunc('hour', now()) + make_interval(days => ${cuando === 'pasada' ? -d : d + 2}) as t) x
    returning id`;
  return a!.id;
}
async function chat(negocio: TestBusiness, customerId: string | null, texto: string, motivo?: string): Promise<string> {
  const [c] = await sql<{ id: string }[]>`insert into public.conversations (business_id, customer_id) values (${negocio.businessId}, ${customerId}) returning id`;
  await sql`insert into public.messages (business_id, conversation_id, rol, contenido) values (${negocio.businessId}, ${c!.id}, 'user', ${texto})`;
  if (motivo) await sql`insert into public.escalations (business_id, conversation_id, motivo) values (${negocio.businessId}, ${c!.id}, ${motivo})`;
  return c!.id;
}
const existe = async (id: string) => (await sql<{ nombre: string | null }[]>`select nombre from public.customers where id = ${id}`)[0]!.nombre !== null;

beforeAll(async () => {
  A = await createTestBusiness(sql, 'test-privacidad-a');
  B = await createTestBusiness(sql, 'test-privacidad-b');
  userId = auth.crearUsuario(EMAIL_PANEL, 'x');
  await guardarPersonaPanel(sql, userId, EMAIL_PANEL);
  tokenPanel = auth.tokenPara(EMAIL_PANEL);
  portalA = await sesionDelPortal(A.businessId);
  portalB = await sesionDelPortal(B.businessId);
});

afterAll(async () => {
  await deleteTestBusiness(sql, A.businessId);
  await deleteTestBusiness(sql, B.businessId);
  await sql`delete from panel.personas where user_id = ${userId}`;
  await sql.end();
});

describe('PL-01: la fecha del contrato', () => {
  it('la pone Mariana; una futura, imposible o mal escrita se rechaza con palabras', async () => {
    const url = `negocios/${A.businessId}/contrato`;
    for (const fecha of ['2099-01-01', '1026-12-01', '2026-02-30', 'ayer', '']) {
      const r = await panel('PUT', url, { fecha });
      expect([400, 409], fecha).toContain(r.status);
      expect(r.body.mensaje).toMatch(/fecha/i);
    }
    const ok = await panel('PUT', url, { fecha: '2026-12-01' });
    expect(ok.status).toBe(200);
    expect(ok.body.contratoFirmadoEl).toBe('2026-12-01');
    expect(ok.body.loQueFalta.map((f: { codigo: string }) => f.codigo)).not.toContain('contrato');
  });

  it('dos personas a la vez: la segunda no pisa a la primera (PI-22)', async () => {
    const vieja = (await panel('GET', `negocios/${A.businessId}`)).body.versiones.contrato;
    expect((await panel('PUT', `negocios/${A.businessId}/contrato`, { fecha: '2026-12-02', version: vieja })).status).toBe(200);
    expect((await panel('PUT', `negocios/${A.businessId}/contrato`, { fecha: '2026-12-03', version: vieja })).status).toBe(409);
  });

  it('el negocio la ve en su portal, pero no tiene cómo cambiarla', async () => {
    expect((await portal('GET', '')).body.contratoFirmadoEl).toBe('2026-12-02');
    expect((await portal('PUT', 'contrato', { fecha: '2026-12-09' })).status).toBe(404);
    // Ni colándola en otro guardado.
    const ficha = (await portal('GET', '')).body;
    await portal('PUT', 'datos', { ...ficha, contratoFirmadoEl: '2026-12-09', contrato_firmado_el: '2026-12-09' });
    expect((await portal('GET', '')).body.contratoFirmadoEl).toBe('2026-12-02');
  });
});

describe('PL-05: quién leyó cada conversación', () => {
  it('abrirla tres veces deja tres apuntes, que ve el negocio y no el de al lado', async () => {
    const conv = await chat(A, A.customerId, 'hola');
    for (let i = 0; i < 3; i++) expect((await panel('GET', `negocios/${A.businessId}/conversaciones/${conv}`)).status).toBe(200);
    const suyo = (await portal('GET', 'privacidad')).body;
    expect(suyo.totalAccesos).toBe(3);
    expect(suyo.accesos[0]).toMatchObject({ persona: EMAIL_PANEL, origen: 'panel', motivo: null });
    expect((await portal('GET', 'privacidad', undefined, portalB)).body).toMatchObject({ totalAccesos: 0, accesos: [] });
    // Ver la lista no es leer.
    await panel('GET', `negocios/${A.businessId}/conversaciones`);
    expect((await portal('GET', 'privacidad')).body.totalAccesos).toBe(3);
  });

  it('la lista de derivaciones trae el motivo y quién es, no el resumen; se lee al abrirla, y queda apuntado (PL-12)', async () => {
    const id = await clienta(A, 'Salma', 'salma@example.test');
    const conv = await chat(A, id, 'hola', 'salud: toma Sintrom y pregunta por el láser');
    const otra = await chat(A, id, 'hola', 'quiere hablar de su Sintrom');
    const antes = (await portal('GET', 'privacidad')).body.totalAccesos;
    const lista = await panel('GET', `negocios/${A.businessId}/derivaciones`);
    const de = (c: string) => lista.body.find((d: { conversationId: string }) => d.conversationId === c);
    expect(de(conv)).toMatchObject({ motivo: 'salud', clienta: { nombre: 'Salma' } });
    expect(de(otra)).toMatchObject({ motivo: 'otro' });
    // «Resuelta» devuelve la misma lista; la de conversaciones tampoco lo lleva.
    const resuelta = await panel('POST', `negocios/${A.businessId}/derivaciones/${de(otra).id}/resolver`);
    const todas = await panel('GET', `negocios/${A.businessId}/conversaciones`);
    expect(resuelta.status).toBe(200);
    for (const r of [lista, resuelta, todas]) expect(JSON.stringify(r.body)).not.toMatch(/Sintrom|láser/);
    expect((await portal('GET', 'privacidad')).body.totalAccesos).toBe(antes);
    expect((await panel('GET', `negocios/${A.businessId}/conversaciones/${conv}`)).body.derivaciones[0].motivo).toContain('Sintrom');
    expect((await portal('GET', 'privacidad')).body.totalAccesos).toBe(antes + 1);
  });

  it('si no se puede apuntar, no se enseña', async () => {
    const conv = await chat(A, A.customerId, 'un secreto');
    const nombre = `rompe_${randomUUID().slice(0, 8)}`;
    await sql.unsafe(`create function public.${nombre}() returns trigger language plpgsql as $$ begin if new.conversation_id = '${conv}' then raise exception 'disco lleno'; end if; return new; end $$;
      create trigger ${nombre} before insert on public.accesos_conversacion for each row execute function public.${nombre}()`);
    try {
      const r = await panel('GET', `negocios/${A.businessId}/conversaciones/${conv}`);
      expect(r.status).toBe(503);
      expect(r.body.mensaje).toContain('no se enseña');
      expect(JSON.stringify(r.body)).not.toContain('un secreto');
    } finally {
      await sql.unsafe(`drop trigger ${nombre} on public.accesos_conversacion; drop function public.${nombre}()`);
    }
  });

  it('no hay ninguna ruta para cambiarlo ni borrarlo', async () => {
    for (const metodo of ['PUT', 'DELETE', 'POST']) {
      expect((await panel(metodo, `negocios/${A.businessId}/privacidad`, {})).status).toBe(405);
      expect((await portal(metodo, 'privacidad', {})).status).toBe(405);
    }
  });
});

describe('PL-06: buscar a una clienta y descargar sus datos', () => {
  it('se la encuentra por un trozo del nombre (sin tildes), del email o del teléfono; nunca la de otro negocio', async () => {
    const id = await clienta(A, 'Begoña Íñiguez', 'bego@example.test');
    await clienta(B, 'Begoña Ajena', 'bego2@example.test');
    const [f] = await sql<{ telefono: string }[]>`select telefono from public.customers where id = ${id}`;
    const t = f!.telefono;
    for (const texto of ['iniguez', 'BEGOÑA', 'bego@', t, `${t.slice(3, 6)} ${t.slice(6, 9)} ${t.slice(9)}`]) {
      const r = await portal('POST', 'clientas/buscar', { texto });
      expect(r.body.clientas.map((c: { id: string }) => c.id), texto).toEqual([id]);
    }
    expect((await portal('POST', 'clientas/buscar', { texto: '%%' })).body.clientas).toEqual([]);
    expect((await portal('POST', 'clientas/buscar', { texto: 'x' })).status).toBe(400);
  });

  it('el archivo lleva todo lo suyo, nada de otra, y no se puede colar código', async () => {
    const id = await clienta(A, 'Dora <script>alert(1)</script>', 'dora@example.test');
    const c1 = await cita(A, id, 'pasada', 'viene con prisa');
    await chat(A, id, 'me duele la rodilla <img src=x>', 'salud: pregunta por la rodilla');
    await sql`insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor)
              values (${A.businessId}, ${c1}, ${id}, 'confirmacion', 'dora@example.test', 'Tu cita', 'Hola Dora, te esperamos', 'enviado', 'prueba')`;
    const otra = await clienta(A, 'Elvira Otra', 'elvira@example.test');
    await chat(A, otra, 'cosas de Elvira');

    const { status, body } = await portal('GET', `clientas/${id}/datos`);
    expect(status).toBe(200);
    for (const x of ['dora@example.test', 'viene con prisa', 'me duele la rodilla', 'pregunta por la rodilla', 'te esperamos', 'Tu cita']) expect(body.html).toContain(x);
    expect(body.html).not.toContain('Elvira');
    expect(body.html).not.toMatch(/<script|<img/);
    expect(body.archivo).not.toContain('Dora');
  });

  it('si lo saca MAZZMKT, sus conversaciones quedan apuntadas; si lo saca el negocio, no', async () => {
    const id = await clienta(A, 'Flora', 'flora@example.test');
    await chat(A, id, 'hola');
    const antes = (await portal('GET', 'privacidad')).body.totalAccesos;
    await portal('GET', `clientas/${id}/datos`);
    expect((await portal('GET', 'privacidad')).body.totalAccesos).toBe(antes);
    await panel('GET', `negocios/${A.businessId}/clientas/${id}/datos`);
    expect((await portal('GET', 'privacidad')).body.totalAccesos).toBe(antes + 1);
  });
});

describe('PL-06 y PL-10: borrar a una clienta', () => {
  it('sin citas por venir, se borra y sus citas pasadas dicen «Clienta borrada»', async () => {
    const id = await clienta(A, 'Gala', 'gala@example.test');
    const c = await cita(A, id, 'pasada');
    const r = await portal('POST', `clientas/${id}/borrar`, {});
    expect(r).toMatchObject({ status: 200, body: { citas: 1, canceladas: 0, yaBorrada: false } });
    const [{ fecha }] = await sql<[{ fecha: string }]>`select to_char(start_at at time zone 'Europe/Madrid', 'YYYY-MM-DD') as fecha from public.appointments where id = ${c}`;
    const agenda = JSON.stringify((await portal('GET', `agenda?fecha=${fecha}`)).body);
    expect(agenda).toContain('Clienta borrada');
    expect(agenda).not.toMatch(/Gala|borrada-/);
    expect((await portal('POST', 'clientas/buscar', { texto: 'Gala' })).body.clientas).toEqual([]);
    expect((await portal('GET', `clientas/${id}/datos`)).status).toBe(404);
    expect((await portal('GET', 'privacidad')).body.borrados[0]).toMatchObject({ origen: 'portal', citas: 1 });
  });

  it('con citas por venir avisa y no toca nada; confirmado, las cancela con su email y después borra', async () => {
    const id = await clienta(A, 'Helena', 'helena@example.test');
    const c1 = await cita(A, id, 'por venir');
    await cita(A, id, 'por venir');
    const aviso = await portal('POST', `clientas/${id}/borrar`, {});
    expect(aviso.status).toBe(409);
    expect(aviso.body).toMatchObject({ error: 'citas_por_venir', tieneEmail: true });
    expect(aviso.body.citas).toHaveLength(2);
    expect(await existe(id)).toBe(true);

    const antes = buzon.enviados.length;
    const r = await portal('POST', `clientas/${id}/borrar`, { citas: 'cancelar' });
    expect(r).toMatchObject({ status: 200, body: { canceladas: 2 } });
    const mandados = buzon.enviados.slice(antes);
    expect(mandados.map((e) => e.para)).toEqual(['helena@example.test', 'helena@example.test']);
    expect((await sql<{ estado: string }[]>`select estado from public.appointments where id = ${c1}`)[0]!.estado).toBe('cancelada');
    const quedan = await sql<{ email: string; texto: string }[]>`select email, texto from public.email_messages where customer_id = ${id}`;
    expect(quedan).toHaveLength(2); // las filas siguen, sin contenido
    expect(JSON.stringify(quedan)).not.toMatch(/helena/i);
  });

  it('si el email de cancelación no sale, no se borra: el negocio tiene que poder llamarla', async () => {
    const id = await clienta(A, 'Irene', 'irene@example.test');
    await cita(A, id, 'por venir');
    const roto: EmailProvider = { nombre: 'roto', enviar: async () => { throw new Error('sin servicio'); } } as unknown as EmailProvider;
    const r = await portal('POST', `clientas/${id}/borrar`, { citas: 'cancelar' }, portalA, roto);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('aviso_no_enviado');
    expect(await existe(id)).toBe(true);
    // Ya la han llamado: ahora sí.
    expect((await portal('POST', `clientas/${id}/borrar`, {})).status).toBe(200);
    expect(await existe(id)).toBe(false);
  });

  it('dos personas a la vez: se borra una vez, sin error y sin emails repetidos', async () => {
    const id = await clienta(A, 'Julia', 'julia@example.test');
    await cita(A, id, 'por venir');
    const antes = buzon.enviados.length;
    const rs = await Promise.all([1, 2, 3].map(() => portal('POST', `clientas/${id}/borrar`, { citas: 'cancelar' })));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(rs.filter((r) => !r.body.yaBorrada)).toHaveLength(1);
    expect(buzon.enviados.length - antes).toBe(1);
    expect((await sql`select 1 from public.borrados_clientas where customer_id = ${id}`).length).toBe(1);
  });

  it('con el negocio en pausa también se puede, y el email sale', async () => {
    const id = await clienta(B, 'Karla', 'karla@example.test');
    await cita(B, id, 'por venir');
    await sql`update public.businesses set estado = 'pausado' where id = ${B.businessId}`;
    try {
      const antes = buzon.enviados.length;
      expect((await portal('POST', `clientas/${id}/borrar`, { citas: 'cancelar' }, portalB)).status).toBe(200);
      expect(buzon.enviados.length - antes).toBe(1);
    } finally {
      await sql`update public.businesses set estado = 'trial' where id = ${B.businessId}`;
    }
  });

  it('un email que estaba saliendo mientras se borraba no sale ni vuelve a guardar sus datos', async () => {
    const id = await clienta(A, 'Lola', 'lola@example.test');
    const c = await cita(A, id, 'por venir');
    const config = await loadBusinessConfig(sql, { id: A.businessId });
    let salio = false;
    // El borrado cae justo entre que se guarda el email y se manda.
    
    const espia: EmailProvider = { nombre: 'espia', enviar: async () => { salio = true; return { id: 'x' }; } } as unknown as EmailProvider;
    const nombre = `borra_${randomUUID().slice(0, 8)}`;
    await sql.unsafe(`create function public.${nombre}() returns trigger language plpgsql as $$ begin if new.customer_id = '${id}' then new.contenido_borrado_at := now(); new.texto := '[borrado]'; end if; return new; end $$;
      create trigger ${nombre} before insert on public.email_messages for each row execute function public.${nombre}()`);
    try {
      const r = await enviarConfirmacion({ sql, email: espia, baseUrl: 'http://api.test' }, config, c);
      expect(r?.estado).toBe('fallido');
      expect(salio).toBe(false);
    } finally {
      await sql.unsafe(`drop trigger ${nombre} on public.email_messages; drop function public.${nombre}()`);
    }
  });

  it('si vuelve con el mismo email y el mismo móvil, es una clienta nueva', async () => {
    const datos = { telefono: '+34699666777', nombre: 'Irene', email: 'irene@example.test' };
    const { customer: antes } = await findOrCreateCustomer(sql, A.businessId, datos);
    await cita(A, antes.id, 'pasada');
    expect((await portal('POST', `clientas/${antes.id}/borrar`, {})).status).toBe(200);
    const { customer: ahora, nueva } = await findOrCreateCustomer(sql, A.businessId, datos);
    expect(nueva).toBe(true);
    expect(await existe(antes.id)).toBe(false);
    const [n] = await sql<[{ n: number }]>`select count(*)::int as n from public.appointments where customer_id = ${ahora.id}`;
    expect(n.n).toBe(0);
  });

  it('si reservó mientras tanto, la base se niega (RA013)', async () => {
    const id = await clienta(A, 'Marta', 'marta@example.test');
    await cita(A, id, 'por venir');
    await expect(borrarClienta(sql, A.businessId, id)).rejects.toMatchObject({ code: 'RA013' });
  });
});

describe('PC-02: cada negocio, lo suyo', () => {
  it('ni buscar, ni descargar, ni borrar a la clienta de otro; ni sin sesión', async () => {
    const id = await clienta(A, 'Nuria Ajena', 'nuria@example.test');
    expect((await portal('POST', 'clientas/buscar', { texto: 'Nuria', businessId: A.businessId }, portalB)).body.clientas).toEqual([]);
    expect((await portal('GET', `clientas/${id}/datos`, undefined, portalB)).status).toBe(404);
    expect((await portal('POST', `clientas/${id}/borrar`, { citas: 'cancelar' }, portalB)).status).toBe(404);
    expect((await panel('POST', `negocios/${B.businessId}/clientas/${id}/borrar`, {})).status).toBe(404);
    expect(await existe(id)).toBe(true);
    for (const t of [null, 'sesion-inventada-000000000', tokenPanel]) {
      for (const [m, c] of [['GET', 'privacidad'], ['POST', 'clientas/buscar'], ['GET', `clientas/${id}/datos`], ['POST', `clientas/${id}/borrar`]] as const) {
        expect((await portal(m, c, m === 'POST' ? {} : undefined, t)).status, `${m} ${c}`).toBe(401);
      }
    }
  });

  it('una sesión caducada no vale', async () => {
    const t = await sesionDelPortal(B.businessId);
    expect((await portal('GET', 'privacidad', undefined, t)).status).toBe(200);
    await sql`update portal.sesiones set expira_at = now() - interval '1 minute' where business_id = ${B.businessId}`;
    expect((await portal('GET', 'privacidad', undefined, t)).status).toBe(401);
  });
});

describe('PL-01 y PC-02: el chat del portal', () => {
  it('no tiene con qué cambiar la fecha del contrato, ni ver, descargar o borrar clientas', () => {
    for (const h of HERRAMIENTAS_ALTA) expect(JSON.stringify(h.definicion)).not.toMatch(/contrato|clientas?_id|customer/i);
    expect(HERRAMIENTAS_ALTA.map((h) => h.name).filter((x) => /client|contrat|privac|acces/.test(x))).toEqual([]);
  });
});

describe('PL-07: el texto para su web', () => {
  it('del archivo se toma solo lo que se pega', () => {
    expect(textoParaPegar('# Borrador\n\n## Texto para pegar\n\n**Chat**\n\nHola [clínica].\n\n---\n\n## Preguntas\nNo.')).toBe('Chat\n\nHola [clínica].');
    expect(textoParaPegar('# Otra cosa')).toBeNull();
  });
});

describe('PL-09: leer un chat en la base, sin saber quién es', () => {
  it('queda apuntada con su motivo, y sin motivo no se lee', async () => {
    const conv = await chat(A, A.customerId, 'hola');
    expect((await leerConversacion(sql, A.businessId, conv, { origen: 'base', motivo: 'Fallo al reservar' }))!.lineas).toHaveLength(1);
    expect((await portal('GET', 'privacidad')).body.accesos[0]).toMatchObject({ persona: 'MAZZMKT (consulta directa)', origen: 'base', motivo: 'Fallo al reservar' });
    for (const motivo of ['', 'María no puede reservar']) {
      await expect(leerConversacion(sql, A.businessId, conv, { origen: 'base', motivo: motivo as MotivoDeAcceso })).rejects.toThrow();
    }
  });

  it('la skill consultar-base no enseña el chat de una clínica, ni nada que diga quién es', async () => {
    const id = await clienta(A, 'Zulema', 'zulema@example.test');
    const conv = await chat(A, id, 'soy Zulema', 'salud: Zulema toma Sintrom');
    await cita(A, id, 'pasada');
    const [n] = await sql<[{ slug: string; firma: Date | null }]>`select slug, contrato_firmado_el as firma from public.businesses where id = ${A.businessId}`;
    const mirar = (q: string, v: string) => spawnSync('.claude/skills/consultar-base/consulta.sh', [q, v], { encoding: 'utf8', env: { ...process.env, NUBE: '' } });
    try {
      await sql`update public.businesses set contrato_firmado_el = '2026-12-01' where id = ${A.businessId}`;
      for (const q of ['conversacion', 'resultados']) {
        const r = mirar(q, `conv=${conv}`);
        expect(r.status).toBe(3);
        expect(r.stdout).toBe('');
        expect(r.stderr).toContain('npm run conversacion');
      }
      for (const q of ['conversaciones', 'citas', 'derivaciones', 'emails', 'sms']) {
        const r = mirar(q, `negocio=${n.slug}`);
        expect(r.status).toBe(0);
        expect(r.stdout).not.toMatch(/Zulema|zulema|Sintrom|@/);
      }
      // Un negocio de prueba (sin contrato) sigue igual.
      await sql`update public.businesses set contrato_firmado_el = null where id = ${A.businessId}`;
      expect(mirar('conversacion', `conv=${conv}`).stdout).toContain('soy Zulema');
      expect(mirar('derivaciones', `negocio=${n.slug}`).stdout).toContain('Sintrom');
    } finally {
      await sql`update public.businesses set contrato_firmado_el = ${n.firma} where id = ${A.businessId}`;
    }
  });

  it('la skill consultar-base lee sin poder escribir y sin dejar la conexión en solo lectura', () => {
    // Con `set` en la sesión, el pooler de la nube le pasaba «solo lectura» a la web (23/12/2026).
    const s = readFileSync('.claude/skills/consultar-base/consulta.sh', 'utf8').replace(/^\s*#.*$/gm, '');
    expect(s).not.toMatch(/\bset\s+(session|default_transaction)/i);
    expect(s.match(/begin transaction read only;/g)).toHaveLength(2);
    expect(s.match(/^rollback;/gm)).toHaveLength(2);
  });

  it('el motivo es uno de la lista, y la base tiene la misma (PL-14)', async () => {
    expect(motivoDeAcceso(' consulta de la clinica ')).toBe('Consulta de la clínica');
    for (const x of [undefined, '', 'Otro', 'Fallo al reservar de María']) expect(motivoDeAcceso(x)).toBeNull();
    const [c] = await sql<[{ def: string }]>`select pg_get_constraintdef(oid) as def from pg_constraint where conname = ${'accesos_conversacion_motivo'}`;
    const enLaBase = [...c.def.matchAll(/'([^']+)'::text/g)].map((m) => m[1]).filter((x) => x !== 'base');
    expect(enLaBase.sort()).toEqual([...MOTIVOS_DE_ACCESO].sort());
  });

  it('tapa nombre, email y teléfono en lo que se dice y en las herramientas', () => {
    const conocido = datosEnHerramientas([{ email: 'ana.ruiz@example.test', telefono: '600 111 222', nombre: 'Ana Ruiz' }, { servicio: 'Láser', nombre: 'Láser' }]);
    const t = tapador(conocido);
    expect(t('Soy Ana Ruiz, 600 111 222, ana.ruiz@example.test')).toBe('Soy [nombre], [tapado], [tapado]');
    expect(t('ANA, ¿te va bien el láser?')).toBe('[nombre], ¿te va bien el láser?');
    expect(t('llama a +34 699-55-10-01 o a otra@x.es')).toBe('llama a [teléfono] o a [email]');
    expect(t('me llamo berta')).toBe('me llamo [nombre]');
    expect(t('soy Carmen de la Fuente')).toBe('soy [nombre]');
  });

  it('no estropea fechas, horas ni precios', () => {
    const t = tapador({ nombres: [], otros: [] });
    for (const x of ['2026-12-28 a las 10:00', '{"inicio":"2026-12-28T10:00"}', '65,50 €', 'de 10:00 a 14:00 y de 16:00 a 20:00', '28/12/2026']) expect(t(x)).toBe(x);
  });
});

describe('PL-03: el agente y la salud', () => {
  it('su prompt le prohíbe preguntar, repetirlo y apuntarlo', async () => {
    const p = buildSystemPrompt(await loadBusinessConfig(sql, { id: A.businessId }));
    expect(p).toContain('No preguntas nunca por la salud');
    expect(p).toContain('No lo apuntas en la cita');
  });
});

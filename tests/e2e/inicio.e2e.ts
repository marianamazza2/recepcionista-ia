// =============================================================================
// El Inicio del día a día, en el navegador (PC-24) — npm run test:e2e
// =============================================================================
// El recuadro negro con muchas reservas: en el ordenador se ve una sola fila,
// quepan las que quepan, y «Ver todas» abre el resto; si caben todas, no hay
// botón. En el móvil siguen plegadas tras «Ver cuáles».
// Negocio inventado y modelo simulado: sin coste.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from '../helpers/fixtures.js';
import { ModeloSimulado } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 10_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const puerto = 5600 + Math.floor(Math.random() * 90);
const TOTAL = 9;
let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let n: TestBusiness;
let sesion: string;
const errores: string[] = [];

async function abrir(width: number, total = TOTAL): Promise<Page> {
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sesion}` } })).json()) as object;
  const ctx = await navegador.newContext({ reducedMotion: 'reduce', viewport: { width, height: 900 } });
  await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken: sesion, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${servidores.panelUrl}/portal/#/inicio`);
  await banda(p).getByRole('heading', { name: `Tiqsi ha reservado ${total} citas` }).waitFor(ESPERA);
  return p;
}
const banda = (p: Page) => p.getByRole('region', { name: 'Mientras estaba cerrado' });
const citas = (p: Page) => banda(p).getByRole('listitem');
/** En cuántas filas se han pintado. */
const filas = async (p: Page) => new Set(await citas(p).evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().top)))).size;
const foto = (p: Page, nombre: string) => p.screenshot({ path: join(CAPTURAS, `inicio-${nombre}.png`), fullPage: true });

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  n = await createTestBusiness(sql, `test-inicio-e2e-${puerto}`);
  await sql`delete from public.business_hours where business_id = ${n.businessId}`;
  await sql`insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre) select ${n.businessId}, d, '09:00', '20:00' from generate_series(0, 6) d`;
  // Una por día, desde dentro de una semana, reservadas ahora mismo.
  await sql`
    insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, origen)
    select ${n.businessId}, ${n.staffId}, ${n.serviceId}, ${n.customerId}, d, d + interval '1 hour', 'agente'
      from generate_series(date_trunc('day', now()) + interval '7 days 11 hours', date_trunc('day', now()) + interval '15 days 11 hours', interval '1 day') d`;
  const { token } = await crearInvitacion(sql, n.businessId, `inicio-${Date.now()}@ejemplo.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  const c = (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!;
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where id = ${c.id}`;
  await sql`insert into portal.alta (business_id, terminada_at) values (${n.businessId}, now()) on conflict (business_id) do update set terminada_at = now()`;
  sesion = await abrirSesion(sql, c);
  await construirPortal();
  servidores = await iniciarServidores({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: new EmailDePrueba({ silencioso: true }), apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth: null });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
}, 120_000);
afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  if (n) await deleteTestBusiness(sql, n.businessId);
  await sql.end();
});

it('en el ordenador, una sola fila en cualquier ancho; «Ver todas» abre el resto', async () => {
  const p = await abrir(1360);
  const verTodas = banda(p).getByRole('button', { name: 'Ver todas', exact: true });
  expect(await filas(p)).toBe(1);
  expect(await citas(p).count()).toBe(4);
  await foto(p, 'una-fila');

  await verTodas.click();
  expect(await citas(p).count()).toBe(TOTAL);
  expect(await filas(p)).toBeGreaterThan(1);
  await foto(p, 'todas');
  await banda(p).getByRole('button', { name: 'Ver menos' }).click();
  expect(await citas(p).count()).toBe(4);

  // Al estrechar o ensanchar la ventana, sigue siendo una fila y llena.
  for (const ancho of [1920, 1200, 1024, 900, 1360]) {
    await p.setViewportSize({ width: ancho, height: 900 });
    await expect.poll(() => filas(p), ESPERA).toBe(1);
    expect(await citas(p).count(), `${ancho}`).toBeGreaterThan(1);
    expect(await verTodas.isVisible(), `${ancho}`).toBe(true);
    expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth'), `${ancho}`).toBeLessThanOrEqual(0);
  }
  await p.context().close();
  expect(errores).toEqual([]);
});

it('si caben todas en la fila, no hay botón', async () => {
  const sobran = await sql<{ id: string }[]>`select id from public.appointments where business_id = ${n.businessId} order by start_at offset 4`;
  await sql`update public.appointments set origen = 'manual' where id in ${sql(sobran.map((x) => x.id))}`;
  try {
    const q = await abrir(1360, 4);
    expect(await citas(q).count()).toBe(4);
    expect(await banda(q).getByRole('button').count()).toBe(0);
    await q.context().close();
  } finally {
    await sql`update public.appointments set origen = 'agente' where business_id = ${n.businessId}`;
  }
});

it('en el móvil siguen plegadas tras «Ver cuáles»', async () => {
  const p = await abrir(390);
  expect(await citas(p).count()).toBe(0);
  await foto(p, 'movil');
  await banda(p).getByRole('button', { name: 'Ver cuáles' }).click();
  expect(await citas(p).count()).toBe(TOTAL);
  expect(await banda(p).getByRole('button', { name: 'Ver todas' }).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

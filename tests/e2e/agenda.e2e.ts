// =============================================================================
// «Nueva cita» sobre el calendario (PC-27) — npm run test:e2e
// =============================================================================
// Como en Google Calendar: pinchar un hueco abre una ventana a su lado, el
// calendario no se achica, la cita se ve ya en su sitio mientras se escribe y,
// al guardarla, la ventana se cierra y la cita queda en el calendario. Lo
// escrito no se pierde sin preguntar. Lo mismo para ver una cita, y el móvil.
// Negocio inventado, en 2030, y modelo simulado: sin coste.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { localToUtc } from '../../src/core/time.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from '../helpers/fixtures.js';
import { ModeloSimulado } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 10_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const puerto = 5700 + Math.floor(Math.random() * 90);
const DIA = '2030-10-15';
let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let n: TestBusiness;
let sesion: string;
const errores: string[] = [];

async function abrir(width = 1360, height = 900): Promise<Page> {
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sesion}` } })).json()) as object;
  const ctx = await navegador.newContext({ reducedMotion: 'reduce', viewport: { width, height } });
  await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken: sesion, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${servidores.panelUrl}/portal/#/agenda`);
  await p.locator('input[type=date]').first().fill(DIA);
  await p.getByRole('button', { name: /10:00 Clienta del negocio/ }).waitFor(ESPERA);
  return p;
}
const ventana = (p: Page) => p.getByRole('dialog', { name: 'Nueva cita' });
const borrador = (p: Page) => p.locator('[data-borrador]');
const calendario = (p: Page) => p.getByRole('region', { name: 'El día' });
const foto = (p: Page, nombre: string) => p.screenshot({ path: join(CAPTURAS, `agenda-${nombre}.png`) });
/** Pincha el hueco libre de una persona a esa hora (72 px por hora desde donde empieza el hueco). */
async function pinchar(p: Page, quien: string, desde: string, hora: string): Promise<void> {
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  await p.getByRole('button', { name: `Nueva cita con ${quien} a las ${desde}` }).click({ position: { x: 30, y: (min(hora) - min(desde)) * 1.2 + 4 } });
}
/** La ventana está entera en pantalla y no tapa la cita que se apunta. */
async function bienPuesta(p: Page): Promise<void> {
  const [v, b, w] = [(await ventana(p).boundingBox())!, (await borrador(p).boundingBox())!, p.viewportSize()!];
  expect(v.x).toBeGreaterThanOrEqual(0);
  expect(v.y).toBeGreaterThanOrEqual(0);
  expect(v.x + v.width).toBeLessThanOrEqual(w.width);
  expect(v.y + v.height).toBeLessThanOrEqual(w.height);
  expect(v.x >= b.x + b.width || v.x + v.width <= b.x, 'no se pisan').toBe(true);
}

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  n = await createTestBusiness(sql, `test-agenda-e2e-${puerto}`);
  await sql`delete from public.business_hours where business_id = ${n.businessId}`;
  await sql`insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre) select ${n.businessId}, d, '09:00', '20:00' from generate_series(1, 5) d`;
  for (const nombre of ['Lucía', 'Inés']) {
    const [s] = await sql<{ id: string }[]>`insert into public.staff (business_id, nombre) values (${n.businessId}, ${nombre}) returning id`;
    await sql`insert into public.staff_services (business_id, staff_id, service_id) values (${n.businessId}, ${s!.id}, ${n.serviceId})`;
  }
  const { token } = await crearInvitacion(sql, n.businessId, `agenda-${Date.now()}@ejemplo.test`);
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
beforeEach(async () => {
  await sql`delete from public.appointments where business_id = ${n.businessId}`;
  await sql`insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at) values (${n.businessId}, ${n.staffId}, ${n.serviceId}, ${n.customerId}, ${localToUtc(DIA, '10:00', 'Europe/Madrid')}, ${localToUtc(DIA, '11:00', 'Europe/Madrid')})`;
});
afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  if (n) await deleteTestBusiness(sql, n.businessId);
  await sql.end();
});

it('se abre al lado del hueco, el calendario no se achica y, al guardar, la cita aparece', async () => {
  const p = await abrir();
  const antes = await calendario(p).boundingBox();
  await pinchar(p, 'Lucía', '09:00', '12:30');
  await ventana(p).waitFor(ESPERA);
  expect(await calendario(p).boundingBox()).toEqual(antes);
  expect(await ventana(p).getByLabel('Hora').inputValue()).toBe('12:30');
  expect(await borrador(p).innerText()).toContain('Nueva cita');
  await bienPuesta(p);
  // A este ancho no tapa el menú.
  expect((await ventana(p).boundingBox())!.x).toBeGreaterThanOrEqual(232);

  // Lo que se escribe se ve ya en el calendario, y la ventana no salta.
  const sitio = await ventana(p).boundingBox();
  await ventana(p).getByLabel('Nombre de la clienta').fill('Berta Soler');
  await ventana(p).getByLabel('Hora').fill('13:15');
  expect(await borrador(p).innerText()).toMatch(/13:15\s*Berta Soler\s*Hasta las 14:15/);
  expect(await ventana(p).boundingBox()).toEqual(sitio);
  await ventana(p).getByLabel('Teléfono').fill('+34611222333');
  await ventana(p).getByLabel('Email, para su confirmación').fill('berta@example.com');
  await foto(p, 'nueva');
  await ventana(p).getByRole('button', { name: 'Guardar cita' }).click();

  await p.getByRole('button', { name: /^13:15 Berta Soler.*Lucía/ }).waitFor(ESPERA);
  expect(await ventana(p).count()).toBe(0);
  expect(await borrador(p).count()).toBe(0);
  expect(await p.getByText('Cita guardada. Ya tiene su email.').isVisible()).toBe(true);
  expect(await calendario(p).boundingBox()).toEqual(antes);
  await foto(p, 'guardada');
  await p.context().close();
  expect(errores).toEqual([]);
});

it('cabe entera en cualquier columna, hora y tamaño de ventana', async () => {
  for (const [w, h] of [[1920, 1000], [1360, 760], [1280, 700]] as const) {
    const p = await abrir(w, h);
    for (const [quien, desde, hora] of [['Única', '11:00', '12:00'], ['Lucía', '09:00', '09:00'], ['Inés', '09:00', '19:00']] as const) {
      await pinchar(p, quien, desde, hora);
      await ventana(p).waitFor(ESPERA);
      await expect.poll(() => ventana(p).getByLabel('Hora').inputValue(), ESPERA).toBe(hora);
      await bienPuesta(p);
    }
    await p.context().close();
  }
  const p = await abrir(800, 700);
  await p.getByRole('button', { name: 'Nueva cita', exact: true }).click();
  const v = (await ventana(p).boundingBox())!;
  expect(v.x + v.width).toBeLessThanOrEqual(800);
  expect(v.y + v.height).toBeLessThanOrEqual(700);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('pinchar fuera o Esc la cierra; con algo escrito, pregunta, y otro hueco la lleva allí', async () => {
  const p = await abrir();
  const titulo = p.locator('h1').filter({ visible: true });
  const pregunta = ventana(p).getByRole('alertdialog', { name: 'Descartar la cita' });
  await pinchar(p, 'Lucía', '09:00', '12:00');
  await titulo.click();
  await expect.poll(() => ventana(p).count(), ESPERA).toBe(0);
  await pinchar(p, 'Lucía', '09:00', '12:00');
  await p.keyboard.press('Escape');
  await expect.poll(() => ventana(p).count(), ESPERA).toBe(0);

  await pinchar(p, 'Lucía', '09:00', '12:00');
  await ventana(p).getByLabel('Nombre de la clienta').fill('Sara Vega');
  // Otro hueco: cambia la persona y la hora, y no se pierde nada.
  await p.getByRole('button', { name: 'Nueva cita con Inés a las 09:00' }).press('Enter');
  await expect.poll(() => ventana(p).getByLabel('Hora').inputValue(), ESPERA).toBe('09:00');
  expect(await ventana(p).getByLabel('Con').locator('option:checked').innerText()).toBe('Inés');
  expect(await ventana(p).getByLabel('Nombre de la clienta').inputValue()).toBe('Sara Vega');

  // Fuera, Esc, otro día, la semana u otra cita: pregunta, y «Seguir con ella» no pierde nada.
  for (const intento of [() => titulo.click(), () => p.keyboard.press('Escape'), () => p.getByRole('button', { name: 'Siguiente' }).click(), () => p.getByRole('button', { name: 'Semana' }).click()]) {
    await intento();
    await pregunta.waitFor(ESPERA);
    await pregunta.getByRole('button', { name: 'Seguir con ella' }).click();
    expect(await ventana(p).getByLabel('Nombre de la clienta').inputValue()).toBe('Sara Vega');
  }
  await p.keyboard.press('Escape');
  await foto(p, 'descartar');
  await pregunta.getByRole('button', { name: 'Descartarla' }).click();
  await expect.poll(() => ventana(p).count(), ESPERA).toBe(0);
  expect(await borrador(p).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('ver una cita también flota a su lado; y en el móvil, «Nueva cita» sube desde abajo', async () => {
  const p = await abrir();
  const antes = await calendario(p).boundingBox();
  const bloque = p.getByRole('button', { name: /10:00 Clienta del negocio/ });
  await bloque.click();
  const cita = p.getByRole('dialog', { name: 'La cita' });
  await cita.waitFor(ESPERA);
  expect(await calendario(p).boundingBox()).toEqual(antes);
  const [v, b] = [(await cita.boundingBox())!, (await bloque.boundingBox())!];
  expect(v.x).toBeGreaterThanOrEqual(b.x + b.width);
  await foto(p, 'cita');
  await p.context().close();

  const m = await abrir(390, 844);
  await m.getByRole('button', { name: 'Nueva cita', exact: true }).click();
  await ventana(m).waitFor(ESPERA);
  const h = (await ventana(m).boundingBox())!;
  expect([h.x, Math.round(h.width), Math.round(h.y + h.height)]).toEqual([0, 390, 844]);
  await foto(m, 'movil');
  await m.context().close();
  expect(errores).toEqual([]);
});

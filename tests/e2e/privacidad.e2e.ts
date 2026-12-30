// =============================================================================
// Privacidad en el navegador (RGPD: PL-01, PL-05, PL-06, PL-07, PL-10) — npm run test:e2e
// =============================================================================
// Con un negocio de prueba y el modelo simulado:
//   1. Mariana abre dos conversaciones en su panel…
//   2. …y el negocio lo ve en su portal, con quién y cuándo.
//   3. Descarga los datos de una clienta.
//   4. La borra: se avisa de su cita por venir, se cancela con su email y la
//      agenda enseña «Clienta borrada».
//   5. Lo mismo cabe en el móvil.
// Las capturas quedan en PRIVACIDAD_CAPTURAS (para el informe de pruebas).
// =============================================================================

import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { guardarPersonaPanel } from '../../src/db/personas.js';
import { crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPanel, construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { hashPassword } from '../../src/portal/password.js';
import { AuthFalsa } from '../helpers/auth-falsa.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from '../helpers/fixtures.js';
import { ModeloSimulado } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const EMAIL_PANEL = `mariana-e2e-${Date.now()}@example.test`;
const EMAIL_NEGOCIO = `clinica-${Date.now()}@ejemplo.test`;
const PASSWORD = 'una-contraseña-larga';
const auth = new AuthFalsa();
const buzon = new EmailDePrueba({ silencioso: true });
const ESPERA = { timeout: 30_000 };
const CAPTURAS = process.env.PRIVACIDAD_CAPTURAS ?? join(tmpdir(), 'recepcionista-privacidad-e2e');
// Fuera de los de portal.e2e.ts, para poder correr los dos a la vez.
const puerto = 5300 + Math.floor(Math.random() * 40);

let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let panel: Page;
let portal: Page;
let N: TestBusiness;
let userId: string;
let conv: string;
let citaPorVenir: string;
let fechaPasada: string;

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPanel();
  await construirPortal();
  userId = auth.crearUsuario(EMAIL_PANEL, PASSWORD);
  await guardarPersonaPanel(sql, userId, EMAIL_PANEL);
  N = await createTestBusiness(sql, 'test-privacidad-e2e');
  await sql`update public.businesses set nombre = 'Clínica Privada', contrato_firmado_el = '2026-12-01' where id = ${N.businessId}`;
  const { token } = await crearInvitacion(sql, N.businessId, EMAIL_NEGOCIO);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  await crearCuentaConInvitacion(sql, i.invitacion, await hashPassword(PASSWORD));
  // La guía de la primera vez (PC-23) se prueba en guia.e2e.ts.
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where business_id = ${N.businessId}`;

  const [maria] = await sql<{ id: string }[]>`
    insert into public.customers (business_id, telefono, nombre, email) values (${N.businessId}, '+34600555111', 'María Quintanilla', 'maria.q@ejemplo.test') returning id`;
  await sql`insert into public.customers (business_id, telefono, nombre, email) values (${N.businessId}, '+34600555222', 'María Otra', 'otra@ejemplo.test')`;
  const [c] = await sql<{ id: string }[]>`insert into public.conversations (business_id, customer_id) values (${N.businessId}, ${maria!.id}) returning id`;
  conv = c!.id;
  await sql`insert into public.messages (business_id, conversation_id, rol, contenido, created_at) values
    (${N.businessId}, ${conv}, 'user', 'Hola, soy María. ¿Tenéis hueco el jueves?', now() - interval '1 minute'),
    (${N.businessId}, ${conv}, 'assistant', 'Sí, el jueves a las 10:00. ¿Te la reservo?', now())`;
  const citas = await sql<{ id: string; pasada: boolean; fecha: string }[]>`
    insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at)
    select ${N.businessId}, ${N.staffId}, ${N.serviceId}, ${maria!.id}, t, t + interval '1 hour'
      from unnest(array[date_trunc('day', now()) - interval '1 day' + interval '10 hours', date_trunc('day', now()) + interval '5 days 10 hours']) as t
    returning id, start_at < now() as pasada, to_char(start_at at time zone 'Europe/Madrid', 'YYYY-MM-DD') as fecha`;
  citaPorVenir = citas.find((x) => !x.pasada)!.id;
  fechaPasada = citas.find((x) => x.pasada)!.fecha;

  servidores = await iniciarServidores({
    sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: buzon,
    apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth,
  });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
  panel = await (await navegador.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  portal = await (await navegador.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })).newPage();
}, 180_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  await deleteTestBusiness(sql, N.businessId);
  await sql`delete from panel.personas where user_id = ${userId}`;
  await sql.end();
});

async function entrar(p: Page, url: string, email: string) {
  await p.goto(url);
  await p.getByLabel('Email').fill(email);
  await p.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await p.getByRole('button', { name: 'Entrar' }).click();
}

describe('Privacidad', () => {
  it('0. en «Derivaciones» se ve el motivo y de quién es, no lo que contó (PL-12)', async () => {
    await entrar(panel, `${servidores.panelUrl}/panel/`, EMAIL_PANEL);
    await expect.poll(() => panel.getByRole('heading', { name: 'Negocios' }).first().isVisible(), ESPERA).toBe(true);
    await sql`insert into public.escalations (business_id, conversation_id, motivo) values (${N.businessId}, ${conv}, 'salud: toma Sintrom y pregunta por el láser')`;
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${N.businessId}/derivaciones`);
    await expect.poll(() => panel.getByText('Pregunta de salud').isVisible(), ESPERA).toBe(true);
    const texto = (await panel.textContent('body'))!;
    expect(texto).toContain('María Quintanilla');
    expect(texto).not.toMatch(/Sintrom|láser/);
    await panel.screenshot({ path: join(CAPTURAS, '0-panel-derivaciones.png') });
    const [r] = await sql<{ n: number }[]>`select count(*)::int as n from public.accesos_conversacion where conversation_id = ${conv}`;
    expect(r!.n).toBe(0);
  });

  it('1. cada vez que Mariana abre una conversación queda apuntado', async () => {
    for (let i = 1; i <= 2; i++) {
      await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${N.businessId}/conversaciones`);
      await expect.poll(() => panel.getByText('María Quintanilla').first().isVisible(), ESPERA).toBe(true);
      await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${N.businessId}/conversaciones/${conv}`);
      await expect.poll(() => panel.getByText('¿Tenéis hueco el jueves?').isVisible(), ESPERA).toBe(true);
      const [r] = await sql<{ n: number }[]>`select count(*)::int as n from public.accesos_conversacion where conversation_id = ${conv}`;
      expect(r!.n).toBe(i);
    }
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${N.businessId}/privacidad`);
    await expect.poll(() => panel.getByRole('table', { name: 'Accesos a conversaciones' }).locator('tbody tr').count(), ESPERA).toBe(2);
    await panel.screenshot({ path: join(CAPTURAS, '1-panel-privacidad.png'), fullPage: true });
  });

  it('2. el negocio lo ve en su portal', async () => {
    await entrar(portal, `${servidores.panelUrl}/portal/`, EMAIL_NEGOCIO);
    await expect.poll(() => portal.getByRole('link', { name: 'Inicio', exact: true }).isVisible(), ESPERA).toBe(true);
    await portal.goto(`${servidores.panelUrl}/portal/#/configuracion`);
    await portal.getByRole('link', { name: /^Privacidad/ }).click();
    const tabla = portal.getByRole('table', { name: 'Accesos a conversaciones' });
    await expect.poll(() => tabla.locator('tbody tr').count(), ESPERA).toBe(2);
    expect(await tabla.textContent()).toContain(EMAIL_PANEL);
    expect(await portal.textContent('body')).toContain('Firmado el 01/12/2026.');
    await portal.screenshot({ path: join(CAPTURAS, '2-portal-privacidad.png'), fullPage: true });
  });

  it('3. descarga los datos de una clienta', async () => {
    await portal.getByLabel('Su nombre, su email o su teléfono').fill('quintanilla');
    await portal.getByRole('button', { name: 'Buscar', exact: true }).click();
    const lista = portal.getByRole('list', { name: 'Clientas encontradas' });
    await expect.poll(() => lista.locator('> li').count(), ESPERA).toBe(1);
    const [descarga] = await Promise.all([portal.waitForEvent('download'), lista.getByRole('button', { name: 'Descargar sus datos' }).click()]);
    expect(descarga.suggestedFilename()).toBe('datos-de-clienta.html');
    const ruta = join(CAPTURAS, 'datos.html');
    await descarga.saveAs(ruta);
    const html = readFileSync(ruta, 'utf8');
    expect(html).toContain('¿Tenéis hueco el jueves?');
    expect(html).not.toContain('María Otra');
    const vista = await (await navegador.newContext()).newPage();
    await vista.setContent(html);
    await vista.screenshot({ path: join(CAPTURAS, '3-archivo-con-sus-datos.png'), fullPage: true });
  });

  it('4. la borra: avisa de su cita, la cancela con su email y su ficha desaparece', async () => {
    const lista = portal.getByRole('list', { name: 'Clientas encontradas' });
    await lista.getByRole('button', { name: 'Borrar a esta clienta' }).click();
    const dialogo = portal.getByRole('alertdialog', { name: 'Borrar a María Quintanilla' });
    expect(await dialogo.textContent()).toContain('Tiene una cita por venir. Si la borras, se cancelará');
    await portal.screenshot({ path: join(CAPTURAS, '4-aviso-cita-por-venir.png'), fullPage: true });
    // Arrepentirse no hace nada.
    await dialogo.getByRole('button', { name: 'No borrar' }).click();
    expect((await sql`select 1 from public.customers where business_id = ${N.businessId} and nombre = 'María Quintanilla'`).length).toBe(1);

    await lista.getByRole('button', { name: 'Borrar a esta clienta' }).click();
    await dialogo.getByRole('button', { name: 'Cancelar su cita y borrarla' }).click();
    await expect.poll(() => portal.getByRole('status').first().textContent(), ESPERA).toBe('Borrada. Se ha cancelado su cita.');
    expect(buzon.enviados.filter((e) => e.para === 'maria.q@ejemplo.test')).toHaveLength(1);
    expect((await sql<{ estado: string }[]>`select estado from public.appointments where id = ${citaPorVenir}`)[0]!.estado).toBe('cancelada');
    await expect.poll(() => portal.getByRole('list', { name: 'Clientas borradas' }).textContent(), ESPERA).toContain('desde el portal');
    expect(await portal.textContent('body')).not.toContain('Quintanilla');
    await portal.screenshot({ path: join(CAPTURAS, '5-borrada.png'), fullPage: true });
  });

  it('5. en la agenda, su cita pasada dice «Clienta borrada»', async () => {
    await portal.goto(`${servidores.panelUrl}/portal/#/agenda`);
    await expect.poll(() => portal.locator('input[type=date]').first().isVisible(), ESPERA).toBe(true);
    await portal.locator('input[type=date]').first().fill(fechaPasada);
    await expect.poll(() => portal.getByText('Clienta borrada').first().isVisible(), ESPERA).toBe(true);
    await portal.getByText('Clienta borrada').first().click();
    const cita = portal.getByRole('dialog', { name: 'La cita' });
    expect(await cita.textContent()).toContain('Clienta borrada');
    expect(await cita.textContent()).not.toContain('borrada-');
    await portal.screenshot({ path: join(CAPTURAS, '6-agenda.png') });
  });

  it('6. en el móvil cabe y no se sale por los lados', async () => {
    await portal.setViewportSize({ width: 375, height: 812 });
    await portal.goto(`${servidores.panelUrl}/portal/#/privacidad`);
    await portal.getByLabel('Su nombre, su email o su teléfono').fill('María');
    await portal.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect.poll(() => portal.getByRole('list', { name: 'Clientas encontradas' }).locator('> li').count(), ESPERA).toBe(1);
    await portal.getByRole('button', { name: 'Borrar a esta clienta' }).click();
    expect(await portal.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
    await portal.screenshot({ path: join(CAPTURAS, '7-movil.png'), fullPage: true });
  });
});

// =============================================================================
// Google Calendar en el navegador (Fase 7) — npm run test:e2e
// =============================================================================
// Con el Google FALSO (src/adapters/calendario/falso.ts): sin cuenta de
// Google ni red. El recorrido del negocio, en su portal:
//
//   1. Configuración → Google Calendar: ve el aviso de PG-11 y conecta. El
//      botón lleva a «Google» (el falso vuelve enseguida a la ruta de vuelta
//      de verdad, /api/portal/google/vuelta) y el portal dice «Conectado».
//   2. Su cita ya está en el calendario de Tiqsi del Google falso.
//   3. Enciende PG-05 con algo ocupado en su Google: esa hora deja de
//      ofrecerse y en la agenda sale rayada («Ocupado en Google»).
//   4. Mueve la cita desde la agenda: la entrada de Google se mueve con ella.
//   5. El panel de Mariana ve la misma sección, sin el botón de conectar.
//   6. En el móvil, la sección se ve entera.
//
// Con el reloj de verdad: lo ocupado se lee para las próximas 8 semanas
// reales (D-118). Las capturas quedan en GOOGLE_CAPTURAS.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GoogleFalso } from '../../src/adapters/calendario/falso.js';
import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { googleFalso } from '../../src/calendario/deps.js';
import { idDeEntrada } from '../../src/calendario/textos.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { localToUtc, sumarDias, utcToLocal } from '../../src/core/time.js';
import { createSql } from '../../src/db/client.js';
import { guardarPersonaPanel } from '../../src/db/personas.js';
import { construirPanel, construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { AuthFalsa } from '../helpers/auth-falsa.js';
import { ModeloSimulado } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 4 });
const auth = new AuthFalsa();
const email = new EmailDePrueba({ silencioso: true });
const falso = new GoogleFalso();
const ESPERA = { timeout: 30_000 };
const CAPTURAS = process.env.GOOGLE_CAPTURAS ?? join(tmpdir(), 'recepcionista-google-e2e');
const EMAIL_PANEL = `e2e-google-${Date.now()}@example.test`;
const puerto = 3950 + Math.floor(Math.random() * 30);
const NOMBRE = `Estética Google ${Date.now() % 100000}`;

// Un martes de dentro de una o dos semanas (con el reloj de verdad).
const hoy = utcToLocal(new Date(), 'Europe/Madrid').fecha;
let MARTES = sumarDias(hoy, 7);
while (new Date(`${MARTES}T12:00:00Z`).getUTCDay() !== 2) MARTES = sumarDias(MARTES, 1);
const enMadrid = (fecha: string, hora: string) => localToUtc(fecha, hora, 'Europe/Madrid');

let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let portal: Page;
let panel: Page;
let tokenPanel: string;
let negocioId = '';
let servicioId = '';
let profesionalId = '';
let citaId = '';
let cuenta: Record<string, unknown>;

async function api(ruta: string, metodo: string, body: unknown, token: string): Promise<any> {
  const r = await fetch(`${servidores.panelUrl}/api/${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const j = await r.json().catch(() => ({}));
  expect(r.ok, `${metodo} ${ruta}: ${r.status} ${JSON.stringify(j)}`).toBe(true);
  return j;
}

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPanel();
  await construirPortal();
  const userId = auth.crearUsuario(EMAIL_PANEL, 'contraseña-del-e2e');
  await guardarPersonaPanel(sql, userId, EMAIL_PANEL);
  tokenPanel = auth.tokenPara(EMAIL_PANEL);
  servidores = await iniciarServidores({
    sql,
    model: new ModeloSimulado([]),
    settings: AJUSTES_DE_SERIE,
    email,
    apiPort: puerto,
    demoPort: puerto + 100,
    panelPort: puerto + 300,
    auth,
    google: googleFalso({ portalUrl: `http://localhost:${puerto + 300}`, falso }),
  });

  // El negocio, montado por la API del panel (el alta ya se prueba en portal.e2e.ts).
  const n = await api('admin/negocios', 'POST', { nombre: NOMBRE, sector: 'estética' }, tokenPanel);
  negocioId = n.id;
  await api(`admin/negocios/${negocioId}/datos`, 'PUT', { nombre: NOMBRE, sector: 'estética', timezone: 'Europe/Madrid', direccion: 'Calle Inventada 1', telefonoHumano: '+34910000123', tonoDeVoz: null, mensajeBienvenida: null }, tokenPanel);
  let f = await api(`admin/negocios/${negocioId}/servicios`, 'POST', { nombre: 'Limpieza facial', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 40, precioVisible: true, activo: true }, tokenPanel);
  servicioId = f.servicios[0].id;
  f = await api(`admin/negocios/${negocioId}/profesionales`, 'POST', { nombre: 'Núria', activo: true, servicioIds: [servicioId] }, tokenPanel);
  profesionalId = f.profesionales[0].id;
  await api(`admin/negocios/${negocioId}/horario`, 'PUT', { staffId: null, tramos: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, apertura: '10:00', cierre: '14:00' })) }, tokenPanel);
  const correo = `contacto-${Date.now() % 100000}@ejemplo.test`;
  const inv = await api(`admin/negocios/${negocioId}/invitacion`, 'POST', { email: correo }, tokenPanel);
  const token = (inv.enlace as string).split('/').pop()!;
  await api('portal/invitacion', 'POST', { token }, '');
  const e = [...email.enviados].reverse().find((x) => x.para === correo && /\b\d{6}\b/.test(x.texto))!;
  cuenta = await api('portal/cuenta', 'POST', { token, codigo: /\b(\d{6})\b/.exec(e.texto)![1], password: 'una-contraseña-larga' }, '');
  // La guía de la primera vez (PC-23) se prueba en guia.e2e.ts.
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where business_id = ${negocioId}`;
  // Una cita antes de conectar: al conectar, se copian las futuras.
  const c = await api(
    'portal/negocio/citas',
    'POST',
    { serviceId: servicioId, staffId: profesionalId, fecha: MARTES, hora: '12:30', telefono: '+34690001122', nombre: 'Clienta Google', email: 'clienta.google@ejemplo.test', notas: null },
    cuenta.sessionToken as string,
  );
  citaId = c.id;

  navegador = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  // La sesión del portal, como si acabara de entrar (sessionStorage, PC-11).
  await ctx.addInitScript((s) => {
    if (!sessionStorage.getItem('recepcionista-portal:sesion')) sessionStorage.setItem('recepcionista-portal:sesion', s);
  }, JSON.stringify(cuenta));
  portal = await ctx.newPage();
  portal.on('pageerror', (e) => console.error('[portal] error de la página:', e.message));
  panel = await (await navegador.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
}, 180_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  if (negocioId) await sql`delete from public.businesses where id = ${negocioId}`;
  await sql.end();
});

const google = () => portal.locator('#google');

describe('Google Calendar desde el portal (Fase 7)', () => {
  it('0. si vuelve tarde de Google (más de 15 minutos), el portal dice por qué', async () => {
    await portal.goto(`${servidores.panelUrl}/portal/?google=caducado#/configuracion`);
    await expect.poll(() => google().getByText('Tardaste demasiado en Google; vuelve a pulsar Conectar.').isVisible(), ESPERA).toBe(true);
    expect(portal.url()).not.toContain('google=');
  });

  it('1. conecta su Google: ve el aviso de PG-11, pasa por «Google» y vuelve conectado', async () => {
    await portal.goto(`${servidores.panelUrl}/portal/#/configuracion/web`);
    await expect.poll(() => google().getByRole('button', { name: 'Conectar Google Calendar' }).isVisible(), ESPERA).toBe(true);
    expect(await google().textContent()).toContain('se avisa a la clienta');
    await google().screenshot({ path: join(CAPTURAS, '1-sin-conectar.png') });

    await google().getByRole('button', { name: 'Conectar Google Calendar' }).click();
    await expect.poll(() => portal.url(), ESPERA).toContain('#/configuracion');
    await expect.poll(() => google().getByText('Conectado', { exact: false }).first().isVisible(), ESPERA).toBe(true);
    // El mensaje sale antes de que cargue el estado: se espera.
    await expect.poll(() => google().textContent(), ESPERA).toContain(`calendario «Citas · ${NOMBRE}»`);
    // La dirección queda limpia (sin ?google=…).
    expect(portal.url()).not.toContain('google=');
    await google().screenshot({ path: join(CAPTURAS, '2-conectado.png') });
  });

  it('2. su cita ya está en el calendario de Tiqsi, sin datos de la clienta', async () => {
    await expect.poll(() => falso.entrada(idDeEntrada(citaId))?.titulo ?? null, ESPERA).toBe('Tiqsi - Núria: Limpieza facial');
    const e = falso.entrada(idDeEntrada(citaId))!;
    expect(e.inicio.toISOString()).toBe(enMadrid(MARTES, '12:30').toISOString());
    expect(JSON.stringify(e)).not.toContain('Clienta Google');
  });

  it('3. PG-05: lo ocupado en su Google deja de ofrecerse y sale rayado en la agenda', async () => {
    falso.ocupadoPrincipal = [{ desde: enMadrid(MARTES, '10:00'), hasta: enMadrid(MARTES, '11:00') }];
    // La casilla cambia cuando responde el servidor: se pincha y se espera.
    await google().getByRole('checkbox').click();
    await expect.poll(() => google().getByText('Lo ocupado en Google deja de ofrecerse').isVisible(), ESPERA).toBe(true);
    const [b] = await sql<{ bloquear: boolean }[]>`select google_bloquear_ocupado as bloquear from public.businesses where id = ${negocioId}`;
    expect(b!.bloquear).toBe(true);

    await portal.goto(`${servidores.panelUrl}/portal/#/agenda`);
    await expect.poll(() => portal.locator('input[type="date"]').first().isVisible(), ESPERA).toBe(true);
    await portal.locator('input[type="date"]').first().fill(MARTES);
    await expect.poll(() => portal.getByText('Ocupado en Google').count(), ESPERA).toBeGreaterThan(0);
    await portal.screenshot({ path: join(CAPTURAS, '3-agenda-ocupado.png'), fullPage: true });
  });

  it('4. mueve la cita desde la agenda y la entrada de Google se mueve con ella', async () => {
    // Arrastrada media hora hacia abajo (PC-27: 72 px por hora).
    const bloque = portal.getByRole('button', { name: /12:30 Clienta Google/ });
    await bloque.scrollIntoViewIfNeeded();
    const b = (await bloque.boundingBox())!;
    await portal.mouse.move(b.x + 40, b.y + 15);
    await portal.mouse.down();
    await portal.mouse.move(b.x + 40, b.y + 51, { steps: 6 });
    await portal.mouse.up();
    await portal.getByRole('dialog', { name: 'Cambiar la cita' }).getByRole('button', { name: 'Confirmar y avisar' }).click();
    await expect.poll(() => portal.getByText('Cita movida. Ya tiene su email.').isVisible(), ESPERA).toBe(true);
    // El mismo id de entrada, a la hora nueva (D-114).
    await expect.poll(() => falso.entrada(idDeEntrada(citaId))?.inicio.toISOString() ?? null, ESPERA).toBe(enMadrid(MARTES, '13:00').toISOString());
    expect(falso.entradas()).toHaveLength(1);
    await portal.screenshot({ path: join(CAPTURAS, '4-agenda-movida.png'), fullPage: true });
  });

  it('5. el panel de Mariana ve la misma sección, con la cola y sin botón de conectar', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/`);
    await panel.getByLabel('Email').fill(EMAIL_PANEL);
    await panel.getByLabel('Contraseña').fill('contraseña-del-e2e');
    await panel.getByRole('button', { name: 'Entrar' }).click();
    await expect.poll(() => panel.getByLabel('Dar de alta un negocio').isVisible(), ESPERA).toBe(true);
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${negocioId}/ficha`);
    const s = panel.locator('#google');
    await expect.poll(() => s.getByText('Conectado', { exact: true }).isVisible(), ESPERA).toBe(true);
    expect(await s.textContent()).toContain('pendientes');
    expect(await s.getByRole('button', { name: 'Conectar Google Calendar' }).count()).toBe(0);
    await s.screenshot({ path: join(CAPTURAS, '5-panel.png') });
  });

  it('6. en el móvil, Configuración → Google Calendar se ve y se usa (plan J55)', async () => {
    await portal.setViewportSize({ width: 390, height: 844 });
    await portal.goto(`${servidores.panelUrl}/portal/#/configuracion/web/google`);
    await expect.poll(() => google().getByRole('button', { name: 'Sincronizar ahora' }).isVisible(), ESPERA).toBe(true);
    await google().scrollIntoViewIfNeeded();
    // Nada se sale de la pantalla.
    const ancho = await google().evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(ancho).toBe(true);
    await google().screenshot({ path: join(CAPTURAS, '6-movil.png') });
  });
});

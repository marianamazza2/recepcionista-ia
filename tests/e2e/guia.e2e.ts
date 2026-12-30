// =============================================================================
// La guía de la primera vez en el navegador (PC-23) — npm run test:e2e
// =============================================================================
// El plan de _specs/guia-primera-vez.md: los dos recorridos enteros, saltar,
// cerrar a mitad, otro navegador, repetirla, el teclado y el móvil. Con dos
// cuentas inventadas y el modelo simulado (sin coste). Las capturas quedan en
// PORTAL_CAPTURAS.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearChat, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken, type CuentaPortal } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { createTestBusiness } from '../helpers/fixtures.js';
import { ModeloSimulado, texto } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 8_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const PC = { width: 1280, height: 860 };
const MOVIL = { width: 390, height: 780 };
const puerto = 3700 + Math.floor(Math.random() * 40);

let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
const modelo = new ModeloSimulado([texto('Dime de qué sector es tu negocio.')]);
const negocios: string[] = [];
const errores: string[] = [];

async function cuentaNueva(slug: string): Promise<CuentaPortal> {
  const n = await createTestBusiness(sql, slug);
  negocios.push(n.businessId);
  const { token } = await crearInvitacion(sql, n.businessId, `${slug}-${Date.now()}@ejemplo.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  return (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!;
}

/** Un navegador nuevo (sin nada guardado) con la sesión de esa cuenta. */
async function entrar(c: CuentaPortal, viewport = PC): Promise<Page> {
  const sessionToken = await abrirSesion(sql, c);
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sessionToken}` } })).json()) as object;
  const ctx = await navegador.newContext({ viewport, reducedMotion: 'reduce' });
  await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${servidores.panelUrl}/portal/`);
  await p.locator('[data-guia="menu"]:visible').waitFor(ESPERA);
  return p;
}

const cartel = (p: Page, titulo: string) => p.getByRole('dialog', { name: titulo });
const siguiente = (p: Page) => p.getByRole('dialog').getByRole('button', { name: 'Siguiente' }).click();
const vista = async (c: CuentaPortal) =>
  (await sql<{ e: boolean; p: boolean }[]>`select guia_entrada_at is not null as e, guia_portal_at is not null as p from portal.cuentas where id = ${c.id}`)[0]!;

/** El cartel, entero en pantalla y sin pisar lo que señala (si cabe en la pantalla). */
async function bienPuesto(p: Page, objetivo: string, pisar = false): Promise<void> {
  await p.waitForTimeout(400);
  const c = (await p.getByRole('dialog').boundingBox())!;
  const v = p.viewportSize()!;
  expect(c.x).toBeGreaterThanOrEqual(0);
  expect(c.y).toBeGreaterThanOrEqual(0);
  expect(c.x + c.width).toBeLessThanOrEqual(v.width);
  expect(c.y + c.height).toBeLessThanOrEqual(v.height);
  const o = (await p.locator(objetivo).filter({ visible: true }).first().boundingBox())!;
  expect(o.y, `${objetivo} se ve`).toBeLessThan(v.height - 40);
  expect(o.y + o.height, `${objetivo} se ve`).toBeGreaterThan(40);
  if (!pisar) {
    const pisa = c.x < o.x + o.width && o.x < c.x + c.width && c.y < o.y + o.height && o.y < c.y + c.height;
    expect(pisa, `el cartel tapa ${objetivo}`).toBe(false);
  }
}

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPortal();
  servidores = await iniciarServidores({
    sql,
    model: modelo,
    settings: AJUSTES_DE_SERIE,
    email: new EmailDePrueba({ silencioso: true }),
    apiPort: puerto,
    demoPort: puerto + 100,
    panelPort: puerto + 300,
    auth: null,
  });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
}, 120_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  for (const id of negocios) await sql`delete from public.businesses where id = ${id}`;
  await sql.end();
});

describe('la guía de la primera vez (PC-23)', () => {
  it('entrada: empieza en Inicio; cerrar a mitad la repite; entera, atrás y adelante, acaba en «Empezar el alta»', async () => {
    const c = await cuentaNueva('test-guia-entrada');
    const p = await entrar(c);
    // Ni un momento en el Asistente: el primer sitio que se abre ya es Inicio.
    const marcada = () => p.locator('nav[aria-label="Principal"] [aria-current="page"]').first().innerText();
    await cartel(p, 'Hola, soy Tiqsi').waitFor(ESPERA);
    expect(p.url()).toMatch(/#\/inicio$/);
    expect(await marcada()).toContain('Inicio');
    await p.locator('[data-guia="banda"]').waitFor(ESPERA);
    await bienPuesto(p, '[data-guia="banda"]');
    expect(await p.getByRole('dialog').locator('.tq-mascota').count(), 'Tiqsi ya sale en el recuadro').toBe(0);
    await p.screenshot({ path: join(CAPTURAS, 'guia-pc-1.png') });
    for (const [i, titulo, objetivo, donde] of [[2, 'Son cinco pasos', 'alta', 'Inicio'], [3, 'Aquí, tus citas', 'agenda', 'Agenda'], [4, 'Y aquí hablamos', 'caja', 'Asistente'], [5, 'Y todo, a mano', 'config-negocio', 'Configuración']] as const) {
      await siguiente(p);
      await cartel(p, titulo).waitFor(ESPERA);
      await p.locator(`[data-guia="${objetivo}"]:visible`).waitFor(ESPERA);
      await bienPuesto(p, `[data-guia="${objetivo}"]`, objetivo === 'agenda');
      expect(await marcada()).toContain(donde);
      await p.screenshot({ path: join(CAPTURAS, `guia-pc-${i}.png`) });
    }
    expect(await vista(c)).toEqual({ e: false, p: false });

    // Recargar a mitad, en Configuración: vuelve a empezar, en Inicio.
    await p.reload();
    await cartel(p, 'Hola, soy Tiqsi').waitFor(ESPERA);
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/inicio$/);
    for (let i = 0; i < 4; i++) await siguiente(p);
    await cartel(p, 'Y todo, a mano').waitFor(ESPERA);
    await p.getByRole('button', { name: 'Atrás' }).click();
    await cartel(p, 'Y aquí hablamos').waitFor(ESPERA);
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/asistente$/);
    await siguiente(p);
    await p.getByRole('dialog').getByRole('button', { name: 'Empezar el alta' }).click();
    await p.getByText('Te damos la bienvenida, comenzaremos configurando').waitFor(ESPERA);
    expect(await p.getByRole('dialog').count()).toBe(0);
    await expect.poll(() => vista(c), ESPERA).toEqual({ e: true, p: false });
  });

  it('teclado: el foco no se escapa, Esc salta y en otro navegador ya no sale', async () => {
    const c = await cuentaNueva('test-guia-teclado');
    const p = await entrar(c);
    await cartel(p, 'Hola, soy Tiqsi').waitFor(ESPERA);
    const enCartel = () => p.locator('[role="dialog"]:focus-within').count().then((n) => n === 1);
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press(i < 3 ? 'Tab' : 'Shift+Tab');
      expect(await enCartel(), `tabulador ${i}`).toBe(true);
    }
    await p.getByRole('button', { name: 'Siguiente' }).focus();
    await p.keyboard.press('Enter');
    await cartel(p, 'Son cinco pasos').waitFor(ESPERA);
    expect(await enCartel()).toBe(true);
    await p.keyboard.press('Escape');
    await expect.poll(() => p.getByRole('dialog').count(), ESPERA).toBe(0);
    await expect.poll(() => vista(c), ESPERA).toEqual({ e: true, p: false });
    // Se queda en Inicio, y el portal vuelve a responder. Recargar no la repite ni lo mueve de ahí.
    expect(p.url()).toMatch(/#\/inicio$/);
    await p.reload();
    await p.getByRole('link', { name: 'Completar Tu negocio' }).waitFor(ESPERA);
    await p.waitForTimeout(600);
    expect(await p.getByRole('dialog').count()).toBe(0);
    expect(p.url()).toMatch(/#\/inicio$/);

    const otro = await entrar(c);
    await otro.waitForTimeout(600);
    expect(await otro.getByRole('dialog').count()).toBe(0);
    // Ya vista, durante el alta se entra por el Asistente (PC-25).
    expect(otro.url()).toMatch(/#\/asistente$/);
    // Se repite desde la cuenta: con el alta a medias, la de entrada, y otra vez desde Inicio.
    await otro.getByRole('button', { name: /^Tu cuenta/ }).click();
    await otro.getByRole('button', { name: 'Ver la guía otra vez' }).click();
    await cartel(otro, 'Hola, soy Tiqsi').waitFor(ESPERA);
    await expect.poll(() => otro.url(), ESPERA).toMatch(/#\/inicio$/);
  });

  it('portal: con el alta terminada salen los 6, desde Inicio y con el Asistente, en ordenador y en móvil; sin chat nuevo ni IA', async () => {
    const PASOS = [
      ['Tu día, en Inicio', '[data-guia="banda"]'],
      ['Tu agenda', '[data-guia="agenda"]'],
      ['Y aquí hablamos', '[data-guia="caja"]'],
      ['Festivos y ausencias', '[data-guia="config-equipo"]'],
      ['Lo que sé de tu negocio', '[data-guia="config-sabe"]'],
      ['El chat en tu web', '[data-guia="config-web"]'],
    ] as const;
    for (const [nombre, tamano] of [['pc', PC], ['movil', MOVIL]] as const) {
      const c = await cuentaNueva(`test-guia-portal-${nombre}`);
      await sql`update portal.cuentas set guia_entrada_at = now() where id = ${c.id}`;
      await sql`insert into portal.alta (business_id, secciones_hechas, terminada_at) values (${c.businessId}, '{negocio,servicios,profesionales,horario,reglas}', now())
        on conflict (business_id) do update set terminada_at = now()`;
      // Quien acaba el alta por chat ya tiene uno: el cartel señala la caja igual.
      await crearChat(sql, c.businessId, 'El alta');
      const chats = async () => (await sql<{ n: number }[]>`select count(*)::int as n from public.conversations where business_id = ${c.businessId}`)[0]!.n;
      const antes = [await chats(), modelo.peticiones.length];
      const p = await entrar(c, tamano);
      for (const [i, [titulo, objetivo]] of PASOS.entries()) {
        await cartel(p, titulo).waitFor(ESPERA);
        expect(await p.getByRole('dialog').getByRole('img', { name: `${i + 1} de 6` }).count()).toBe(1);
        await p.locator(objetivo).waitFor(ESPERA);
        await bienPuesto(p, objetivo, objetivo.includes('agenda'));
        // Al buscar la sección se mueve el contenido, no la página (en el móvil, la fila de arriba se esconde al bajar: PC-25).
        if (nombre === 'pc') expect((await p.locator('[data-guia="menu"]:visible').boundingBox())!.y, titulo).toBeGreaterThanOrEqual(0);
        await p.screenshot({ path: join(CAPTURAS, `guia-portal-${nombre}-${i + 1}.png`) });
        if (i < 5) await siguiente(p);
      }
      expect([await chats(), modelo.peticiones.length], 'ni un chat nuevo ni una llamada a la IA').toEqual(antes);
      await p.getByRole('button', { name: 'Terminar' }).click();
      await expect.poll(() => vista(c), ESPERA).toEqual({ e: true, p: true });
      await p.getByRole('button', { name: nombre === 'pc' ? /^Tu cuenta/ : 'Abrir el menú' }).click();
      await p.getByRole('button', { name: 'Ver la guía otra vez' }).click();
      await cartel(p, 'Tu día, en Inicio').waitFor(ESPERA);
    }
  });

  it('con el alta a medias pasa por las cuatro opciones y acaba en «Seguir con el alta»', async () => {
    const c = await cuentaNueva('test-guia-medias');
    await sql`insert into portal.alta (business_id, secciones_hechas) values (${c.businessId}, '{negocio,servicios}')
      on conflict (business_id) do update set secciones_hechas = excluded.secciones_hechas`;
    const p = await entrar(c);
    const rutas: string[] = [];
    for (const titulo of ['Hola, soy Tiqsi', 'Son cinco pasos', 'Aquí, tus citas', 'Y aquí hablamos', 'Y todo, a mano']) {
      await cartel(p, titulo).waitFor(ESPERA);
      const ruta = new URL(p.url()).hash;
      if (!rutas.includes(ruta)) rutas.push(ruta);
      // El texto es de Mariana (29/12/2026).
      if (titulo === 'Y aquí hablamos') expect(await p.getByRole('dialog').innerText()).toContain('y yo voy cargando la información en la sección de Configuración.');
      if (titulo !== 'Y todo, a mano') await siguiente(p);
    }
    expect(rutas).toEqual(['#/inicio', '#/agenda', '#/asistente', '#/configuracion']);
    expect(await p.getByRole('dialog').getByRole('button', { name: 'Seguir con el alta' }).count()).toBe(1);
  });

  it('en el móvil, la de entrada no tapa lo que señala; y si la API falla, el portal sigue', async () => {
    const c = await cuentaNueva('test-guia-movil');
    const p = await entrar(c, MOVIL);
    await p.route('**/api/portal/guia', (r) => r.abort());
    for (const [i, [titulo, objetivo]] of ([['Hola, soy Tiqsi', '[data-guia="banda"]'], ['Son cinco pasos', '[data-guia="alta"]'], ['Aquí, tus citas', '[data-guia="agenda"]']] as const).entries()) {
      await cartel(p, titulo).waitFor(ESPERA);
      await p.locator(objetivo).filter({ visible: true }).first().waitFor(ESPERA);
      // La lista de pasos no cabe entera con el cartel: se ve su principio.
      await bienPuesto(p, objetivo, true);
      await p.screenshot({ path: join(CAPTURAS, `guia-movil-${i + 1}.png`) });
      await siguiente(p);
    }
    await cartel(p, 'Y aquí hablamos').waitFor(ESPERA);
    await p.locator('[data-guia="caja"]').waitFor(ESPERA);
    await bienPuesto(p, '[data-guia="caja"]');
    await p.screenshot({ path: join(CAPTURAS, 'guia-movil-4.png') });
    await siguiente(p);
    await cartel(p, 'Y todo, a mano').waitFor(ESPERA);
    await p.locator('[data-guia="config-negocio"]').waitFor(ESPERA);
    await bienPuesto(p, '[data-guia="config-negocio"]', true);
    await p.screenshot({ path: join(CAPTURAS, 'guia-movil-5.png') });
    await p.getByRole('button', { name: 'Saltar' }).click();
    await expect.poll(() => p.getByRole('dialog').count(), ESPERA).toBe(0);
    expect(await vista(c)).toEqual({ e: false, p: false });
    await p.reload();
    await cartel(p, 'Hola, soy Tiqsi').waitFor(ESPERA);
  });

  it('sin errores en la página', () => expect(errores).toEqual([]));
});

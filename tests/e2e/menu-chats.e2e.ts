// =============================================================================
// Los chats dentro del menú negro (PC-25), en Chrome
// =============================================================================
// La flecha, «Nuevo chat», muchos chats, buscar, renombrar, borrar, el teclado,
// el menú del móvil y la caja de escribir. Sin IA: los chats se crean en la base.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken, type CuentaPortal } from '../../src/db/portal.js';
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
    model: new ModeloSimulado([texto('Dime de qué sector es tu negocio.')]),
    settings: AJUSTES_DE_SERIE,
    email: new EmailDePrueba({ silencioso: true }),
    apiPort: puerto,
    demoPort: puerto + 100,
    panelPort: puerto + 300,
    auth: null,
  });
  // Con las barras de desplazamiento siempre visibles, como con ratón en macOS: Playwright las esconde.
  navegador = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] });
}, 120_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  for (const id of negocios) await sql`delete from public.businesses where id = ${id}`;
  await sql.end();
});

/** Una cuenta con la guía vista y esos chats, el primero el más reciente. */
async function conChats(slug: string, titulos: string[]): Promise<CuentaPortal> {
  const c = await cuentaNueva(slug);
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where id = ${c.id}`;
  for (const [i, t] of titulos.entries()) {
    const cuando = new Date(Date.now() - i * 3600_000);
    await sql`insert into public.conversations (business_id, alta, titulo, created_at, ultimo_mensaje_at) values (${c.businessId}, true, ${t}, ${cuando}, ${cuando})`;
  }
  return c;
}
const LARGO = 'Quiero cargar los datos de mi negocio y también los horarios';
const MUCHOS = ['Datos del negocio', LARGO, ...Array.from({ length: 22 }, (_, i) => `Cambio número ${i + 1}`), 'Precio de la pedicura'];
const asistente = (p: Page) => p.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Asistente', exact: true });
const lista = (p: Page) => p.getByRole('region', { name: 'Tus chats' });
const flecha = (p: Page) => p.getByRole('button', { name: 'Tus chats' });
const foto = (p: Page, n: string) => p.screenshot({ path: join(CAPTURAS, `chats-${n}.png`) });

describe('los chats en el menú (PC-25)', () => {
  it('sin chats no hay flecha, y el icono abre un chat nuevo', async () => {
    const p = await entrar(await conChats('test-chats-cero', []));
    await p.goto(`${servidores.panelUrl}/portal/#/asistente`);
    await p.getByLabel('Escribe tu mensaje').waitFor(ESPERA);
    expect(await flecha(p).count()).toBe(0);
    expect(await lista(p).count()).toBe(0);
    await foto(p, 'pc-sin');
    await p.getByRole('link', { name: 'Inicio', exact: true }).click();
    await p.getByRole('button', { name: 'Nuevo chat' }).click();
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/asistente$/);
  });

  it('la flecha abre y cierra sin cambiar de pantalla, y se recuerda', async () => {
    const p = await entrar(await conChats('test-chats-flecha', ['Datos del negocio', LARGO]));
    await p.goto(`${servidores.panelUrl}/portal/#/inicio`);
    await p.getByRole('link', { name: 'Completar Tu negocio' }).waitFor(ESPERA);
    // Fuera del Asistente, cerrada; dentro, abierta.
    await flecha(p).waitFor(ESPERA);
    expect(await lista(p).count()).toBe(0);
    await foto(p, 'pc-cerrado');
    // Los dos botones, enteros dentro de la fila, y la fila como las demás.
    const alto = async (n: string) => (await p.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: n, exact: true }).boundingBox())!;
    const [ag, conf, icono] = [await alto('Agenda'), await alto('Configuración'), (await p.getByRole('button', { name: 'Nuevo chat' }).boundingBox())!];
    expect(conf.y - ag.y).toBe(96);
    expect(icono.x + icono.width).toBeLessThanOrEqual(ag.x + ag.width);
    await asistente(p).click();
    await lista(p).waitFor(ESPERA);
    expect(await lista(p).locator('li').count()).toBe(2);
    expect(await p.getByRole('heading', { level: 1, name: 'Asistente' }).count()).toBe(1);
    await p.mouse.move(700, 500);
    await foto(p, 'pc-abierto');

    // La etiqueta de «Nuevo chat» y la ayuda de «Asistente», nunca a la vez (PC-31).
    const ayudas = p.locator('.tq-ayuda:visible');
    await asistente(p).hover({ position: { x: 40, y: 20 } });
    await expect.poll(() => ayudas.allInnerTexts(), ESPERA).toEqual([expect.stringContaining('El chat donde preparas')]);
    await p.getByRole('button', { name: 'Nuevo chat' }).hover();
    await expect.poll(() => ayudas.allInnerTexts(), ESPERA).toEqual(['Nuevo chat']);
    await foto(p, 'pc-raton');

    await lista(p).getByRole('link', { name: LARGO }).click();
    await expect.poll(() => lista(p).locator('[aria-current=page]').innerText(), ESPERA).toBe(LARGO);
    const aqui = p.url();
    // Pulsar «Asistente» con un chat abierto no lo cambia.
    await asistente(p).click();
    expect(p.url()).toBe(aqui);
    await flecha(p).click();
    await expect.poll(() => lista(p).count(), ESPERA).toBe(0);
    expect(p.url()).toBe(aqui);
    expect(await flecha(p).getAttribute('aria-expanded')).toBe('false');
    await p.reload();
    await flecha(p).waitFor(ESPERA);
    expect(await lista(p).count()).toBe(0);
    // Con teclado.
    // Al cargar, la caja se lleva el foco: sin esperarla, podría quitárselo a la flecha a medio probar.
    await expect.poll(() => p.evaluate(`document.activeElement?.tagName`), ESPERA).toBe('TEXTAREA');
    await flecha(p).focus();
    await p.keyboard.press('Enter');
    await lista(p).waitFor(ESPERA);
    await p.keyboard.press('Tab');
    await expect.poll(() => ayudas.allInnerTexts(), ESPERA).toEqual(['Nuevo chat']);
  });

  it('pulsar «Asistente» abre el último chat y despliega la lista; uno nuevo, solo con el icono', async () => {
    const p = await entrar(await conChats('test-chats-ultimo', ['El más reciente', 'El de antes']));
    await p.goto(`${servidores.panelUrl}/portal/#/asistente`);
    await flecha(p).click();
    await expect.poll(() => lista(p).count(), ESPERA).toBe(0);
    await p.getByRole('link', { name: 'Agenda', exact: true }).click();
    await asistente(p).click();
    await expect.poll(() => lista(p).locator('[aria-current=page]').innerText(), ESPERA).toBe('El más reciente');
    expect(p.url()).toMatch(/#\/chat\//);
    await p.getByRole('button', { name: 'Nuevo chat' }).click();
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/asistente$/);
    await p.getByText('Cuéntame tu negocio').waitFor(ESPERA);
    await p.getByRole('link', { name: 'Inicio', exact: true }).click();
    await expect.poll(() => lista(p).count(), ESPERA).toBe(0);
  });

  it('con muchos, la lista se desplaza sola y todo el menú sigue a la vista; se busca, se renombra y se borra', async () => {
    const c = await conChats('test-chats-muchos', MUCHOS);
    const p = await entrar(c, { width: 1280, height: 720 });
    await p.goto(`${servidores.panelUrl}/portal/#/asistente`);
    await lista(p).waitFor(ESPERA);
    expect(await lista(p).locator('li').count()).toBe(MUCHOS.length);
    for (const e of [p.getByRole('link', { name: 'Configuración', exact: true }), p.getByRole('button', { name: /^Tu cuenta/ })]) {
      const r = (await e.boundingBox())!;
      expect(r.y + r.height).toBeLessThanOrEqual(720);
    }
    await foto(p, 'pc-muchos');
    // El último chat se alcanza bajando.
    await lista(p).getByRole('link', { name: 'Precio de la pedicura' }).scrollIntoViewIfNeeded();
    await lista(p).getByRole('link', { name: 'Precio de la pedicura' }).hover();
    await p.getByRole('button', { name: 'Opciones de Precio de la pedicura' }).click();
    // El menú de «…» se ve entero aunque la lista recorte.
    const borrar = (await p.getByRole('button', { name: 'Borrar', exact: true }).boundingBox())!;
    expect(borrar.y + borrar.height).toBeLessThanOrEqual(720);
    await foto(p, 'pc-opciones');
    await p.getByRole('button', { name: 'Renombrar' }).click();
    await p.getByLabel('Nuevo título').fill('Pedicura en Navidad');
    await p.getByLabel('Nuevo título').press('Enter');
    await lista(p).getByRole('link', { name: 'Pedicura en Navidad' }).waitFor(ESPERA);

    const buscar = p.getByLabel('Buscar por el título');
    await buscar.fill('zzz');
    await p.getByText('Ningún chat con «zzz».').waitFor(ESPERA);
    await buscar.fill('PÉDICURA');
    await expect.poll(() => lista(p).locator('li').count(), ESPERA).toBe(1);
    await foto(p, 'pc-buscar');
    await buscar.press('Escape');
    await expect.poll(() => lista(p).locator('li').count(), ESPERA).toBe(MUCHOS.length);
    await buscar.fill('pedicura');
    await buscar.press('Enter');
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/chat\//);
    // El chat abierto queda a la vista, aunque sea el último.
    const activo = lista(p).locator('li', { has: p.locator('[aria-current=page]') });
    await expect.poll(() => activo.innerText(), ESPERA).toContain('Pedicura en Navidad');

    await activo.hover();
    await p.getByRole('button', { name: 'Opciones de Pedicura en Navidad' }).click();
    await p.getByRole('button', { name: 'Borrar', exact: true }).click();
    await p.getByRole('alertdialog', { name: 'Borrar el chat' }).waitFor(ESPERA);
    await foto(p, 'pc-borrar');
    await p.getByRole('button', { name: 'Sí, borrarlo' }).click();
    await expect.poll(() => lista(p).locator('li').count(), ESPERA).toBe(MUCHOS.length - 1);
    expect(p.url()).toMatch(/#\/asistente$/);
  });

  it('en el móvil van dentro del menú, con el icono siempre a la vista', async () => {
    const c = await conChats('test-chats-movil', MUCHOS.slice(0, 7));
    const p = await entrar(c, MOVIL);
    await p.goto(`${servidores.panelUrl}/portal/#/inicio`);
    const abrir = p.getByRole('button', { name: 'Abrir el menú' });
    const menu = p.getByRole('dialog', { name: 'Menú' });
    await p.getByRole('link', { name: 'Completar Tu negocio' }).waitFor(ESPERA);
    await abrir.click();
    await menu.waitFor(ESPERA);
    expect(await menu.getByRole('button', { name: 'Nuevo chat' }).isVisible()).toBe(true);
    await foto(p, 'movil-cerrado');
    await menu.getByRole('button', { name: 'Tus chats' }).click();
    await expect.poll(() => lista(p).locator('li').count(), ESPERA).toBe(7);
    await foto(p, 'movil-abierto');
    // Esc cierra «…» y no el menú entero.
    await menu.getByRole('button', { name: 'Opciones de Datos del negocio' }).click();
    await menu.getByRole('button', { name: 'Renombrar' }).waitFor(ESPERA);
    await p.keyboard.press('Escape');
    await expect.poll(() => menu.getByRole('button', { name: 'Renombrar' }).count(), ESPERA).toBe(0);
    expect(await menu.count()).toBe(1);
    // Elegir un chat cierra el menú; volver lleva a donde se estaba.
    await lista(p).getByRole('link', { name: LARGO }).click();
    await expect.poll(() => menu.count(), ESPERA).toBe(0);
    expect(p.url()).toMatch(/#\/chat\//);
    await p.goBack();
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/inicio$/);
    await abrir.click();
    await menu.getByRole('button', { name: 'Nuevo chat' }).click();
    await expect.poll(() => menu.count(), ESPERA).toBe(0);
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/asistente$/);
    // «Asistente» lleva al último chat.
    await abrir.click();
    await menu.getByRole('link', { name: 'Asistente', exact: true }).click();
    await expect.poll(() => menu.count(), ESPERA).toBe(0);
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/chat\//);
    // En la misma pantalla, también se cierra.
    await abrir.click();
    await menu.getByRole('button', { name: 'Nuevo chat' }).click();
    await expect.poll(() => menu.count(), ESPERA).toBe(0);
  });

  it('en una tableta, sin ratón: la ayuda escrita y los dos botones a la derecha', async () => {
    const c = await conChats('test-chats-tableta', MUCHOS.slice(0, 7));
    const sessionToken = await abrirSesion(sql, c);
    const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sessionToken}` } })).json()) as object;
    const ctx = await navegador.newContext({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken, ...yo }));
    const p = await ctx.newPage();
    await p.goto(`${servidores.panelUrl}/portal/#/asistente`);
    await lista(p).waitFor(ESPERA);
    expect(await p.getByRole('button', { name: 'Opciones de Datos del negocio' }).isVisible()).toBe(true);
    await foto(p, 'tableta');
    await flecha(p).tap();
    await expect.poll(() => lista(p).count(), ESPERA).toBe(0);
    await ctx.close();
  });

  it('la caja de escribir crece con el texto y nunca enseña una barra de desplazamiento', async () => {
    const c = await conChats('test-chats-caja', ['Datos del negocio']);
    for (const [nombre, tamano] of [['pc', PC], ['movil', MOVIL]] as const) {
      const p = await entrar(c, tamano);
      // macOS esconde las barras si no hay un ratón conectado: aquí se ven siempre, sea cual sea el ordenador.
      await p.addStyleTag({ content: '*::-webkit-scrollbar{width:15px;height:15px}' });
      // Testigo: en este navegador las barras ocupan sitio. Si no, la prueba no vería nada.
      expect(await p.evaluate(`(() => { const d = document.createElement('div'); d.style.cssText = 'overflow-y:scroll;width:100px;height:50px'; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; })()`)).toBeGreaterThan(0);
      for (const donde of ['nuevo', 'chat'] as const) {
        await p.evaluate(`location.hash = '#/asistente'`);
        if (donde === 'chat') {
          const [x] = await sql<{ id: string }[]>`select id from public.conversations where business_id = ${c.businessId}`;
          await sql`insert into public.messages (business_id, conversation_id, rol, contenido) select ${c.businessId}, ${x!.id}, 'user', 'Hola' where not exists (select 1 from public.messages where conversation_id = ${x!.id})`;
          await p.evaluate(`location.hash = '#/chat/${x!.id}'`);
        }
        const caja = p.getByPlaceholder(donde === 'chat' ? 'Escribe aquí' : 'Escríbelo con tus palabras');
        await caja.waitFor(ESPERA);
        // `falta`: lo que necesita de verdad menos lo que mide. Con 0,4 px ya salía la barra con la caja vacía, y scrollHeight, redondeado, no lo ve.
        const medir = () =>
          caja.evaluate((e: any) => {
            const alto = e.getBoundingClientRect().height as number;
            const suyo = e.style.height;
            const rows = e.rows;
            e.style.height = 'auto';
            e.rows = Math.max(1, e.value.split('\n').length);
            const falta = e.getBoundingClientRect().height - alto;
            e.style.height = suyo;
            e.rows = rows;
            return { barra: e.offsetWidth - e.clientWidth, alto, falta };
          });
        const altos: number[] = [];
        for (const [cuanto, t] of [['vacia', ''], ['una', 'Cerramos el lunes'], ['varias', 'Lunes\nMartes\nMiércoles'], ['larga', 'Un festivo más\n'.repeat(30)]] as const) {
          await caja.fill(t);
          const m = await medir();
          await foto(p, `caja-${nombre}-${donde}-${cuanto}`);
          expect.soft(m.barra, `${nombre}, ${donde}, ${cuanto}: barra`).toBe(0);
          if (cuanto !== 'larga') expect.soft(m.falta, `${nombre}, ${donde}, ${cuanto}: le falta alto`).toBeLessThanOrEqual(0);
          altos.push(m.alto);
        }
        expect(altos[1]).toBe(altos[0]);
        expect(altos[2]).toBeGreaterThan(altos[1]!);
        expect(altos[3]).toBe(200);
        // Muy larga: sigue desplazándose con el teclado y con la rueda.
        const arriba = () => caja.evaluate((e: any) => e.scrollTop as number);
        await caja.press('ControlOrMeta+ArrowUp');
        await expect.poll(arriba, ESPERA).toBe(0);
        await caja.press('ControlOrMeta+ArrowDown');
        await expect.poll(arriba, ESPERA).toBeGreaterThan(100);
        await caja.hover();
        await p.mouse.wheel(0, -2000);
        await expect.poll(arriba, ESPERA).toBe(0);
        await caja.fill('');
        expect((await medir()).alto).toBe(altos[0]);
      }
      await p.context().close();
    }
  });

  it('sin errores en la página', () => expect(errores).toEqual([]));
});

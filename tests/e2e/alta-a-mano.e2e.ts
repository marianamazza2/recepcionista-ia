// =============================================================================
// El Inicio del alta, hecho a mano (PC-30 a PC-32) — npm run test:e2e
// =============================================================================
// Un cliente que entra por primera vez y no usa el Asistente: desde el Inicio
// va a Configuración, rellena los cinco pasos, los ve hechos sin recargar y lo
// envía a revisión. Además, el Inicio a medias en todos los anchos, los pasos
// plegados del móvil y la ayuda del menú (ratón, teclado, Esc y táctil). Y
// «Completar» un paso con el Asistente, dato a dato (PC-36).
// Negocio inventado y modelo simulado: sin coste.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { herramientas, ModeloSimulado, texto } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 10_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const puerto = 5500 + Math.floor(Math.random() * 90);
// Solo lo usa la prueba de PC-36: una vez en el ordenador y otra en el móvil.
const BIENVENIDA = 'Te damos la bienvenida, comenzaremos configurando los datos del local. Dime el nombre de tu empresa, ahora mismo tengo «Clínica Brisa»: ¿lo dejo así?';
const modelo = new ModeloSimulado([
  texto('¿Cuál es la dirección del local?'),
  herramientas({
    name: 'proponer_resumen',
    input: {
      seccion: 'negocio',
      titulo: 'Los datos del local',
      lineas: [['Nombre', 'Clínica Brisa'], ['Dirección', 'Calle Mayor 12, 08001 Barcelona'], ['Teléfono', '910 000 123'], ['Sector', 'Estética'], ['Zona horaria', 'Madrid']].map(([etiqueta, valor]) => ({ etiqueta, valor })),
    },
  }),
  texto('¿Está todo bien?'),
  herramientas({ name: 'guardar_negocio', input: { nombre: 'Clínica Brisa', direccion: 'Calle Mayor 12, 08001 Barcelona', telefono: '910000123', sector: 'Estética', zona_horaria: 'Europe/Madrid' } }),
  texto('Ya tenemos los datos del local. ¿Quieres que continuemos con los servicios?'),
]);
let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let id: string;
let sesion: string;
const errores: string[] = [];

async function abrir(opciones: BrowserContextOptions, ruta = 'inicio'): Promise<Page> {
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sesion}` } })).json()) as object;
  const ctx = await navegador.newContext({ reducedMotion: 'reduce', ...opciones });
  await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken: sesion, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${servidores.panelUrl}/portal/#/${ruta}`);
  await p.locator('h1').filter({ visible: true }).first().waitFor(ESPERA);
  return p;
}
const foto = (p: Page, n: string) => p.screenshot({ path: join(CAPTURAS, `alta-${n}.png`), fullPage: true });
const banda = (p: Page) => p.getByRole('region', { name: 'Tu alta' });
const pasos = (p: Page) => p.getByRole('region', { name: 'Lo que necesitas completar en Tiqsi' });
const camino = (p: Page) => banda(p).getByRole('list', { name: 'El camino hasta publicar' });
/** Los puntos con check, el de ahora y el progreso de la línea de tiempo (PC-30). */
const enElCamino = async (p: Page) => [await camino(p).getByRole('img', { name: 'Hecho', exact: true }).count(), (await camino(p).locator('[aria-current=step]').innerText()).split('\n').at(-1), await camino(p).getByRole('img', { name: /pasos hechos/ }).getAttribute('aria-label')];
const cabe = async (p: Page, ancho: number) => {
  await p.setViewportSize({ width: ancho, height: 900 });
  expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth'), `${ancho}`).toBeLessThanOrEqual(0);
  // Los nombres de la línea ni se pisan ni se salen del recuadro.
  expect(await p.evaluate(`(() => { const ol = document.querySelector('[aria-label="El camino hasta publicar"]'); const fin = ol.getBoundingClientRect().right; const t = [...ol.querySelectorAll('p > span')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0); return t.length === 3 && t.every((r, i) => r.right <= (t[i + 1] ? t[i + 1].left - 4 : fin + 0.5)); })()`), `línea a ${ancho}`).toBe(true);
};
const alInicio = (p: Page) => p.getByRole('link', { name: 'Inicio', exact: true }).click();

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPortal();
  servidores = await iniciarServidores({ sql, model: modelo, settings: AJUSTES_DE_SERIE, email: new EmailDePrueba({ silencioso: true }), apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth: null });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
}, 120_000);
beforeEach(async () => {
  const [b] = await sql<{ id: string }[]>`insert into public.businesses (nombre, slug) values ('Clínica Brisa', ${`test-a-mano-${puerto}-${Date.now()}`}) returning id`;
  id = b!.id;
  const { token } = await crearInvitacion(sql, id, `mano-${Date.now()}@ejemplo.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  const c = (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!;
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where id = ${c.id}`;
  sesion = await abrirSesion(sql, c);
});
afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  await sql`delete from public.businesses where slug like ${`test-a-mano-${puerto}-%`}`;
  await sql.end();
});

it('se rellena entero en Configuración, los pasos se marcan solos y se envía a revisión', async () => {
  const p = await abrir({ viewport: { width: 1360, height: 900 } });
  await banda(p).getByRole('heading', { name: 'Configura tu negocio en 5 pasos' }).waitFor(ESPERA);
  expect(await banda(p).getByRole('link', { name: 'Asistente' }).getAttribute('href')).toBe('#/nuevo/empezar');
  expect(await pasos(p).getByRole('listitem').count()).toBe(5);
  expect(await p.getByText('Y después').count()).toBe(0);
  expect(await enElCamino(p)).toEqual([0, 'Completas los 5 pasos', '0 de 5 pasos hechos']);
  await foto(p, '1-nueva');

  await banda(p).getByRole('link', { name: 'Configuración' }).click();
  await expect.poll(() => p.url(), ESPERA).toMatch(/#\/configuracion$/);
  const ir = (r: string) => p.evaluate(`void (window.location.hash = '#/configuracion/${r}')`);
  const guardado = async (paso: string) => expect.poll(async () => (await sql<{ s: string[] }[]>`select secciones_hechas s from portal.alta where business_id = ${id}`)[0]?.s ?? [], ESPERA).toContain(paso);

  await ir('negocio/datos');
  await p.getByLabel('Dirección').fill('Calle Mayor 12, 08001 Barcelona');
  await p.getByLabel(/^Teléfono/).first().fill('910000123');
  await p.locator('form').filter({ has: p.getByLabel('Dirección') }).getByRole('button', { name: 'Guardar' }).click();
  await guardado('negocio');
  await alInicio(p);
  await banda(p).getByRole('heading', { name: 'Te quedan 4 de los 5 pasos' }).waitFor(ESPERA);
  expect(await pasos(p).getByRole('link', { name: 'Cambiar Tu negocio' }).isVisible()).toBe(true);
  expect(await pasos(p).locator('[aria-current=step]').innerText()).toContain('Servicios');

  // Servicio, persona y horario, por la misma API que usan esas pantallas (cada formulario se prueba en aceptacion.e2e.ts).
  const api = (metodo: string, camino: string, body: unknown) => fetch(`${servidores.panelUrl}/api/portal/negocio/${camino}`, { method: metodo, headers: { authorization: `Bearer ${sesion}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json() as Promise<any>);
  const srv = await api('POST', 'servicios', { nombre: 'Limpieza facial', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 55, precioVisible: true, activo: true });
  await api('POST', 'profesionales', { nombre: 'Núria', activo: true, servicioIds: [srv.servicios[0].id] });
  await api('PUT', 'horario', { staffId: null, tramos: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, apertura: '10:00', cierre: '20:00' })) });

  // Las reglas traen valores: se guardan sin cambiar nada y el paso cuenta.
  await ir('negocio/reglas');
  await p.locator('form.tq-reglas').getByRole('button', { name: 'Guardar' }).click();
  await guardado('reglas');
  await alInicio(p);
  await banda(p).getByRole('heading', { name: 'Envía tu configuración a revisión' }).waitFor(ESPERA);
  expect(await enElCamino(p)).toEqual([1, 'Lo envías a revisión', '5 de 5 pasos hechos']);
  for (const ancho of [320, 390, 768, 1024]) {
    await cabe(p, ancho);
    if (ancho === 390) await foto(p, 'movil-completa');
  }
  await p.setViewportSize({ width: 1360, height: 900 });
  await foto(p, '3-completa');

  // Si falla, lo dice y se puede repetir.
  await p.route('**/api/portal/alta/terminar', (r) => r.abort(), { times: 1 });
  await banda(p).getByRole('button', { name: 'Enviar a revisión' }).click();
  await banda(p).getByRole('alert').waitFor(ESPERA);
  await banda(p).getByRole('button', { name: 'Enviar a revisión' }).click();
  await p.getByRole('heading', { name: 'Por tu parte está todo listo' }).waitFor(ESPERA);
  expect((await sql`select 1 from portal.alta where business_id = ${id} and terminada_at is not null and revisada_at is null`).length).toBe(1);
  // La línea sigue a la vista después de enviarlo, con lo que falta.
  expect(await enElCamino(p)).toEqual([2, 'Publicamos el chat en tu web', '5 de 5 pasos hechos']);
  await foto(p, '4-enviada');
  for (const ancho of [320, 390, 768, 1024]) {
    await cabe(p, ancho);
    if (ancho === 390) await foto(p, 'movil-enviada');
  }
  await p.context().close();
}, 60_000);

it('«Completar» abre el Asistente en ese paso, y al guardarlo queda hecho en el Inicio (PC-36)', async () => {
  const p = await abrir({ viewport: { width: 1360, height: 900 } });
  await pasos(p).getByRole('link', { name: 'Completar Tu negocio' }).click();
  const respuesta = (q: Page, t: string) => q.locator('[data-rol=asistente]').filter({ hasText: t }).waitFor(ESPERA);
  const escribir = async (t: string) => {
    await p.getByLabel('Escribe tu mensaje').fill(t);
    await p.keyboard.press('Enter');
  };
  await respuesta(p, 'Dime el nombre de tu empresa');
  await foto(p, 'completar-1');
  // La bienvenida, en un solo mensaje y con el texto exacto; la pone el código, sin IA.
  expect(await p.locator('[data-rol=asistente]').allInnerTexts()).toEqual([BIENVENIDA]);
  expect(modelo.peticiones).toHaveLength(0);
  await escribir('Sí, déjalo así');
  await respuesta(p, '¿Cuál es la dirección del local?');
  // A la IA le llega el paso que pulsó y lo que ya se le ha dicho.
  expect(JSON.stringify(modelo.peticiones.at(-1)!.messages)).toMatch(/Quiero cargar los datos de mi negocio.*comenzaremos configurando/);
  await escribir('Calle Mayor 12, 08001 Barcelona');
  await p.getByRole('button', { name: 'Sí, guardar' }).click(ESPERA);
  await respuesta(p, '¿Quieres que continuemos con los servicios?');
  await foto(p, 'completar-2');
  expect((await sql<{ d: string }[]>`select direccion d from public.businesses where id = ${id}`)[0]!.d).toBe('Calle Mayor 12, 08001 Barcelona');
  await alInicio(p);
  await banda(p).getByRole('heading', { name: 'Te quedan 4 de los 5 pasos' }).waitFor(ESPERA);
  await pasos(p).getByRole('link', { name: 'Cambiar Tu negocio' }).waitFor(ESPERA);
  await foto(p, 'completar-3');
  await p.context().close();

  await sql`update portal.alta set secciones_hechas = '{}' where business_id = ${id}`;
  const m = await abrir({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await pasos(m).getByRole('link', { name: 'Completar Tu negocio' }).tap();
  await respuesta(m, 'Dime el nombre de tu empresa');
  expect(await m.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0);
  await m.screenshot({ path: join(CAPTURAS, 'alta-completar-movil.png') });
  await m.context().close();
}, 60_000);

it('a medias cabe en todos los anchos, y en el móvil los pasos se abren de uno en uno', async () => {
  await sql`insert into portal.alta (business_id, secciones_hechas) values (${id}, '{negocio,servicios,profesionales}') on conflict (business_id) do update set secciones_hechas = excluded.secciones_hechas`;
  const p = await abrir({ viewport: { width: 1360, height: 900 } });
  await banda(p).getByRole('heading', { name: 'Te quedan 2 de los 5 pasos' }).waitFor(ESPERA);
  expect(await enElCamino(p)).toEqual([0, 'Completas los 5 pasos', '3 de 5 pasos hechos']);
  await foto(p, '2-medias');
  for (const width of [320, 390, 768, 1024, 1920]) {
    await cabe(p, width);
    expect(await p.evaluate(`[...document.querySelectorAll('main a, main button')].filter((e) => { const h = e.getBoundingClientRect().height; return h > 0 && h < 43.5; }).map((e) => e.textContent)`), `${width}`).toEqual([]);
  }
  await p.context().close();

  const m = await abrir({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const horarios = pasos(m).getByRole('button', { name: /Horarios/ });
  const reglas = pasos(m).getByRole('button', { name: /Reservas y cancelación/ });
  await horarios.waitFor(ESPERA);
  expect([await horarios.getAttribute('aria-expanded'), await reglas.getAttribute('aria-expanded')]).toEqual(['true', 'false']);
  await foto(m, 'movil-medias');
  await reglas.tap();
  expect([await horarios.getAttribute('aria-expanded'), await reglas.getAttribute('aria-expanded')]).toEqual(['false', 'true']);
  expect(await pasos(m).getByRole('link', { name: 'Completar Reservas y cancelación' }).isVisible()).toBe(true);
  await m.getByRole('button', { name: 'Abrir el menú' }).tap();
  await m.getByRole('dialog', { name: 'Menú' }).waitFor(ESPERA);
  await m.screenshot({ path: join(CAPTURAS, 'alta-movil-menu.png') });
  await m.context().close();
}, 60_000);

it('la ayuda del menú: con el ratón, con el teclado, con Esc y, en una tableta, escrita (PC-31)', async () => {
  const p = await abrir({ viewport: { width: 1360, height: 900 } });
  const ayuda = p.getByRole('tooltip');
  const asistente = p.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Asistente', exact: true });
  await banda(p).waitFor(ESPERA);
  expect(await ayuda.count()).toBe(0);
  await asistente.hover();
  await ayuda.waitFor(ESPERA);
  expect(await ayuda.innerText()).toContain('Tus clientas no lo ven.');
  await foto(p, 'ayuda-raton');
  // Se llega con el ratón al recuadro sin que se cierre.
  const c = (await ayuda.boundingBox())!;
  await p.mouse.move(c.x + 4, c.y + c.height / 2, { steps: 4 });
  await p.mouse.move(c.x + 80, c.y + c.height / 2, { steps: 4 });
  expect(await ayuda.isVisible()).toBe(true);
  await p.keyboard.press('Escape');
  await expect.poll(() => ayuda.count(), ESPERA).toBe(0);
  // Con el tabulador, y el lector de pantalla la lee aunque no se vea.
  await p.mouse.move(900, 700);
  await p.getByRole('link', { name: 'Agenda', exact: true }).focus();
  await p.keyboard.press('Tab');
  expect(await ayuda.innerText()).toContain('Tus clientas no lo ven.');
  expect(await asistente.getAttribute('aria-describedby')).toBe('ayuda-asistente');
  // Entre medias está «Nuevo chat» (PC-25), con su propia etiqueta.
  await p.keyboard.press('Tab');
  expect(await ayuda.count()).toBe(0);
  await p.keyboard.press('Tab');
  expect(await ayuda.innerText()).toContain('revisarlo o cambiarlo a mano');
  // Con la guía abierta no sale.
  await p.getByRole('button', { name: /^Tu cuenta/ }).click();
  await p.getByRole('button', { name: 'Ver la guía otra vez' }).click();
  await p.getByRole('dialog').waitFor(ESPERA);
  await asistente.hover({ force: true });
  expect(await ayuda.count()).toBe(0);
  await p.context().close();

  const t = await abrir({ viewport: { width: 820, height: 1080 }, isMobile: true, hasTouch: true });
  expect(await t.getByText('Las citas de tu equipo, día a día: verlas, moverlas o apuntar una.').filter({ visible: true }).count()).toBe(1);
  await foto(t, 'tableta');
  await t.context().close();
  expect(errores).toEqual([]);
}, 60_000);

it('la Agenda enseña el calendario desde el primer día, con un solo aviso de lo que falta (PC-27)', async () => {
  const api = (metodo: string, camino: string, body: unknown) => fetch(`${servidores.panelUrl}/api/portal/negocio/${camino}`, { method: metodo, headers: { authorization: `Bearer ${sesion}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json() as Promise<any>);
  const aviso = (p: Page) => p.getByRole('region', { name: 'Lo que falta para apuntar citas' });
  const horas = (p: Page) => p.locator('[data-guia="agenda"] [data-desde]');
  /** Lo que diga el aviso, sin «Cerrado», con el calendario a la vista y sin poder apuntar nada. */
  const comprobar = async (p: Page, dice: string, n: string) => {
    await aviso(p).waitFor(ESPERA);
    expect(await aviso(p).locator('p').innerText()).toBe(dice);
    expect(await p.getByText(/Cerrado|está cerrado|No trabaja/).count(), n).toBe(0);
    expect((await horas(p).first().boundingBox())!.height, n).toBeGreaterThan(500);
    expect((await aviso(p).boundingBox())!.y, 'encima del calendario').toBeLessThan((await horas(p).first().boundingBox())!.y);
    expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth'), n).toBeLessThanOrEqual(0);
    await foto(p, `agenda-${n}`);
    for (const donde of [horas(p).first(), p.getByRole('button', { name: 'Nueva cita', exact: true })]) {
      await p.evaluate('document.activeElement.blur()');
      await donde.click();
      await expect.poll(() => aviso(p).evaluate((e: any) => e === e.ownerDocument.activeElement), ESPERA).toBe(true);
      expect(await p.getByRole('dialog').count(), n).toBe(0);
    }
    await foto(p, `agenda-${n}-pinchada`);
  };
  const [ordenador, movil] = [{ viewport: { width: 1360, height: 900 } }, { viewport: { width: 390, height: 844 } }];
  const todo = 'Para apuntar citas faltan tus servicios, tu equipo y tus horarios. Empieza por tus servicios.';

  const p = await abrir(ordenador, 'agenda');
  await comprobar(p, todo, 'vacia-dia');
  await p.getByRole('button', { name: 'Semana', exact: true }).click();
  await expect.poll(() => horas(p).count(), ESPERA).toBe(7);
  await comprobar(p, todo, 'vacia-semana');
  await p.context().close();
  const m = await abrir(movil, 'agenda');
  await comprobar(m, todo, 'vacia-movil');
  // «Nueva cita» desde una dirección directa tampoco abre el formulario.
  await m.context().close();
  const directa = await abrir(ordenador, 'agenda/nueva');
  await expect.poll(() => aviso(directa).evaluate((e: any) => e === e.ownerDocument.activeElement), ESPERA).toBe(true);
  expect(await directa.getByRole('dialog').count()).toBe(0);
  // La franja es solo un dibujo: no se guarda ningún horario.
  expect((await sql`select 1 from public.business_hours where business_id = ${id}`).length).toBe(0);
  // El botón abre el Asistente en lo siguiente que toca.
  await aviso(directa).getByRole('button', { name: 'Pídeselo al Asistente' }).click();
  await expect.poll(() => directa.getByText('Quiero empezar a dar de alta mis servicios.').count(), ESPERA).toBeGreaterThan(0);
  await directa.context().close();

  // Con servicios y equipo, solo falta el horario.
  const srv = await api('POST', 'servicios', { nombre: 'Limpieza facial', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 55, precioVisible: true, activo: true });
  await api('POST', 'profesionales', { nombre: 'Núria', activo: true, servicioIds: [srv.servicios[0].id] });
  for (const [o, n] of [[ordenador, 'sin-horario'], [movil, 'sin-horario-movil']] as const) {
    const q = await abrir(o, 'agenda');
    await comprobar(q, 'Todavía no has cargado los horarios.', n);
    expect(await q.getByRole('region', { name: 'El día' }).innerText()).toMatch(/Núria[\s\S]*Sin horario/);
    await q.context().close();
  }

  // Con el horario puesto, el aviso se va; y un día cerrado de verdad lo sigue diciendo.
  await api('PUT', 'horario', { staffId: null, tramos: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, apertura: '10:00', cierre: '19:00' })) });
  const q = await abrir(ordenador, 'agenda');
  const irA = async (f: string) => q.getByLabel('Ir a otro día').fill(f);
  await irA('2030-10-20');
  await q.getByText('Cerrado', { exact: true }).waitFor(ESPERA);
  expect(await aviso(q).count()).toBe(0);
  // Sin servicios activos: el calendario es el de verdad, pero apuntar lleva al aviso.
  await sql`update public.services set activo = false where business_id = ${id}`;
  await q.reload();
  await aviso(q).waitFor(ESPERA);
  await irA('2030-10-16');
  await q.getByRole('button', { name: 'Nueva cita con Núria a las 10:00' }).click(ESPERA);
  expect(await q.getByRole('dialog').count()).toBe(0);
  expect(await aviso(q).locator('p').innerText()).toBe('Todavía no has cargado tus servicios.');
  // Sin equipo pero con horario: se dibuja el del local, y el domingo sigue cerrado.
  await sql`update public.services set activo = true where business_id = ${id}`;
  await sql`update public.staff set activo = false where business_id = ${id}`;
  await q.reload();
  await irA('2030-10-16');
  await expect.poll(() => horas(q).first().getAttribute('data-desde'), ESPERA).toBe('600');
  expect(await aviso(q).locator('p').innerText()).toBe('Todavía no has dado de alta a tu equipo.');
  await irA('2030-10-20');
  await q.getByText('Cerrado', { exact: true }).waitFor(ESPERA);
  // Un festivo de todo el local, también.
  await sql`insert into public.time_off (business_id, desde, hasta, motivo) values (${id}, '2030-10-16 00:00+02', '2030-10-17 00:00+02', 'Fiesta')`;
  await q.reload();
  await irA('2030-10-16');
  await q.getByText('Cerrado', { exact: true }).waitFor(ESPERA);
  await q.context().close();
  expect(errores).toEqual([]);
}, 90_000);

// =============================================================================
// El Inicio del día a día, en el navegador (PC-24) — npm run test:e2e
// =============================================================================
// El recuadro negro con muchas reservas: en el ordenador se ve una sola fila,
// quepan las que quepan, y «Ver todas» abre el resto; si caben todas, no hay
// botón. En el móvil siguen plegadas tras «Ver cuáles».
// Debajo, la semana en una franja y «Hoy» y «Esperan tu llamada» a la par; y
// las tres tarjetas sin información, que dicen qué saldrá ahí. Pulsar una cita
// de «Hoy» o del recuadro negro la abre en la Agenda. Al marcar la última llamada cae confeti.
// Al entrar, Tiqsi suena como un timbre y acaba igual que el logo (PC-29).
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
/** La página entera: en el portal solo se mueve `main`, así que se estira la ventana mientras dura la foto. */
const foto = async (p: Page, nombre: string) => {
  const antes = p.viewportSize()!;
  const alto = await p.locator('main').evaluate((m) => m.scrollHeight);
  await p.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) });
  await p.screenshot({ path: join(CAPTURAS, `inicio-${nombre}.png`) });
  await p.setViewportSize(antes);
};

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
  // De cada cita, solo quién y cuándo, con una línea para toda la fila (PC-24).
  for (const t of await citas(p).allInnerTexts()) expect(t).toMatch(/^Clienta del negocio[^\n]*\n+[^\n]+, \d\d:\d\d$/);
  expect(await banda(p).evaluate((x) => [...x.querySelectorAll('ul, li')].filter((e) => parseFloat(e.ownerDocument.defaultView!.getComputedStyle(e).borderTopWidth) > 0).length)).toBe(1);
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
  const cuales = banda(p).getByRole('button', { name: 'Ver cuáles' });
  await cuales.click();
  expect(await citas(p).count()).toBe(TOTAL);
  const [boton, primera] = [(await cuales.boundingBox())!, (await citas(p).first().boundingBox())!];
  expect(primera.y, 'la lista no pisa el botón').toBeGreaterThanOrEqual(boton.y + boton.height);
  await foto(p, 'movil-abierto');
  expect(await banda(p).getByRole('button', { name: 'Ver todas' }).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

const region = (p: Page, name: string) => p.getByRole('region', { name, exact: true });

/** Cambia lo que contesta la API: las tarjetas no dependen de la hora a la que corra el test. */
async function conDatos(width: number, cambios: (d: any) => object, reducedMotion: 'reduce' | 'no-preference' = 'reduce'): Promise<Page> {
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sesion}` } })).json()) as object;
  const ctx = await navegador.newContext({ reducedMotion, viewport: { width, height: 900 } });
  await ctx.addInitScript((s) => sessionStorage.setItem('recepcionista-portal:sesion', s), JSON.stringify({ sessionToken: sesion, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.route('**/api/portal/inicio', async (r) => {
    const d = await (await r.fetch()).json();
    await r.fulfill({ json: { ...d, ...cambios(d) } });
  });
  await p.goto(`${servidores.panelUrl}/portal/#/inicio`);
  await region(p, 'Esta semana').waitFor(ESPERA);
  return p;
}
const NOMBRES = ['Ana Torres', 'Clara Pons', 'Carmen Ruiz', 'Julia Peña', 'Rosa Gil', 'Laura Cano', 'Nuria Lago', 'Pilar Sanz', 'Irene Marín', 'Elena Mora', 'Sara Vega', 'Berta Soler'];
/** Doce citas, con `pasadas` ya pasadas. */
const hoy = (pasadas: number) => NOMBRES.map((clienta, i) => ({ id: `c${i}`, hora: `${String(9 + i).padStart(2, '0')}:00`, clienta, servicio: 'Limpieza facial', profesional: ['Marta Vidal', 'Lucía Ferrer', 'Inés Roca'][i % 3], orden: i % 3, pasada: i < pasadas, siguiente: i === pasadas }));
const esperan = (cuantas: number) => NOMBRES.slice(0, cuantas).map((nombre, i) => ({ id: `e${i}`, nombre, telefono: `+3460011122${i}`, motivo: 'Tiene una queja', cuando: { fecha: '2030-01-01', hora: '14:34' }, haceMin: 30 }));
const LLENO = { semana: { reservas: 22, conLocalCerrado: 9, conversaciones: 31 } };

it('la semana en una franja, y «Hoy» y «Esperan tu llamada» a la par en cualquier ancho', async () => {
  const p = await conDatos(1360, () => ({ ...LLENO, hoy: hoy(9), esperan: esperan(3) }));
  const nombres = () => region(p, 'Citas de hoy').getByRole('listitem').locator('.text-base').allInnerTexts();
  expect((await nombres()).map((x) => x.split('\n')[0])).toEqual(['Irene Marín', 'Elena Mora', 'Sara Vega', 'Berta Soler']);
  expect(await region(p, 'Citas de hoy').getByRole('link', { name: 'Ver las 12 en la agenda' }).getAttribute('href')).toBe('#/agenda');
  expect(await region(p, 'Esperan tu llamada').getByRole('listitem').count()).toBe(2);
  await foto(p, 'tarjetas');
  // Todo medido de una vez: al cambiar el ancho, el recuadro negro se recoloca un instante después.
  const medir = () => p.evaluate(`(() => {
    const una = (n) => document.querySelector('section[aria-label="' + n + '"]');
    const caja = (e) => e.getBoundingClientRect();
    const [s, h, e, b] = ['Esta semana', 'Citas de hoy', 'Esperan tu llamada', 'Mientras estaba cerrado'].map(una);
    const igual = (x, y) => Math.abs(x - y) < 1;
    return {
      dentro: [...s.querySelectorAll('span')].every((x) => { const r = document.createRange(); r.selectNodeContents(x); return caja(r).right <= caja(s).right - 8; }),
      franja: igual(caja(s).width, caja(b).width),
      aLaPar: igual(caja(h).y, caja(e).y) && igual(caja(h).height, caja(e).height) && igual(caja(h).width, caja(e).width),
      titulos: igual(caja(h.querySelector('h2')).y, caja(e.querySelector('h2')).y),
    };
  })()`);
  for (const ancho of [1920, 1360, 1200, 1100, 1024]) {
    await p.setViewportSize({ width: ancho, height: 900 });
    await expect.poll(medir, { ...ESPERA, message: `${ancho}` }).toEqual({ dentro: true, franja: true, aLaPar: true, titulos: true });
  }
  for (const ancho of [900, 768, 800]) {
    await p.setViewportSize({ width: ancho, height: 900 });
    await expect.poll(medir, { ...ESPERA, message: `${ancho}` }).toMatchObject({ dentro: true, franja: true });
  }
  expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0);
  await foto(p, 'tarjetas-estrecha');
  await region(p, 'Esperan tu llamada').getByRole('button', { name: 'Ver todas' }).click();
  expect(await region(p, 'Esperan tu llamada').getByRole('listitem').count()).toBe(3);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('«Hoy» a primera hora enseña las primeras y, al acabar el día, las últimas', async () => {
  for (const [pasadas, primera] of [[0, 'Ana Torres'], [1, 'Ana Torres'], [5, 'Rosa Gil'], [12, 'Irene Marín']] as const) {
    const p = await conDatos(1360, () => ({ ...LLENO, hoy: hoy(pasadas) }));
    const citasHoy = region(p, 'Citas de hoy').getByRole('listitem');
    expect(await citasHoy.count(), `${pasadas}`).toBe(4);
    expect(await citasHoy.first().innerText(), `${pasadas}`).toContain(primera);
    await p.context().close();
  }
});

it('sin información, cada tarjeta sigue en su sitio y dice qué saldrá ahí', async () => {
  for (const [ancho, nombre] of [[1360, 'vacio'], [390, 'vacio-movil']] as const) {
    const p = await conDatos(ancho, () => ({ desdeElCierre: [], hoy: [], esperan: [], semana: { reservas: 0, conLocalCerrado: 0, conversaciones: 0 } }));
    await region(p, 'Esta semana').getByRole('heading', { name: 'Esta semana, sin actividad todavía' }).waitFor(ESPERA);
    expect(await region(p, 'Citas de hoy').innerText()).toContain('Hoy no tienes citas');
    expect(await region(p, 'Esperan tu llamada').innerText()).toContain('Nadie espera tu llamada');
    expect(await p.locator('.tq-banda').count()).toBe(1);
    expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0);
    await foto(p, nombre);
    await p.context().close();
  }
  const m = await conDatos(390, () => ({ ...LLENO, hoy: hoy(9), esperan: esperan(3) }));
  expect(await region(m, 'Esperan tu llamada').getByRole('listitem').count()).toBe(3);
  await foto(m, 'tarjetas-movil');
  await m.context().close();
  expect(errores).toEqual([]);
});

it('pulsar una cita de «Hoy» la abre en la Agenda, en el ordenador, en el móvil y con el teclado', async () => {
  const [c] = await sql<{ id: string }[]>`
    insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at, origen)
    select ${n.businessId}, ${n.staffId}, ${n.serviceId}, ${n.customerId}, d, d + interval '1 hour', 'manual'
      from (select (date_trunc('day', now() at time zone timezone) + interval '18 hours') at time zone timezone as d from public.businesses where id = ${n.businessId}) x
    returning id`;
  try {
    for (const [ancho, como] of [[1360, 'raton'], [1360, 'teclado'], [390, 'raton']] as const) {
      // Que cuente como por venir a cualquier hora a la que corra el test: en el móvil las pasadas no salen.
      const p = await conDatos(ancho, (d) => ({ hoy: d.hoy.map((x: object) => ({ ...x, pasada: false })) }));
      const fila = region(p, 'Citas de hoy').getByRole('listitem').getByRole('link');
      expect(await fila.count()).toBe(1);
      expect((await fila.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await fila.hover();
      await foto(p, `hoy-pulsable-${ancho}`);
      if (como === 'raton') await fila.click();
      else {
        await fila.focus();
        await p.keyboard.press('Enter');
      }
      const ventana = p.getByRole('dialog', { name: 'La cita' });
      await ventana.getByText('Clienta del negocio').first().waitFor(ESPERA);
      expect(p.url()).toContain(`#/agenda/cita/${c!.id}`);
      const [v, w] = [(await ventana.boundingBox())!, p.viewportSize()!];
      expect(v.y >= 0 && v.y + v.height <= w.height && v.x >= 0 && v.x + v.width <= w.width, 'entera en pantalla').toBe(true);
      await p.screenshot({ path: join(CAPTURAS, `inicio-cita-abierta-${ancho}.png`) });
      // Al cerrarla se queda en la Agenda, y no se vuelve a abrir sola.
      await p.keyboard.press('Escape');
      await ventana.waitFor({ ...ESPERA, state: 'detached' });
      await expect.poll(() => p.url(), ESPERA).toMatch(/#\/agenda$/);
      // Y desde el Inicio se puede volver a abrir la misma.
      await p.goto(`${servidores.panelUrl}/portal/#/inicio`);
      await fila.click();
      await ventana.waitFor(ESPERA);
      await p.context().close();
    }
    // Una que ya no está esta semana: la Agenda lo dice, sin quedarse cargando.
    const q = await conDatos(1360, () => ({ hoy: hoy(0) }));
    await region(q, 'Citas de hoy').getByRole('link', { name: /Ana Torres/ }).click();
    await q.getByText('Esa cita ya no está en esta semana.').waitFor(ESPERA);
    expect(await q.getByRole('dialog').count()).toBe(0);
    await q.context().close();
  } finally {
    await sql`delete from public.appointments where id = ${c!.id}`;
  }
  expect(errores).toEqual([]);
});

it('pulsar una cita del recuadro negro la abre en la Agenda, también si es de otra semana', async () => {
  // Las del test son de dentro de una semana en adelante: la última, dos semanas después.
  const xs = await sql<{ id: string; dia: string }[]>`select id, to_char(start_at at time zone 'Europe/Madrid', 'YYYY-MM-DD') as dia from public.appointments where business_id = ${n.businessId} order by start_at`;
  for (const [ancho, como] of [[1360, 'raton'], [1360, 'teclado'], [390, 'raton']] as const) {
    const p = await abrir(ancho);
    await banda(p).getByRole('button', { name: /Ver todas|Ver cuáles/ }).click();
    const enlaces = citas(p).getByRole('link');
    expect(await enlaces.count()).toBe(TOTAL);
    expect(await enlaces.evaluateAll((es) => es.every((e) => e.getBoundingClientRect().height >= 44))).toBe(true);
    await enlaces.first().hover();
    await foto(p, `reservada-pulsable-${ancho}`);
    if (como === 'raton') await enlaces.last().click();
    else {
      await enlaces.last().focus();
      await p.keyboard.press('Enter');
    }
    const ventana = p.getByRole('dialog', { name: 'La cita' });
    await ventana.getByText('Clienta del negocio').first().waitFor(ESPERA);
    expect(p.url()).toContain(`#/agenda/cita/${xs.at(-1)!.id}/${xs.at(-1)!.dia}`);
    expect(await ventana.getByLabel('Día').inputValue()).toBe(xs.at(-1)!.dia);
    // Al cerrarla, la Agenda se queda en ese día.
    await p.keyboard.press('Escape');
    await ventana.waitFor({ ...ESPERA, state: 'detached' });
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/agenda$/);
    expect(await p.locator('input[type=date]').first().inputValue()).toBe(xs.at(-1)!.dia);
    await p.context().close();
  }
  expect(errores).toEqual([]);
});

it('al marcar la última llamada cae confeti, sin mover la tarjeta; al volver a entrar, ya no hay', async () => {
  for (const ancho of [1360, 390, 320]) {
    let quedan = esperan(2);
    const p = await conDatos(ancho, () => ({ ...LLENO, hoy: hoy(9), esperan: quedan }));
    await p.route('**/api/portal/esperan/*/hecho', async (r) => {
      quedan = quedan.filter((e) => !r.request().url().includes(`/${e.id}/`));
      await r.fulfill({ json: { ok: true } });
    });
    const t = region(p, 'Esperan tu llamada');
    const hecho = t.getByRole('button', { name: 'Hecho' });
    await hecho.first().click();
    await expect.poll(() => hecho.count(), ESPERA).toBe(1);
    expect(await t.locator('.tq-confeti').count(), 'queda una: aún no').toBe(0);

    await hecho.click();
    const titulo = t.getByRole('heading', { name: 'Nadie espera tu llamada' });
    await titulo.waitFor(ESPERA);
    expect(await t.innerText()).toContain('la clienta sale aquí con su teléfono');
    expect(await t.locator('.tq-mascota').count(), 'una sola mascota, la del recuadro negro').toBe(0);
    expect(await t.locator('.tq-confeti i').count()).toBeGreaterThan(20);
    expect(await titulo.evaluate((x) => x === x.ownerDocument.activeElement), 'el foco no se pierde').toBe(true);
    // Todo centrado en la tarjeta, y ningún papelito se sale.
    expect(await t.evaluate((x) => {
      const caja = (e: any) => e.getBoundingClientRect();
      const [icono, texto, yo] = [caja(x.querySelector(':scope > span')), caja(x.querySelector('p')), caja(x)];
      const centro = (e: any) => (e.left + e.right) / 2;
      return {
        centrado: [icono, texto].every((e) => Math.abs(centro(e) - centro(yo)) < 1) && Math.abs(icono.top - yo.top - (yo.bottom - texto.bottom)) < 2,
        dentro: [...x.querySelectorAll('i')].every((i) => caja(i).left >= yo.left && caja(i).right <= yo.right && caja(i).bottom <= yo.bottom),
      };
    }), `${ancho}`).toEqual({ centrado: true, dentro: true });
    expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0);
    await foto(p, `celebra-${ancho}`);
    // Con movimiento, cae y desaparece; sin él, no se ve ninguno.
    const visibles = () => t.locator('.tq-confeti i').evaluateAll((xs) => xs.filter((x) => Number(x.ownerDocument.defaultView!.getComputedStyle(x).opacity) > 0).length);
    expect(await visibles()).toBe(0);
    const [antes, texto] = [await t.boundingBox(), await t.innerText()];
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(visibles, ESPERA).toBeGreaterThan(20);
    await expect.poll(visibles, ESPERA).toBe(0);
    expect([await t.boundingBox(), await t.innerText()], 'nada se mueve ni cambia').toEqual([antes, texto]);

    await p.reload();
    await titulo.waitFor(ESPERA);
    expect(await t.locator('.tq-confeti').count()).toBe(0);
    expect(await t.innerText()).toBe(texto);
    await foto(p, `nadie-espera-${ancho}`);
    await p.context().close();
  }
  expect(errores).toEqual([]);
});

it('al entrar, Tiqsi suena una vez y acaba recta, idéntica al timbre; con «menos movimiento», ya está así (PC-29)', async () => {
  // El dibujo del timbre, pieza a pieza, y sin nada más: ni sonrisa ni adornos.
  const piezas = (p: Page, donde: string) => p.evaluate(`[...document.querySelector('${donde}').querySelectorAll('rect, path')].map((x) => x.outerHTML)`) as Promise<string[]>;
  const TIMBRE = [
    '<rect x="112" y="54" width="16" height="34"></rect>',
    '<rect x="98" y="40" width="44" height="24" rx="12"></rect>',
    '<path fill-rule="evenodd" d="M26 190C26 122 64 78 120 78C176 78 214 122 214 190ZM80 110A32 32 0 0 0 80 174H160A32 32 0 0 0 160 110Z"></path>',
    '<rect x="78.5" y="124.5" width="21" height="35" rx="10.5"></rect>',
    '<rect x="140.5" y="124.5" width="21" height="35" rx="10.5"></rect>',
    '<rect x="12" y="200" width="216" height="24" rx="12"></rect>',
  ];
  const comoElTimbre = async (p: Page) => expect(await piezas(p, '.tq-banda .tq-mascota')).toEqual(TIMBRE);
  for (const ancho of [1360, 390]) {
    const p = await conDatos(ancho, () => LLENO, 'no-preference');
    const tiqsi = p.locator('.tq-banda .tq-mascota');
    const animaciones = await p.evaluate(`document.querySelector('.tq-banda .tq-mascota').getAnimations({ subtree: true }).map((a) => ({ nombre: a.animationName, acaba: Number.isFinite(a.effect.getComputedTiming().endTime) }))`) as { nombre: string; acaba: boolean }[];
    expect(animaciones.map((a) => a.nombre).sort()).toEqual(['tq-timbre', 'tq-timbre-boton']);
    expect(animaciones.every((a) => a.acaba)).toBe(true);
    // Se para y se recorre a mano: así no depende de lo rápido que vaya la máquina.
    const inclinada = (ms: number) => p.evaluate(`(() => {
      const e = document.querySelector('.tq-banda .tq-mascota');
      window.timbre ??= e.getAnimations({ subtree: true });
      for (const a of window.timbre) { a.pause(); a.currentTime = ${ms}; }
      return Math.abs(e.querySelector('.tq-timbre').getScreenCTM().b) > 0.001;
    })()`) as Promise<boolean>;
    for (const ms of [0, 410, 500, 700, 1160, 1850]) {
      const e = await inclinada(ms);
      if (ms === 410) expect(e).toBe(true);
      if (ms === 1850) expect(e).toBe(false);
      await tiqsi.screenshot({ path: join(CAPTURAS, `inicio-timbre-${ancho}-${ms}.png`) });
    }
    if (ancho === 1360) {
      await comoElTimbre(p);
      // El menú lleva el logo con el nombre, no otro timbre.
      expect(await p.locator('aside').getByRole('img', { name: 'Tiqsi', exact: true }).count()).toBe(1);
      expect(await p.locator('aside .tq-mascota').count()).toBe(0);
      await p.locator('aside .tq-logo').screenshot({ path: join(CAPTURAS, 'inicio-logo-menu.png') });
    }
    await foto(p, `timbre-final-${ancho}`);
    await p.context().close();
  }
  const quieta = await conDatos(1360, () => LLENO);
  expect(await quieta.evaluate(`document.querySelector('.tq-banda .tq-mascota').getAnimations({ subtree: true }).length`)).toBe(0);
  await comoElTimbre(quieta);
  await quieta.context().close();
  expect(errores).toEqual([]);
});

// =============================================================================
// «Nueva cita» sobre el calendario (PC-27) — npm run test:e2e
// =============================================================================
// Como en Google Calendar: pinchar un hueco abre una ventana a su lado, el
// calendario no se achica, la cita se ve ya en su sitio mientras se escribe y,
// al guardarla, la ventana se cierra y la cita queda en el calendario. Lo
// escrito no se pierde sin preguntar. Lo mismo para ver una cita, y el móvil.
// Los nombres filtran: uno o varios, en el día, la semana y el móvil.
// Y mover una cita arrastrándola, o cambiar lo que dura desde su borde de abajo.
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
const correo = new EmailDePrueba({ silencioso: true });

async function abrir(width = 1360, height = 900): Promise<Page> {
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sesion}` } })).json()) as object;
  const ctx = await navegador.newContext({ reducedMotion: 'reduce', viewport: { width, height }, ...(width < 768 ? { hasTouch: true, isMobile: true } : {}) });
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
const boton = (p: Page) => p.getByRole('button', { name: /^Filtrar por persona/ });
const panel = (p: Page) => p.getByRole('dialog', { name: 'Filtrar por persona' });
/** Deja elegidas solo a esas personas; sin ninguna, a todo el equipo. */
async function filtrar(p: Page, ...quienes: string[]): Promise<void> {
  await boton(p).click();
  await panel(p).getByLabel('Todo el equipo').check();
  for (const x of quienes) await panel(p).getByLabel(x, { exact: true }).check();
  await panel(p).getByRole('button', { name: 'Aplicar' }).click();
  await expect.poll(() => panel(p).count(), ESPERA).toBe(0);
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
  servidores = await iniciarServidores({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: correo, apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth: null });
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

it('el día sale arriba a la izquierda del calendario, y en negro solo si es hoy (PC-27)', async () => {
  for (const ancho of [1360, 390]) {
    const p = await abrir(ancho, 844);
    const fecha = calendario(p).locator('[data-fecha]');
    expect(await fecha.innerText()).toMatch(/^mar\s+15$/i);
    expect(await fecha.getAttribute('data-fecha')).toBe('otro');
    const enSuSitio = async () => {
      const [f, c, col] = [(await fecha.boundingBox())!, (await calendario(p).boundingBox())!, (await p.locator('[data-persona]').first().boundingBox())!];
      expect(f.x - c.x, 'pegado a la izquierda').toBeLessThan(20);
      expect(f.y - c.y, 'pegado arriba').toBeLessThan(40);
      expect(f.x + f.width, 'sobre las horas').toBeLessThanOrEqual(col.x + 1);
      expect(f.y + f.height, 'encima de la rejilla').toBeLessThanOrEqual(col.y);
      // No pisa los nombres.
      for (const x of await calendario(p).locator('h2').all()) {
        const r = (await x.boundingBox())!;
        expect(r.x >= f.x + f.width || r.y >= f.y + f.height, 'no se pisan').toBe(true);
      }
    };
    await enSuSitio();
    await foto(p, `fecha-otro-${ancho}`);
    await filtrar(p, 'Lucía');
    await expect.poll(() => p.locator('[data-persona]').count(), ESPERA).toBe(1);
    await enSuSitio();
    await foto(p, `fecha-filtrada-${ancho}`);
    await p.getByRole('button', { name: 'Hoy', exact: true }).click();
    await expect.poll(async () => (await fecha.count()) && fecha.getAttribute('data-fecha'), ESPERA).toBe('hoy');
    await enSuSitio();
    await foto(p, `fecha-hoy-${ancho}`);
    await p.context().close();
  }
  expect(errores).toEqual([]);
}, 60_000);

it('el horario va pegado a su nombre, o debajo si no cabe, y nunca toca la columna de al lado (PC-27)', async () => {
  const partido = [['09:30', '14:00'], ['16:00', '20:00']] as const;
  const extra: string[] = [];
  const alta = async (nombre: string) => {
    const [s] = await sql<{ id: string }[]>`insert into public.staff (business_id, nombre) values (${n.businessId}, ${nombre}) returning id`;
    extra.push(s!.id);
    return s!.id;
  };
  const conPartido = async (id: string) => {
    for (const [a, b] of partido) await sql`insert into public.business_hours (business_id, staff_id, weekday, hora_apertura, hora_cierre) values (${n.businessId}, ${id}, 2, ${a}, ${b})`;
  };
  try {
    await conPartido(await alta('Marta Vidal'));
    await conPartido(await alta('María Fernanda González'));
    const libre = await alta('Nuria Libre');
    await sql`insert into public.staff_dias_libres (business_id, staff_id, weekday) values (${n.businessId}, ${libre}, 2)`;
    const ausente = await alta('Pilar Ausente');
    await sql`insert into public.time_off (business_id, staff_id, desde, hasta) values (${n.businessId}, ${ausente}, ${localToUtc(DIA, '00:00', 'Europe/Madrid')}, ${localToUtc('2030-10-16', '00:00', 'Europe/Madrid')})`;
    for (const ancho of [1360, 1024, 390]) {
      const p = await abrir(ancho, 844);
      for (const quienes of [['Marta Vidal'], ['Marta Vidal', 'Lucía', 'Inés'], []]) {
        await filtrar(p, ...quienes);
        const total = quienes.length || 7;
        await expect.poll(() => p.locator('[data-cabecera]').count(), ESPERA).toBe(total);
        await foto(p, `horario-${ancho}-${total}`);
        const cabeceras = await p.locator('[data-cabecera]').evaluateAll((es) =>
          es.map((e) => {
            const r = (x: typeof e) => { const b = x.getBoundingClientRect(); return { x: b.x, y: b.y, fin: b.right, abajo: b.bottom, ancho: b.width }; };
            return { nombre: e.textContent, caja: r(e), pastilla: r(e.querySelector('h2 > span')!), horario: r(e.lastElementChild!) };
          }),
        );
        expect(new Set(cabeceras.map((c) => Math.round(c.pastilla.y))).size, `${ancho}, ${total}: los nombres, a la misma altura`).toBe(1);
        for (const [i, c] of cabeceras.entries()) {
          const donde = `${ancho}, ${total} personas, ${c.nombre}`;
          const limite = cabeceras[i + 1]?.caja.x ?? c.caja.fin;
          expect(c.pastilla.fin, donde).toBeLessThanOrEqual(limite - 8);
          if (c.horario.ancho <= 1) continue; // En el móvil con varias, solo para el lector de pantalla.
          expect(c.horario.fin, donde).toBeLessThanOrEqual(limite - 8);
          if (c.horario.y >= c.pastilla.abajo) expect(Math.abs(c.horario.x - c.pastilla.x), donde).toBeLessThanOrEqual(1);
          else expect(Math.abs(c.horario.x - c.pastilla.fin - 8), donde).toBeLessThanOrEqual(1);
        }
      }
      await p.context().close();
    }
  } finally {
    for (const id of extra) await sql`delete from public.staff where id = ${id}`;
  }
  expect(errores).toEqual([]);
}, 90_000);

it('el filtro: casillas del equipo, una o varias, en el día, la semana y el móvil (PC-27)', async () => {
  const staff = await sql<{ id: string; nombre: string }[]>`select id, nombre from public.staff where business_id = ${n.businessId}`;
  for (const [nombre, h] of [['Lucía', '12:00'], ['Inés', '13:00']] as const) {
    await sql`insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at) values (${n.businessId}, ${staff.find((x) => x.nombre === nombre)!.id}, ${n.serviceId}, ${n.customerId}, ${localToUtc(DIA, h, 'Europe/Madrid')}, ${localToUtc(DIA, h.replace(':00', ':45'), 'Europe/Madrid')})`;
  }
  for (const ancho of [1360, 390]) {
    const p = await abrir(ancho, 844);
    const seVen = async (...horas: string[]) => {
      await expect.poll(async () => (await p.locator('.tq-bloque:not([data-borrador])').evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')!.slice(0, 5)))).sort(), ESPERA).toEqual(horas);
    };
    const marcadas = async () => (await panel(p).locator('label:has(input:checked)').allInnerTexts()).map((x) => x.trim());
    // Ni la fila de nombres ni el botón «Nueva cita».
    expect(await p.getByRole('button', { name: 'Nueva cita', exact: true }).count()).toBe(0);
    expect(await p.getByRole('button', { name: 'Todas', exact: true }).count()).toBe(0);
    await seVen('10:00', '12:00', '13:00');
    expect(await boton(p).innerText()).toBe('');
    await foto(p, `filtro-sin-${ancho}`);
    await boton(p).click();
    await panel(p).waitFor(ESPERA);
    expect(await marcadas()).toEqual(['Todo el equipo']);
    expect(await panel(p).getByRole('button', { name: 'Limpiar' }).isDisabled()).toBe(true);
    // Desactivado sigue siendo un enlace subrayado, sin pastilla detrás.
    expect(await panel(p).getByRole('button', { name: 'Limpiar' }).evaluate((e: any) => { const c = e.ownerDocument.defaultView.getComputedStyle(e); return [c.backgroundColor, c.borderTopColor, c.textDecorationLine]; })).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'underline']);
    await foto(p, `filtro-limpiar-${ancho}`);
    await panel(p).getByLabel('Lucía', { exact: true }).check();
    await panel(p).getByLabel('Inés', { exact: true }).check();
    expect(await marcadas()).toEqual(['Lucía', 'Inés']);
    await foto(p, `filtro-panel-${ancho}`);
    // El panel, entero en pantalla y con casillas cómodas para el dedo.
    const [c, v] = [(await panel(p).boundingBox())!, p.viewportSize()!];
    expect(c.x >= 0 && c.y >= 0 && c.x + c.width <= v.width && c.y + c.height <= v.height + 1).toBe(true);
    for (const l of await panel(p).locator('label').all()) expect((await l.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    // Nada cambia hasta «Aplicar», y cerrar sin aplicar lo olvida.
    await seVen('10:00', '12:00', '13:00');
    await p.keyboard.press('Escape');
    await expect.poll(() => panel(p).count(), ESPERA).toBe(0);
    await seVen('10:00', '12:00', '13:00');
    await boton(p).click();
    expect(await marcadas()).toEqual(['Todo el equipo']);
    await panel(p).getByRole('button', { name: 'Cerrar' }).click();

    await filtrar(p, 'Lucía');
    await seVen('12:00');
    expect(await p.getByText('1 de 3 citas').filter({ visible: true }).count()).toBe(1);
    expect(await boton(p).getAttribute('aria-label')).toBe('Filtrar por persona: 1 elegida');
    await filtrar(p, 'Lucía', 'Inés');
    await seVen('12:00', '13:00');
    expect(await boton(p).innerText()).toBe('2');
    expect(await p.locator('[data-persona]').count()).toBe(2);
    await foto(p, `filtro-dia-${ancho}`);
    // Marcar a todas es todo el equipo; desmarcar a la última, también.
    await boton(p).click();
    await panel(p).getByLabel('Única', { exact: true }).check();
    expect((await marcadas())[0]).toBe('Todo el equipo');
    expect((await marcadas()).length).toBe(4);
    for (const x of ['Única', 'Lucía', 'Inés']) await panel(p).getByLabel(x, { exact: true }).uncheck();
    expect(await marcadas()).toEqual(['Todo el equipo']);
    // «Limpiar» vuelve a todo el equipo de una vez.
    await panel(p).getByRole('button', { name: 'Limpiar' }).click();
    await expect.poll(() => panel(p).count(), ESPERA).toBe(0);
    await seVen('10:00', '12:00', '13:00');
    expect(await boton(p).innerText()).toBe('');

    if (ancho === 1360) {
      // Con teclado: el foco entra en el panel y vuelve al botón.
      await boton(p).focus();
      await p.keyboard.press('Enter');
      await panel(p).waitFor(ESPERA);
      expect(await panel(p).evaluate((e: any) => e.contains(e.ownerDocument.activeElement))).toBe(true);
      await panel(p).getByLabel('Inés', { exact: true }).focus();
      await p.keyboard.press('Space');
      await p.keyboard.press('Enter');
      await seVen('13:00');
      expect(await boton(p).evaluate((e: any) => e === e.ownerDocument.activeElement)).toBe(true);
      // El filtro sigue al pasar a la semana. Ahí cada cita dice de quién es si cabe, y siempre al pasar el ratón.
      await filtrar(p);
      await p.getByRole('button', { name: 'Semana', exact: true }).click();
      await seVen('10:00', '12:00', '13:00');
      const unica = p.getByRole('button', { name: /^10:00 / });
      expect(await unica.locator('[data-de]').innerText()).toBe('Única');
      // También en una de 45 minutos.
      expect(await p.getByRole('button', { name: /^12:00 / }).locator('[data-de]').innerText()).toBe('Lucía');
      expect(await p.getByRole('button', { name: /^12:00 / }).getAttribute('title')).toBe('Con Lucía');
      await foto(p, 'filtro-semana');
      // Apuntar pinchando la semana: con alguien de lo elegido, aunque «Única» también esté libre a esa hora.
      await filtrar(p, 'Inés');
      await seVen('13:00');
      const abierto = p.getByRole('button', { name: /^Nueva cita el martes.* desde las 09:00/ });
      await abierto.click({ position: { x: 20, y: 7 * 72 + 4 } });
      await ventana(p).waitFor(ESPERA);
      expect(await ventana(p).getByLabel('Hora').inputValue()).toBe('16:00');
      expect(await ventana(p).locator('select').nth(1).locator('option:checked').innerText()).toBe('Inés');
      await foto(p, 'filtro-semana-apuntar');
      await p.keyboard.press('Escape');
      await filtrar(p, 'Lucía', 'Inés');
      await p.getByRole('button', { name: 'Día', exact: true }).click();
      await seVen('12:00', '13:00');
      // Con el ratón encima, el hueco dice a qué hora quedaría.
      const libre = p.getByRole('button', { name: 'Nueva cita con Inés a las 13:45' });
      await libre.hover({ position: { x: 30, y: 75 * 1.2 + 4 } });
      expect(await libre.innerText()).toBe('15:00');
      await foto(p, 'hueco-encima');
      // Apuntar con alguien que no está elegido: su columna sale, y la cita no queda escondida.
      await pinchar(p, 'Lucía', '09:00', '09:00');
      await ventana(p).getByLabel('Hora').fill('16:00');
      await ventana(p).locator('select').nth(1).selectOption({ label: 'Única' });
      await expect.poll(() => borrador(p).count(), ESPERA).toBe(1);
      await ventana(p).getByLabel('Nombre de la clienta').fill('Berta Soler');
      // Con algo escrito, filtrar pregunta antes.
      await boton(p).click();
      await ventana(p).getByRole('button', { name: 'Seguir con ella' }).click();
      await ventana(p).getByLabel('Teléfono').fill('+34611222334');
      await ventana(p).getByLabel('Email, para su confirmación').fill('berta2@example.com');
      await ventana(p).getByRole('button', { name: 'Guardar cita' }).click();
      await p.getByRole('button', { name: /^16:00 Berta Soler.*Única/ }).waitFor(ESPERA);
      // Con las tres elegidas ya es todo el equipo.
      await seVen('10:00', '12:00', '13:00', '16:00');
      await sql`delete from public.appointments where business_id = ${n.businessId} and start_at = ${localToUtc(DIA, '16:00', 'Europe/Madrid')}`;
    } else {
      expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0);
    }
    await p.context().close();
  }
  expect(errores).toEqual([]);
}, 60_000);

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
  await pinchar(p, 'Inés', '09:00', '09:00');
  await ventana(p).waitFor(ESPERA);
  const v = (await ventana(p).boundingBox())!;
  expect(v.x + v.width).toBeLessThanOrEqual(800);
  expect(v.y + v.height).toBeLessThanOrEqual(700);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('pinchar fuera o Esc la cierra; con algo escrito, pregunta, y otro hueco la lleva allí', async () => {
  const p = await abrir();
  const titulo = p.locator('h1').filter({ visible: true });
  const pregunta = ventana(p).getByRole('alertdialog', { name: 'Descartar' });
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
  await pregunta.getByRole('button', { name: 'Descartar' }).click();
  await expect.poll(() => ventana(p).count(), ESPERA).toBe(0);
  expect(await borrador(p).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('ver una cita también flota a su lado; y en el móvil, la cita nueva sube desde abajo', async () => {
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
  await m.getByRole('button', { name: 'Nueva cita con Inés a las 09:00' }).tap();
  await ventana(m).waitFor(ESPERA);
  const h = (await ventana(m).boundingBox())!;
  expect([h.x, Math.round(h.width), Math.round(h.y + h.height)]).toEqual([0, 390, 844]);
  await foto(m, 'movil');
  await m.context().close();
  expect(errores).toEqual([]);
});

const HORA = 72;
const bloque = (p: Page, hora = '10:00') => p.getByRole('button', { name: new RegExp(`^${hora} Clienta del negocio`) });
const confirmar = (p: Page) => p.getByRole('dialog', { name: 'Cambiar la cita' });
/** Coge la cita (o su borde de abajo) y la lleva sin soltarla. */
async function arrastrar(p: Page, dx: number, dy: number, estirar = false, hora = '10:00'): Promise<void> {
  const b = (await bloque(p, hora).boundingBox())!;
  const [x, y] = [b.x + 40, estirar ? b.y + b.height - 3 : b.y + 20];
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 8 });
}
const enBase = () => sql<{ inicio: Date; fin: Date; staff: string }[]>`select start_at as inicio, end_at as fin, staff_id as staff from public.appointments where business_id = ${n.businessId} and estado = 'confirmada'`;
const a = (hora: string, dia = DIA) => localToUtc(dia, hora, 'Europe/Madrid');

it('arrastrarla la mueve, tras confirmarlo; no cambia de persona y no deja rastro donde estaba', async () => {
  const p = await abrir();
  const emails = correo.enviados.length;
  // Hacia la columna de al lado: la persona no cambia (PR-05).
  await arrastrar(p, 330, HORA * 2.5);
  expect(await borrador(p).innerText()).toMatch(/12:30\s*Clienta del negocio.*\s*Hasta las 13:30/);
  await foto(p, 'arrastrando');
  await p.mouse.up();
  await confirmar(p).waitFor(ESPERA);
  expect(await confirmar(p).innerText()).toMatch(/¿Mover la cita\?[\s\S]*12:30 a 13:30[\s\S]*con Única[\s\S]*Antes: 10:00 a 11:00/);
  expect((await enBase())[0]!.inicio).toEqual(a('10:00'));
  expect(correo.enviados.length).toBe(emails);
  await p.waitForTimeout(200);
  expect(await confirmar(p).locator('.tq-importante').innerText()).toMatch(/IMPORTANTE\s*Clienta recibirá un email con el cambio\./);
  await foto(p, 'confirmar');

  // «No cambiar»: nada cambia y nadie recibe nada.
  await confirmar(p).getByRole('button', { name: 'No cambiar' }).click();
  await expect.poll(() => borrador(p).count(), ESPERA).toBe(0);
  expect((await bloque(p).boundingBox())!.height).toBeGreaterThan(60);

  await arrastrar(p, 0, HORA * 2.5);
  await p.mouse.up();
  await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
  await bloque(p, '12:30').waitFor(ESPERA);
  await p.getByText('Cita movida. Ya tiene su email.').waitFor(ESPERA);
  expect(await bloque(p).count()).toBe(0);
  expect(await enBase()).toEqual([{ inicio: a('12:30'), fin: a('13:30'), staff: n.staffId }]);
  expect(correo.enviados.length).toBe(emails + 1);

  // La cita se abre con un clic normal, y ya no hay botón de mover.
  await bloque(p, '12:30').click();
  const cita = p.getByRole('dialog', { name: 'La cita' });
  await cita.waitFor(ESPERA);
  expect(await cita.locator('.tq-acciones').innerText()).toMatch(/^Llamar\s*Cancelar cita$/);
  await foto(p, 'cita');
  await p.context().close();
  expect(errores).toEqual([]);
});

it('desde el borde de abajo se alarga y se acorta', async () => {
  const p = await abrir();
  await arrastrar(p, 0, HORA * 0.75, true);
  expect(await borrador(p).innerText()).toMatch(/10:00[\s\S]*Hasta las 11:45/);
  await foto(p, 'estirando');
  await p.mouse.up();
  expect(await confirmar(p).innerText()).toMatch(/¿Cambiar la duración\?[\s\S]*IMPORTANTE\s*Clienta recibirá un email con el cambio[\s\S]*10:00 a 11:45/);
  await p.waitForTimeout(200);
  await foto(p, 'estirar-confirmar');
  await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
  await p.getByText('Duración cambiada. Ya tiene su email.').waitFor(ESPERA);
  expect(await enBase()).toEqual([{ inicio: a('10:00'), fin: a('11:45'), staff: n.staffId }]);
  expect(correo.enviados.at(-1)!.texto).toContain('ahora termina a las 11:45');

  // Por mucho que se suba, no baja de un cuarto de hora.
  await arrastrar(p, 0, -HORA * 4, true);
  await p.mouse.up();
  await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
  await expect.poll(async () => (await enBase())[0]!.fin, ESPERA).toEqual(a('10:15'));
  await p.context().close();
  expect(errores).toEqual([]);
});

it('si no cabe lo dice y se queda como estaba; Esc suelta la cita; lo escrito en otra no se pierde', async () => {
  await sql`insert into public.appointments (business_id, staff_id, service_id, customer_id, start_at, end_at) values (${n.businessId}, ${n.staffId}, ${n.serviceId}, ${n.customerId}, ${a('13:00')}, ${a('14:00')})`;
  const p = await abrir();
  await arrastrar(p, 0, HORA * 2.5);
  await p.mouse.up();
  await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
  await confirmar(p).getByRole('alert').waitFor(ESPERA);
  await foto(p, 'no-cabe');
  await p.keyboard.press('Escape');
  await expect.poll(() => confirmar(p).count(), ESPERA).toBe(0);
  expect((await enBase()).map((c) => c.inicio.getTime()).sort()).toEqual([a('10:00').getTime(), a('13:00').getTime()]);

  await arrastrar(p, 0, HORA);
  await p.keyboard.press('Escape');
  expect(await borrador(p).count()).toBe(0);
  await p.mouse.up();
  expect(await p.getByRole('dialog').count()).toBe(0);

  await pinchar(p, 'Inés', '09:00', '16:00');
  await ventana(p).getByLabel('Nombre de la clienta').fill('Sara Vega');
  await arrastrar(p, 0, HORA * 0.5);
  await p.mouse.up();
  await ventana(p).getByRole('button', { name: 'Seguir con ella' }).click();
  expect(await ventana(p).getByLabel('Nombre de la clienta').inputValue()).toBe('Sara Vega');
  expect(await confirmar(p).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

it('en la semana se lleva a otro día; las canceladas y las pasadas no se mueven', async () => {
  const p = await abrir();
  await p.getByRole('button', { name: 'Semana' }).click();
  await bloque(p).waitFor(ESPERA);
  const [de, al] = [(await p.locator(`[data-dia="${DIA}"]`).boundingBox())!, (await p.locator('[data-dia="2030-10-17"]').boundingBox())!];
  await arrastrar(p, al.x - de.x, HORA);
  await foto(p, 'semana');
  await p.mouse.up();
  expect(await confirmar(p).innerText()).toMatch(/Jueves, 17 de octubre[\s\S]*Antes: martes, 15 de octubre, 10:00 a 11:00/);
  await p.waitForTimeout(200);
  await foto(p, 'semana-confirmar');
  await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
  await p.getByText('Cita movida.').waitFor(ESPERA);
  expect((await enBase())[0]!.inicio).toEqual(a('11:00', '2030-10-17'));
  expect(await p.getByRole('region', { name: 'La semana' }).isVisible()).toBe(true);

  await sql`update public.appointments set estado = 'completada' where business_id = ${n.businessId} and estado = 'confirmada'`;
  await p.reload();
  await p.locator('input[type=date]').first().fill('2030-10-17');
  await bloque(p, '11:00').waitFor(ESPERA);
  expect(await p.locator('[data-estirar]').count()).toBe(0);
  await arrastrar(p, 0, HORA, false, '11:00');
  await p.mouse.up();
  expect(await confirmar(p).count()).toBe(0);
  await p.context().close();
  expect(errores).toEqual([]);
});

/** Un dedo de verdad: mantener pulsado, mover y soltar. */
async function conElDedo(p: Page, x: number, y: number) {
  const cdp = await p.context().newCDPSession(p);
  const dedo = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }] });
  return dedo;
}

it('con el dedo, igual en la tableta y en el móvil: mantener pulsada la mueve o la alarga; deslizar solo desplaza', async () => {
  for (const [w, h] of [[1024, 760], [390, 844]] as const) {
    const p = await abrir(w, h);
    const b = (await bloque(p).boundingBox())!;
    let dedo = await conElDedo(p, b.x + 30, b.y + 20);
    await dedo('touchStart');
    await dedo('touchMove', 0, 30);
    await dedo('touchMove', 0, 60);
    expect(await borrador(p).count()).toBe(0);
    await dedo('touchEnd');
    await p.waitForTimeout(100);

    await dedo('touchStart');
    await borrador(p).waitFor(ESPERA);
    await dedo('touchMove', 0, HORA / 2);
    await dedo('touchMove', 0, HORA);
    if (w === 390) await foto(p, 'movil-arrastrando');
    await dedo('touchEnd');
    await confirmar(p).waitFor(ESPERA);
    expect(await confirmar(p).innerText()).toContain('11:00 a 12:00');
    await confirmar(p).getByRole('button', { name: 'No cambiar' }).click();

    const c = (await bloque(p).boundingBox())!;
    dedo = await conElDedo(p, c.x + 30, c.y + c.height - 4);
    await dedo('touchStart');
    await borrador(p).waitFor(ESPERA);
    await dedo('touchMove', 0, HORA / 4);
    await dedo('touchMove', 0, HORA / 2);
    await dedo('touchEnd');
    await confirmar(p).waitFor(ESPERA);
    expect(await confirmar(p).innerText()).toContain('10:00 a 11:30');
    if (w === 390) await foto(p, 'movil-confirmar');
    await confirmar(p).getByRole('button', { name: 'Confirmar y avisar' }).click();
    await p.getByText('Duración cambiada. Ya tiene su email.').waitFor(ESPERA);
    expect((await enBase())[0]!.fin).toEqual(a('11:30'));
    await sql`update public.appointments set end_at = ${a('11:00')} where business_id = ${n.businessId} and estado = 'confirmada'`;
    await p.context().close();
  }
  expect(errores).toEqual([]);
});

it('al pincharla se editan su día y sus horas, en el ordenador y en el móvil', async () => {
  for (const [w, h, hora] of [[1360, 900, '12:15'], [390, 844, '15:30']] as const) {
    const p = await abrir(w, h);
    await bloque(p).click();
    const cita = p.getByRole('dialog', { name: 'La cita' });
    await foto(p, `editar-${w}`);
    // El contacto, plegado hasta que se pide. Y nada avisa mientras nada cambie.
    expect(await cita.getByText('611 000 000').isVisible()).toBe(false);
    await cita.getByRole('button', { name: 'Ver más información' }).click();
    expect(await cita.getByText('611 000 000').isVisible()).toBe(true);
    await foto(p, `info-${w}`);
    await cita.getByRole('button', { name: 'Ver menos' }).click();
    expect(await cita.getByText('IMPORTANTE').count()).toBe(0);
    await cita.getByRole('button', { name: 'Cancelar cita' }).click();
    expect(await cita.locator('.tq-importante').innerText()).toContain('avisando de que su cita queda cancelada');
    await foto(p, `cancelar-${w}`);
    await cita.getByRole('button', { name: 'No', exact: true }).click();
    expect(await cita.getByRole('button', { name: 'Guardar y avisar' }).count()).toBe(0);
    // Cambiar cuándo empieza la mueve con lo que dura; se ve ya en su sitio.
    await cita.getByLabel('Empieza').fill(hora);
    expect(await cita.getByLabel('Termina').inputValue()).toBe(`${Number(hora.slice(0, 2)) + 1}${hora.slice(2)}`);
    expect(await borrador(p).innerText()).toContain(hora);
    // Sin guardar, pregunta antes de perderlo.
    await p.keyboard.press('Escape');
    await cita.getByRole('button', { name: 'Seguir con ella' }).click();
    // Terminar antes de empezar, no.
    await cita.getByLabel('Termina').fill('09:00');
    await cita.getByText('Tiene que terminar después de empezar.').waitFor(ESPERA);
    expect(await cita.getByRole('button', { name: 'Guardar y avisar' }).isDisabled()).toBe(true);
    await cita.getByLabel('Termina').fill('19:00');
    expect(await cita.locator('.tq-importante').innerText()).toContain('recibirá un email con el cambio');
    await foto(p, `editando-${w}`);
    await cita.getByRole('button', { name: 'Guardar y avisar' }).click();
    await bloque(p, hora).waitFor(ESPERA);
    await p.getByText('Cita movida. Ya tiene su email.').waitFor(ESPERA);
    expect(await enBase()).toEqual([{ inicio: a(hora), fin: a('19:00'), staff: n.staffId }]);

    // A otro día, de otra semana: la agenda va con ella. Y fuera de horario, lo dice y no se mueve.
    await bloque(p, hora).click();
    await cita.getByLabel('Día').fill('2030-10-26');
    await cita.getByRole('button', { name: 'Guardar y avisar' }).click();
    await cita.getByRole('alert').waitFor(ESPERA);
    await cita.getByLabel('Día').fill('2030-10-24');
    await cita.getByLabel('Termina').fill('18:00');
    await cita.getByRole('button', { name: 'Guardar y avisar' }).click();
    await p.locator('h1').filter({ hasText: 'Jueves, 24 de octubre', visible: true }).waitFor(ESPERA);
    await bloque(p, hora).waitFor(ESPERA);
    expect(await enBase()).toEqual([{ inicio: a(hora, '2030-10-24'), fin: a('18:00', '2030-10-24'), staff: n.staffId }]);
    await sql`update public.appointments set start_at = ${a('10:00')}, end_at = ${a('11:00')} where business_id = ${n.businessId} and estado = 'confirmada'`;
    await p.context().close();
  }
  // En el móvil, pinchar un hueco apunta la cita a esa hora.
  const m = await abrir(390, 844);
  await pinchar(m, 'Lucía', '09:00', '12:30');
  await ventana(m).waitFor(ESPERA);
  expect(await ventana(m).getByLabel('Hora').inputValue()).toBe('12:30');
  await m.context().close();
  expect(errores).toEqual([]);
});

it('en la semana se apuntan, se abren y se editan citas sin salir de ella', async () => {
  const p = await abrir();
  await p.getByRole('button', { name: 'Semana' }).click();
  const semana = p.getByRole('region', { name: 'La semana' });
  await bloque(p).click();
  const cita = p.getByRole('dialog', { name: 'La cita' });
  await cita.waitFor(ESPERA);
  expect(await semana.isVisible()).toBe(true);
  await foto(p, 'semana-cita');

  // Se edita ahí mismo; si se pincha un hueco a medias, pregunta.
  await cita.getByLabel('Empieza').fill('12:00');
  const jueves = p.getByRole('button', { name: 'Nueva cita el jueves, 17 de octubre desde las 09:00' });
  await p.getByRole('button', { name: 'Nueva cita el lunes, 14 de octubre desde las 09:00' }).click({ position: { x: 40, y: HORA * 5.3 } });
  await cita.getByRole('button', { name: 'Seguir con ella' }).click();
  await cita.getByRole('button', { name: 'Guardar y avisar' }).click();
  await bloque(p, '12:00').waitFor(ESPERA);
  await p.getByText('Cita movida. Ya tiene su email.').waitFor(ESPERA);
  expect(await semana.isVisible()).toBe(true);

  // Un clic en el calendario: ese día, a esa hora, con alguien que esté libre.
  await jueves.hover({ position: { x: 40, y: HORA * 5.3 } });
  await foto(p, 'semana-encima');
  await jueves.click({ position: { x: 40, y: HORA * 5.3 } });
  await ventana(p).waitFor(ESPERA);
  // El aviso de antes no se queda encima de sus botones.
  expect(await p.locator('.tq-toast').count()).toBe(0);
  expect(await ventana(p).getByLabel('Día').inputValue()).toBe('2030-10-17');
  expect(await ventana(p).getByLabel('Hora').inputValue()).toBe('14:15');
  await ventana(p).locator('select').nth(1).selectOption({ label: 'Inés' });
  await ventana(p).getByLabel('Nombre de la clienta').fill('Berta Soler');
  await ventana(p).getByLabel('Teléfono').fill('+34611222334');
  await ventana(p).getByLabel('Email, para su confirmación').fill('berta2@example.com');
  await bienPuesta(p);
  await foto(p, 'semana-nueva');
  await ventana(p).getByRole('button', { name: 'Guardar cita' }).click();
  await p.getByRole('button', { name: /^14:15 Berta Soler.*Inés/ }).waitFor(ESPERA);
  expect(await semana.isVisible()).toBe(true);

  // A la hora de una cita queda sitio al lado para otra, con quien esté libre.
  await p.getByRole('button', { name: 'Nueva cita el martes, 15 de octubre desde las 09:00' }).click({ position: { x: (await p.locator(`[data-dia="${DIA}"]`).boundingBox())!.width - 8, y: HORA * 3.2 } });
  await ventana(p).waitFor(ESPERA);
  expect(await ventana(p).getByLabel('Hora').inputValue()).toBe('12:00');
  expect(await ventana(p).getByLabel('Con').locator('option:checked').innerText()).not.toBe('Única');
  await p.keyboard.press('Escape');

  // Con teclado, y en un día lejano: Intro en el hueco abre la primera hora libre.
  await p.locator('input[type=date]').first().fill('2031-03-12');
  const lejos = p.getByRole('button', { name: /^Nueva cita el miércoles, 12 de marzo.* desde las 09:00/ });
  await lejos.press('Enter');
  await ventana(p).waitFor(ESPERA);
  expect([await ventana(p).getByLabel('Día').inputValue(), await ventana(p).getByLabel('Hora').inputValue()]).toEqual(['2031-03-12', '09:00']);
  expect(await semana.isVisible()).toBe(true);
  await p.context().close();
  expect(errores).toEqual([]);
});

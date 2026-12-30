// =============================================================================
// El acceso al portal (PC-33 a PC-35) — npm run test:e2e
// =============================================================================
// Entrar (contraseña mal, verla, sesión caducada) y la primera vez con el
// enlace: el email fijo, pedir otro código y lo que pasa si algo falla; y la
// contraseña olvidada. Al abrir, Tiqsi sube y suena una vez (PC-33). En
// todos los anchos. Negocio inventado y emails de prueba: sin coste.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type BrowserContextOptions, type Page, type Route } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { hashPassword } from '../../src/portal/password.js';
import { ModeloSimulado } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 10_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const puerto = 5700 + Math.floor(Math.random() * 90);
const CLAVE = 'una-contraseña-larga';
const buzon = new EmailDePrueba({ silencioso: true });
let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
const errores: string[] = [];

async function negocio(): Promise<{ id: string; correo: string; token: string }> {
  const marca = `${puerto}-${Date.now()}`;
  const [b] = await sql<{ id: string }[]>`insert into public.businesses (nombre, slug) values ('Clínica Brisa', ${`test-acceso-${marca}`}) returning id`;
  const correo = `brisa-${marca}@ejemplo.test`;
  return { id: b!.id, correo, token: (await crearInvitacion(sql, b!.id, correo)).token };
}
async function abrir(ruta: string, opciones: BrowserContextOptions = { viewport: { width: 1360, height: 900 } }): Promise<Page> {
  const p = await (await navegador.newContext({ reducedMotion: 'reduce', ...opciones })).newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${servidores.panelUrl}/portal/#/${ruta}`);
  return p;
}
const foto = (p: Page, n: string) => p.screenshot({ path: join(CAPTURAS, `acceso-${n}.png`), fullPage: true });
const codigo = (correo: string) => buzon.ultimoCodigo(correo)!;
async function cabe(p: Page): Promise<void> {
  for (const width of [320, 390, 768, 1023, 1024, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    expect(await p.evaluate('document.documentElement.scrollWidth - window.innerWidth'), `${width}`).toBeLessThanOrEqual(0);
    expect(await p.evaluate(`[...document.querySelectorAll('main button, main input:not([type=hidden])')].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML)`), `${width}`).toEqual([]);
    expect(await p.locator('.tq-mascota').filter({ visible: true }).count(), `${width}`).toBe(1);
    // La cara, entera: la cúpula no se sale de lo negro por los lados (PC-33).
    const [cupula, negro] = [(await p.locator('header .tq-mascota path').boundingBox())!, (await p.locator('header').boundingBox())!];
    expect(cupula.x >= negro.x && cupula.x + cupula.width <= negro.x + negro.width, `${width}`).toBe(true);
    expect(await p.locator('.tq-logo').filter({ visible: true }).count(), `${width}`).toBe(1);
    expect(await p.getByText('by mazzmkt', { exact: true }).filter({ visible: true }).count(), `${width}`).toBe(1);
    // Una sola escala en el formulario (PC-33): el título, 16 y 14 px; una letra para el título y otra para lo demás.
    const letras = await p.evaluate<string[]>(`[...new Set([...document.querySelectorAll('main *')].filter((e) => e.matches('input:not([type=hidden])') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => { const c = getComputedStyle(e); return (e.tagName === 'H1' ? 'título ' : '') + c.fontSize + ' ' + c.fontFamily.split(',')[0].replaceAll('"', ''); }))].sort()`);
    expect(letras, `${width}`).toEqual(['14px DM Sans', '16px DM Sans', `título ${width >= 1024 ? 34 : 28}px Inter Tight`]);
    // Lo negro, al lado desde 1024 y encima por debajo.
    const [h, m] = [(await p.locator('header').boundingBox())!, (await p.locator('main').boundingBox())!];
    expect(width >= 1024 ? h.x + h.width <= m.x : h.y + h.height <= m.y + 1, `${width}`).toBe(true);
  }
  await p.setViewportSize({ width: 1360, height: 900 });
}

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPortal();
  servidores = await iniciarServidores({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: buzon, apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth: null });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
}, 120_000);
afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  await sql`delete from public.businesses where slug like ${`test-acceso-${puerto}-%`}`;
  await sql.end();
});

it('entrar: ver la contraseña, equivocarse, entrar y volver con la sesión caducada', async () => {
  const n = await negocio();
  const i = await invitacionPorToken(sql, n.token);
  if (!i.ok) throw new Error('invitación');
  await crearCuentaConInvitacion(sql, i.invitacion, await hashPassword(CLAVE));

  const p = await abrir('');
  await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  await foto(p, '1-entrar');
  // «¿Has olvidado tu contraseña?», debajo de «Entrar» (PC-34).
  const [boton, olvidada] = [(await p.getByRole('button', { name: 'Entrar' }).boundingBox())!, (await p.getByRole('link', { name: '¿Has olvidado tu contraseña?' }).boundingBox())!];
  expect(olvidada.y).toBeGreaterThanOrEqual(boton.y + boton.height);
  await cabe(p);
  const clave = p.getByLabel('Contraseña', { exact: true });
  await p.getByLabel('Email').fill(n.correo);
  await clave.fill('no-es-esta-clave');
  await p.getByRole('button', { name: 'Ver la contraseña' }).click();
  expect([await clave.getAttribute('type'), await clave.inputValue()]).toEqual(['text', 'no-es-esta-clave']);
  await p.getByRole('button', { name: 'Ocultar la contraseña' }).click();
  expect(await clave.getAttribute('type')).toBe('password');
  await clave.press('Enter');
  await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toBe('Email o contraseña incorrectos.');
  await foto(p, '2-error');
  // La sesión caduca con dos peticiones a medias: la segunda en fallar no puede borrar el aviso.
  const retenidas: Route[] = [];
  await p.route(/\/api\/portal\/(chats|negocio)$/, (r) => void retenidas.push(r));
  await clave.fill(CLAVE);
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.getByRole('navigation', { name: 'Principal' }).waitFor(ESPERA);
  await p.evaluate(`void (window.location.hash = '#/configuracion')`);
  await expect.poll(() => retenidas.length, ESPERA).toBe(2);
  await sql`delete from portal.sesiones where business_id = ${n.id}`;
  for (const r of retenidas) {
    const llega = p.waitForResponse(r.request().url());
    await r.continue();
    expect((await llega).status()).toBe(401);
  }
  await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  await p.getByLabel('Email').fill(n.correo);
  expect(await p.getByRole('status').filter({ hasText: 'Tu sesión ha caducado' }).isVisible()).toBe(true);
  await foto(p, '3-caducada');
  await p.context().close();
}, 60_000);

it('la primera vez: el email fijo, otro código, contraseñas distintas y dentro', async () => {
  const n = await negocio();
  const p = await abrir(`invitacion/${n.token}`);
  await p.getByRole('heading', { name: 'Bienvenida al portal de Clínica Brisa' }).waitFor(ESPERA);
  const email = p.getByLabel('Tu email');
  await email.press('End');
  await p.keyboard.type('x');
  expect(await email.inputValue()).toBe(n.correo);
  await foto(p, '4-primera-vez');
  await cabe(p);

  const primero = codigo(n.correo);
  await p.getByRole('button', { name: 'Enviar otro código' }).click();
  await p.getByText('Te hemos enviado otro código. El anterior ya no vale.').waitFor(ESPERA);
  const segundo = codigo(n.correo);
  await p.getByLabel('Código que te hemos enviado').fill(segundo);
  await p.getByLabel('Elige tu contraseña').fill(CLAVE);
  await p.getByLabel('Repítela').fill(`${CLAVE}-no`);
  await p.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toBe('Las dos contraseñas no coinciden.');
  await p.getByLabel('Repítela').fill(CLAVE);
  if (primero !== segundo) {
    await p.getByLabel('Código que te hemos enviado').fill(primero);
    await p.getByRole('button', { name: 'Crear mi cuenta' }).click();
    await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toContain('Ese código no es');
    await p.getByLabel('Código que te hemos enviado').fill(segundo);
  }
  await p.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await p.getByRole('dialog', { name: 'Hola, soy Tiqsi' }).waitFor(ESPERA);
  expect((await sql`select 1 from portal.cuentas where business_id = ${n.id} and email = ${n.correo}`).length).toBe(1);
  await p.context().close();

  // El enlace vale una vez: después lleva a entrar.
  const otra = await abrir(`invitacion/${n.token}`);
  await otra.getByRole('heading', { name: 'Este enlace ya no sirve' }).waitFor(ESPERA);
  await otra.getByRole('link', { name: 'entra con tu email y tu contraseña' }).click();
  await otra.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  await otra.context().close();
}, 60_000);

it('la contraseña olvidada: el código al email, una nueva y dentro', async () => {
  const n = await negocio();
  const i = await invitacionPorToken(sql, n.token);
  if (!i.ok) throw new Error('invitación');
  await crearCuentaConInvitacion(sql, i.invitacion, await hashPassword(CLAVE));
  const correos = () => buzon.enviados.filter((e) => e.para === n.correo && e.asunto.startsWith('Cambia tu contraseña'));
  const ultimo = () => /\b\d{6}\b/.exec(correos().at(-1)!.texto)![0];

  const p = await abrir('');
  await p.getByLabel('Email').fill(n.correo);
  await p.getByRole('link', { name: '¿Has olvidado tu contraseña?' }).click();
  await p.getByRole('heading', { name: 'Recupera tu contraseña' }).waitFor(ESPERA);
  // El email ya escrito viene puesto, y no va en la dirección.
  expect(await p.getByLabel('Email').inputValue()).toBe(n.correo);
  expect(p.url()).not.toContain('ejemplo');
  await foto(p, '5-recuperar');
  await cabe(p);
  await p.goBack();
  await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  await p.getByRole('link', { name: '¿Has olvidado tu contraseña?' }).click();

  await p.getByRole('button', { name: 'Enviarme el código' }).click();
  await p.getByRole('heading', { name: 'Elige otra contraseña' }).waitFor(ESPERA);
  await expect.poll(() => correos().length, ESPERA).toBe(1);
  await foto(p, '6-contrasena-nueva');
  await cabe(p);
  await p.getByRole('button', { name: 'Enviar otro código' }).click();
  await p.getByText('Hecho. Usa solo el código del último correo.').waitFor(ESPERA);
  await expect.poll(() => correos().length, ESPERA).toBe(2);

  const codigoDelCorreo = p.getByLabel('Código que te hemos enviado');
  await codigoDelCorreo.fill(ultimo() === '111111' ? '222222' : '111111');
  await p.getByLabel('Contraseña nueva').fill('otra-contraseña-larga');
  await p.getByLabel('Repítela').fill('otra-contraseña-larg');
  await p.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toBe('Las dos contraseñas no coinciden.');
  await p.getByLabel('Repítela').fill('otra-contraseña-larga');
  await p.getByRole('button', { name: 'Guardar y entrar' }).click();
  await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toContain('Ese código no es o ya no vale');
  await codigoDelCorreo.fill(ultimo());
  await p.getByRole('button', { name: 'Guardar y entrar' }).click();
  await p.getByRole('navigation', { name: 'Principal' }).waitFor(ESPERA);
  expect(p.url()).not.toContain('recuperar');
  await p.context().close();

  // Con un email sin cuenta se ve exactamente lo mismo, en el móvil.
  const m = await abrir('recuperar', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.getByLabel('Email').fill('nadie@ejemplo.test');
  await foto(m, 'movil-recuperar');
  await m.getByRole('button', { name: 'Enviarme el código' }).tap();
  await m.getByRole('heading', { name: 'Elige otra contraseña' }).waitFor(ESPERA);
  await foto(m, 'movil-contrasena-nueva');
  await m.context().close();
}, 60_000);

it('si no se puede abrir o hay demasiados códigos, no dice que el enlace no sirve', async () => {
  const n = await negocio();
  const p = await abrir(`invitacion/${n.token}`, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pedir = p.getByRole('button', { name: 'Enviar otro código' });
  await pedir.waitFor(ESPERA);
  await foto(p, 'movil-primera-vez');
  // Hasta cinco por hora, contando el de abrir el enlace.
  for (let i = 0; i < 4; i++) {
    const antes = buzon.enviados.length;
    await pedir.tap();
    await expect.poll(() => buzon.enviados.length, ESPERA).toBe(antes + 1);
    await pedir.waitFor(ESPERA);
  }
  await pedir.tap();
  await expect.poll(() => p.getByRole('alert').textContent(), ESPERA).toContain('Te hemos mandado varios códigos ya');
  await p.reload();
  await p.getByRole('heading', { name: 'No hemos podido abrir tu enlace' }).waitFor(ESPERA);
  await foto(p, 'movil-fallo');
  await sql`update portal.codigos set created_at = created_at - interval '2 hours' where business_id = ${n.id}`;
  await p.getByRole('button', { name: 'Volver a intentarlo' }).tap();
  await pedir.waitFor(ESPERA);

  await p.route('**/api/portal/invitacion', (r) => r.abort(), { times: 1 });
  await p.reload();
  await p.getByText('No hay conexión.').waitFor(ESPERA);
  await p.evaluate(`void (window.location.hash = '#/')`);
  await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  await foto(p, 'movil-entrar');
  await p.context().close();
  expect(errores).toEqual([]);
}, 60_000);

it('al abrir, Tiqsi sube, suena al llegar y no se repite; con «menos movimiento», ya está en su sitio (PC-33)', async () => {
  const MASCOTA = `document.querySelector('header .tq-mascota')`;
  /** Dónde está la campana y cuánto se puede desplazar la página. */
  const medir = (p: Page) => p.evaluate(`(() => {
    const [c, h, d] = [${MASCOTA}.querySelector('path').getBoundingClientRect(), document.querySelector('header').getBoundingClientRect(), document.documentElement];
    const boton = ${MASCOTA}.querySelector('.tq-timbre__boton').getBoundingClientRect();
    const f = document.querySelector('main form').getBoundingClientRect();
    return { campana: [c.x, c.y, c.width, c.height].map(Math.round), fuera: boton.top >= h.bottom, pagina: [d.scrollWidth, d.scrollHeight, h.height, f.x, f.y].map(Math.round) };
  })()`) as Promise<{ campana: number[]; fuera: boolean; pagina: number[] }>;

  for (const [nombre, opciones] of [
    ['ordenador', { viewport: { width: 1360, height: 900 } }],
    ['tableta', { viewport: { width: 768, height: 1024 } }],
    ['movil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ] as [string, BrowserContextOptions][]) {
    const quieta = await abrir('', opciones);
    await quieta.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
    expect(await quieta.evaluate(`${MASCOTA}.getAnimations({ subtree: true }).length`), nombre).toBe(0);
    const enSuSitio = await medir(quieta);
    expect(enSuSitio.fuera, nombre).toBe(false);
    await quieta.context().close();

    const p = await abrir('', { ...opciones, reducedMotion: 'no-preference' });
    await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
    // Primero sube y, cuando ha llegado, suena con la animación del Inicio.
    const tiempos = await p.evaluate(`Object.fromEntries((window.pasos = ${MASCOTA}.getAnimations({ subtree: true })).map((a) => [a.animationName, [a.effect.getTiming().delay, a.effect.getComputedTiming().endTime]]))`) as Record<string, [number, number]>;
    expect(Object.keys(tiempos).sort(), nombre).toEqual(['tq-sube', 'tq-timbre', 'tq-timbre-boton']);
    expect(tiempos['tq-timbre']![0], nombre).toBe(tiempos['tq-sube']![1]);
    expect(tiempos['tq-timbre-boton']![0], nombre).toBe(tiempos['tq-sube']![1]);
    // Se para y se recorre a mano: así no depende de lo rápido que vaya la máquina.
    for (const ms of [0, 200, 350, 850, 910, 1000, 1660, 2350]) {
      await p.evaluate(`for (const a of window.pasos) { a.pause(); a.currentTime = ${ms}; }`);
      const ahora = await medir(p);
      expect(ahora.pagina, `${nombre} ${ms}`).toEqual(enSuSitio.pagina);
      expect(ahora.fuera, `${nombre} ${ms}`).toBe(ms === 0);
      if (ms === 850 || ms === 2350) expect(ahora.campana, `${nombre} ${ms}`).toEqual(enSuSitio.campana);
      if (ms === 910) expect(ahora.campana, `${nombre} ${ms}`).not.toEqual(enSuSitio.campana);
      await p.screenshot({ path: join(CAPTURAS, `acceso-sube-${nombre}-${String(ms).padStart(4, '0')}.png`) });
    }
    await p.context().close();
  }

  // A su ritmo: el formulario se usa mientras sube, y nada de lo que se hace después la repite.
  const p = await (await navegador.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: 'no-preference' })).newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.addInitScript(`window.empezadas = []; document.addEventListener('animationstart', (e) => { if (e.target.closest('.tq-mascota')) window.empezadas.push(e.animationName); }, true);`);
  await p.goto(`${servidores.panelUrl}/portal/`);
  const empezadas = async () => ((await p.evaluate('window.empezadas')) as string[]).sort();
  const UNA_VEZ = ['tq-sube', 'tq-timbre', 'tq-timbre-boton'];
  await p.getByLabel('Email').fill('nadie@ejemplo.test');
  await expect.poll(empezadas, ESPERA).toEqual(UNA_VEZ);
  const clave = p.getByLabel('Contraseña', { exact: true });
  await clave.fill('no-es-esta-clave');
  await p.getByRole('button', { name: 'Ver la contraseña' }).click();
  await clave.press('Enter');
  await p.getByRole('alert').waitFor(ESPERA);
  await p.getByRole('link', { name: '¿Has olvidado tu contraseña?' }).click();
  await p.getByRole('heading', { name: 'Recupera tu contraseña' }).waitFor(ESPERA);
  expect(await p.evaluate(`${MASCOTA}.getAnimations({ subtree: true }).length`)).toBe(0);
  await p.getByRole('link', { name: 'Volver a entrar' }).click();
  await p.getByRole('heading', { name: 'Hola de nuevo' }).waitFor(ESPERA);
  expect(await p.evaluate(`${MASCOTA}.getAnimations({ subtree: true }).length`)).toBe(0);
  expect(await empezadas()).toEqual(UNA_VEZ);
  // Al recargar, otra vez.
  await p.reload();
  await expect.poll(empezadas, ESPERA).toEqual(UNA_VEZ);
  await p.context().close();
  expect(errores).toEqual([]);
}, 60_000);

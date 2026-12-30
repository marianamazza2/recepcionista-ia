// =============================================================================
// El portal nuevo, puesto a prueba (PC-24 a PC-29) — npm run test:e2e
// =============================================================================
// Lo del plan de _specs/portal-rediseno.md que no se ve en un recorrido normal:
// cada ajuste de Configuración uno a uno contra la base (18), todos los anchos
// de pantalla y el zoom (28, 29), solo con el teclado, contraste y tamaño de lo
// que se toca (28; accesibilidad), la API que falla (30), el menú del móvil
// (27, 35), el teclado del móvil abierto (36) y dos clientes con marcas
// distintas (23, 24). Negocios inventados y modelo simulado: sin coste.
// =============================================================================

import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { createSql } from '../../src/db/client.js';
import { abrirSesion, crearCuentaConInvitacion, crearInvitacion, invitacionPorToken } from '../../src/db/portal.js';
import { construirPortal } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { createTestBusiness } from '../helpers/fixtures.js';
import { ModeloSimulado, texto } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const ESPERA = { timeout: 10_000 };
const CAPTURAS = process.env.PORTAL_CAPTURAS ?? join(tmpdir(), 'recepcionista-portal-e2e');
const PC = { width: 1280, height: 900 };
const MOVIL = { width: 390, height: 844 };
const puerto = 5400 + Math.floor(Math.random() * 90);
const PANTALLAS = ['inicio', 'agenda', 'asistente', 'configuracion', 'configuracion/negocio', 'configuracion/equipo', 'configuracion/sabe', 'configuracion/web', 'privacidad'];

let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let A: string;
let B: string;
const sesiones: Record<string, string> = {};
const errores: string[] = [];

async function preparar(slug: string, color: string): Promise<string> {
  const { businessId } = await createTestBusiness(sql, slug);
  await sql`update public.businesses set widget_color = ${color}, telefono_humano = '+34910000123', direccion = 'Calle Inventada 1' where id = ${businessId}`;
  await sql`insert into portal.alta (business_id, secciones_hechas, terminada_at) values (${businessId}, '{negocio,servicios,profesionales,horario,reglas}', now()) on conflict (business_id) do update set terminada_at = now()`;
  const { token } = await crearInvitacion(sql, businessId, `${slug}-${Date.now()}@ejemplo.test`);
  const i = await invitacionPorToken(sql, token);
  if (!i.ok) throw new Error('invitación');
  const c = (await crearCuentaConInvitacion(sql, i.invitacion, 'x'))!;
  await sql`update portal.cuentas set guia_entrada_at = now(), guia_portal_at = now() where id = ${c.id}`;
  sesiones[businessId] = await abrirSesion(sql, c);
  return businessId;
}

async function abrir(id: string, viewport: { width: number; height: number }, ruta = 'inicio'): Promise<Page> {
  const sessionToken = sesiones[id]!;
  const yo = (await (await fetch(`${servidores.panelUrl}/api/portal/yo`, { headers: { authorization: `Bearer ${sessionToken}` } })).json()) as object;
  const ctx = await navegador.newContext({ viewport, reducedMotion: 'reduce' });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('salio')) sessionStorage.setItem('recepcionista-portal:sesion', s); }, JSON.stringify({ sessionToken, ...yo }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await ir(p, ruta);
  return p;
}
async function ir(p: Page, ruta: string): Promise<void> {
  await p.goto(`${servidores.panelUrl}/portal/#/${ruta}`);
  await p.locator('main :is(h1, [aria-label="Sugerencias"]), header h1').filter({ visible: true }).first().waitFor(ESPERA);
  // Cambiar de pantalla no recarga la página: «networkidle» ya pasó. Se espera a que no quede nada cargando.
  await p.waitForTimeout(150);
  await p.waitForFunction(`!/Cargando/.test(document.body.innerText) && !document.querySelector('[aria-busy=true]')`, undefined, ESPERA);
}
const negocio = async (id: string) => (await sql<Record<string, unknown>[]>`select * from public.businesses where id = ${id}`)[0]!;

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPortal();
  servidores = await iniciarServidores({ sql, model: new ModeloSimulado([texto('Dime qué quieres cambiar.')]), settings: AJUSTES_DE_SERIE, email: new EmailDePrueba({ silencioso: true }), apiPort: puerto, demoPort: puerto + 100, panelPort: puerto + 300, auth: null });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
  [A, B] = [await preparar(`test-aceptacion-a-${puerto}`, '#b3123f'), await preparar(`test-aceptacion-b-${puerto}`, '#0b7a4b')];
}, 120_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  for (const id of [A, B]) if (id) await sql`delete from public.businesses where id = ${id}`;
  await sql.end();
});

describe('18. cada ajuste de Configuración se guarda', () => {
  const guardar = async (p: Page, id: string, boton = 'Guardar') => {
    const s = p.locator(`#${id}`);
    await s.getByRole('button', { name: boton, exact: true }).last().click();
    await expect.poll(() => s.getByRole('status').first().textContent(), ESPERA).toBe('Guardado');
  };

  it('Tu negocio: datos, un servicio entero y las reglas', async () => {
    const p = await abrir(A, PC, 'configuracion/negocio');
    const d = p.locator('#datos');
    await d.getByLabel('Nombre').fill('Clínica Cambiada');
    await d.getByLabel('Dirección').fill('Calle Nueva 9');
    await d.getByLabel('Teléfono').fill('+34 930 555 011');
    await d.getByLabel('Sector').fill('Peluquería');
    await d.getByLabel('Zona horaria').selectOption({ label: 'Canarias' });
    await guardar(p, 'datos');
    expect(await negocio(A)).toMatchObject({ nombre: 'Clínica Cambiada', direccion: 'Calle Nueva 9', telefono_humano: '+34930555011', sector: 'Peluquería', timezone: 'Atlantic/Canary' });

    const s = p.locator('#servicios');
    await s.locator('li button').first().click();
    await s.getByLabel('Nombre').fill('Peeling');
    await s.getByLabel('Precio, en euros').fill('62,50');
    await s.getByLabel('Duración, en minutos').fill('50');
    await s.getByLabel('Margen después, en minutos').fill('10');
    await s.getByLabel('Cómo lo explica Tiqsi').fill('Renueva la piel.');
    await s.getByLabel('Tiqsi puede decir el precio').uncheck();
    await guardar(p, 'servicios');
    const [srv] = await sql`select nombre, precio::float as precio, duracion_min, buffer_min, descripcion, precio_visible, activo from public.services where business_id = ${A} order by created_at limit 1`;
    expect(srv).toEqual({ nombre: 'Peeling', precio: 62.5, duracion_min: 50, buffer_min: 10, descripcion: 'Renueva la piel.', precio_visible: false, activo: true });
    await s.getByRole('button', { name: 'Dejar de ofrecerlo' }).click();
    await s.getByRole('button', { name: 'Volver a ofrecerlo' }).waitFor(ESPERA);
    expect((await sql`select activo from public.services where business_id = ${A} order by created_at limit 1`)[0]!.activo).toBe(false);
    await s.getByRole('button', { name: 'Volver a ofrecerlo' }).click();
    await s.getByRole('button', { name: 'Dejar de ofrecerlo' }).waitFor(ESPERA);

    const r = p.locator('#reglas');
    await r.getByLabel('Horas de antelación para reservar').fill('3');
    await r.getByLabel('Cada cuántos minutos se ofrece una hora').fill('20');
    await r.getByLabel('Horas del plazo de cancelación').fill('48');
    const otraAsignacion = r.getByRole('group', { name: 'Si la clienta no pide a nadie' }).locator('[aria-pressed=false]');
    await otraAsignacion.click();
    await r.getByRole('button', { name: 'Pasa a tu equipo' }).click();
    await r.getByLabel('Tu política, tal cual la explica Tiqsi').fill('Avisa dos días antes.');
    const antes = await negocio(A);
    await r.getByRole('checkbox').click();
    await guardar(p, 'reglas');
    const ahora = await negocio(A);
    expect(ahora).toMatchObject({ antelacion_min_horas: 3, intervalo_huecos_min: 20, cancelacion_plazo_horas: 48, cancelacion_modo: 'bloquear', politica_cancelacion: 'Avisa dos días antes.', margen_dentro_horario: !antes.margen_dentro_horario });
    expect(ahora.asignacion_profesional).not.toBe(antes.asignacion_profesional);
    await p.context().close();
  });

  it('Equipo: la pausa, qué hace, su nombre, un día extra, y alguien que se va y vuelve', async () => {
    const p = await abrir(A, PC, 'configuracion/equipo/horario');
    const h = p.locator('#horario');
    for (const [k, v] of [['desde', '09:00'], ['hasta', '20:00']] as const) await h.getByLabel(`Lunes, ${k}`).fill(v);
    await h.getByRole('button', { name: 'Copiar un día a otros' }).click();
    await h.getByRole('button', { name: 'De lunes a viernes' }).click();
    await h.getByRole('button', { name: 'Copiar', exact: true }).click();
    for (const d of ['sábado', 'domingo']) await h.getByRole('button', { name: `Cerrar el ${d}` }).click();
    await h.getByRole('button', { name: 'Añadir una pausa' }).click();
    await guardar(p, 'horario', 'Guardar horario');
    const tramos = await sql`select weekday, to_char(hora_apertura,'HH24:MI') as de, to_char(hora_cierre,'HH24:MI') as a from public.business_hours where business_id = ${A} and staff_id is null order by weekday, hora_apertura`;
    expect(tramos).toHaveLength(10);
    expect(tramos.slice(0, 2)).toEqual([{ weekday: 1, de: '09:00', a: '14:00' }, { weekday: 1, de: '16:00', a: '20:00' }]);

    await ir(p, 'configuracion/equipo');
    const q = p.locator('#hace');
    const servicio = q.getByRole('button', { name: 'Peeling' });
    expect(await servicio.getAttribute('aria-pressed')).toBe('true');
    await servicio.click();
    await expect.poll(() => servicio.getAttribute('aria-pressed'), ESPERA).toBe('false');
    expect(await sql`select 1 from public.staff_services where business_id = ${A}`).toHaveLength(0);
    await servicio.click();
    await expect.poll(() => servicio.getAttribute('aria-pressed'), ESPERA).toBe('true');
    await q.getByRole('button', { name: 'Cambiar su nombre' }).click();
    await q.getByLabel('Nombre').fill('Núria');
    await q.getByRole('button', { name: 'Guardar' }).click();
    await p.getByRole('heading', { name: 'Horario de Núria' }).waitFor(ESPERA);

    const e = p.locator('#especiales');
    await e.getByRole('button', { name: 'Añadir un día' }).click();
    await e.getByRole('button', { name: 'Alguien trabaja un día extra' }).click();
    await e.getByLabel('Día', { exact: true }).fill('2031-02-08');
    await e.getByLabel('De', { exact: true }).fill('10:00');
    await e.getByLabel('A', { exact: true }).fill('14:00');
    await e.getByRole('button', { name: 'Añadir', exact: true }).click();
    await e.getByText('Núria trabaja de 10 a 14').waitFor(ESPERA);
    await e.getByRole('button', { name: /^Borrar: Sáb 8 feb/ }).click();
    await expect.poll(() => e.getByText('Núria trabaja de 10 a 14').count(), ESPERA).toBe(0);

    await q.getByRole('button', { name: 'Ya no trabaja aquí' }).click();
    await q.getByRole('alertdialog').getByRole('button', { name: 'Ya no trabaja aquí' }).click();
    await p.getByText('Ya no trabajan aquí (1)').click();
    await p.getByRole('button', { name: 'Vuelve a trabajar aquí' }).click();
    await expect.poll(async () => (await sql`select nombre, activo from public.staff where business_id = ${A}`)[0], ESPERA).toEqual({ nombre: 'Núria', activo: true });
    await p.context().close();
  });

  it('Lo que sabe y la web: preguntas, un texto, tono, chat y recordatorios', async () => {
    const p = await abrir(A, PC, 'configuracion/sabe');
    const q = p.locator('#preguntas');
    await q.getByRole('button', { name: 'Añadir' }).click();
    await q.getByLabel('Pregunta', { exact: true }).fill('¿Hay aparcamiento?');
    await q.getByLabel('Respuesta').fill('Sí, al lado.');
    await q.getByRole('group', { name: 'Pregunta nueva' }).getByRole('button', { name: 'Añadir' }).click();
    await q.getByRole('button', { name: /^¿Hay aparcamiento\?/ }).click();
    await q.getByLabel('Respuesta').fill('Sí, en la plaza.');
    await guardar(p, 'preguntas');
    expect((await sql`select contenido_raw from public.knowledge_docs where business_id = ${A} and tipo = 'faq'`)[0]!.contenido_raw).toBe('Sí, en la plaza.');
    await q.getByRole('button', { name: 'Borrar' }).click();
    await expect.poll(() => q.getByRole('button', { name: /aparcamiento/ }).count(), ESPERA).toBe(0);

    const t = p.locator('#habla');
    await t.getByLabel('Tono').fill('Alegre');
    await t.getByLabel('Saludo del chat').fill('¡Hola! Soy la asistente virtual IA de la clínica.');
    await guardar(p, 'habla');
    // Comparte guardado con los datos del local: no los pisa.
    expect(await negocio(A)).toMatchObject({ tono_de_voz: 'Alegre', mensaje_bienvenida: '¡Hola! Soy la asistente virtual IA de la clínica.', nombre: 'Clínica Cambiada', direccion: 'Calle Nueva 9' });

    await ir(p, 'configuracion/web');
    const c = p.locator('#chat');
    await c.getByLabel('Código del color').fill('#112233');
    await c.getByLabel('Webs donde aparece, una por línea').fill('clinica.example\nwww.clinica.example');
    await c.getByLabel('Enlace a tu política de privacidad').fill('https://clinica.example/privacidad');
    await guardar(p, 'chat');
    expect(await negocio(A)).toMatchObject({ widget_color: '#112233', widget_dominios: ['clinica.example', 'www.clinica.example'], privacidad_url: 'https://clinica.example/privacidad' });

    const r = p.locator('#recordatorios');
    await r.getByLabel('Horas antes de la cita').fill('36');
    await r.getByLabel('Email de tu negocio').fill('hola@clinica.example');
    await guardar(p, 'recordatorios');
    expect(await negocio(A)).toMatchObject({ recordatorio_horas: 36, email_negocio: 'hola@clinica.example' });
    await r.getByLabel('Mandar un email antes de cada cita').uncheck();
    await guardar(p, 'recordatorios');
    // Y la portada lo dice.
    await ir(p, 'configuracion');
    const portada = (await p.locator('main').textContent())!;
    for (const x of ['Calle Nueva 9', 'Se cancela hasta 48 horas antes', 'Lunes a viernes de 9 a 14 y de 16 a 20', 'Alegre', 'clinica.example', 'Apagados']) expect(portada).toContain(x);
    await p.context().close();
  });
});

describe('28 y 29. en cualquier pantalla y sin ratón', () => {
  /** Lo que se sale por la derecha, quitando lo que tiene su propio desplazamiento. */
  const seSale = (p: Page) => p.evaluate(`(() => {
    const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > w) return ['la página: ' + document.documentElement.scrollWidth];
    return [...document.querySelectorAll('main *')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || r.right <= w + 1) return false;
      for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowX) && x.tagName !== 'MAIN') return false;
      return true;
    }).slice(0, 3).map((e) => e.tagName + '.' + e.className + ' ' + (e.textContent || '').slice(0, 30));
  })()`) as Promise<string[]>;

  it('nada se mueve de lado de 320 a 1920, ni con el zoom al 200 %', async () => {
    const p = await abrir(A, PC);
    const mal: string[] = [];
    for (const ruta of PANTALLAS) {
      await ir(p, ruta);
      // 640 de ancho es una pantalla de 1280 con el zoom al 200 %.
      for (const [width, height] of [[320, 568], [390, 844], [640, 450], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]] as const) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(80);
        if (width < 768) for (let i = 0; i < (await p.locator('.tq-seccion h2 button').count()); i++) { const b = p.locator('.tq-seccion h2 button').nth(i); if ((await b.getAttribute('aria-expanded')) === 'false') await b.click(); mal.push(...(await seSale(p)).map((x) => `${ruta} ${width}: ${x}`)); }
        mal.push(...(await seSale(p)).map((x) => `${ruta} ${width}: ${x}`));
      }
      await p.setViewportSize(PC);
    }
    expect([...new Set(mal)]).toEqual([]);
    await p.context().close();
  }, 120_000);

  it('en el móvil, todo lo que se toca mide al menos 44 px', async () => {
    const p = await abrir(A, MOVIL);
    const mal: string[] = [];
    for (const ruta of PANTALLAS) {
      await ir(p, ruta);
      const plegadas = await p.locator('.tq-seccion h2 button').count();
      for (let i = 0; i < Math.max(1, plegadas); i++) {
        if (plegadas) await p.locator('.tq-seccion h2 button').nth(i).click(); // ninguna viene abierta
        // Los enlaces dentro de una frase no cuentan (WCAG 2.5.8), ni la casilla: se toca su línea entera.
        mal.push(...((await p.evaluate(`[...document.querySelectorAll('main :is(a,button,input,select,textarea,summary,[role=button])')].filter((e) => {
          const r = e.getBoundingClientRect(); const c = e.closest('label') ?? e;
          if (!r.width || !r.height || getComputedStyle(e).opacity === '0') return false;
          if (e.closest('p') && /^(A|BUTTON)$/.test(e.tagName)) return false;
          return Math.max(r.height, e.type === 'checkbox' ? c.getBoundingClientRect().height : 0) < 43.5;
        }).map((e) => e.tagName + ' ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().height))`)) as string[]).map((x) => `${ruta}: ${x}`));
      }
    }
    expect([...new Set(mal)]).toEqual([]);
    await p.context().close();
  }, 90_000);

  it('con el tabulador se llega a todo, y siempre se ve dónde se está', async () => {
    const p = await abrir(A, PC);
    for (const ruta of PANTALLAS) {
      await ir(p, ruta);
      const total = (await p.evaluate(`(() => { const v = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex="0"]')].filter((e) => !e.disabled && e.tabIndex >= 0 && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]')); v.forEach((e) => (e.dataset.parada = '1')); return v.length; })()`)) as number;
      expect(total, ruta).toBeGreaterThan(4);
      const sinMarca: string[] = [];
      for (let i = 0; i < total * 3 + 20; i++) {
        await p.keyboard.press('Tab');
        const r = (await p.evaluate(`(() => { const e = document.activeElement; if (!e || e === document.body) return { quedan: document.querySelectorAll('[data-parada]').length, mal: '' }; delete e.dataset.parada; const m = e.closest('.tq-boton--archivo, .tq-escribir') ?? e; const s = getComputedStyle(m); return { quedan: document.querySelectorAll('[data-parada]').length, mal: s.boxShadow === 'none' && (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) ? e.tagName + ' ' + (e.getAttribute('aria-label') || e.textContent || '').slice(0, 40) : '' }; })()`)) as { quedan: number; mal: string };
        if (r.mal) sinMarca.push(r.mal);
        if (r.quedan === 0) break;
      }
      const quedan = await p.evaluate(`[...document.querySelectorAll('[data-parada]')].map((e) => e.tagName + ' ' + (e.getAttribute('aria-label') || e.textContent || e.type || '').slice(0, 40))`);
      expect(quedan, `${ruta}: no se llega`).toEqual([]);
      expect([...new Set(sinMarca)], `${ruta}: sin marca de foco`).toEqual([]);
    }
    await p.context().close();
  }, 120_000);

  it('los textos se leen: contraste AA en todas las pantallas', async () => {
    const p = await abrir(A, PC);
    const mal: string[] = [];
    for (const [tamano, rutas] of [[PC, PANTALLAS], [MOVIL, ['inicio', 'agenda', 'configuracion/negocio']]] as const) {
      await p.setViewportSize(tamano);
      for (const ruta of rutas) {
        await ir(p, ruta);
        mal.push(...((await p.evaluate(`(() => {
          const L = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgb = (s) => { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = s; lienzo.fillRect(0, 0, 1, 1); return [...lienzo.getImageData(0, 0, 1, 1).data]; };
          const sobre = (c, f) => { lienzo.fillStyle = 'rgb(' + f.slice(0, 3).join(',') + ')'; lienzo.fillRect(0, 0, 1, 1); lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1); return [...lienzo.getImageData(0, 0, 1, 1).data].slice(0, 3); };
          const out = [];
          for (const e of document.querySelectorAll('body *')) {
            if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.checkVisibility() || e.closest(':disabled,[aria-disabled=true],.tq-solo-lector,svg,option')) continue;
            let f = null; for (let x = e; x && !f; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] === 255) f = c; }
            f ??= [255, 255, 255]; const s = getComputedStyle(e); const a = L(sobre(s.color, f)); const b = L(f.slice(0, 3));
            const razon = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
            if (razon < (grande ? 3 : 4.5)) out.push(e.textContent.trim().slice(0, 40) + ' ' + razon.toFixed(2));
          }
          for (const e of document.querySelectorAll('input[placeholder],textarea[placeholder]')) {
            if (!e.checkVisibility()) continue;
            let f = null;
            for (let x = e; x && !f; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] === 255) f = c; }
            const a = L(sobre(getComputedStyle(e, '::placeholder').color, f)); const b = L(f.slice(0, 3)); const razon = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            if (getComputedStyle(e, '::placeholder').color === getComputedStyle(e).color) out.push('el ejemplo «' + e.placeholder.slice(0, 30) + '» parece ya escrito');
            if (razon < 4.5) out.push('ejemplo «' + e.placeholder.slice(0, 30) + '» ' + razon.toFixed(2));
          }
          return out;
        })()`)) as string[]).map((x) => `${ruta}: ${x}`));
      }
    }
    expect([...new Set(mal)]).toEqual([]);
    await p.context().close();
  }, 60_000);
});

describe('27, 30, 35 y 36. cuando algo falla, y el móvil', () => {
  it('si el Inicio falla, lo dice con palabras y el resto del portal sigue', async () => {
    const p = await abrir(A, PC, 'configuracion');
    await p.route('**/api/portal/**/inicio*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"interno"}' }));
    await p.route('**/api/portal/inicio*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"interno"}' }));
    await p.getByRole('link', { name: 'Inicio', exact: true }).click();
    await p.getByRole('alert').first().waitFor(ESPERA);
    expect(await p.getByRole('alert').first().textContent()).toMatch(/[a-záéíóú]{4,} [a-záéíóú]+/i);
    await p.screenshot({ path: join(CAPTURAS, 'aceptacion-inicio-falla.png') });
    await p.getByRole('link', { name: 'Agenda', exact: true }).click();
    await p.locator('[data-guia="agenda"]').waitFor(ESPERA);
    await p.context().close();
  });

  it('el menú del móvil se cierra con la cruz, con Esc y con la flecha de volver, sin moverse de sitio; y desde ahí se sale', async () => {
    const p = await abrir(A, MOVIL, 'configuracion');
    await ir(p, 'agenda');
    const abrirMenu = () => p.getByRole('button', { name: 'Abrir el menú' }).click();
    const cerrado = () => expect.poll(() => p.getByRole('button', { name: 'Cerrar el menú' }).count(), ESPERA).toBe(0);
    for (const cerrar of [() => p.getByRole('button', { name: 'Cerrar el menú' }).click(), () => p.keyboard.press('Escape'), () => p.goBack().then(() => undefined)]) {
      await abrirMenu();
      await p.getByRole('button', { name: 'Cerrar el menú' }).waitFor(ESPERA);
      await cerrar();
      await cerrado();
      expect(p.url()).toMatch(/#\/agenda$/);
    }
    await abrirMenu();
    await p.evaluate(`sessionStorage.setItem('salio', '1')`);
    await p.getByRole('button', { name: /Cerrar sesión|Salir/ }).click();
    await p.getByRole('button', { name: 'Entrar' }).waitFor(ESPERA);
    await p.context().close();
    // Sesión nueva para los demás recorridos: salir la cierra también en el servidor.
    const [c] = await sql<{ id: string }[]>`select id from portal.cuentas where business_id = ${A}`;
    sesiones[A] = await abrirSesion(sql, { id: c!.id, businessId: A } as Parameters<typeof abrirSesion>[1]);
  });

  it('con el teclado del móvil abierto se ven la conversación y la caja', async () => {
    const p = await abrir(A, MOVIL, 'asistente');
    await p.getByLabel('Escribe tu mensaje').fill('Quiero cambiar una cosa');
    await p.getByRole('button', { name: 'Enviar' }).click();
    await p.getByText('Dime qué quieres cambiar.').waitFor(ESPERA);
    // Lo que queda de pantalla con el teclado abierto.
    await p.setViewportSize({ width: 390, height: 430 });
    await p.getByLabel('Escribe tu mensaje').click();
    await p.waitForTimeout(200);
    for (const x of [p.getByLabel('Escribe tu mensaje'), p.getByText('Dime qué quieres cambiar.')]) {
      const r = (await x.boundingBox())!;
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.y + r.height).toBeLessThanOrEqual(430);
    }
    await p.screenshot({ path: join(CAPTURAS, 'aceptacion-teclado-movil.png') });
    await p.context().close();
  });
});

describe('1, 4, 16 y Agenda en el móvil', () => {
  it('con el alta a medias se entra por el Asistente; terminada, por el Inicio; y sin reservas nuevas el recuadro cuenta la semana', async () => {
    await sql`update portal.alta set terminada_at = null, secciones_hechas = '{negocio}' where business_id = ${B}`;
    let p = await abrir(B, PC, '');
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/(asistente|chat)/);
    await p.context().close();
    await sql`update portal.alta set terminada_at = now(), secciones_hechas = '{negocio,servicios,profesionales,horario,reglas}' where business_id = ${B}`;
    p = await abrir(B, PC, '');
    await expect.poll(() => p.url(), ESPERA).toMatch(/#\/inicio$/);
    const banda = p.getByRole('region', { name: 'Lo que ha hecho Tiqsi' });
    await banda.waitFor(ESPERA);
    expect(await banda.textContent()).toContain('Esta semana');
    await p.context().close();
  });

  it('el domingo cerrado no sale; con alguien de turno extra, sí. En el móvil, la misma rejilla, de todas o de quien se elija', async () => {
    // Dos personas, y Núria trabaja un domingo suelto. Semana del 14 al 20 de octubre de 2030.
    const [n] = await sql<{ id: string }[]>`select id from public.staff where business_id = ${B} limit 1`;
    await sql`insert into public.staff (business_id, nombre) values (${B}, 'Olga')`;
    await sql`delete from public.business_hours where business_id = ${B}`;
    await sql`insert into public.business_hours (business_id, weekday, hora_apertura, hora_cierre) select ${B}, d, '09:00', '18:00' from generate_series(1, 5) d`;
    const semana = async (p: Page) => {
      await ir(p, 'agenda');
      await p.locator('input[type=date]').first().fill('2030-10-16');
      await p.getByRole('button', { name: 'Semana', exact: true }).click();
      await p.getByRole('button', { name: /^Ver el miércoles/ }).waitFor(ESPERA);
      return p.getByRole('button', { name: /^Ver el domingo/ }).count();
    };
    const p = await abrir(B, PC, 'agenda');
    expect(await semana(p)).toBe(0);
    await sql`insert into public.staff_turnos_sueltos (business_id, staff_id, fecha, hora_apertura, hora_cierre) values (${B}, ${n!.id}, '2030-10-20', '10:00', '14:00')`;
    await p.reload();
    expect(await semana(p)).toBe(1);
    await p.context().close();

    const m = await abrir(B, MOVIL, 'agenda');
    await m.locator('input[type=date]').first().fill('2030-10-20');
    const hueco = m.getByRole('button', { name: /^Nueva cita con .* a las 10:00/ });
    await hueco.waitFor(ESPERA);
    // Una columna por persona; al elegir a una, solo la suya.
    expect(await m.locator('[data-persona]').count()).toBe(2);
    await m.getByRole('button', { name: /^Filtrar por persona/ }).click();
    const casillas = m.getByRole('dialog', { name: 'Filtrar por persona' });
    await casillas.getByRole('checkbox').nth(1).check();
    await casillas.getByRole('button', { name: 'Aplicar' }).click();
    await expect.poll(() => m.locator('[data-persona]').count(), ESPERA).toBe(1);
    await hueco.click();
    await m.getByRole('button', { name: 'Cerrar', exact: true }).waitFor(ESPERA);
    await m.context().close();
  });
});

it('23 y 24. dos clientes con marcas distintas ven el mismo portal; su color solo sale en la vista previa del chat', async () => {
  const colores = async (id: string) => {
    const p = await abrir(id, PC);
    const r: Record<string, string[]> = {};
    for (const ruta of PANTALLAS) {
      await ir(p, ruta);
      r[ruta] = (await p.evaluate(`[...new Set([...document.querySelectorAll('body *')].filter((e) => !e.closest('[aria-label="Así se ve el chat en tu web"]') && e.type !== 'color').flatMap((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.borderTopColor]; }))].sort()`)) as string[];
      if (ruta === 'configuracion/web') expect(await p.getByRole('img', { name: 'Así se ve el chat en tu web' }).evaluate((e) => (e as unknown as { innerHTML: string }).innerHTML)).toMatch(id === A ? /rgb\((17, 34, 51|179, 18, 63)\)/ : /rgb\(11, 122, 75\)/);
    }
    await ir(p, 'configuracion/web');
    await p.screenshot({ path: join(CAPTURAS, `aceptacion-cliente-${id === A ? 'a' : 'b'}.png`) });
    await p.context().close();
    return r;
  };
  const [a, b] = [await colores(A), await colores(B)];
  const todos = [...new Set(Object.values(a).concat(Object.values(b)).flat())];
  for (const suyo of ['rgb(17, 34, 51)', 'rgb(11, 122, 75)', 'rgb(179, 18, 63)']) expect(todos).not.toContain(suyo);
  // Mismos fondos en la misma pantalla (los datos de cada uno cambian lo escrito, no el aspecto).
  expect(a['configuracion/negocio']).toEqual(b['configuracion/negocio']);
}, 60_000);

it('sin errores en la página', () => expect(errores).toEqual([]));

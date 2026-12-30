// =============================================================================
// El panel interno en el navegador (Fase 4 · 4.8) — npm run test:e2e
//
// Lo que haría Mariana: entrar, dar de alta un negocio mínimo solo con el
// panel (servicio, profesional, horario copiado a los días laborables, un
// horario propio fuera del local con su aviso de PI-18, un día que no trabaja
// (PI-19), teléfono, dominio y un
// logo grande que el panel reduce solo, PI-10), activarlo, abrir la web de prueba con su
// widget y reservar (modelo SIMULADO, sin coste), y verlo en el visor y en la
// agenda, donde además se carga una cita a mano a una hora fuera de la rejilla.
//
// Cuentas con el proveedor falso (sin Supabase Auth). El negocio y la persona
// del panel se borran al terminar. Caso 15: un archivo renombrado no sustituye
// un logo válido, aunque pese menos de 150 KB.
// =============================================================================

import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmailDePrueba } from '../../src/adapters/email/prueba.js';
import { AJUSTES_DE_SERIE } from '../../src/core/agent.js';
import { localToUtc } from '../../src/core/time.js';
import { createSql } from '../../src/db/client.js';
import { guardarPersonaPanel } from '../../src/db/personas.js';
import { construirPanel } from '../../src/dev/panel-build.js';
import { iniciarServidores } from '../../src/dev/server.js';
import { AuthFalsa } from '../helpers/auth-falsa.js';
import { telefonoDeTest } from '../helpers/fixtures.js';
import { herramientas, ModeloSimulado, texto } from '../helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 6 });
const AHORA = localToUtc('2030-10-14', '10:00', 'Europe/Madrid');
const EMAIL = `e2e-panel-${Date.now()}@example.test`;
const PASSWORD = 'contraseña-del-e2e';
const NOMBRE = `Peluquería E2E ${Date.now() % 100000}`;
const telefono = telefonoDeTest();
const auth = new AuthFalsa();
const email = new EmailDePrueba({ silencioso: true });
const ESPERA = { timeout: 30_000 };
/** Capturas para revisar el aspecto a mano (no se comparan). */
const CAPTURAS = process.env.PANEL_CAPTURAS ?? join(tmpdir(), 'recepcionista-panel-e2e');

const modelo = new ModeloSimulado([
  texto('El martes 15 tengo a las 10:00 con Nora. ¿Te la reservo? Dime tu nombre y tu email.'),
  herramientas({ name: 'identificar_cliente', input: { email: 'clienta.panel@example.com', telefono, nombre: 'Clienta Panel' } }),
  herramientas({ name: 'crear_reserva', input: { servicio: 'Corte', fecha: '2030-10-15', hora: '10:00', profesional: 'Nora' } }),
  texto('¡Hecho! Tienes cita el martes 15 de octubre a las 10:00 con Nora.'),
]);

let servidores: Awaited<ReturnType<typeof iniciarServidores>>;
let navegador: Browser;
let panel: Page;
let userId: string;
let negocioId: string | null = null;
const puerto = 3800 + Math.floor(Math.random() * 50);

/** Un PNG de ruido (no se comprime): pesa bastante más de 150 KB. */
function pngGrande(lado = 360): Buffer {
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(datos.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(t));
    return Buffer.concat([len, t, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lado, 0);
  ihdr.writeUInt32BE(lado, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 2; // RGB
  const filas = Buffer.alloc(lado * (lado * 3 + 1));
  for (let i = 0; i < filas.length; i++) filas[i] = i % (lado * 3 + 1) === 0 ? 0 : Math.floor(Math.random() * 256);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}

beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  await construirPanel();
  userId = auth.crearUsuario(EMAIL, PASSWORD);
  await guardarPersonaPanel(sql, userId, EMAIL);
  servidores = await iniciarServidores({
    sql,
    model: modelo,
    settings: { ...AJUSTES_DE_SERIE, limits: { maxVueltas: 4, maxTokensConversacion: 1_000_000 } },
    email,
    apiPort: puerto,
    demoPort: puerto + 100,
    // Panel en 4100–4149: fuera de 4045, que Chrome bloquea (ERR_UNSAFE_PORT), y
    // de los 4310–4312 de `npm run dev`.
    panelPort: puerto + 300,
    auth,
    now: () => AHORA,
  });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
  panel = await (await navegador.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
}, 120_000);

afterAll(async () => {
  await navegador?.close();
  await servidores?.cerrar();
  if (negocioId) await sql`delete from public.businesses where id = ${negocioId}`;
  await sql`delete from panel.personas where user_id = ${userId}`;
  await sql.end();
});

const seccion = (id: string) => panel.locator(`#${id}`);
/** Desde N.9 el horario y «Qué hace» son de quien esté elegido en la semana. */
const elegir = (quien: string) => seccion('equipo').getByRole('button', { name: new RegExp(`^${quien}`) }).click();

describe('el panel en el navegador', () => {
  it('sin cuenta solo se ve "Entrar"; con una contraseña mala no entra', async () => {
    await panel.goto(`${servidores.panelUrl}/`);
    await expect.poll(() => panel.getByRole('button', { name: 'Entrar' }).isVisible(), ESPERA).toBe(true);
    await panel.getByLabel('Email').fill(EMAIL);
    await panel.getByLabel('Contraseña').fill('mala');
    await panel.getByRole('button', { name: 'Entrar' }).click();
    await expect.poll(() => panel.getByRole('alert').textContent(), ESPERA).toContain('Email o contraseña incorrectos');
  });

  it('entra y da de alta un negocio mínimo solo con el panel', async () => {
    await panel.getByLabel('Contraseña').fill(PASSWORD);
    await panel.getByRole('button', { name: 'Entrar' }).click();
    await panel.getByLabel('Dar de alta un negocio').fill(NOMBRE);
    await panel.getByRole('button', { name: 'Crear' }).click();
    await expect.poll(() => panel.locator('h1').textContent(), ESPERA).toBe(NOMBRE);
    negocioId = /negocios\/([0-9a-f-]{36})/.exec(panel.url())![1]!;
    expect(await seccion('publicar').getByRole('group', { name: 'Falta para activar' }).textContent()).toContain('Un servicio activo');

    await seccion('datos').getByLabel('Teléfono').fill('+34910000777');
    await seccion('datos').getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => seccion('datos').getByRole('status').textContent(), ESPERA).toBe('Guardado');

    await seccion('servicios').getByRole('button', { name: 'Añadir' }).click();
    const nuevo = seccion('servicios').getByRole('group', { name: 'Servicio nuevo' });
    await nuevo.getByLabel('Nombre').fill('Corte');
    await nuevo.getByRole('button', { name: 'Añadir' }).click();
    await expect.poll(() => seccion('servicios').getByRole('button', { name: /^Corte/ }).count(), ESPERA).toBe(1);
    // Caso 27: mientras nadie lo hace, el panel lo marca.
    expect(await seccion('servicios').textContent()).toContain('No lo hace nadie, así que no se ofrece');

    await seccion('equipo').getByRole('button', { name: 'Añadir a alguien' }).click();
    const alguien = seccion('equipo').getByRole('group', { name: 'Alguien nuevo' });
    await alguien.getByLabel('Nombre').fill('Nora');
    await alguien.getByRole('button', { name: 'Corte' }).click();
    await alguien.getByRole('button', { name: 'Añadir' }).click();
    // Al añadirla queda elegida, con su horario debajo.
    await expect.poll(() => panel.getByRole('heading', { name: 'Horario de Nora' }).isVisible(), ESPERA).toBe(true);
    expect(await seccion('servicios').textContent()).not.toContain('No lo hace nadie');

    // Horario del local: horas el martes y "Copiar un día a otros" a los laborables.
    await elegir('El local');
    const horario = seccion('horario');
    await horario.getByRole('group', { name: 'Martes' }).getByRole('button', { name: 'Poner horas' }).click();
    await horario.getByRole('button', { name: 'Copiar un día a otros' }).click();
    const copiar = horario.getByRole('group', { name: 'Copiar un día a otros' });
    await copiar.getByLabel('Copiar el').selectOption({ label: 'Martes' });
    await copiar.getByRole('button', { name: 'De lunes a viernes' }).click();
    await horario.screenshot({ path: join(CAPTURAS, '0-copiar-horario.png') });
    await copiar.getByRole('button', { name: 'Copiar', exact: true }).click();
    await horario.getByRole('button', { name: 'Guardar horario' }).click();
    await expect.poll(() => horario.getByRole('status').textContent(), ESPERA).toBe('Guardado');
    const tramosLocal = await sql<{ weekday: number }[]>`
      select weekday from public.business_hours where business_id = ${negocioId} and staff_id is null order by weekday`;
    expect(tramosLocal.map((t) => t.weekday)).toEqual([1, 2, 3, 4, 5]);

    // PI-18: un horario propio el sábado (el local cierra) avisa antes de guardar.
    await elegir('Nora');
    await horario.getByRole('group', { name: 'Sábado' }).getByRole('button', { name: 'Poner horas' }).click();
    await horario.getByLabel('Sábado, desde').fill('15:00');
    await horario.getByLabel('Sábado, hasta').fill('20:00');
    // PI-19: el viernes Nora no trabaja, aunque el local abra.
    await horario.getByRole('button', { name: 'No trabaja el viernes' }).click();
    expect(await horario.getByRole('group', { name: 'Viernes' }).textContent()).toContain('No trabaja');
    // Visible en pantalla antes de guardar, no solo en la confirmación.
    await expect.poll(() => horario.getByRole('note', { name: 'Aviso de horario' }).textContent(), ESPERA).toContain('Fuera del horario del local: sábado de 15 a 20.');
    const seguro = horario.getByRole('alertdialog', { name: 'Fuera del horario del local' });
    await horario.getByRole('button', { name: 'Guardar horario' }).click();
    await seguro.waitFor(ESPERA);
    expect(await seguro.textContent()).toContain('Nora trabajaría fuera del horario del local: sábado de 15 a 20. ¿Lo guardamos así?');
    await horario.screenshot({ path: join(CAPTURAS, '1-pregunta-pi18.png') });
    await seguro.getByRole('button', { name: 'No', exact: true }).click();
    const sinGuardar = await sql`select 1 from public.business_hours where business_id = ${negocioId} and staff_id is not null`;
    expect(sinGuardar).toHaveLength(0);
    await horario.getByRole('button', { name: 'Guardar horario' }).click();
    await seguro.getByRole('button', { name: 'Sí, guardar' }).click();
    await expect.poll(() => horario.getByRole('status').textContent(), ESPERA).toBe('Guardado');
    const [sabado] = await sql<{ apertura: string; cierre: string }[]>`
      select to_char(hora_apertura, 'HH24:MI') as apertura, to_char(hora_cierre, 'HH24:MI') as cierre
        from public.business_hours where business_id = ${negocioId} and staff_id is not null and weekday = 6`;
    expect(sabado).toEqual({ apertura: '15:00', cierre: '20:00' });
    const libres = await sql<{ weekday: number }[]>`select weekday from public.staff_dias_libres where business_id = ${negocioId}`;
    expect(libres.map((l) => l.weekday)).toEqual([5]);
    // Y sigue visible con lo ya guardado (al volver a la ficha más tarde).
    expect(await horario.getByRole('note', { name: 'Aviso de horario' }).isVisible()).toBe(true);
    await horario.screenshot({ path: join(CAPTURAS, '1-aviso-pi18.png') });
    // Y arriba, en "Publicar", junto a lo que falta: para revisar, sin impedir activar.
    const revisar = panel.getByRole('group', { name: 'Para revisar' });
    await expect.poll(() => revisar.textContent(), ESPERA).toContain('Nora trabaja fuera del horario del local: sábado de 15 a 20');
    await panel.locator('#publicar').screenshot({ path: join(CAPTURAS, '1-publicar.png') });

    await seccion('chat').getByLabel('Webs donde aparece, una por línea').fill('localhost');
    const png = join(CAPTURAS, 'logo-grande.png');
    writeFileSync(png, pngGrande());
    await seccion('chat').locator('input[type=file]').setInputFiles(png);
    await expect.poll(() => seccion('chat').textContent(), ESPERA).toContain('se ha reducido a 256 × 256');
    await seccion('chat').getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => seccion('chat').getByRole('status').textContent(), ESPERA).toBe('Guardado');

    const [b] = await sql<{ logo: string | null }[]>`select widget_logo as logo from public.businesses where id = ${negocioId}`;
    expect(b!.logo).toMatch(/^data:image\/(png|webp);base64,/);
    expect(b!.logo!.length).toBeLessThanOrEqual(200_000);
    await panel.screenshot({ path: join(CAPTURAS, '1-ficha.png'), fullPage: true });
  });

  it('Fase 6: los recordatorios se ajustan en la ficha (con el dominio propio, que solo ve el panel)', async () => {
    const rec = seccion('recordatorios');
    await rec.scrollIntoViewIfNeeded();
    expect(await rec.getByLabel('Mandar un email antes de cada cita').isChecked()).toBe(true);
    expect(await rec.getByLabel('Horas antes de la cita').inputValue()).toBe('24');
    await rec.getByLabel('Horas antes de la cita').fill('48');
    await rec.getByLabel('Email del negocio').fill('Hola@Panel-E2E.test');
    await rec.getByLabel('Dominio propio del remitente').fill('panel-e2e.test');
    await rec.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => rec.getByRole('status').textContent(), ESPERA).toBe('Guardado');
    const [b] = await sql<{ h: number; e: string; d: string }[]>`
      select recordatorio_horas as h, email_negocio as e, dominio_remitente as d from public.businesses where id = ${negocioId}`;
    expect(b).toEqual({ h: 48, e: 'hola@panel-e2e.test', d: 'panel-e2e.test' });
    await rec.screenshot({ path: join(CAPTURAS, '1-recordatorios.png') });
    // Se deja como de serie para el resto del recorrido.
    await sql`update public.businesses set recordatorio_horas = 24, email_negocio = null, dominio_remitente = null where id = ${negocioId}`;
  });

  it('rechaza un archivo pequeño renombrado como imagen y conserva el logo (caso 15)', async () => {
    const [antes] = await sql<{ logo: string }[]>`select widget_logo as logo from public.businesses where id = ${negocioId}`;
    const falso = join(CAPTURAS, 'archivo-que-no-es-imagen.png');
    writeFileSync(falso, '%PDF-1.7 documento de prueba, no una imagen');
    await seccion('chat').locator('input[type=file]').setInputFiles(falso);
    await expect.poll(() => seccion('chat').textContent(), { timeout: 5000 }).toContain('El archivo no parece una imagen.');
    expect(await seccion('chat').locator('img').getAttribute('src')).toBe(antes!.logo);
    await seccion('chat').getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => seccion('chat').getByRole('status').textContent(), ESPERA).toBe('Guardado');
    const [despues] = await sql<{ logo: string }[]>`select widget_logo as logo from public.businesses where id = ${negocioId}`;
    expect(despues!.logo).toBe(antes!.logo);
    await seccion('chat').screenshot({ path: join(CAPTURAS, '15-logo-conservado.png') });
  });

  it('sin contrato ni privacidad no se activa: se ponen y ya no falta nada (PL-01, PL-07)', async () => {
    const falta = seccion('publicar').getByRole('group', { name: 'Falta para activar' });
    expect(await falta.textContent()).toMatch(/La fecha de firma del contrato.*El enlace a su política de privacidad/);
    expect(await seccion('publicar').getByRole('button', { name: 'Activar' }).isDisabled()).toBe(true);
    await seccion('publicar').screenshot({ path: join(CAPTURAS, 'rgpd-falta-contrato.png') });
    await seccion('chat').getByLabel('Enlace a su política de privacidad').fill('https://panel-e2e.test/privacidad');
    await seccion('chat').getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => falta.textContent(), ESPERA).not.toContain('política de privacidad');
    // Una fecha futura se rechaza con palabras.
    const fecha = seccion('publicar').getByLabel('Contrato de protección de datos: firmado el');
    await fecha.fill('2099-01-01');
    await seccion('publicar').getByRole('button', { name: 'Guardar la fecha' }).click();
    await expect.poll(() => seccion('publicar').getByRole('alert').textContent(), ESPERA).toBe('La fecha de firma no puede ser futura ni anterior a 2026.');
    await fecha.fill('2026-12-01');
    await seccion('publicar').getByRole('button', { name: 'Guardar la fecha' }).click();
    await expect.poll(() => seccion('publicar').getByRole('status').textContent(), ESPERA).toBe('Guardado');
    await seccion('publicar').screenshot({ path: join(CAPTURAS, 'rgpd-contrato-puesto.png') });
  });

  it('con lo mínimo completo se activa y da el código del widget', async () => {
    await expect.poll(() => seccion('publicar').textContent(), ESPERA).toContain('Tiene lo mínimo para atender');
    await seccion('publicar').getByRole('button', { name: 'Activar' }).click();
    await expect.poll(() => seccion('publicar').getByRole('status').last().textContent(), ESPERA).toBe('Negocio activado.');
    const [b] = await sql<{ estado: string; key: string }[]>`select estado, widget_key as key from public.businesses where id = ${negocioId}`;
    expect(b!.estado).toBe('activo');
    expect(await seccion('publicar').locator('pre').textContent()).toBe(`<script src="${servidores.apiUrl}/widget.js" data-key="${b!.key}" async></script>`);
  });

  it('su widget en la web de prueba reserva una cita de verdad', async () => {
    const [b] = await sql<{ key: string }[]>`select widget_key as key from public.businesses where id = ${negocioId}`;
    const web = await (await navegador.newContext()).newPage();
    await web.goto(`${servidores.demoUrl}/prueba.html?key=${b!.key}`);
    const w = (sel: string) => web.locator(`[data-recepcionista-widget] ${sel}`);
    await w('.boton').click();
    expect(await w('.cabecera h2').textContent()).toBe(NOMBRE);
    expect(await w('.cabecera .logo img').getAttribute('src')).toMatch(/^data:image\//);
    await w('textarea').fill('Quiero un corte el martes 15');
    await w('textarea').press('Enter');
    await expect.poll(() => w('.m.asistente').count(), ESPERA).toBe(1);
    await w('textarea').fill(`Sí, Clienta Panel, ${telefono}`);
    await w('textarea').press('Enter');
    await expect.poll(() => w('.m.asistente').count(), ESPERA).toBe(2);
    await web.screenshot({ path: join(CAPTURAS, '2-widget.png') });
    const citas = await sql`select estado from public.appointments where business_id = ${negocioId}`;
    expect(citas).toEqual([{ estado: 'confirmada' }]);
  });

  it('la conversación se ve en el visor con sus herramientas', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${negocioId}/conversaciones`);
    await expect.poll(() => panel.locator('tbody tr').count(), ESPERA).toBe(1);
    await panel.locator('tbody tr').first().click();
    await expect.poll(() => panel.getByText('🔧 crear_reserva').isVisible(), ESPERA).toBe(true);
    await panel.getByText('🔧 crear_reserva').click();
    expect(await panel.locator('details[open]').textContent()).toContain('2030-10-15');
    await panel.screenshot({ path: join(CAPTURAS, '3-conversacion.png'), fullPage: true });
  });

  // PC-16: la agenda es visual. La cita se ve como un bloque en la columna de
  // su profesional y para cargar otra se pincha un hueco libre.
  it('la agenda visual muestra la cita y carga otra a mano a las 12:15 (fuera de la rejilla)', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${negocioId}/agenda`);
    await panel.locator('input[type=date]').fill('2030-10-15');
    await expect.poll(() => panel.getByRole('button', { name: /10:00 Clienta Panel/ }).isVisible(), ESPERA).toBe(true);
    await panel.screenshot({ path: join(CAPTURAS, '4-agenda-dia.png'), fullPage: true });

    await panel.getByRole('button', { name: /^Nueva cita con/ }).first().click();
    const dialogo = panel.getByRole('dialog', { name: 'Nueva cita' });
    await dialogo.waitFor(ESPERA);
    await dialogo.getByLabel('Hora').fill('12:15');
    await dialogo.getByLabel('Email, para su confirmación').fill('clienta.local@example.com');
    await dialogo.getByLabel('Teléfono').fill(telefonoDeTest());
    await dialogo.getByLabel('Nombre de la clienta').fill('Clienta en el local');
    await dialogo.getByRole('button', { name: 'Guardar cita' }).click();
    await expect.poll(() => panel.getByRole('button', { name: /12:15 Clienta en el local/ }).isVisible(), ESPERA).toBe(true);
    await panel.screenshot({ path: join(CAPTURAS, '4-agenda.png'), fullPage: true });
    const [c] = await sql<{ origen: string }[]>`
      select origen from public.appointments where business_id = ${negocioId} and start_at = ${localToUtc('2030-10-15', '12:15', 'Europe/Madrid')}`;
    expect(c!.origen).toBe('manual');

    // Y la semana se lee de un vistazo.
    await panel.getByRole('button', { name: 'Semana' }).click();
    await expect.poll(() => panel.getByRole('button', { name: /12:15 Clienta en el local/ }).isVisible(), ESPERA).toBe(true);
    await panel.screenshot({ path: join(CAPTURAS, '4-agenda-semana.png'), fullPage: true });
    await panel.getByRole('button', { name: 'Día' }).click();
  });

  it('PI-21: un festivo o una ausencia encima de citas sale en un cartel; no guardar, cancelar o dejar', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${negocioId}/ficha`);
    const fest = seccion('especiales');
    const abrir = () => fest.getByRole('button', { name: 'Añadir un día' }).click();
    const form = fest.getByRole('form', { name: 'Un día especial' });
    const anadir = () => form.getByRole('button', { name: 'Añadir', exact: true }).click();
    const cartel = fest.getByRole('alertdialog', { name: 'Citas afectadas' });
    const estados = async () =>
      (await sql<{ estado: string }[]>`select estado from public.appointments where business_id = ${negocioId} and start_at::date = '2030-10-15' order by start_at`).map((x) => x.estado);

    // Festivo del local el 15: las dos citas de ese día. «No guardar» no guarda nada.
    await abrir();
    await fest.getByLabel('Día', { exact: true }).fill('2030-10-15');
    await anadir();
    await cartel.waitFor(ESPERA);
    expect(await cartel.textContent()).toContain('Hay 2 citas afectadas');
    expect(await cartel.textContent()).toContain('¿Las dejamos en pie o las cancelamos?');
    await fest.screenshot({ path: join(CAPTURAS, '6-citas-afectadas.png') });
    await cartel.getByRole('button', { name: 'No guardar' }).click();
    expect(await sql`select 1 from public.time_off where business_id = ${negocioId}`).toHaveLength(0);

    // Ausencia de Nora de 12:00 a 13:30: solo la cita de las 12:15. Cancelarla manda el email.
    const antes = email.enviados.length;
    await form.getByRole('button', { name: 'Alguien no viene' }).click();
    await fest.getByLabel('Quién').selectOption({ label: 'Nora' });
    await fest.getByLabel('Solo unas horas').check();
    await fest.getByLabel('Día', { exact: true }).fill('2030-10-15');
    await fest.getByLabel('De', { exact: true }).fill('12:00');
    await fest.getByLabel('A', { exact: true }).fill('13:30');
    await anadir();
    await cartel.waitFor(ESPERA);
    expect(await cartel.textContent()).toContain('Hay 1 cita afectada');
    await cartel.getByRole('button', { name: 'Cancelarla' }).click();
    await expect.poll(() => fest.getByRole('status').textContent(), ESPERA).toContain('a cada clienta con email le llega un aviso');
    expect(await estados()).toEqual(['confirmada', 'cancelada']);
    expect(email.enviados.slice(antes).some((s) => s.para === 'clienta.local@example.com' && /cancelad/i.test(s.asunto))).toBe(true);

    // Festivo del local el 15 otra vez: queda la de las 10:00. Se deja.
    await abrir();
    await fest.getByLabel('Día', { exact: true }).fill('2030-10-15');
    await anadir();
    await cartel.waitFor(ESPERA);
    await cartel.getByRole('button', { name: 'Dejarla en pie' }).click();
    await expect.poll(() => fest.getByRole('status').textContent(), ESPERA).toContain('siguen en pie');
    expect(await estados()).toEqual(['confirmada', 'cancelada']);
  });

  it('el consumo lo cuenta', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/#/consumo`);
    await expect.poll(() => panel.getByRole('row', { name: new RegExp(NOMBRE) }).isVisible(), ESPERA).toBe(true);
    // Aceptación: el campo Mes enseña el mes de la tabla, no un campo vacío.
    expect(await panel.getByLabel('Mes').inputValue()).toMatch(/^\d{4}-\d{2}$/);
    await panel.screenshot({ path: join(CAPTURAS, '5-consumo.png'), fullPage: true });
  });

  it('PI-20: una profesional sin ningún día sale con un aviso y el negocio deja de poder activarse', async () => {
    const url = `${servidores.panelUrl}/panel/#/negocios/${negocioId}/ficha`;
    // Nora se queda sin un solo día: fuera su tramo propio del sábado y todos
    // los días del local marcados "no trabaja" (PI-19).
    const [nora] = await sql<{ id: string }[]>`select id from public.staff where business_id = ${negocioId} limit 1`;
    await sql`delete from public.business_hours where business_id = ${negocioId} and staff_id is not null`;
    await sql`
      insert into public.staff_dias_libres (business_id, staff_id, weekday)
      select ${negocioId}, ${nora!.id}, d from generate_series(0, 6) d
      on conflict do nothing`;

    await panel.goto(url);
    await seccion('equipo').waitFor(ESPERA);
    await elegir('Nora');
    await expect
      .poll(() => seccion('hace').textContent(), ESPERA)
      .toContain('no trabaja ningún día, así que no tiene huecos');
    await expect
      .poll(() => seccion('publicar').textContent(), ESPERA)
      .toContain('profesional activa que haga algún servicio y trabaje algún día');
    await seccion('hace').screenshot({ path: join(CAPTURAS, '6-pi20-ambar.png') });

    // Y la base tampoco la deja activar, aunque alguien se salte el panel (PI-03).
    await sql`update public.businesses set estado = 'pausado' where id = ${negocioId}`;
    await expect(sql`update public.businesses set estado = 'activo' where id = ${negocioId}`).rejects.toThrow(/No se puede activar el negocio: falta profesional/);

    // Se le devuelven sus días (y su sábado propio) y todo vuelve a su sitio.
    await sql`delete from public.staff_dias_libres where business_id = ${negocioId} and staff_id = ${nora!.id}`;
    await sql`
      insert into public.staff_dias_libres (business_id, staff_id, weekday)
      values (${negocioId}, ${nora!.id}, 5)`;
    await sql`
      insert into public.business_hours (business_id, staff_id, weekday, hora_apertura, hora_cierre)
      values (${negocioId}, ${nora!.id}, 6, '15:00', '20:00')`;
    await sql`update public.businesses set estado = 'activo' where id = ${negocioId}`;
    await panel.reload();   // la misma URL con el mismo hash no recarga sola
    await expect.poll(() => seccion('publicar').textContent(), ESPERA).toContain('Tiene lo mínimo para atender');
    await elegir('Nora');
    await expect.poll(() => seccion('hace').textContent(), ESPERA).not.toContain('no trabaja ningún día');
  });

  it('PI-22: dos pestañas en la misma sección: gana la primera que guarda; la segunda avisa y no pisa', async () => {
    const url = `${servidores.panelUrl}/panel/#/negocios/${negocioId}/ficha`;
    const otra = await panel.context().newPage();
    try {
      await panel.goto(url);
      // La sesión vive en el sessionStorage de cada pestaña: la segunda empieza con la misma.
      const guardada = await panel.evaluate(() => JSON.stringify(Object.entries(sessionStorage)));
      await otra.addInitScript((e: string) => {
        for (const [k, v] of JSON.parse(e) as [string, string][]) sessionStorage.setItem(k, v);
      }, guardada);
      await otra.goto(url);
      const datosA = seccion('datos');
      const datosB = otra.locator('#datos');
      await datosA.getByLabel('Dirección').waitFor(ESPERA);
      await datosB.getByLabel('Dirección').waitFor(ESPERA);

      // A guarda primero.
      await datosA.getByLabel('Dirección').fill('Calle Primera 1');
      await datosA.getByRole('button', { name: 'Guardar' }).click();
      // «Guardando» también es un aviso: hay que esperar a que esté guardado, o B podría adelantarse.
      await expect.poll(() => datosA.getByRole('status').textContent(), ESPERA).toContain('Guardado');

      // B, abierta antes, guarda la misma sección: aviso y no se guarda.
      await datosB.getByLabel('Dirección').fill('Calle Segunda 2');
      await datosB.getByRole('button', { name: 'Guardar' }).click();
      await expect.poll(() => datosB.getByRole('alert').textContent(), ESPERA).toContain('Esto lo ha cambiado otra persona (u otra pestaña) mientras lo editabas');
      await datosB.screenshot({ path: join(CAPTURAS, '7-dos-pestanas.png') });
      const [d] = await sql<{ direccion: string }[]>`select direccion from public.businesses where id = ${negocioId}`;
      expect(d!.direccion).toBe('Calle Primera 1');

      // A puede seguir guardando la misma sección (su versión se renovó al guardar).
      await datosA.getByLabel('Dirección').fill('Calle Primera 3');
      await datosA.getByRole('button', { name: 'Guardar' }).click();
      await expect.poll(async () => (await sql<{ direccion: string }[]>`select direccion from public.businesses where id = ${negocioId}`)[0]!.direccion, ESPERA).toBe('Calle Primera 3');
    } finally {
      await otra.close();
    }
  });

  it('si la sesión caduca mientras edita, vuelve a «Entrar» avisándolo y con su email (caso 74)', async () => {
    await panel.goto(`${servidores.panelUrl}/panel/#/negocios/${negocioId}/ficha`);
    await seccion('datos').getByLabel('Dirección').waitFor(ESPERA);
    auth.caducarTodo();
    await seccion('datos').getByLabel('Dirección').fill('Calle Caducada 1');
    await seccion('datos').getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => panel.getByRole('status').textContent(), ESPERA).toContain('Tu sesión ha caducado');
    expect(await panel.getByLabel('Email').inputValue()).toBe(EMAIL);
  });
});

// =============================================================================
// Recordatorios de cita (Fase 6 · 6.2–6.5; PN-01 a PN-10). Sin coste de API.
// =============================================================================
// Una pasada de enviarRecordatorios con un reloj inventado (año 2036, donde no
// hay citas de otros tests) y el email de prueba: qué sale, cuándo, cuántas
// veces, los reintentos, la baja desde el enlace (PN-08), la ruta programada
// /api/tareas/recordatorios y el proveedor Resend con un fetch simulado.
// La regla de la hora (PN-01) y los filtros los prueba también
// supabase/tests/19_recordatorios.sql.
// =============================================================================

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SupabaseAdapter } from '../src/adapters/booking/supabase.js';
import { emailDesdeEnv } from '../src/adapters/email/index.js';
import { EmailDePrueba } from '../src/adapters/email/prueba.js';
import { EmailResend, ErrorResend, nombreRemitente } from '../src/adapters/email/resend.js';
import type { EmailProvider } from '../src/adapters/email/types.js';
import { createApi } from '../src/api/app.js';
import { ENLACE_TAPADO } from '../src/citas/confirmacion.js';
import { diaDelAsunto, emailRecordatorio, enviarRecordatorios } from '../src/citas/recordatorios.js';
import { AJUSTES_DE_SERIE } from '../src/core/agent.js';
import { localToUtc } from '../src/core/time.js';
import { createSql } from '../src/db/client.js';
import { createTestBusiness, deleteTestBusiness, type TestBusiness } from './helpers/fixtures.js';
import { ModeloSimulado } from './helpers/modelo-simulado.js';

const sql = createSql(undefined, { max: 4 });
const TZ = 'Europe/Madrid';
const BASE = 'http://api.test';
// Plazo de cancelación de 12 h: el recordatorio sale a sus 24 h de serie (con 24 h
// de plazo saldría 26 h antes, PN-01; eso lo prueba 19_recordatorios.sql).
const en = (fecha: string, hora: string) => localToUtc(fecha, hora, TZ);

let N: TestBusiness;
let adapter: SupabaseAdapter;

beforeAll(async () => {
  N = await createTestBusiness(sql, 'test-recordatorios');
  await sql`
    update public.businesses
       set nombre = 'Clínica Recordatorio', telefono_humano = '+34910000999', direccion = 'Calle Prueba 2',
           politica_cancelacion = 'Sin coste hasta 24 h antes.', cancelacion_plazo_horas = 12, email_negocio = 'hola@clinica-recordatorio.test'
     where id = ${N.businessId}`;
  adapter = new SupabaseAdapter({ sql, businessId: N.businessId });
});

afterAll(async () => {
  await deleteTestBusiness(sql, N.businessId);
  await sql.end();
});

/** Una clienta con email (o sin él) y una cita suya a esa hora, cargada sin email de confirmación. */
async function cita(fecha: string, hora: string, opts: { email?: string | null } = {}) {
  const email = opts.email === undefined ? `r${randomUUID().slice(0, 8)}@example.com` : opts.email;
  const [c] = await sql<{ id: string }[]>`
    insert into public.customers (business_id, telefono, nombre, email)
    values (${N.businessId}, ${'+3461' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}, 'Lola', ${email})
    returning id`;
  const b = await adapter.createBooking({ businessId: N.businessId, serviceId: N.serviceId, staffId: N.staffId, customerId: c!.id, start: en(fecha, hora), origin: 'manual' });
  return { citaId: b.id, customerId: c!.id, email };
}

function pasada(email: EmailProvider, ahora: Date) {
  return enviarRecordatorios({ sql, email, baseUrl: BASE }, ahora);
}

async function recordatorios(citaId: string) {
  return sql<{ estado: string; intentos: number; texto: string; asunto: string; error: string | null }[]>`
    select estado, intentos, texto, asunto, error from public.email_messages
     where appointment_id = ${citaId} and tipo = 'recordatorio' order by created_at`;
}

function pagina(token: string, paso?: string) {
  const api = createApi({ sql, model: new ModeloSimulado([]), settings: AJUSTES_DE_SERIE, email: new EmailDePrueba({ silencioso: true }), baseUrl: BASE, now: () => en('2036-03-01', '10:00') });
  return api(
    new Request(`${BASE}/cita/${token}`, paso ? { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `paso=${paso}` } : {}),
  );
}

const tokenDe = (texto: string) => /\/cita\/([A-Za-z0-9_-]{22})/.exec(texto)![1]!;

describe('el email del recordatorio (PN-02, PN-03)', () => {
  it('recuerda día, hora, profesional, dirección y teléfono; enlace para cancelar y darse de baja; sin «confirmar» ni tratamiento', () => {
    expect(diaDelAsunto('2036-03-11')).toBe('martes 11');
    const { asunto, texto } = emailRecordatorio(
      { nombre: 'Clínica X', direccion: 'Calle 1', telefonoHumano: '+34910000999', politicaCancelacion: 'Sin coste hasta 24 h antes.' },
      { nombre: 'Lola', fecha: '2036-03-11', hora: '10:00', profesional: 'Nora' },
      'https://x.test/cita/abc',
    );
    expect(asunto).toBe('Recordatorio: tu cita del martes 11 a las 10:00');
    expect(texto).toContain('Hola, Lola:');
    expect(texto).toContain('Te recordamos tu cita en Clínica X el martes 11 de marzo a las 10:00, con Nora.');
    expect(texto).toContain('Calle 1 · 910 000 999');
    expect(texto).toContain('¿No puedes venir? Cancélala aquí: https://x.test/cita/abc');
    expect(texto).toContain('escríbenos por el chat de nuestra web o llámanos');
    expect(texto).toContain('Política de cancelación: Sin coste hasta 24 h antes.');
    expect(texto).toContain('¿No quieres recibir recordatorios? Dínoslo aquí: https://x.test/cita/abc');
    expect(texto).not.toMatch(/confirm/i);
  });
});

describe('la pasada (PN-01, PN-04, PN-07)', () => {
  it('sale una vez, 24 h antes, con el remitente y el «responder a» del negocio; antes de hora no sale', async () => {
    const { citaId, email: para } = await cita('2036-03-11', '10:00');
    const buzon = new EmailDePrueba({ silencioso: true });

    await pasada(buzon, en('2036-03-10', '09:55'));
    expect(buzon.enviados.filter((e) => e.para === para)).toHaveLength(0);

    const r = await pasada(buzon, en('2036-03-10', '10:05'));
    expect(r.enviados).toBeGreaterThanOrEqual(1);
    const salido = buzon.enviados.find((e) => e.para === para)!;
    expect(salido).toMatchObject({ remitente: 'Clínica Recordatorio', responderA: 'hola@clinica-recordatorio.test', asunto: 'Recordatorio: tu cita del martes 11 a las 10:00' });
    expect(salido.adjuntos ?? []).toHaveLength(0);

    // Guardado sin el enlace (el token da acceso a la cita) y una sola vez.
    const filas = await recordatorios(citaId);
    expect(filas).toHaveLength(1);
    expect(filas[0]!.texto).toContain(ENLACE_TAPADO);
    expect(filas[0]!.texto).not.toContain('/cita/');

    // Una segunda pasada (o la tarea llamada dos veces) no manda otro.
    await pasada(buzon, en('2036-03-10', '10:20'));
    expect(buzon.enviados.filter((e) => e.para === para)).toHaveLength(1);
    expect(await recordatorios(citaId)).toHaveLength(1);

    // El enlace abre la página de la cita, que no pide confirmar (PN-04).
    const html = await (await pagina(tokenDe(salido.texto))).text();
    expect(html).toContain('No quiero recibir recordatorios');
    expect(html).not.toMatch(/Confirmo/);
  });

  it('una cita cancelada o una clienta sin email (de antes de PN-07) no reciben nada; el negocio con recordatorios apagados tampoco', async () => {
    const cancelada = await cita('2036-03-12', '10:00');
    await adapter.cancelBooking(cancelada.citaId);
    const sinEmail = await cita('2036-03-12', '12:00', { email: null });
    const buzon = new EmailDePrueba({ silencioso: true });
    await pasada(buzon, en('2036-03-11', '12:30'));
    expect(await recordatorios(cancelada.citaId)).toHaveLength(0);
    expect(await recordatorios(sinEmail.citaId)).toHaveLength(0);

    const apagado = await cita('2036-03-12', '16:00');
    await sql`update public.businesses set recordatorios_activos = false where id = ${N.businessId}`;
    try {
      await pasada(buzon, en('2036-03-11', '16:30'));
      expect(await recordatorios(apagado.citaId)).toHaveLength(0);
    } finally {
      await sql`update public.businesses set recordatorios_activos = true where id = ${N.businessId}`;
    }
  });

  it('si el envío falla queda «fallido» y se reintenta en la pasada siguiente, hasta 3 veces', async () => {
    const { citaId } = await cita('2036-03-13', '10:00');
    const roto: EmailProvider = { nombre: 'roto', enviar: async () => Promise.reject(new Error('proveedor caído')) };
    const r1 = await pasada(roto, en('2036-03-12', '10:05'));
    expect(r1.fallidos).toBeGreaterThanOrEqual(1);
    expect(await recordatorios(citaId)).toMatchObject([{ estado: 'fallido', intentos: 1, error: 'Error: proveedor caído' }]);
    await pasada(roto, en('2036-03-12', '10:20'));
    await pasada(roto, en('2036-03-12', '10:35'));
    expect(await recordatorios(citaId)).toMatchObject([{ estado: 'fallido', intentos: 3 }]);
    // Tres fallos: ya no se insiste.
    const buzon = new EmailDePrueba({ silencioso: true });
    await pasada(buzon, en('2036-03-12', '10:50'));
    expect(await recordatorios(citaId)).toMatchObject([{ estado: 'fallido', intentos: 3 }]);

    // Y si a la segunda funciona, se queda en una sola fila, enviada.
    const otra = await cita('2036-03-13', '12:00');
    await pasada(roto, en('2036-03-12', '12:05'));
    await pasada(buzon, en('2036-03-12', '12:20'));
    expect(await recordatorios(otra.citaId)).toMatchObject([{ estado: 'prueba', intentos: 2 }]);
  });

  it('una cita movida recibe otro recordatorio para la hora nueva', async () => {
    const { citaId } = await cita('2036-03-14', '10:00');
    const buzon = new EmailDePrueba({ silencioso: true });
    await pasada(buzon, en('2036-03-13', '10:05'));
    const nueva = await adapter.rescheduleBooking(citaId, en('2036-03-15', '10:00'));
    await pasada(buzon, en('2036-03-14', '10:05'));
    expect(await recordatorios(nueva.id)).toHaveLength(1);
    expect((await recordatorios(nueva.id))[0]!.asunto).toContain('a las 10:00');
  });
});

describe('el consumo (PN-10)', () => {
  it('los emails del mes salen en el informe, aparte del tope de la IA', async () => {
    const { informeConsumo } = await import('../src/db/usage.js');
    const mes = (await sql<{ m: string }[]>`select to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM') as m`)[0]!.m;
    const r = await informeConsumo(sql, N.businessId, mes);
    // Lo que mandaron las pasadas de arriba (created_at = su reloj, en 2036)
    // no es de este mes; uno de hoy sí.
    const [c] = await sql<{ id: string }[]>`select id from public.customers where business_id = ${N.businessId} and email is not null limit 1`;
    const [a] = await sql<{ id: string }[]>`select id from public.appointments where business_id = ${N.businessId} limit 1`;
    await sql`
      insert into public.email_messages (business_id, appointment_id, customer_id, tipo, email, asunto, texto, estado, proveedor, cita_inicio)
      values (${N.businessId}, ${a!.id}, ${c!.id}, 'recordatorio', 'x@example.com', 'R', 'R', 'enviado', 'prueba', '2040-01-01T10:00:00Z'),
             (${N.businessId}, ${a!.id}, ${c!.id}, 'confirmacion', 'x@example.com', 'C', 'C', 'enviado', 'prueba', null),
             (${N.businessId}, ${a!.id}, ${c!.id}, 'confirmacion', 'x@example.com', 'F', 'F', 'fallido', 'prueba', null)`;
    const despues = await informeConsumo(sql, N.businessId, mes);
    expect(despues.emails).toEqual({ enviados: r.emails.enviados + 2, recordatorios: r.emails.recordatorios + 1 });
    expect(despues.costeUsd).toBe(r.costeUsd);
    expect(despues.fraccionTope).toBe(r.fraccionTope);
  });
});

describe('«No quiero recibir recordatorios» (PN-08)', () => {
  it('desde el enlace se da de baja en este negocio y lo puede deshacer', async () => {
    const primera = await cita('2036-03-18', '10:00');
    const buzon = new EmailDePrueba({ silencioso: true });
    await pasada(buzon, en('2036-03-17', '10:05'));
    const token = tokenDe(buzon.enviados.find((e) => e.para === primera.email)!.texto);

    const baja = await (await pagina(token, 'sin_recordatorios')).text();
    expect(baja).toContain('Hecho: no te mandaremos más recordatorios.');
    expect(baja).toContain('Volver a recibir recordatorios');
    const [c] = await sql<{ sin: Date | null }[]>`select sin_recordatorios_en as sin from public.customers where id = ${primera.customerId}`;
    expect(c!.sin).not.toBeNull();
    // La cita sigue en pie: darse de baja no la cancela.
    const [a] = await sql<{ estado: string }[]>`select estado from public.appointments where id = ${primera.citaId}`;
    expect(a!.estado).toBe('confirmada');

    // Otra cita suya: ya no le llega.
    const b = await adapter.createBooking({ businessId: N.businessId, serviceId: N.serviceId, staffId: N.staffId, customerId: primera.customerId, start: en('2036-03-19', '10:00'), origin: 'manual' });
    await pasada(buzon, en('2036-03-18', '10:05'));
    expect(await recordatorios(b.id)).toHaveLength(0);

    // Lo deshace: le vuelven a llegar.
    expect(await (await pagina(token, 'con_recordatorios')).text()).toContain('Hecho: te volveremos a mandar recordatorios.');
    await pasada(buzon, en('2036-03-18', '10:20'));
    expect(await recordatorios(b.id)).toHaveLength(1);
  });
});

describe('la ruta programada /api/tareas/recordatorios', () => {
  const llamar = (opts: { secreto?: string; auth?: string; metodo?: string; email?: EmailProvider; ahora?: Date }) => {
    const api = createApi({
      sql,
      model: new ModeloSimulado([]),
      settings: AJUSTES_DE_SERIE,
      email: opts.email ?? new EmailDePrueba({ silencioso: true }),
      baseUrl: BASE,
      now: () => opts.ahora ?? en('2036-03-01', '10:00'),
      ...(opts.secreto ? { tareasSecret: opts.secreto } : {}),
    });
    return api(new Request(`${BASE}/api/tareas/recordatorios`, { method: opts.metodo ?? 'POST', headers: opts.auth ? { authorization: opts.auth } : {} }));
  };

  it('sin secreto configurado no existe; con uno equivocado, 401; solo POST', async () => {
    expect((await llamar({ auth: 'Bearer x' })).status).toBe(503);
    expect((await llamar({ secreto: 'el-secreto-de-prueba' })).status).toBe(401);
    expect((await llamar({ secreto: 'el-secreto-de-prueba', auth: 'Bearer otro' })).status).toBe(401);
    expect((await llamar({ secreto: 'el-secreto-de-prueba', auth: 'Bearer el-secreto-de-prueba', metodo: 'GET' })).status).toBe(405);
  });

  it('con el secreto manda lo que toca y, llamada dos veces, la segunda no manda nada', async () => {
    const { citaId } = await cita('2036-03-20', '10:00');
    const buzon = new EmailDePrueba({ silencioso: true });
    const ahora = en('2036-03-19', '10:05');
    const r1 = await llamar({ secreto: 's3creto', auth: 'Bearer s3creto', email: buzon, ahora });
    expect(r1.status).toBe(200);
    expect(((await r1.json()) as { enviados: number }).enviados).toBeGreaterThanOrEqual(1);
    const r2 = await llamar({ secreto: 's3creto', auth: 'Bearer s3creto', email: buzon, ahora });
    expect(await r2.json()).toMatchObject({ enviados: 0 });
    expect(await recordatorios(citaId)).toHaveLength(1);
  });
});

describe('Resend (PN-09)', () => {
  type Llamada = { url: string; body: Record<string, any>; auth: string | null };
  function falso(respuestas: Array<{ status: number; body: string }>) {
    const llamadas: Llamada[] = [];
    const f = (async (url: string, init: RequestInit) => {
      llamadas.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get('authorization') });
      const r = respuestas.shift() ?? { status: 200, body: '{"id":"re_1"}' };
      return new Response(r.body, { status: r.status });
    }) as unknown as typeof fetch;
    return { f, llamadas };
  }
  const email = { para: 'lola@example.com', remitente: 'Clínica "X" <y>', asunto: 'Hola', texto: 'Cuerpo' };

  it('A: sale del dominio de MAZZMKT con el nombre del negocio y responde al email del negocio', async () => {
    const { f, llamadas } = falso([]);
    const r = await new EmailResend({ apiKey: 'k_test', dominio: 'avisos.test', fetch: f }).enviar({
      ...email,
      responderA: 'hola@clinica.test',
      adjuntos: [{ nombre: 'cita.ics', tipo: 'text/calendar', contenido: 'BEGIN:VCALENDAR' }],
    });
    expect(r).toEqual({ estado: 'enviado', proveedorId: 're_1' });
    expect(llamadas[0]!.auth).toBe('Bearer k_test');
    expect(llamadas[0]!.body).toMatchObject({
      from: '"Clínica X y" <citas@avisos.test>',
      to: ['lola@example.com'],
      reply_to: 'hola@clinica.test',
      attachments: [{ filename: 'cita.ics', content: Buffer.from('BEGIN:VCALENDAR').toString('base64'), content_type: 'text/calendar' }],
    });
    expect(nombreRemitente('  \n ')).toBe('Recepcionista');
  });

  it('B: sale del dominio propio; si Resend no lo acepta, sale igual del de serie', async () => {
    const ok = falso([]);
    await new EmailResend({ apiKey: 'k', dominio: 'avisos.test', fetch: ok.f }).enviar({ ...email, dominio: 'clinica.test' });
    expect(ok.llamadas.map((l) => l.body.from)).toEqual(['"Clínica X y" <citas@clinica.test>']);

    const rechazo = falso([{ status: 403, body: 'domain not verified' }]);
    await new EmailResend({ apiKey: 'k', dominio: 'avisos.test', fetch: rechazo.f }).enviar({ ...email, dominio: 'clinica.test' });
    expect(rechazo.llamadas.map((l) => l.body.from)).toEqual(['"Clínica X y" <citas@clinica.test>', '"Clínica X y" <citas@avisos.test>']);
  });

  it('un error del proveedor se lanza (el email queda «fallido» y se reintenta)', async () => {
    const caido = falso([{ status: 500, body: 'boom' }]);
    await expect(new EmailResend({ apiKey: 'k', dominio: 'avisos.test', fetch: caido.f }).enviar(email)).rejects.toBeInstanceOf(ErrorResend);
  });

  it('sin RESEND_API_KEY y EMAIL_DOMINIO se usa el de prueba (no se envía nada)', () => {
    expect(emailDesdeEnv({}).nombre).toBe('prueba');
    expect(emailDesdeEnv({ RESEND_API_KEY: 'k' }).nombre).toBe('prueba');
    expect(emailDesdeEnv({ RESEND_API_KEY: 'k', EMAIL_DOMINIO: 'avisos.test' }).nombre).toBe('resend');
  });
});

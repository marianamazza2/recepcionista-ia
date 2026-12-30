// =============================================================================
// El portal del cliente por su API (Fase 9 · 9.2, 9.4, 9.4b)
// =============================================================================
// Sin coste de API (el chat va en alta-chat.test.ts, con el modelo simulado).
// Lo que se comprueba aquí:
//   · PC-02: el enlace de invitación (válido, usado, caducado, anulado,
//     inventado), el código del email y que la cuenta queda ligada a SU
//     negocio;
//   · PC-34: la contraseña olvidada, sin decir qué emails tienen cuenta;
//   · PC-11: entrar con email y contraseña, salir, la sesión;
//   · aislamiento: una cuenta no lee ni escribe otro negocio por ninguna ruta;
//   · PC-09: no ve el tope ni puede activar;
//   · PC-16: la agenda y las citas a mano desde el portal;
//   · PC-06: los turnos sueltos desde el portal y desde el panel;
//   · PC-05: el panel ve exactamente lo mismo.
// Los negocios de prueba se borran al terminar (arrastran todo en cascada).

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { EmailDePrueba } from '../src/adapters/email/prueba.js';
import { createApi } from '../src/api/app.js';
import { AJUSTES_DE_SERIE, type AgentSettings } from '../src/core/agent.js';
import { localToUtc } from '../src/core/time.js';
import { createSql } from '../src/db/client.js';
import { guardarPersonaPanel } from '../src/db/personas.js';
import { AuthFalsa } from './helpers/auth-falsa.js';
import { ModeloSimulado } from './helpers/modelo-simulado.js';

vi.setConfig({ testTimeout: Number(process.env.TEST_TIMEOUT_MS ?? 120_000) }); // contra la nube, más (tests/AGENTS.md)

const sql = createSql(undefined, { max: 6 });
const AHORA = localToUtc('2030-10-14', '10:00', 'Europe/Madrid'); // lunes
const ajustes: AgentSettings = { ...AJUSTES_DE_SERIE, limits: { maxVueltas: 4, maxTokensConversacion: 1_000_000 } };
const EMAIL_PANEL = `panel-portal-${randomUUID().slice(0, 8)}@example.test`;
const auth = new AuthFalsa();
const email = new EmailDePrueba({ silencioso: true });
const creados: string[] = [];
let userId: string;
let tokenPanel: string;
let ultimaIp = 0;

const h = () => createApi({ sql, model: new ModeloSimulado([]), settings: ajustes, email, baseUrl: 'http://api.test', now: () => AHORA, auth });

async function pedir(ruta: string, metodo: string, camino: string, body?: unknown, t?: string | null): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (t) headers.authorization = `Bearer ${t}`;
  const res = await h()(
    new Request(`http://api.test/api/${ruta}/${camino}`, { method: metodo, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }),
    { ip: `10.90.${(++ultimaIp >> 8) & 255}.${ultimaIp & 255}` },
  );
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const panel = (metodo: string, camino: string, body?: unknown, t: string | null = tokenPanel) => pedir('admin', metodo, camino, body, t);
const portal = (metodo: string, camino: string, body?: unknown, t?: string | null) => pedir('portal', metodo, camino, body, t);

const SEMANA = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, apertura: '10:00', cierre: '14:00' }));

/** Un negocio con lo mínimo, dado de alta desde el panel (como haría Mariana). */
async function alta(nombre: string): Promise<{ id: string; servicioId: string; profesionalId: string }> {
  const c = await panel('POST', 'negocios', { nombre, sector: 'estética' });
  expect(c.status).toBe(201);
  const id = c.body.id as string;
  creados.push(id);
  await panel('PUT', `negocios/${id}/datos`, { nombre, sector: 'estética', timezone: 'Europe/Madrid', direccion: 'Calle Inventada 1', telefonoHumano: '+34910000123', tonoDeVoz: null, mensajeBienvenida: null });
  let n = await panel('POST', `negocios/${id}/servicios`, { nombre: 'Limpieza', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 40, precioVisible: true, activo: true });
  const servicioId = n.body.servicios[0].id as string;
  n = await panel('POST', `negocios/${id}/profesionales`, { nombre: 'Núria', activo: true, servicioIds: [servicioId] });
  const profesionalId = n.body.profesionales[0].id as string;
  await panel('PUT', `negocios/${id}/horario`, { staffId: null, tramos: SEMANA });
  await panel('PUT', `negocios/${id}/chat`, { dominios: ['localhost'], color: '#336699', logo: null, privacidadUrl: 'https://negocio.test/privacidad', topeMensualUsd: 50 });
  await panel('PUT', `negocios/${id}/contrato`, { fecha: '2026-12-01' }); // PL-01
  return { id, servicioId, profesionalId };
}

/** Invita, confirma el código del email de prueba y crea la cuenta: devuelve el token de sesión. */
async function cuentaDePrueba(businessId: string, correo: string): Promise<string> {
  const inv = await panel('POST', `negocios/${businessId}/invitacion`, { email: correo });
  expect(inv.status).toBe(201);
  const token = (inv.body.enlace as string).split('/').pop()!;
  const abierto = await portal('POST', 'invitacion', { token });
  expect(abierto.status).toBe(200);
  const codigo = ultimoCodigo(correo);
  const cuenta = await portal('POST', 'cuenta', { token, codigo, password: 'una-contraseña-larga' });
  expect(cuenta.status).toBe(201);
  return cuenta.body.sessionToken as string;
}

/** El código de seis dígitos del último email mandado a ese correo (proveedor de prueba). */
function ultimoCodigo(correo: string): string {
  const e = [...email.enviados].reverse().find((x) => x.para === correo && /\b\d{6}\b/.test(x.texto));
  expect(e, `no hay ningún email con código para ${correo}`).toBeTruthy();
  return /\b(\d{6})\b/.exec(e!.texto)![1]!;
}

beforeAll(async () => {
  userId = auth.crearUsuario(EMAIL_PANEL, 'da-igual');
  await guardarPersonaPanel(sql, userId, EMAIL_PANEL);
  tokenPanel = auth.tokenPara(EMAIL_PANEL);
});

afterAll(async () => {
  for (const id of creados) await sql`delete from public.businesses where id = ${id}`;
  await sql`delete from panel.personas where user_id = ${userId}`;
  await sql.end();
});

// -----------------------------------------------------------------------------

describe('el enlace de invitación (PC-02)', () => {
  it('se genera desde el panel, abre la creación de cuenta y manda el código al email invitado', async () => {
    const n = await alta('Invitación Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const inv = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    expect(inv.status).toBe(201);
    expect(inv.body.enlace).toContain('/portal/#/invitacion/');
    expect(inv.body.invitacion).toMatchObject({ email: correo });

    const token = (inv.body.enlace as string).split('/').pop()!;
    const abierto = await portal('POST', 'invitacion', { token });
    expect(abierto.status).toBe(200);
    // PC-35: el email que puso Mariana sale entero, ya escrito en la pantalla.
    expect(abierto.body).toMatchObject({ negocio: 'Invitación Test', email: correo });
    expect(ultimoCodigo(correo)).toMatch(/^\d{6}$/);
  });

  it('un enlace inventado, usado, anulado o caducado no abre nada y dice lo mismo', async () => {
    const n = await alta('Enlaces Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;

    // Inventado.
    const inventado = await portal('POST', 'invitacion', { token: 'a'.repeat(43) });
    expect(inventado.status).toBe(404);
    expect(inventado.body.mensaje).toBe('Este enlace ya no sirve. Pídele uno nuevo a MAZZMKT.');

    // Usado.
    const sesion = await cuentaDePrueba(n.id, correo);
    expect(sesion).toBeTruthy();
    const inv2 = await panel('GET', `negocios/${n.id}/invitacion`);
    expect(inv2.body.invitacion).toBeNull(); // ya no hay ninguno vivo

    // Generar otro anula el anterior (PC-02).
    const a = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    const tokenA = (a.body.enlace as string).split('/').pop()!;
    const b = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    const tokenB = (b.body.enlace as string).split('/').pop()!;
    expect((await portal('POST', 'invitacion', { token: tokenA })).status).toBe(404);
    expect((await portal('POST', 'invitacion', { token: tokenB })).status).toBe(200);

    // Anular desde el panel.
    await panel('DELETE', `negocios/${n.id}/invitacion`);
    expect((await portal('POST', 'invitacion', { token: tokenB })).status).toBe(404);

    // Caducado: se envejece la fila 8 días.
    const c = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    const tokenC = (c.body.enlace as string).split('/').pop()!;
    await sql`update portal.invitaciones set expira_at = now() - interval '1 day' where business_id = ${n.id}`;
    expect((await portal('POST', 'invitacion', { token: tokenC })).status).toBe(404);
  });

  it('sin el código del email no se crea la cuenta, y a los tres fallos se quema', async () => {
    const n = await alta('Codigo Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const inv = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    const token = (inv.body.enlace as string).split('/').pop()!;
    await portal('POST', 'invitacion', { token });

    for (const intento of [1, 2]) {
      const r = await portal('POST', 'cuenta', { token, codigo: '000000', password: 'una-contraseña-larga' });
      expect(r.status, `intento ${intento}`).toBe(400);
      expect(r.body.error).toBe('codigo_incorrecto');
    }
    const tercero = await portal('POST', 'cuenta', { token, codigo: '000000', password: 'una-contraseña-larga' });
    expect(tercero.body.error).toBe('codigo_agotado');
    // Y el código bueno ya no sirve: hay que pedir otro.
    expect((await portal('POST', 'cuenta', { token, codigo: ultimoCodigo(correo), password: 'una-contraseña-larga' })).status).toBe(400);
    // Con un código nuevo, sí.
    await portal('POST', 'invitacion', { token });
    // PC-35: aunque la petición traiga otro email, la cuenta es del que puso Mariana.
    const ok = await portal('POST', 'cuenta', { token, codigo: ultimoCodigo(correo), password: 'una-contraseña-larga', email: 'otra@ejemplo.test' });
    expect(ok.status).toBe(201);
    expect(ok.body.email).toBe(correo);
  });

  it('la contraseña corta se rechaza con un mensaje claro y no crea nada', async () => {
    const n = await alta('Password Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const inv = await panel('POST', `negocios/${n.id}/invitacion`, { email: correo });
    const token = (inv.body.enlace as string).split('/').pop()!;
    await portal('POST', 'invitacion', { token });
    const r = await portal('POST', 'cuenta', { token, codigo: ultimoCodigo(correo), password: 'corta' });
    expect(r.status).toBe(400);
    expect(r.body.mensaje).toContain('al menos 10 caracteres');
    // El enlace sigue sirviendo.
    expect((await portal('POST', 'invitacion', { token })).status).toBe(200);
  });
});

describe('la contraseña olvidada (PC-34)', () => {
  const NUEVA = 'otra-contraseña-larga';
  const cambiar = (correo: string, codigo: string, password = NUEVA) => portal('POST', 'recuperar/cambiar', { email: correo, codigo, password });
  const otroCodigo = (c: string) => (c === '111111' ? '222222' : '111111');
  const correos = (correo: string) => email.enviados.filter((e) => e.para === correo && e.asunto.startsWith('Cambia tu contraseña')).length;

  it('con el código cambia la contraseña, entra y cierra las sesiones de antes', async () => {
    const n = await alta('Recuperar Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const vieja = await cuentaDePrueba(n.id, correo);
    expect((await portal('POST', 'recuperar', { email: correo.toUpperCase() })).body).toEqual({ ok: true });
    const codigo = ultimoCodigo(correo);
    // Lo que se guarda del email lleva el código tapado, y en la base solo está su hash.
    const [guardado] = await sql<{ texto: string }[]>`select texto from public.email_messages where business_id = ${n.id} and asunto like 'Cambia tu contraseña%'`;
    expect(guardado!.texto).toContain('[código]');
    expect(guardado!.texto).not.toContain(codigo);

    // Una contraseña corta no gasta el código.
    expect((await cambiar(correo, codigo, 'corta')).body.error).toBe('password_corta');
    const ok = await cambiar(correo, codigo);
    expect(ok.status).toBe(200);
    expect(ok.body.negocio.id).toBe(n.id);
    expect((await portal('GET', 'yo', undefined, ok.body.sessionToken)).status).toBe(200);
    expect((await portal('GET', 'yo', undefined, vieja)).status).toBe(401);
    expect((await portal('POST', 'sesion', { email: correo, password: 'una-contraseña-larga' })).status).toBe(401);
    expect((await portal('POST', 'sesion', { email: correo, password: NUEVA })).status).toBe(200);
    // Vale una vez.
    expect((await cambiar(correo, codigo)).status).toBe(400);
  });

  it('no dice si un email tiene cuenta: contesta igual y no manda nada', async () => {
    const n = await alta('Recuperar Callado Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    await cuentaDePrueba(n.id, correo);
    const nadie = `nadie-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const antes = email.enviados.length;
    const sin = await portal('POST', 'recuperar', { email: nadie });
    expect(email.enviados.length).toBe(antes);
    const con = await portal('POST', 'recuperar', { email: correo });
    expect(sin).toEqual(con);
    expect(await cambiar(nadie, '123456')).toEqual(await cambiar(correo, otroCodigo(ultimoCodigo(correo))));

    // Una cuenta desactivada, tampoco: ni recibe código ni le vale el que tenía.
    const codigo = ultimoCodigo(correo);
    await sql`update portal.cuentas set activa = false where email = ${correo}`;
    expect(await portal('POST', 'recuperar', { email: correo })).toEqual(con);
    expect(correos(correo)).toBe(1);
    expect((await cambiar(correo, codigo)).status).toBe(400);
    expect((await portal('POST', 'recuperar', { email: 'esto no es' })).status).toBe(400);
  });

  it('tres fallos lo queman, el anterior deja de valer, caduca y hay un máximo por hora', async () => {
    const n = await alta('Recuperar Límites Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    await cuentaDePrueba(n.id, correo);
    await portal('POST', 'recuperar', { email: correo });
    const primero = ultimoCodigo(correo);
    for (let i = 0; i < 3; i++) expect((await cambiar(correo, otroCodigo(primero))).status).toBe(400);
    expect((await cambiar(correo, primero)).status).toBe(400);

    await portal('POST', 'recuperar', { email: correo });
    const segundo = ultimoCodigo(correo);
    await sql`update portal.codigos set expira_at = ${AHORA} where business_id = ${n.id} and cuenta_id is not null and usado_at is null`;
    expect((await cambiar(correo, segundo)).status).toBe(400);

    // Aunque se pidan a la vez, no salen más de cinco por hora; y se contesta igual.
    const r = await Promise.all(Array.from({ length: 6 }, () => portal('POST', 'recuperar', { email: correo })));
    expect(r.every((x) => x.status === 200)).toBe(true);
    expect(correos(correo)).toBe(5);
  });

  it('el código de una cuenta no sirve para otra', async () => {
    const n = await alta('Recuperar Cruce Test');
    const uno = `uno-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const dos = `dos-${randomUUID().slice(0, 6)}@ejemplo.test`;
    await cuentaDePrueba(n.id, uno);
    await cuentaDePrueba((await alta('Recuperar Cruce B Test')).id, dos);
    await portal('POST', 'recuperar', { email: uno });
    await portal('POST', 'recuperar', { email: dos });
    const [a, b] = [ultimoCodigo(uno), ultimoCodigo(dos)];
    if (a !== b) expect((await cambiar(dos, a)).status).toBe(400);
    expect((await cambiar(dos, b)).status).toBe(200);
  });
});

describe('entrar y salir (PC-11)', () => {
  it('entra con email y contraseña, sale, y la sesión deja de valer', async () => {
    const n = await alta('Sesión Test');
    const correo = `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`;
    const sesion = await cuentaDePrueba(n.id, correo);

    const yo = await portal('GET', 'yo', undefined, sesion);
    expect(yo.status).toBe(200);
    expect(yo.body).toMatchObject({ email: correo, negocio: { id: n.id, nombre: 'Sesión Test', estado: 'trial' }, alta: { terminada: false } });

    // Entrar otra vez con sus credenciales.
    const entrar = await portal('POST', 'sesion', { email: correo.toUpperCase(), password: 'una-contraseña-larga' });
    expect(entrar.status).toBe(200);
    expect(entrar.body.negocio.id).toBe(n.id);

    // Contraseña mal, email que no existe: la misma respuesta.
    const mal = await portal('POST', 'sesion', { email: correo, password: 'otra-cosa-larga' });
    expect(mal.status).toBe(401);
    expect(mal.body.mensaje).toBe('Email o contraseña incorrectos.');
    const noExiste = await portal('POST', 'sesion', { email: 'nadie@ejemplo.test', password: 'otra-cosa-larga' });
    expect(noExiste.status).toBe(401);
    expect(noExiste.body.mensaje).toBe(mal.body.mensaje);

    // Salir.
    expect((await portal('POST', 'salir', {}, sesion)).status).toBe(200);
    expect((await portal('GET', 'yo', undefined, sesion)).status).toBe(401);
  });

  it('sin sesión (o con un token del panel, o con uno inventado) no se ve nada', async () => {
    const n = await alta('Sin Sesión Test');
    const rutas: Array<[string, string]> = [
      ['GET', 'yo'],
      ['GET', 'chats'],
      ['GET', `chats/${randomUUID()}`],
      ['PUT', `chats/${randomUUID()}`],
      ['DELETE', `chats/${randomUUID()}`],
      ['POST', 'chat'],
      ['GET', 'negocio'],
      ['PUT', 'negocio/datos'],
      ['POST', 'negocio/servicios'],
      ['GET', 'negocio/agenda'],
      ['POST', 'negocio/citas'],
      ['POST', 'negocio/turnos-sueltos'],
    ];
    for (const [metodo, camino] of rutas) {
      expect((await portal(metodo, camino, metodo === 'GET' ? undefined : {})).status, `${metodo} ${camino} sin token`).toBe(401);
      expect((await portal(metodo, camino, metodo === 'GET' ? undefined : {}, tokenPanel)).status, `${metodo} ${camino} con token del panel`).toBe(401);
      expect((await portal(metodo, camino, metodo === 'GET' ? undefined : {}, 'inventado')).status, `${metodo} ${camino} inventado`).toBe(401);
    }
    expect(n.id).toBeTruthy();
  });

  it('PC-17 y PC-19: el historial de chats, el saludo, renombrar y borrar; nunca los de otro negocio', async () => {
    const { crearChat } = await import('../src/db/portal.js');
    const n = await alta('Chats Test');
    const otro = await alta('Chats Ajeno Test');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    const vacio = await portal('GET', 'chats', undefined, sesion);
    expect(vacio.status).toBe(200);
    expect(vacio.body.chats).toEqual([]);
    // Las 10:00 en Madrid: buenos días, con el nombre del negocio.
    expect(vacio.body.saludo).toBe('Buenos días, Chats Test. ¿En qué te puedo ayudar?');
    expect(vacio.body.alta).toMatchObject({ terminada: false, hechas: [], faltan: ['negocio', 'servicios', 'profesionales', 'horario', 'reglas'] });

    const a = await crearChat(sql, n.id, 'Horarios del local');
    const ajeno = await crearChat(sql, otro.id, 'Chat del otro negocio');
    const lista = await portal('GET', 'chats', undefined, sesion);
    expect(lista.body.chats.map((c: { titulo: string }) => c.titulo)).toEqual(['Horarios del local']);
    expect((await portal('GET', `chats/${a}`, undefined, sesion)).body).toEqual({ mensajes: [] });

    expect((await portal('PUT', `chats/${a}`, { titulo: '  Horario de verano  ' }, sesion)).status).toBe(200);
    expect((await portal('GET', 'chats', undefined, sesion)).body.chats[0].titulo).toBe('Horario de verano');
    expect((await portal('PUT', `chats/${a}`, { titulo: '   ' }, sesion)).status).toBe(400);

    // El de otro negocio no existe para esta sesión, se pida como se pida.
    expect((await portal('GET', `chats/${ajeno}`, undefined, sesion)).status).toBe(404);
    expect((await portal('PUT', `chats/${ajeno}`, { titulo: 'Mío' }, sesion)).status).toBe(404);
    expect((await portal('DELETE', `chats/${ajeno}`, undefined, sesion)).status).toBe(404);
    expect((await portal('POST', 'chat', { texto: 'Hola', chatId: ajeno }, sesion)).status).toBe(404);
    const [intacto] = await sql<{ titulo: string; oculta_at: Date | null }[]>`select titulo, oculta_at from public.conversations where id = ${ajeno}`;
    expect(intacto).toMatchObject({ titulo: 'Chat del otro negocio', oculta_at: null });

    // Borrar lo saca del historial.
    expect((await portal('DELETE', `chats/${a}`, undefined, sesion)).status).toBe(200);
    expect((await portal('GET', 'chats', undefined, sesion)).body.chats).toEqual([]);
    expect((await portal('GET', `chats/${a}`, undefined, sesion)).status).toBe(404);
  });

  it('una sesión caducada no vale', async () => {
    const n = await alta('Caducada Test');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    expect((await portal('GET', 'yo', undefined, sesion)).status).toBe(200);
    await sql`update portal.sesiones set expira_at = now() - interval '1 minute' where business_id = ${n.id}`;
    expect((await portal('GET', 'yo', undefined, sesion)).status).toBe(401);
  });
});

describe('una cuenta solo ve su negocio', () => {
  it('no hay forma de pedir otro negocio: ni por la dirección ni por la API', async () => {
    const mio = await alta('Mío Test');
    const ajeno = await alta('Ajeno Test');
    const sesion = await cuentaDePrueba(mio.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);

    // La ficha que devuelve el portal es siempre la de la sesión.
    const ficha = await portal('GET', 'negocio', undefined, sesion);
    expect(ficha.body.id).toBe(mio.id);

    // Meter el id de otro negocio en la ruta no lleva a ningún sitio.
    for (const camino of [`negocio/${ajeno.id}`, `negocio/../admin/negocios/${ajeno.id}`, `negocios/${ajeno.id}`]) {
      const r = await portal('GET', camino, undefined, sesion);
      expect(r.status, camino).toBe(404);
      expect(JSON.stringify(r.body)).not.toContain('Ajeno Test');
    }

    // Y el panel sigue viendo los dos (PI-01).
    expect((await panel('GET', `negocios/${ajeno.id}`)).body.nombre).toBe('Ajeno Test');
  });

  it('lo que escribe el portal se guarda en SU negocio, no en otro', async () => {
    const mio = await alta('Escribe Mío');
    const ajeno = await alta('Escribe Ajeno');
    const sesion = await cuentaDePrueba(mio.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    const antes = await panel('GET', `negocios/${ajeno.id}`);

    const r = await portal('POST', 'negocio/servicios', { nombre: 'Peeling', descripcion: null, duracionMin: 45, bufferMin: 5, precio: 60, precioVisible: true, activo: true }, sesion);
    expect(r.status).toBe(200);
    expect(r.body.servicios.map((s: { nombre: string }) => s.nombre)).toContain('Peeling');

    const despues = await panel('GET', `negocios/${ajeno.id}`);
    expect(despues.body.servicios).toHaveLength(antes.body.servicios.length);
    // PC-05: el panel ve exactamente lo que ve el portal.
    const enElPanel = await panel('GET', `negocios/${mio.id}`);
    expect(enElPanel.body.servicios.map((s: { nombre: string }) => s.nombre).sort()).toEqual(r.body.servicios.map((s: { nombre: string }) => s.nombre).sort());
  });
});

describe('lo que el cliente no puede hacer (PC-09)', () => {
  it('no ve el tope, no lo cambia y no puede activar ni pausar su negocio', async () => {
    const n = await alta('Tope Test');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);

    const ficha = await portal('GET', 'negocio', undefined, sesion);
    expect(ficha.body.chat.topeMensualUsd).toBeUndefined();
    expect(ficha.body.chat.color).toBe('#336699');

    // Guardar el chat desde el portal conserva el tope que puso Mariana.
    const guardado = await portal('PUT', 'negocio/chat', { dominios: ['clinicatest.es'], color: '#112233', logo: null, privacidadUrl: null, topeMensualUsd: 99999 }, sesion);
    expect(guardado.status).toBe(200);
    expect(guardado.body.chat.topeMensualUsd).toBeUndefined();
    expect((await panel('GET', `negocios/${n.id}`)).body.chat).toMatchObject({ topeMensualUsd: 50, color: '#112233', dominios: ['clinicatest.es'] });

    // Activar, pausar y la clave no existen en el portal.
    for (const camino of ['negocio/activar', 'negocio/pausar', 'negocio/clave', 'negocio/probar', 'negocio/conversaciones', 'consumo']) {
      expect((await portal('POST', camino, {}, sesion)).status, camino).toBe(404);
    }
    expect((await panel('GET', `negocios/${n.id}`)).body.estado).toBe('trial');
  });
});

describe('recordatorios (Fase 6: PN-01, PN-02, PN-09)', () => {
  it('el cliente cambia sus recordatorios y su email; el dominio propio solo lo ve y lo pone el panel', async () => {
    const n = await alta('Recordatorios Test');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);

    const ficha = await portal('GET', 'negocio', undefined, sesion);
    expect(ficha.body.recordatorios).toEqual({ activos: true, horasAntes: 24, emailNegocio: null });

    // Mariana le pone el dominio propio desde el panel (PN-09 B).
    const fp = (await panel('GET', `negocios/${n.id}`)).body;
    const p = await panel('PUT', `negocios/${n.id}/recordatorios`, { ...fp.recordatorios, dominioRemitente: 'Recordatorios-Test.ES', version: fp.versiones.recordatorios });
    expect(p.status).toBe(200);
    expect(p.body.recordatorios.dominioRemitente).toBe('recordatorios-test.es');
    expect((await panel('PUT', `negocios/${n.id}/recordatorios`, { ...p.body.recordatorios, dominioRemitente: 'no es dominio', version: p.body.versiones.recordatorios })).status).toBe(400);

    // El portal guarda lo suyo y, aunque mande un dominio, no lo toca.
    const f2 = (await portal('GET', 'negocio', undefined, sesion)).body;
    const r = await portal('PUT', 'negocio/recordatorios', { activos: false, horasAntes: 48, emailNegocio: 'Hola@Recordatorios-Test.es', dominioRemitente: 'otro.es', version: f2.versiones.recordatorios }, sesion);
    expect(r.status).toBe(200);
    expect(r.body.recordatorios).toEqual({ activos: false, horasAntes: 48, emailNegocio: 'hola@recordatorios-test.es' });
    expect((await panel('GET', `negocios/${n.id}`)).body.recordatorios).toEqual({ activos: false, horasAntes: 48, emailNegocio: 'hola@recordatorios-test.es', dominioRemitente: 'recordatorios-test.es' });

    // Lo que no vale.
    const v = r.body.versiones.recordatorios;
    expect((await portal('PUT', 'negocio/recordatorios', { activos: true, horasAntes: 0, emailNegocio: null, version: v }, sesion)).status).toBe(400);
    expect((await portal('PUT', 'negocio/recordatorios', { activos: true, horasAntes: 169, emailNegocio: null, version: v }, sesion)).status).toBe(400);
    // Caso 43 del plan: 500 horas o un texto tampoco se guardan, y el mensaje se entiende.
    for (const raro of [500, 'veinte', null]) {
      const r = await portal('PUT', 'negocio/recordatorios', { activos: true, horasAntes: raro, emailNegocio: null, version: v }, sesion);
      expect(r.status).toBe(400);
      expect(String(r.body.error)).not.toMatch(/zod|undefined|expected|invalid_type/i);
    }
    const malEmail = await portal('PUT', 'negocio/recordatorios', { activos: true, horasAntes: 24, emailNegocio: 'hola@', version: v }, sesion);
    expect(malEmail.status).toBe(400);
    expect(malEmail.body.mensaje).toContain('El email del negocio no es válido');
    // PI-22: con la versión de antes, no pisa.
    expect((await portal('PUT', 'negocio/recordatorios', { activos: true, horasAntes: 24, emailNegocio: null, version: f2.versiones.recordatorios }, sesion)).status).toBe(409);
  });
});

describe('la agenda del portal (PC-16)', () => {
  it('carga una cita a mano, la ve en su columna y la cancela; el panel ve lo mismo', async () => {
    const n = await alta('Agenda Portal');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);

    const cita = await portal(
      'POST',
      'negocio/citas',
      { serviceId: n.servicioId, staffId: n.profesionalId, fecha: '2030-10-15', hora: '10:15', telefono: '+34999100100', nombre: 'Clienta Portal', email: 'clienta-portal@ejemplo.test', notas: null },
      sesion,
    );
    expect(cita.status).toBe(201);
    expect(email.enviados.at(-1)?.asunto).toContain('Agenda Portal');

    const agenda = await portal('GET', 'negocio/agenda?fecha=2030-10-15', undefined, sesion);
    expect(agenda.status).toBe(200);
    expect(agenda.body.profesionales.map((p: { nombre: string }) => p.nombre)).toEqual(['Núria']);
    expect(agenda.body.dias[0].citas).toMatchObject([{ horaInicio: '10:15', horaFin: '11:15', servicio: 'Limpieza', profesional: 'Núria', staffId: n.profesionalId }]);
    expect(agenda.body.dias[0].tramos).toMatchObject([{ staffId: n.profesionalId, desde: '10:00', hasta: '14:00', suelto: false }]);

    // La semana, y el panel viendo lo mismo (PC-05).
    const semana = await portal('GET', 'negocio/agenda?fecha=2030-10-14&dias=7', undefined, sesion);
    expect(semana.body.dias).toHaveLength(7);
    expect(semana.body.dias[1].citas).toHaveLength(1);
    const enElPanel = await panel('GET', `negocios/${n.id}/agenda?fecha=2030-10-15`);
    expect(enElPanel.body.dias[0].citas[0].id).toBe(cita.body.id);

    // Fuera de horario no la carga y lo dice con palabras.
    const fuera = await portal('POST', 'negocio/citas', { serviceId: n.servicioId, staffId: n.profesionalId, fecha: '2030-10-15', hora: '22:00', telefono: '+34999100101', nombre: 'Tarde', email: 'tarde@example.com', notas: null }, sesion);
    expect(fuera.status).toBe(409);
    expect(fuera.body.mensaje).toContain('fuera del horario');

    // Ni encima de otra, ni en un festivo (Agenda, plan del portal nuevo).
    const datos = { serviceId: n.servicioId, staffId: n.profesionalId, telefono: '+34999100102', nombre: 'Otra', email: 'otra@example.com', notas: null };
    expect((await portal('POST', 'negocio/citas', { ...datos, fecha: '2030-10-15', hora: '10:45' }, sesion)).status).toBe(409);
    await portal('POST', 'negocio/festivos', { staffId: null, fechaDesde: '2030-10-16', motivo: 'Festivo' }, sesion);
    expect((await portal('POST', 'negocio/citas', { ...datos, fecha: '2030-10-16', hora: '10:45' }, sesion)).status).toBe(409);
    // Lo mismo al moverla: se queda donde estaba.
    expect((await portal('POST', `negocio/citas/${cita.body.id}/mover`, { fecha: '2030-10-16', hora: '10:15', staffId: n.profesionalId }, sesion)).status).toBe(409);

    // PC-27: alargarla o acortarla desde la agenda. La clienta recibe la hora de fin nueva, y la de antes no queda como cancelada.
    const agendaDe = async (f: string) => ((await portal('GET', `negocio/agenda?fecha=${f}`, undefined, sesion)).body.dias[0].citas as { id: string; horaInicio: string; horaFin: string; estado: string }[]);
    const [era] = (await agendaDe('2030-10-15')).filter((c) => c.id === cita.body.id);
    const mover = (id: string, b: object) => portal('POST', `negocio/citas/${id}/mover`, { fecha: '2030-10-15', hora: era!.horaInicio, ...b }, sesion);
    for (const duracionMin of [0, 4, 721, 30.5, '30']) expect((await mover(cita.body.id, { duracionMin })).status).toBe(400);
    // Hasta después del cierre no cabe, y se queda como estaba.
    expect((await mover(cita.body.id, { duracionMin: 720 })).status).toBe(409);
    expect(await agendaDe('2030-10-15')).toContainEqual(expect.objectContaining({ id: cita.body.id, horaFin: era!.horaFin, estado: 'confirmada' }));
    const corta = await mover(cita.body.id, { duracionMin: 20 });
    expect(corta.status, JSON.stringify(corta.body)).toBe(200);
    expect(email.enviados.at(-1)?.texto).toContain('ahora termina a las');
    const citas = await agendaDe('2030-10-15');
    expect(citas.find((c) => c.id === cita.body.id)).toBeUndefined();
    expect(citas.find((c) => c.id === corta.body.id)).toMatchObject({ horaInicio: era!.horaInicio, estado: 'confirmada' });
    cita.body.id = corta.body.id;

    // Cancelar desde el portal manda el aviso (PW-10).
    const cancelada = await portal('POST', `negocio/citas/${cita.body.id}/cancelar`, {}, sesion);
    expect(cancelada.body).toEqual({ cancelada: true });
    expect(email.enviados.at(-1)?.asunto).toBe('Cita cancelada en Agenda Portal');
  });

  it('una cuenta no ve ni cancela las citas de otro negocio', async () => {
    const mio = await alta('Agenda Mía');
    const otro = await alta('Agenda Otra');
    const sesion = await cuentaDePrueba(mio.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    const ajena = await panel('POST', `negocios/${otro.id}/citas`, { serviceId: otro.servicioId, staffId: otro.profesionalId, fecha: '2030-10-15', hora: '11:00', email: 'ajena@example.com', telefono: '+34999100200', nombre: 'Clienta Ajena' });
    expect(ajena.status).toBe(201);

    const agenda = await portal('GET', 'negocio/agenda?fecha=2030-10-15', undefined, sesion);
    expect(agenda.body.dias[0].citas).toHaveLength(0);
    const intento = await portal('POST', `negocio/citas/${ajena.body.id}/cancelar`, {}, sesion);
    expect(intento.status).toBe(404);
    expect(intento.body.mensaje).toBe('Esa cita no existe en este negocio.');
    expect((await panel('GET', `negocios/${otro.id}/agenda?fecha=2030-10-15`)).body.dias[0].citas[0].estado).toBe('confirmada');
  });
});

describe('turnos sueltos (PC-06)', () => {
  it('se cargan desde el portal y desde el panel, y el motor los aplica', async () => {
    const n = await alta('Turnos Portal');
    const sesion = await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    // El domingo 2030-10-20 el local cierra; con turno suelto, Núria trabaja.
    const r = await portal('POST', 'negocio/turnos-sueltos', { staffId: n.profesionalId, fecha: '2030-10-20', apertura: '10:00', cierre: '14:00', motivo: 'Puente' }, sesion);
    expect(r.status).toBe(200);
    expect(r.body.turnosSueltos).toMatchObject([{ fecha: '2030-10-20', apertura: '10:00', cierre: '14:00', motivo: 'Puente' }]);

    const agenda = await portal('GET', 'negocio/agenda?fecha=2030-10-20', undefined, sesion);
    expect(agenda.body.dias[0].tramos).toMatchObject([{ desde: '10:00', hasta: '14:00', suelto: true }]);

    // Y el agente de las clientas puede dar cita ese día (el motor, D-26).
    const cita = await portal('POST', 'negocio/citas', { serviceId: n.servicioId, staffId: n.profesionalId, fecha: '2030-10-20', hora: '10:00', telefono: '+34999100300', nombre: 'Domingo', email: 'domingo@example.com', notas: null }, sesion);
    expect(cita.status).toBe(201);

    // Las horas y el día se validan.
    expect((await portal('POST', 'negocio/turnos-sueltos', { staffId: n.profesionalId, fecha: '2030-10-21', apertura: '14:00', cierre: '10:00' }, sesion)).status).toBe(400);
    expect((await portal('POST', 'negocio/turnos-sueltos', { staffId: n.profesionalId, fecha: '2030-10-20', apertura: '12:00', cierre: '16:00' }, sesion)).status).toBe(409);

    // Borrarlo desde el panel (PC-06: también desde tu panel).
    const id = r.body.turnosSueltos[0].id as string;
    const borrado = await panel('DELETE', `negocios/${n.id}/turnos-sueltos/${id}`);
    expect(borrado.status).toBe(200);
    expect(borrado.body.turnosSueltos).toHaveLength(0);
  });
});

describe('el aviso de alta terminada (PC-13)', () => {
  it('aparece en el panel y se apaga al revisarlo', async () => {
    const n = await alta('Aviso Test');
    await cuentaDePrueba(n.id, `contacto-${randomUUID().slice(0, 6)}@ejemplo.test`);
    expect((await panel('GET', 'altas')).body.map((a: { businessId: string }) => a.businessId)).not.toContain(n.id);

    await sql`update portal.alta set terminada_at = now() where business_id = ${n.id}`;
    const pendientes = await panel('GET', 'altas');
    expect(pendientes.body.map((a: { businessId: string }) => a.businessId)).toContain(n.id);
    expect(pendientes.body.find((a: { businessId: string }) => a.businessId === n.id).negocio).toBe('Aviso Test');

    const revisada = await panel('POST', `negocios/${n.id}/alta/revisada`);
    expect(revisada.body.map((a: { businessId: string }) => a.businessId)).not.toContain(n.id);
  });
});

describe('el alta a mano (PC-32)', () => {
  const REGLAS = { antelacionMinHoras: 2, intervaloHuecosMin: 30, margenDentroHorario: true, asignacionProfesional: 'preguntar', politicaCancelacion: null, cancelacionModo: 'informar', cancelacionPlazoHoras: 24 };
  const DATOS = { nombre: 'A Mano Test', sector: 'estética', timezone: 'Europe/Madrid', direccion: null, telefonoHumano: null, tonoDeVoz: null, mensajeBienvenida: null };
  async function vacio(): Promise<{ id: string; s: string; hechas: () => Promise<string[]> }> {
    const c = await panel('POST', 'negocios', { nombre: 'A Mano Test', sector: 'estética' });
    const id = c.body.id as string;
    creados.push(id);
    const s = await cuentaDePrueba(id, `mano-${randomUUID().slice(0, 6)}@ejemplo.test`);
    return { id, s, hechas: async () => (await portal('GET', 'yo', undefined, s)).body.alta.hechas };
  }

  it('cada paso guardado cuenta, solo si está lo mínimo, y con los cinco se envía a revisión una vez', async () => {
    const { id, s, hechas } = await vacio();
    const avisada = async () => (await panel('GET', 'altas')).body.some((a: { businessId: string }) => a.businessId === id);
    expect(await hechas()).toEqual([]);

    // Sin dirección ni teléfono, «Tu negocio» no está hecho.
    expect((await portal('PUT', 'negocio/datos', DATOS, s)).status).toBe(200);
    expect(await hechas()).toEqual([]);
    await portal('PUT', 'negocio/datos', { ...DATOS, direccion: 'Calle Inventada 1', telefonoHumano: '+34910000123' }, s);
    expect(await hechas()).toEqual(['negocio']);

    // Lo que falla no cuenta.
    expect((await portal('POST', 'negocio/servicios', { nombre: '' }, s)).status).toBe(400);
    expect(await hechas()).toEqual(['negocio']);
    const srv = await portal('POST', 'negocio/servicios', { nombre: 'Limpieza', descripcion: null, duracionMin: 60, bufferMin: 0, precio: 40, precioVisible: true, activo: true }, s);
    const pro = await portal('POST', 'negocio/profesionales', { nombre: 'Núria', activo: true, servicioIds: [srv.body.servicios[0].id] }, s);

    // El horario de una persona no es el del local.
    await portal('PUT', 'negocio/horario', { staffId: pro.body.profesionales[0].id, tramos: SEMANA }, s);
    expect(await hechas()).toEqual(['negocio', 'servicios', 'profesionales']);
    await portal('PUT', 'negocio/horario', { staffId: null, tramos: SEMANA }, s);

    // Las reglas traen valores: hasta que no se guardan, no cuentan, y sin ellas no se envía.
    const pronto = await portal('POST', 'alta/terminar', undefined, s);
    expect(pronto.status).toBe(409);
    expect(pronto.body.mensaje).toBe('Todavía falta: Reservas y cancelación.');
    expect(await avisada()).toBe(false);
    await portal('PUT', 'negocio/reglas', REGLAS, s);
    expect(await hechas()).toEqual(['negocio', 'servicios', 'profesionales', 'horario', 'reglas']);

    expect((await portal('POST', 'alta/terminar', undefined, s)).body).toEqual({ terminada: true });
    expect((await portal('GET', 'yo', undefined, s)).body.alta.terminada).toBe(true);
    expect(await avisada()).toBe(true);
    // Revisada por Mariana, pulsar otra vez no repite el aviso.
    await panel('POST', `negocios/${id}/alta/revisada`);
    expect((await portal('POST', 'alta/terminar', undefined, s)).status).toBe(200);
    expect(await avisada()).toBe(false);
  });

  it('un paso hecho que se quedó sin datos no deja enviarla', async () => {
    const { id, s } = await vacio();
    await sql`update portal.alta set secciones_hechas = '{negocio,servicios,profesionales,horario,reglas}' where business_id = ${id}`;
    const r = await portal('POST', 'alta/terminar', undefined, s);
    expect(r.status).toBe(409);
    expect(r.body.mensaje).toBe('Todavía falta: Tu negocio, Servicios, Tu equipo, Horarios.');
  });

  it('sin sesión no se envía, y lo que guarda Mariana en su panel no marca pasos', async () => {
    expect((await portal('POST', 'alta/terminar')).status).toBe(401);
    expect((await portal('POST', 'alta/terminar', undefined, tokenPanel)).status).toBe(401);
    const n = await alta('Panel No Marca');
    const s = await cuentaDePrueba(n.id, `panel-${randomUUID().slice(0, 6)}@ejemplo.test`);
    expect((await portal('GET', 'alta/terminar', undefined, s)).status).toBe(405);
    expect((await portal('GET', 'yo', undefined, s)).body.alta.hechas).toEqual([]);
  });
});

describe('la guía de la primera vez (PC-23)', () => {
  it('se guarda por cuenta, y solo la propia', async () => {
    const n = await alta('Guía Test');
    const una = await cuentaDePrueba(n.id, `una-${randomUUID().slice(0, 6)}@ejemplo.test`);
    const otra = await cuentaDePrueba(n.id, `otra-${randomUUID().slice(0, 6)}@ejemplo.test`);
    expect((await portal('GET', 'yo', undefined, una)).body.guia).toEqual({ entrada: false, portal: false });

    expect((await portal('POST', 'guia', { recorrido: 'entrada' }, una)).status).toBe(200);
    expect((await portal('POST', 'guia', { recorrido: 'entrada' }, una)).status).toBe(200); // repetirla no falla
    expect((await portal('GET', 'chats', undefined, una)).body.guia).toEqual({ entrada: true, portal: false });
    expect((await portal('GET', 'yo', undefined, otra)).body.guia).toEqual({ entrada: false, portal: false });
  });

  it('sin sesión del portal, o con la del panel, no se marca nada', async () => {
    expect((await portal('POST', 'guia', { recorrido: 'entrada' })).status).toBe(401);
    expect((await portal('POST', 'guia', { recorrido: 'entrada' }, tokenPanel)).status).toBe(401);
  });

  it('una guía que no existe se rechaza', async () => {
    const n = await alta('Guía Mal Test');
    const s = await cuentaDePrueba(n.id, `mal-${randomUUID().slice(0, 6)}@ejemplo.test`);
    expect((await portal('POST', 'guia', { recorrido: 'otra' }, s)).status).toBe(400);
  });
});

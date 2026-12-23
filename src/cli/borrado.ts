// =============================================================================
// Borrado de datos desde la Terminal (PD-13; RGPD · R.6 y R.6b: PL-06, PL-10)
// =============================================================================
//   npm run borrado                                   # qué se borraría (no borra)
//   npm run borrado -- --si                            # la pasada de cada noche, ahora
//   npm run borrado -- --si --meses 12                 # solo el texto, con otra retención
//   npm run borrado -- --negocio clinica-olea --clienta maria@x.com --descargar datos.html
//   npm run borrado -- --negocio clinica-olea --clienta maria@x.com --si
//   npm run borrado -- --negocio clinica-olea --clienta +34600111222 --si --cancelar-citas
//   npm run borrado -- --programar                     # en la base de DATABASE_URL: pg_cron, cada noche
//   npm run borrado -- --desprogramar
//
// Lo normal es que la clínica lo haga desde su portal (PL-06): esto llama a las
// mismas funciones. Con citas por venir no borra sin --cancelar-citas (PL-10).
//
// Sin --si no borra nada: cuenta lo que hay. Borrar es irreversible (las copias
// de seguridad de Supabase lo conservan hasta que rotan, PD-11).
//
// --programar deja la tarea puesta en la base (Supabase): todo ocurre dentro de
// Postgres, sin secretos ni llamadas a la API. Solo con el visto bueno de
// Mariana: toca la nube.
// =============================================================================

import { existsSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { emailDesdeEnv } from '../adapters/email/index.js';
import { AvisoNoEnviado, borrarClientaConCitas, documentoDeClienta } from '../citas/clienta.js';
import { BusinessNotFoundError, loadBusinessConfig } from '../config/business.js';
import { normalizarTelefono } from '../core/phone.js';
import { borrarAccesosVencidos, borrarConversacionesVencidas, buscarClienta, fichaDeClienta, MESES_RETENCION } from '../db/borrado.js';
import { createSql } from '../db/client.js';

const USO = `Uso:
  npm run borrado [-- --meses 6]                                  ensaya el borrado de lo vencido
  npm run borrado -- --si [--meses 6]                             lo borra
  npm run borrado -- --negocio <slug> --clienta <email|teléfono> [--descargar <archivo.html>] [--si [--cancelar-citas]]
  npm run borrado -- --programar | --desprogramar                 la tarea de cada noche (pg_cron)`;

const TAREA = 'borrado-nocturno';

async function main(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { values } = parseArgs({
    options: {
      meses: { type: 'string' },
      si: { type: 'boolean' },
      negocio: { type: 'string' },
      clienta: { type: 'string' },
      descargar: { type: 'string' },
      'cancelar-citas': { type: 'boolean' },
      programar: { type: 'boolean' },
      desprogramar: { type: 'boolean' },
    },
  });

  const meses = values.meses ? Number(values.meses) : MESES_RETENCION;
  if (!Number.isInteger(meses) || meses < 1) {
    console.error('--meses tiene que ser un número entero de 1 o más.');
    return 2;
  }
  if ((values.clienta && !values.negocio) || (values.negocio && !values.clienta) || (values.descargar && !values.clienta)) {
    console.error(`Para una clienta hacen falta --negocio y --clienta.\n\n${USO}`);
    return 2;
  }

  const sql = createSql();
  try {
    // ---- La tarea de cada noche (PL-06) --------------------------------------
    if (values.programar) {
      await sql`create extension if not exists pg_cron`;
      // 03:15 UTC: de madrugada en España todo el año.
      await sql`select cron.schedule(${TAREA}, '15 3 * * *', 'select * from app.borrado_nocturno()')`;
      console.log('Programada: cada noche a las 03:15 UTC (04:15 o 05:15 en España).');
      return 0;
    }
    if (values.desprogramar) {
      await sql`select cron.unschedule(${TAREA})`;
      console.log('Quitada la tarea del borrado de cada noche.');
      return 0;
    }

    // ---- Una clienta que lo pide (derechos de acceso y de supresión) ---------
    if (values.negocio && values.clienta) {
      const config = await loadBusinessConfig(sql, { slug: values.negocio }, { pausados: true });
      const dato = values.clienta.includes('@')
        ? { email: values.clienta }
        : { telefono: normalizarTelefono(values.clienta) ?? values.clienta };
      const clienta = await buscarClienta(sql, config.id, dato);
      if (!clienta) {
        console.error(`\nNo hay ninguna clienta de ${config.nombre} con ese email o teléfono.\n`);
        return 1;
      }
      if (values.descargar) {
        const d = await documentoDeClienta(sql, config.id, clienta.id, { persona: 'MAZZMKT (npm run borrado)', origen: 'base', motivo: 'La clienta pidió sus datos' });
        writeFileSync(values.descargar, d!.html, { mode: 0o600 });
        console.log(`\nSus datos están en ${values.descargar}. Dáselos y borra el archivo.\n`);
        if (!values.si) return 0;
      }
      const porVenir = (await fichaDeClienta(sql, config.id, clienta.id))!.porVenir;
      console.log(`\n${config.nombre} · clienta ${clienta.nombre ?? '(sin nombre)'}`);
      for (const c of porVenir) console.log(`  Cita por venir: ${c.fecha} a las ${c.hora}, ${c.servicio} con ${c.profesional}`);
      if (!values.si || (porVenir.length > 0 && !values['cancelar-citas'])) {
        console.log('\n  Se borraría: su nombre, su teléfono, su email, todo su texto de chat y el contenido de sus emails y SMS.');
        console.log('  Se quedarían: sus citas en la agenda, sin nombre.');
        if (porVenir.length > 0) console.log('  Antes se cancelarían sus citas por venir, con su email: añadí --cancelar-citas (PL-10).');
        console.log(`\n  Nada borrado: volvé a correrlo con --si${porVenir.length > 0 ? ' --cancelar-citas' : ''}.\n`);
        return values.si ? 1 : 0;
      }
      const baseUrl = (process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.API_PORT ?? 4311}`).replace(/\/+$/, '');
      const r = await borrarClientaConCitas(
        { sql, email: emailDesdeEnv(), baseUrl, onError: (e) => console.error(`[error] ${e instanceof Error ? e.message : String(e)}`) },
        config.id,
        clienta.id,
        { cancelarCitas: true, origen: 'comando', hechoPor: 'MAZZMKT' },
      );
      console.log(`\n  Borrada. ${r.canceladas} citas canceladas, ${r.mensajes} mensajes y ${r.envios} emails o SMS borrados.`);
      console.log(`  ${r.citas} citas siguen en la agenda, ya sin nombre.\n`);
      return 0;
    }

    // ---- Retención: lo vencido de todos los negocios ------------------------
    if (!values.si) {
      const [r] = await sql<{ conversaciones: number; mensajes: number; envios: number }[]>`
        select count(distinct c.id)::int as conversaciones, count(m.id)::int as mensajes,
               ((select count(*) from public.email_messages where contenido_borrado_at is null and created_at < now() - make_interval(months => ${meses}))
                + (select count(*) from public.sms_messages where contenido_borrado_at is null and created_at < now() - make_interval(months => ${meses})))::int as envios
          from public.conversations c
          join public.messages m on m.conversation_id = c.id
         where c.ultimo_mensaje_at < now() - make_interval(months => ${meses})
      `;
      console.log(`\nRetención de ${meses} meses (PD-13, PL-06)\n`);
      console.log(`  Se borraría el texto de ${r?.conversaciones ?? 0} conversaciones (${r?.mensajes ?? 0} mensajes) y el contenido de ${r?.envios ?? 0} emails y SMS.`);
      console.log('  Las conversaciones, las fichas de las clientas, las citas y el consumo se quedan.');
      console.log('\n  Nada borrado: volvé a correrlo con --si.\n');
      return 0;
    }

    const r = await borrarConversacionesVencidas(sql, meses);
    console.log(`\nRetención de ${meses} meses (PD-13, PL-06)\n`);
    console.log(`  Texto borrado de ${r.conversaciones} conversaciones (${r.mensajes} mensajes), ${r.envios} emails y SMS, y ${r.resumenes} resúmenes al equipo.`);
    if (!values.meses) console.log(`  Accesos de más de un año borrados: ${await borrarAccesosVencidos(sql)}.`);
    console.log('  Las conversaciones, las fichas, las citas y el consumo siguen igual.\n');
    return 0;
  } catch (e) {
    if (e instanceof BusinessNotFoundError) {
      console.error(`\nNo hay ningún negocio con el slug "${values.negocio}".\n`);
      return 1;
    }
    if (e instanceof AvisoNoEnviado) {
      console.error('\nSus citas están canceladas, pero no ha salido el email que se lo dice: no se ha borrado. Avisadla y volvé a correrlo.\n');
      return 1;
    }
    throw e;
  } finally {
    await sql.end();
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);

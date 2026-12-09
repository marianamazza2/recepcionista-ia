// =============================================================================
// Los recordatorios desde la Terminal (Fase 6 · 6.2)
// =============================================================================
//   npm run recordatorios -- --ensayo        # qué recordatorios tocan ahora (no manda nada)
//   npm run recordatorios                    # una pasada: los manda (proveedor de .env)
//   npm run recordatorios -- --programar     # en la base de DATABASE_URL: pg_cron cada 15 min
//   npm run recordatorios -- --desprogramar  # quita esa tarea
//
// En la nube los manda la tarea programada (pg_cron + pg_net de Supabase,
// cada 15 minutos), que llama a POST {PUBLIC_API_URL}/api/tareas/recordatorios
// con TAREAS_SECRET. --programar la deja puesta: guarda el secreto en el
// Vault de Supabase (nunca en una migración ni en el repo) y crea la tarea.
// Solo con el visto bueno de Mariana: toca la base de la nube.
//
// Sin RESEND_API_KEY y EMAIL_DOMINIO, los emails van al proveedor de prueba
// (salen aquí, no se envían).
// =============================================================================

import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { emailDesdeEnv } from '../adapters/email/index.js';
import { enviarRecordatorios } from '../citas/recordatorios.js';
import { createSql } from '../db/client.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const { values } = parseArgs({
  options: { ensayo: { type: 'boolean' }, programar: { type: 'boolean' }, desprogramar: { type: 'boolean' } },
});

const sql = createSql();
try {
  if (values.programar) {
    const url = process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
    const secreto = process.env.TAREAS_SECRET?.trim();
    if (!url || !secreto) throw new Error('Faltan PUBLIC_API_URL y TAREAS_SECRET en .env');
    await sql`create extension if not exists pg_cron`;
    await sql`create extension if not exists pg_net`;
    await sql`delete from vault.secrets where name = 'tareas_secret'`;
    await sql`select vault.create_secret(${secreto}, 'tareas_secret', 'Fase 6: el secreto de /api/tareas/recordatorios')`;
    const llamada = `select net.http_post(
      url := ${sqlTexto(`${url}/api/tareas/recordatorios`)},
      headers := jsonb_build_object('content-type', 'application/json',
        'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tareas_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000)`;
    await sql`select cron.schedule('recordatorios', '*/15 * * * *', ${llamada})`;
    console.log(`Programada: cada 15 minutos, POST ${url}/api/tareas/recordatorios.`);
  } else if (values.desprogramar) {
    await sql`select cron.unschedule('recordatorios')`;
    console.log('Quitada la tarea de los recordatorios.');
  } else if (values.ensayo) {
    const filas = await sql<{ negocio: string; start_at: Date; envio_at: Date; reintento: boolean }[]>`
      select b.nombre as negocio, p.start_at, p.envio_at, p.email_id is not null as reintento
        from public.businesses b
        cross join lateral app.recordatorios_pendientes(b.id, now()) p
       where b.estado <> 'pausado' and b.recordatorios_activos
       order by b.nombre, p.start_at`;
    if (filas.length === 0) console.log('Ahora no toca ningún recordatorio.');
    for (const f of filas) {
      console.log(`${f.negocio}: cita ${f.start_at.toISOString()} (tocaba ${f.envio_at.toISOString()})${f.reintento ? ' · reintento' : ''}`);
    }
  } else {
    const baseUrl = (process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.API_PORT ?? 4311}`).replace(/\/+$/, '');
    const r = await enviarRecordatorios({
      sql,
      email: emailDesdeEnv(),
      baseUrl,
      onError: (e) => console.error(`[error] ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`),
    });
    console.log(`Negocios: ${r.negocios} · enviados: ${r.enviados} · fallidos: ${r.fallidos} · saltados: ${r.saltados}`);
  }
} finally {
  await sql.end();
}

function sqlTexto(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

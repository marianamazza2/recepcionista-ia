// =============================================================================
// Leer UNA conversación de la base, con registro y sin datos (RGPD · R.6b, PL-09)
// =============================================================================
//   npm run conversacion -- --conv <uuid> --motivo "Fallo al reservar"
//   ./scripts/con-supabase.sh npm run conversacion -- --conv <uuid> --motivo "…"
//
// Es la ÚNICA forma de leer el chat de una clínica fuera del panel. Primero
// queda apuntado en el registro que la clínica ve en su portal (quién, cuándo y
// por qué) y después sale la conversación con el nombre, el teléfono y el email
// tapados. Si no se puede apuntar, no sale nada. La skill consultar-base se
// niega a enseñar conversaciones de clínicas y manda aquí.
//
// El motivo sale de una lista fija y quién lee va fijo: nada de texto libre,
// porque la clínica lo ve al momento (PL-14).
// =============================================================================

import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { utcToLocal } from '../core/time.js';
import { MOTIVOS_DE_ACCESO, motivoDeAcceso, PERSONA_EN_LA_BASE } from '../db/accesos.js';
import { createSql } from '../db/client.js';
import { datosEnHerramientas, tapador } from '../db/tapar.js';
import { leerConversacion } from '../db/visor.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { values } = parseArgs({ options: { conv: { type: 'string' }, motivo: { type: 'string' } } });
  const motivo = motivoDeAcceso(values.motivo);
  if (!values.conv || !UUID.test(values.conv) || !motivo) {
    console.error('Uso: npm run conversacion -- --conv <id de la conversación> --motivo "<motivo>"\nLa clínica ve el motivo en su portal. Tiene que ser uno de estos:\n' + MOTIVOS_DE_ACCESO.map((m) => `  · ${m}`).join('\n'));
    return 2;
  }
  const sql = createSql();
  try {
    const [c] = await sql<{ business_id: string; negocio: string; timezone: string; nombre: string | null; email: string | null; telefono: string | null }[]>`
      select c.business_id, b.nombre as negocio, b.timezone, cu.nombre, cu.email, cu.telefono
        from public.conversations c
        join public.businesses b on b.id = c.business_id
        left join public.customers cu on cu.business_id = c.business_id and cu.id = c.customer_id
       where c.id = ${values.conv}::uuid and not c.alta`;
    if (!c) {
      console.error('No existe esa conversación.');
      return 1;
    }
    const conv = await leerConversacion(sql, c.business_id, values.conv, { origen: 'base', motivo });
    if (!conv) return 1;

    const conocido = datosEnHerramientas(conv.lineas.filter((l) => l.tipo === 'herramienta').map((l) => [l.entrada, l.resultado]));
    if (c.nombre) conocido.nombres.push(c.nombre);
    for (const x of [c.email, c.telefono]) if (x) conocido.otros.push(x);
    const t = tapador(conocido);
    const hora = (d: Date) => {
      const l = utcToLocal(d, c.timezone);
      return `${l.fecha} ${l.hora}`;
    };

    console.log(`\n${c.negocio} · conversación del ${hora(conv.creada)} · ${conv.estado}`);
    console.log(`Apuntado en el registro que ve la clínica: ${PERSONA_EN_LA_BASE}, «${motivo}».\n`);
    for (const l of conv.lineas) {
      if (l.tipo === 'clienta') console.log(`${hora(l.fecha)}  CLIENTA     ${t(l.texto)}`);
      else if (l.tipo === 'asistente') console.log(`${hora(l.fecha)}  ASISTENTE   ${t(l.texto)}${l.respuestaFija ? `  [respuesta fija: ${l.respuestaFija}]` : ''}`);
      else console.log(`${hora(l.fecha)}  herramienta ${l.nombre} ${t(JSON.stringify(l.entrada))}\n                  → ${l.error ? 'ERROR ' : ''}${t(JSON.stringify(l.resultado))}`);
    }
    if (conv.lineas.length === 0) console.log('El texto ya se ha borrado.');
    for (const d of conv.derivaciones) console.log(`${hora(d.creada)}  AL EQUIPO   ${t(d.motivo ?? '')}`);
    console.log('');
    return 0;
  } finally {
    await sql.end();
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);

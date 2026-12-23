// =============================================================================
// Cargar el texto de privacidad que la clínica añade a su web (RGPD · R.2, PL-07)
// =============================================================================
//   npm run texto:privacidad -- --archivo docs/rgpd/2-texto-de-privacidad.md
//   npm run texto:privacidad -- --quitar
//
// El texto no va en el repositorio (es público): vive en panel.textos y lo
// enseña el portal con un botón «Copiar». Del archivo se toma lo que hay bajo
// «## Texto para pegar», hasta la línea «---» o el siguiente título.
// En la nube, solo con el texto revisado por el abogado y el visto bueno de Mariana.
// =============================================================================

import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { createSql } from '../db/client.js';

/** Lo que se pega, sin las negritas del Markdown. */
export function textoParaPegar(md: string): string | null {
  const m = /^## Texto para pegar[^\n]*\n([\s\S]*?)(?=^---\s*$|^## |(?![\s\S]))/m.exec(md);
  return m?.[1]?.replace(/\*\*(.+?)\*\*/g, '$1').trim() || null;
}

async function main(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { values } = parseArgs({ options: { archivo: { type: 'string' }, quitar: { type: 'boolean' } } });
  if (!values.archivo && !values.quitar) {
    console.error('Uso: npm run texto:privacidad -- --archivo <texto.md> | --quitar');
    return 2;
  }
  const texto = values.quitar ? null : textoParaPegar(readFileSync(values.archivo!, 'utf8'));
  if (!values.quitar && !texto) {
    console.error('Ese archivo no tiene nada bajo «## Texto para pegar».');
    return 1;
  }
  const sql = createSql();
  try {
    if (texto) {
      await sql`
        insert into panel.textos (clave, texto) values ('privacidad', ${texto})
        on conflict (clave) do update set texto = excluded.texto, actualizado_at = now()`;
      console.log(`Texto de privacidad cargado (${texto.length} caracteres).`);
    } else {
      await sql`delete from panel.textos where clave = ${'privacidad'}`;
      console.log('Texto de privacidad quitado: el portal dice que todavía no está listo.');
    }
    return 0;
  } finally {
    await sql.end();
  }
}

if (process.argv[1]?.endsWith('texto-privacidad.ts')) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}

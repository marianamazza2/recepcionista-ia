// =============================================================================
// T-06: ninguna consulta suelta sin parámetros (cierre de la Fase 7, 22/12/2026)
// =============================================================================
// Con más consultas a la vez que conexiones, las que no llevan ${parámetro}
// cuelgan el pooler en modo transacción, el de Vercel (src/db/client.ts). En
// local no se puede reproducir, así que se mira el código. `src/cli/` queda
// fuera: son comandos de una consulta a la vez.
// =============================================================================

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

const SUELTA = /(?<![\w$])(?:\w+\.)*sql(?:<[^`;]*?>)?`([^`]*)`/g;

function sinParametros(codigo: string): string[] {
  return [...codigo.matchAll(SUELTA)].map((m) => m[1]!).filter((q) => !q.includes('${'));
}

it('el detector ve las que no llevan parámetro y deja las que sí', () => {
  expect(sinParametros('await deps.sql<{ a: string }[]>`select 1`')).toEqual(['select 1']);
  expect(sinParametros('await sql`select ${1}::int`; await tx`select 1`')).toEqual([]);
});

it('en src/ toda consulta fuera de una transacción lleva al menos un parámetro', () => {
  const malas = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && !f.startsWith('cli/'))
    .flatMap((f) => sinParametros(readFileSync(join('src', f), 'utf8')).map((q) => `${f}: ${q.trim().slice(0, 80)}`));
  expect(malas).toEqual([]);
});

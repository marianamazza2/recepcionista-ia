// =============================================================================
// Los colores salen de un solo sitio (portal nuevo · N.11; PC-28)
// Ninguna pantalla del portal ni del panel escribe un color a mano: ni un
// código, ni los de Tailwind. Todos están en admin/src/tiqsi.css.
// =============================================================================

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

const RAIZ = 'admin/src';
/** No son del aspecto de Tiqsi: el color del chat de cada clínica y el fondo de una foto al reducirla. */
const APARTE = new Set(['ficha/web.tsx', 'logo.ts', 'portal/adjuntar.ts']);
const A_MANO = /#[0-9a-f]{6}\b|['"]#[0-9a-f]{3}['"]|\b(?:rgba?|hsla?|oklch)\(|\b(?:bg|text|border|ring|divide|from|to|fill|stroke|outline|accent|shadow)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)/i;

it('ninguna pantalla escribe un color a mano', () => {
  const archivos = readdirSync(RAIZ, { recursive: true }).map(String).filter((f) => /\.(tsx?|css)$/.test(f) && f !== 'tiqsi.css' && !APARTE.has(f));
  expect(archivos.length).toBeGreaterThan(30);
  const mal = archivos.flatMap((f) => readFileSync(join(RAIZ, f), 'utf8').split('\n').flatMap((l, i) => (A_MANO.test(l) ? [`${f}:${i + 1} ${l.trim().slice(0, 90)}`] : [])));
  expect(mal).toEqual([]);
});

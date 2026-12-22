// =============================================================================
// Cliente de Postgres
// =============================================================================
// Una sola forma de abrir la conexión, para el backend y para los tests. La
// cadena sale de DATABASE_URL: el Postgres local o el de Supabase.
//
// T-06 · Fuera de una transacción, toda consulta lleva al menos un ${parámetro}.
// postgres.js manda las que no llevan ninguno en ráfaga por una conexión
// ocupada, sin esperar respuesta, y el pooler de Supabase en modo transacción
// (el de Vercel) pierde respuestas: la conexión se queda colgada para siempre.
// Medido el 22/12/2026: con 5 conexiones, basta con 6 consultas a la vez. En
// local y en modo sesión no pasa. Lo vigila tests/consultas-sin-parametros.test.ts.
// =============================================================================

import postgres, { type Options, type Sql } from 'postgres';

export function createSql(
  url: string | undefined = process.env.DATABASE_URL,
  options: Options<{}> = {},
): Sql {
  if (!url) {
    throw new Error('Falta DATABASE_URL (ver .env.example)');
  }
  return postgres(url, {
    // El pooler de Supabase en modo transacción no admite sentencias
    // preparadas con nombre; sin ellas funciona igual en todos los modos.
    prepare: false,
    // Los NOTICE de Postgres no le interesan a la aplicación.
    onnotice: () => {},
    ...options,
  });
}

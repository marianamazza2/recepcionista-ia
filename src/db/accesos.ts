// =============================================================================
// Quién leyó cada conversación (RGPD · R.3 y R.6b; PL-05, PL-09)
// =============================================================================
// Cada vez que alguien de MAZZMKT lee una conversación queda una fila en
// accesos_conversacion: quién, cuál y cuándo. La clínica lo ve en su portal.
//
//   · Se apunta EN LA MISMA TRANSACCIÓN que la lectura: si no se puede apuntar,
//     no se enseña (AccesoNoApuntado). Por eso apuntarAcceso recibe la `tx`.
//   · Al leer la base (PL-09) no hay texto libre: el motivo sale de una lista y
//     quién es va fijo (PL-14). Lo garantiza también la base.
//   · Dura un año y nadie lo edita ni lo borra antes: lo impide la base (RA014).
// =============================================================================

import type { Sql, TransactionSql } from 'postgres';

import { inTenant } from './tenant.js';

/** PL-14: lo único que se puede poner como motivo; es lo que lee la clínica. La misma lista, en la base. */
export const MOTIVOS_DE_ACCESO = ['Fallo al reservar', 'Fallo al cambiar o cancelar', 'Respuesta incorrecta', 'Consulta de la clínica'] as const;
export type MotivoDeAcceso = (typeof MOTIVOS_DE_ACCESO)[number];

/** Quién figura al leer la base: fijo, por lo mismo (PL-14). */
export const PERSONA_EN_LA_BASE = 'MAZZMKT (consulta directa)';

/** El motivo de la lista, dé igual cómo estén las mayúsculas o las tildes; null si no es de la lista. */
export function motivoDeAcceso(texto: string | undefined): MotivoDeAcceso | null {
  const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  return MOTIVOS_DE_ACCESO.find((m) => llano(m) === llano(texto ?? '')) ?? null;
}

/** Quién lee y desde dónde. Con origen 'base' (PL-09), el motivo es obligatorio. */
export type QuienLee = { persona: string; origen: 'panel' } | { origen: 'base'; motivo: MotivoDeAcceso };

/** PL-05: sin apunte no se enseña la conversación. */
export class AccesoNoApuntado extends Error {
  constructor(causa: unknown) {
    super('No se ha podido apuntar el acceso (PL-05)', { cause: causa });
    this.name = 'AccesoNoApuntado';
  }
}

export async function apuntarAcceso(tx: TransactionSql, businessId: string, conversationId: string, quien: QuienLee): Promise<void> {
  try {
    await tx`
      insert into public.accesos_conversacion (business_id, conversation_id, persona, origen, motivo)
      values (${businessId}::uuid, ${conversationId}::uuid, ${quien.origen === 'base' ? PERSONA_EN_LA_BASE : quien.persona}, ${quien.origen}, ${quien.origen === 'base' ? quien.motivo : null})`;
  } catch (e) {
    throw new AccesoNoApuntado(e);
  }
}

export interface AccesoVisto {
  id: string;
  cuando: Date;
  persona: string;
  origen: 'panel' | 'base';
  motivo: string | null;
  conversacion: { empezo: Date; clienta: string | null; prueba: boolean };
}

/** Los accesos del último año, del más nuevo al más viejo, y cuántos hay en total. */
export async function accesosDelNegocio(sql: Sql, businessId: string, limite = 500): Promise<{ total: number; accesos: AccesoVisto[] }> {
  const rows = await inTenant(sql, businessId, (tx) => tx<
    { id: string; created_at: Date; persona: string; origen: AccesoVisto['origen']; motivo: string | null; empezo: Date; clienta: string | null; prueba: boolean; total: number }[]
  >`
    select a.id, a.created_at, a.persona, a.origen, a.motivo, c.created_at as empezo, cu.nombre as clienta, c.prueba,
           count(*) over ()::int as total
      from public.accesos_conversacion a
      join public.conversations c on c.business_id = a.business_id and c.id = a.conversation_id
      left join public.customers cu on cu.business_id = c.business_id and cu.id = c.customer_id
     where a.business_id = ${businessId}::uuid
     order by a.created_at desc, a.id
     limit ${limite}`);
  return {
    total: rows[0]?.total ?? 0,
    accesos: rows.map((r) => ({
      id: r.id,
      cuando: r.created_at,
      persona: r.persona,
      origen: r.origen,
      motivo: r.motivo,
      conversacion: { empezo: r.empezo, clienta: r.clienta, prueba: r.prueba },
    })),
  };
}

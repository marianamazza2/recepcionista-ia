// =============================================================================
// Configuración del negocio para el agente (Fase 2 · 2.1)
// =============================================================================
// Todo lo que el agente necesita saber de UN negocio, leído de la base. Es lo
// único que cambia de un negocio a otro: el núcleo (src/core/) no tiene texto
// propio de ningún negocio (regla de oro del maestro).
//
// Guardrail de código (2.5): un precio con `precio_visible = false` se descarta
// AQUÍ, al cargar. Ni el system prompt ni las herramientas lo reciben, así que
// no puede llegar al modelo por ningún camino.
//
// Fase 4 (PI-19): los días que cada profesional no trabaja, para que el
// agente lo sepa como sabe su horario propio (lo aplica el motor, D-26).
//
// Fase 4 (PI-08): también las preguntas frecuentes del negocio
// (knowledge_docs con tipo = 'faq'), que van dentro del prompt hasta que
// llegue la base de conocimiento (Fase 5). Su límite (20 o 4.000 caracteres)
// lo pone la base (RA007).
//
// Fase 5 (PB-01): el título y la línea de qué trata de cada documento activo
// del negocio. El texto NO va al prompt: lo busca el agente cuando hace falta
// (buscar_en_conocimiento); el prompt solo dice qué documentos hay.
//
// Aceptación Fase 4 (caso 27): un servicio que no hace ninguna profesional
// activa no llega al agente: no se puede reservar, así que no se ofrece.
//
// Las listas salen siempre en el mismo orden: la misma configuración tiene que
// producir exactamente el mismo system prompt, o la caché no funciona.
// =============================================================================

import type { Sql } from 'postgres';

import { inTenant } from '../db/tenant.js';

export type AsignacionProfesional = 'preguntar' | 'automatica';
export type CancelacionModo = 'informar' | 'bloquear';

export interface ServicioConfig {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracionMin: number;
  /** null si el negocio no quiere que el agente lo diga (o no tiene precio). */
  precio: number | null;
  precioVisible: boolean;
}

export interface ProfesionalConfig {
  id: string;
  nombre: string;
  /** Ids de los servicios que hace, en el orden de `servicios`. */
  servicioIds: string[];
  /** PI-19: días de la semana (0 = domingo) que no trabaja aunque el local abra, de menor a mayor. */
  diasLibres: number[];
}

/** Un tramo de horario en hora LOCAL del negocio. weekday: 0 = domingo … 6 = sábado (D-10). */
export interface TramoHorario {
  weekday: number;
  apertura: string; // 'HH:MM'
  cierre: string; // 'HH:MM'
}

export interface HorarioPropio extends TramoHorario {
  staffId: string;
}

export interface BusinessConfig {
  id: string;
  nombre: string;
  slug: string;
  sector: string | null;
  timezone: string;
  tonoDeVoz: string | null;
  mensajeBienvenida: string | null;
  direccion: string | null;
  telefonoHumano: string | null;
  politicaCancelacion: string | null;
  /** PR-07 */
  cancelacionModo: CancelacionModo;
  cancelacionPlazoHoras: number;
  /** PD-03 */
  asignacionProfesional: AsignacionProfesional;
  /** PD-05 */
  antelacionMinHoras: number;
  /** PR-01 */
  intervaloHuecosMin: number;
  servicios: ServicioConfig[];
  profesionales: ProfesionalConfig[];
  /** Horario del local (tramos sin profesional). */
  horario: TramoHorario[];
  /** Horarios propios de profesionales (PD-01: reemplazan al del local ese día). */
  horariosPropios: HorarioPropio[];
  /** PI-08: en el orden que eligió el negocio. */
  preguntasFrecuentes: PreguntaFrecuente[];
  /** Fase 5 (PB-01): qué documentos tiene (solo título y de qué trata), por título. */
  documentos: DocumentoConfig[];
  /** PN-09: el email del negocio («responder a» de sus emails). No va al prompt. */
  emailNegocio?: string | null;
  /** PN-09 (B): su dominio propio verificado, si lo pidió. No va al prompt. */
  dominioRemitente?: string | null;
}

/** Fase 5: un documento del negocio, tal como lo nombra el prompt. */
export interface DocumentoConfig {
  titulo: string;
  resumen: string | null;
}

/** PI-08: una pregunta frecuente, tal como la escribió el negocio. */
export interface PreguntaFrecuente {
  pregunta: string;
  respuesta: string;
}

export type BusinessRef = { slug: string } | { id: string };

interface BusinessRow {
  id: string;
  nombre: string;
  slug: string;
  sector: string | null;
  timezone: string;
  tono_de_voz: string | null;
  mensaje_bienvenida: string | null;
  direccion: string | null;
  telefono_humano: string | null;
  politica_cancelacion: string | null;
  cancelacion_modo: CancelacionModo;
  cancelacion_plazo_horas: number;
  asignacion_profesional: AsignacionProfesional;
  antelacion_min_horas: number;
  intervalo_huecos_min: number;
  email_negocio: string | null;
  dominio_remitente: string | null;
}

export class BusinessNotFoundError extends Error {
  constructor(ref: BusinessRef) {
    super(`No existe ningún negocio activo con ${'slug' in ref ? `slug "${ref.slug}"` : `id ${ref.id}`}`);
    this.name = 'BusinessNotFoundError';
  }
}

/** `pausados`: también un negocio en pausa (solo para borrar a una clienta, PL-10). */
export async function loadBusinessConfig(sql: Sql, ref: BusinessRef, opciones: { pausados?: boolean } = {}): Promise<BusinessConfig> {
  const estados = opciones.pausados ? ['activo', 'trial', 'pausado'] : ['activo', 'trial'];
  // Primero se resuelve el negocio (todavía no hay tenant que declarar); el
  // resto se lee ya dentro de su transacción. Un negocio pausado no atiende.
  const [b] =
    'slug' in ref
      ? await sql<BusinessRow[]>`
          select * from public.businesses
           where slug = ${ref.slug} and estado::text in ${sql(estados)}`
      : await sql<BusinessRow[]>`
          select * from public.businesses
           where id = ${ref.id}::uuid and estado::text in ${sql(estados)}`;
  if (!b) {
    throw new BusinessNotFoundError(ref);
  }

  return inTenant(sql, b.id, async (tx) => {
    const servicios = await tx<
      { id: string; nombre: string; descripcion: string | null; duracion_min: number; precio: string | null; precio_visible: boolean }[]
    >`
      select id, nombre, descripcion, duracion_min, precio, precio_visible
        from public.services
       where business_id = ${b.id}::uuid and activo
       order by nombre, id`;

    const profesionales = await tx<{ id: string; nombre: string }[]>`
      select id, nombre
        from public.staff
       where business_id = ${b.id}::uuid and activo
       order by nombre, id`;

    const quienHaceQue = await tx<{ staff_id: string; service_id: string }[]>`
      select ss.staff_id, ss.service_id
        from public.staff_services ss
       where ss.business_id = ${b.id}::uuid`;

    const tramos = await tx<{ staff_id: string | null; weekday: number; apertura: string; cierre: string }[]>`
      select staff_id, weekday,
             to_char(hora_apertura, 'HH24:MI') as apertura,
             -- '24:00' se guarda como time '24:00:00' y to_char lo da como '24:00'
             to_char(hora_cierre, 'HH24:MI') as cierre
        from public.business_hours
       where business_id = ${b.id}::uuid
       order by staff_id nulls first, weekday, hora_apertura`;

    // PI-19: los días que cada profesional no trabaja.
    const libres = await tx<{ staff_id: string; weekday: number }[]>`
      select staff_id, weekday
        from public.staff_dias_libres
       where business_id = ${b.id}::uuid
       order by staff_id, weekday`;

    const faq = await tx<{ pregunta: string; respuesta: string }[]>`
      select titulo as pregunta, contenido_raw as respuesta
        from public.knowledge_docs
       where business_id = ${b.id}::uuid and tipo = 'faq'
       order by orden, created_at, id`;

    // Fase 5: solo los activos (un borrador del chat del portal no existe).
    const documentos = await tx<{ titulo: string; resumen: string | null }[]>`
      select titulo, resumen
        from public.knowledge_docs
       where business_id = ${b.id}::uuid and tipo <> 'faq' and estado = 'activo'
       order by titulo, id`;

    // Aceptación Fase 4 (caso 27): un servicio activo que no hace ninguna
    // profesional activa no se le da al agente. Si no, lo ofrecía como
    // reservable y, al no encontrar huecos, acababa pasando la conversación.
    const activas = new Set(profesionales.map((p) => p.id));
    const conQuien = new Set(quienHaceQue.filter((q) => activas.has(q.staff_id)).map((q) => q.service_id));
    const reservables = servicios.filter((s) => conQuien.has(s.id));
    const ordenServicios = reservables.map((s) => s.id);
    const servicioActivo = new Set(ordenServicios);

    return {
      id: b.id,
      nombre: b.nombre,
      slug: b.slug,
      sector: b.sector,
      timezone: b.timezone,
      tonoDeVoz: b.tono_de_voz,
      mensajeBienvenida: b.mensaje_bienvenida,
      direccion: b.direccion,
      telefonoHumano: b.telefono_humano,
      politicaCancelacion: b.politica_cancelacion,
      cancelacionModo: b.cancelacion_modo,
      cancelacionPlazoHoras: b.cancelacion_plazo_horas,
      asignacionProfesional: b.asignacion_profesional,
      antelacionMinHoras: b.antelacion_min_horas,
      intervaloHuecosMin: b.intervalo_huecos_min,
      emailNegocio: b.email_negocio,
      dominioRemitente: b.dominio_remitente,
      servicios: reservables.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        descripcion: s.descripcion,
        duracionMin: s.duracion_min,
        // Guardrail: el precio no visible no sale de este módulo.
        precio: s.precio_visible && s.precio !== null ? Number(s.precio) : null,
        precioVisible: s.precio_visible,
      })),
      profesionales: profesionales.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        servicioIds: ordenServicios.filter((sid) =>
          quienHaceQue.some((q) => q.staff_id === p.id && q.service_id === sid && servicioActivo.has(sid)),
        ),
        diasLibres: libres.filter((l) => l.staff_id === p.id).map((l) => l.weekday),
      })),
      horario: tramos
        .filter((t) => t.staff_id === null)
        .map((t) => ({ weekday: t.weekday, apertura: t.apertura, cierre: t.cierre })),
      horariosPropios: tramos
        .filter((t): t is typeof t & { staff_id: string } => t.staff_id !== null)
        .map((t) => ({ staffId: t.staff_id, weekday: t.weekday, apertura: t.apertura, cierre: t.cierre })),
      preguntasFrecuentes: faq.map((f) => ({ pregunta: f.pregunta, respuesta: f.respuesta })),
      documentos: documentos.map((d) => ({ titulo: d.titulo, resumen: d.resumen })),
    };
  });
}

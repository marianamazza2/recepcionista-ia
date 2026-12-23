// =============================================================================
// Descargar los datos de una clienta y borrarla (RGPD · R.6; PL-06, PL-10)
// =============================================================================
// UN solo camino para el portal, el panel y `npm run borrado` (PC-05).
//
//   · documentoDeClienta: todo lo suyo en una página que se abre en cualquier
//     navegador y se puede imprimir, para dárselo a ella tal cual (tiene que
//     poder entenderlo).
//   · borrarClientaConCitas (PL-10): si tiene citas por venir y no se ha
//     confirmado, no toca nada y las devuelve (TieneCitasPorVenir). Confirmado,
//     las cancela una a una como desde la agenda —cada una con su email— y solo
//     entonces borra.
//   · Si algún email de cancelación NO sale, no se borra (AvisoNoEnviado): sin
//     su nombre ni su teléfono ya nadie podría avisarla de que no vaya.
//     ⚠️ PL-11, por confirmar con Mariana.
//
// La base lo vuelve a comprobar todo: con citas por venir se niega (RA013), y
// borrar dos veces no hace nada.
// =============================================================================

import { loadBusinessConfig } from '../config/business.js';
import { telefonoLegible } from '../core/phone.js';
import { fechaLarga, utcToLocal } from '../core/time.js';
import type { QuienLee } from '../db/accesos.js';
import { borrarClienta, datosDeClienta, fichaDeClienta, type CitaPorVenir, type ClientaBorrada, type DatosDeClienta, type OrigenBorrado } from '../db/borrado.js';
import { NoEncontrado } from '../db/negocios.js';
import { conLock } from '../db/widget.js';
import { cancelarConAviso, type CitasManualesDeps } from './manual.js';

/** PL-10: hay que preguntar antes de borrar. */
export class TieneCitasPorVenir extends Error {
  constructor(
    readonly nombre: string | null,
    readonly citas: CitaPorVenir[],
    /** Sin email no le llega la cancelación: la clínica tiene que llamarla. */
    readonly tieneEmail: boolean,
  ) {
    super(`Tiene ${citas.length} cita(s) por venir`);
    this.name = 'TieneCitasPorVenir';
  }
}

/** Sus citas ya están canceladas, pero no se ha enterado: no se borra todavía. */
export class AvisoNoEnviado extends Error {
  constructor() {
    super('No ha salido el email de cancelación');
    this.name = 'AvisoNoEnviado';
  }
}

const ESPERA_LOCK_MS = 30_000;

export async function borrarClientaConCitas(
  deps: CitasManualesDeps,
  businessId: string,
  customerId: string,
  p: { cancelarCitas: boolean; origen: OrigenBorrado; hechoPor: string | null },
): Promise<ClientaBorrada & { canceladas: number }> {
  // Dos personas a la vez: la segunda espera y se la encuentra ya borrada (así
  // tampoco salen dos emails de cancelación).
  const r = await conLock(deps.sql, `borrar:clienta:${customerId}`, ESPERA_LOCK_MS, async () => {
    const c = await fichaDeClienta(deps.sql, businessId, customerId);
    if (!c) throw new NoEncontrado('Esa clienta');
    if (!c.borrada && c.porVenir.length > 0) {
      if (!p.cancelarCitas) throw new TieneCitasPorVenir(c.nombre, c.porVenir, c.email !== null);
      // También con el negocio en pausa: su derecho no depende de eso.
      const config = await loadBusinessConfig(deps.sql, { id: businessId }, { pausados: true });
      let sinAvisar = false;
      for (const cita of c.porVenir) {
        const x = await cancelarConAviso(deps, config, cita.id);
        if (x.cancelada && c.email !== null && (x.email === null || x.email.estado === 'fallido')) sinAvisar = true;
      }
      if (sinAvisar) throw new AvisoNoEnviado();
    }
    const borrada = await borrarClienta(deps.sql, businessId, customerId, { origen: p.origen, hechoPor: p.hechoPor });
    return { ...borrada, canceladas: borrada.yaBorrada ? 0 : c.porVenir.length };
  });
  if (!r) throw new Error('No se consiguió el turno para borrar a la clienta');
  return r.valor;
}

// -----------------------------------------------------------------------------
// El archivo con sus datos
// -----------------------------------------------------------------------------

function e(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const ESTADOS: Record<string, string> = { confirmada: 'Confirmada', cancelada: 'Cancelada', completada: 'Realizada', no_show: 'No se presentó' };

/** La página con sus datos. `null` si no existe en este negocio (o ya se borró). */
export async function documentoDeClienta(
  sql: CitasManualesDeps['sql'],
  businessId: string,
  customerId: string,
  lee: QuienLee | null,
  ahora: Date = new Date(),
): Promise<{ archivo: string; html: string } | null> {
  const d = await datosDeClienta(sql, businessId, customerId, lee);
  if (!d) return null;
  return { archivo: 'datos-de-clienta.html', html: paginaDeDatos(d, ahora) };
}

export function paginaDeDatos(d: DatosDeClienta, ahora: Date): string {
  const cuando = (x: Date) => {
    const l = utcToLocal(x, d.timezone);
    return `${fechaLarga(l.fecha)}, ${l.hora}`;
  };
  const f = d.ficha;
  const fila = (k: string, v: string | null) => `<tr><th>${e(k)}</th><td>${v ? e(v) : '—'}</td></tr>`;
  const citas = d.citas.length
    ? `<table><tr><th>Cuándo</th><th>Servicio</th><th>Con</th><th>Estado</th><th>Notas</th></tr>${d.citas
        .map((c) => `<tr><td>${e(cuando(c.inicio))}</td><td>${e(c.servicio)}</td><td>${e(c.profesional)}</td><td>${e(ESTADOS[c.estado] ?? c.estado)}</td><td>${e(c.notas ?? '')}</td></tr>`)
        .join('')}</table>`
    : '<p>No hay ninguna.</p>';
  const chats = d.conversaciones.length
    ? d.conversaciones
        .map(
          (c) =>
            `<h3>Conversación del ${e(cuando(c.empezo))}</h3>` +
            (c.mensajes.length
              ? c.mensajes.map((m) => `<p><strong>${m.quien === 'clienta' ? 'Tú' : 'Asistente virtual'}</strong> <small>${e(cuando(m.cuando))}</small><br>${e(m.texto).replace(/\n/g, '<br>')}</p>`).join('')
              : '<p>El texto ya se ha borrado (se guarda 6 meses).</p>') +
            c.alEquipo.map((x) => `<p><strong>Consulta que se pasó al equipo</strong> <small>${e(cuando(x.cuando))}</small><br>${e(x.motivo)}</p>`).join(''),
        )
        .join('')
    : '<p>No hay ninguna.</p>';
  const envios = d.envios.length
    ? d.envios
        .map((m) =>
          m.borrado
            ? `<p><strong>${m.por === 'email' ? 'Email' : 'SMS'}</strong> <small>${e(cuando(m.cuando))}</small><br>El contenido ya se ha borrado (se guarda 6 meses).</p>`
            : `<p><strong>${m.por === 'email' ? 'Email' : 'SMS'} a ${e(m.a)}</strong> <small>${e(cuando(m.cuando))}</small><br>${m.asunto ? `<em>${e(m.asunto)}</em><br>` : ''}${e(m.texto).replace(/\n/g, '<br>')}</p>`,
        )
        .join('')
    : '<p>No hay ninguno.</p>';
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tus datos en ${e(d.negocio)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem;color:#222}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.35rem .6rem;border-bottom:1px solid #ddd;vertical-align:top}small{color:#666}h2{margin-top:2rem;border-bottom:2px solid #222}</style></head>
<body><h1>Tus datos en ${e(d.negocio)}</h1><p><small>Sacados el ${e(cuando(ahora))}.</small></p>
<h2>Tu ficha</h2><table>${fila('Nombre', f.nombre)}${fila('Teléfono', telefonoLegible(f.telefono))}${fila('Email', f.email)}${fila('Notas', f.notas)}${fila('Clienta desde', cuando(f.desde))}${fila('Recordatorios por email', f.quiereRecordatorios ? 'Sí' : 'No, pediste no recibirlos')}</table>
<h2>Tus citas</h2>${citas}
<h2>Tus conversaciones por el chat</h2>${chats}
<h2>Emails y SMS que te hemos mandado</h2>${envios}
</body></html>
`;
}

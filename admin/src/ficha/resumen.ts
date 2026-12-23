// =============================================================================
// Lo que hay puesto ahora, en una línea (portal nuevo · N.9; PC-26)
// =============================================================================
// Lo dicen la portada de Configuración y, en el móvil, cada sección plegada:
// «12 servicios, de 25 a 120 €». Funciones puras (tests/configuracion.test.ts).
// =============================================================================

import type { Documentos, EstadoGoogle, Negocio, Servicio } from '../api.js';
import { diaCorto, lista, nombreMes, numero, diaSemana } from '../fechas.js';
import { horaCorta, semanaEnPalabras } from '../horario.js';

export const euros = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(x) ? 0 : 2 });
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const resumenDatos = (n: Negocio) => n.direccion ?? n.telefonoHumano ?? 'Falta la dirección y el teléfono';

export const detalleServicio = (s: Servicio) => `${s.duracionMin} min${s.precio === null ? '' : `, ${euros(s.precio)} €`}`;
export function resumenServicios(n: Negocio): string {
  const activos = n.servicios.filter((s) => s.activo);
  if (activos.length === 0) return 'Todavía no hay ninguno';
  const precios = activos.map((s) => s.precio).filter((p) => p !== null);
  const [min, max] = [Math.min(...precios), Math.max(...precios)];
  return `${cuantos(activos.length, 'servicio', 'servicios')}${precios.length === 0 ? '' : min === max ? `, a ${euros(min)} €` : `, de ${euros(min)} a ${euros(max)} €`}`;
}

export function resumenReglas({ reglas: r }: Negocio): string {
  if (r.cancelacionPlazoHoras === 0) return 'Se cancela en cualquier momento';
  return `Se cancela hasta ${cuantos(r.cancelacionPlazoHoras, 'hora', 'horas')} antes`;
}

export const resumenEquipo = (n: Negocio) => lista(n.profesionales.filter((p) => p.activo).map((p) => p.nombre)) || 'Todavía no hay nadie';
export const resumenHorario = (n: Negocio) => semanaEnPalabras(n.horario.filter((t) => t.staffId === null)) || 'Todavía no has puesto cuándo abres';

/** PC-26: festivos, ausencias y días extra, todo junto y por orden. */
export interface DiaEspecial {
  id: string;
  borrar: string;
  fecha: string;
  que: string;
  tipo: 'Festivo' | 'Cierre' | 'Ausencia' | 'Día extra';
  staffId: string | null;
}
export function diasEspeciales(n: Negocio): DiaEspecial[] {
  const nombre = (id: string) => n.profesionales.find((p) => p.id === id)?.nombre ?? 'Alguien';
  return [
    ...n.festivos.map((f): DiaEspecial => {
      const horas = f.diaEntero ? '' : ` de ${horaCorta(f.horaDesde!)} a ${horaCorta(f.horaHasta!)}`;
      const hasta = f.fechaDesde === f.fechaHasta ? '' : ` hasta el ${diaSemana(f.fechaHasta)} ${numero(f.fechaHasta)} de ${nombreMes(f.fechaHasta)}`;
      const que = f.staffId ? `${nombre(f.staffId)} no trabaja${horas}${hasta}${f.motivo ? `: ${f.motivo}` : ''}` : `Cerrado${horas}${hasta}${f.motivo ? ` por ${f.motivo}` : ''}`;
      return { id: f.id, borrar: `festivos/${f.id}`, fecha: f.fechaDesde, que, tipo: f.staffId ? 'Ausencia' : f.diaEntero ? 'Festivo' : 'Cierre', staffId: f.staffId };
    }),
    ...n.turnosSueltos.map((t): DiaEspecial => ({ id: t.id, borrar: `turnos-sueltos/${t.id}`, fecha: t.fecha, que: `${nombre(t.staffId)} trabaja de ${horaCorta(t.apertura)} a ${horaCorta(t.cierre)}${t.motivo ? `: ${t.motivo}` : ''}`, tipo: 'Día extra', staffId: t.staffId })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha));
}
export function resumenEspeciales(n: Negocio, corto: boolean): string {
  const [e] = diasEspeciales(n);
  if (!e) return 'Ninguno apuntado';
  return corto ? `El próximo: ${diaCorto(e.fecha)}` : `El próximo: ${diaSemana(e.fecha)} ${numero(e.fecha)} de ${nombreMes(e.fecha)}, ${/^Cerrado/.test(e.que) ? e.que.charAt(0).toLowerCase() + e.que.slice(1) : e.que}`;
}

export const resumenPreguntas = (n: Negocio) => (n.preguntas.length ? cuantos(n.preguntas.length, 'respuesta', 'respuestas') : 'Todavía no hay ninguna');
export function resumenDocumentos(d: Documentos | null, corto: boolean): string {
  if (!d) return '';
  if (d.documentos.length === 0) return 'Todavía no hay ninguno';
  const base = cuantos(d.documentos.length, 'documento', 'documentos');
  // Lo que pide atención se ve sin abrir.
  const dudas = d.documentos.flatMap((x) => [...x.preguntas, ...x.viejos]);
  if (dudas.length) {
    const que = dudas.every((x) => x.que.startsWith('el precio')) ? ['un precio', 'precios'] : ['un dato', 'datos'];
    return `${base}. Hay ${dudas.length === 1 ? que[0] : `${dudas.length} ${que[1]}`} que revisar`;
  }
  const ultimo = [...d.documentos].sort((a, b) => (b.reemplazado ?? b.creado).localeCompare(a.reemplazado ?? a.creado))[0]!;
  return corto ? base : d.documentos.length === 1 ? ultimo.titulo : `${base}, el último «${ultimo.titulo}»`;
}
export const resumenHabla = (n: Negocio) => n.tonoDeVoz ?? 'Cercana y profesional, de tú';

export const resumenChat = (n: Negocio) => n.chat.dominios.find((d) => !d.startsWith('www.')) ?? n.chat.dominios[0] ?? 'Falta decir en qué web aparece';
export const resumenRecordatorios = ({ recordatorios: r }: Negocio) => (r.activos ? `Un email ${cuantos(r.horasAntes, 'hora', 'horas')} antes` : 'Apagados');
export const resumenGoogle = (g: EstadoGoogle | null) => (!g ? '' : g.estado === 'conectada' ? (g.borradosEnEspera.length || g.avisos.length ? 'Conectado. Hay algo que revisar' : 'Conectado') : g.estado === 'desconectada' ? 'Desconectado' : 'Sin conectar');


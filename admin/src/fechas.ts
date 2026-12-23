// =============================================================================
// Las fechas como las dice una persona (portal nuevo · N.5 y N.7)
// =============================================================================
// Las fechas llegan del servidor ya en la hora del negocio ('AAAA-MM-DD' y
// 'HH:MM'): aquí solo se les ponen palabras. Se calcula en UTC a mediodía, así
// ni la zona del navegador ni el cambio de hora mueven el día.
// =============================================================================

const de = (f: string) => new Date(`${f}T12:00:00Z`);
const parte = (f: string, o: Intl.DateTimeFormatOptions) => de(f).toLocaleDateString('es-ES', { ...o, timeZone: 'UTC' });
export const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export const diasEntre = (desde: string, hasta: string) => Math.round((de(hasta).getTime() - de(desde).getTime()) / 86_400_000);
export function masDias(f: string, n: number): string {
  const d = de(f);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** 0 = lunes … 6 = domingo. */
export const puestoEnLaSemana = (f: string) => (de(f).getUTCDay() + 6) % 7;
export const lunesDe = (f: string) => masDias(f, -puestoEnLaSemana(f));

export const diaSemana = (f: string) => parte(f, { weekday: 'long' });
export const numero = (f: string) => String(de(f).getUTCDate());
export const nombreMes = (f: string) => parte(f, { month: 'long' });
/** «jueves, 14 de enero». */
export const diaLargo = (f: string) => `${diaSemana(f)}, ${numero(f)} de ${nombreMes(f)}`;
/** «jue 21 ene». */
export const diaCorto = (f: string) => `${parte(f, { weekday: 'short' })} ${numero(f)} ${parte(f, { month: 'short' })}`.replace(/\./g, '');

/** «Hoy», «Viernes 15» o, si es de otro mes, «Lunes 1 de febrero». */
export function diaDeCita(f: string, hoy: string): string {
  if (f === hoy) return 'Hoy';
  return `${mayuscula(diaSemana(f))} ${numero(f)}${f.slice(0, 7) === hoy.slice(0, 7) ? '' : ` de ${nombreMes(f)}`}`;
}

/** Un día que ya pasó: «hoy», «ayer», «el viernes» o «el 3 de enero». */
export function diaPasado(f: string, hoy: string): string {
  const n = diasEntre(f, hoy);
  if (n <= 0) return 'hoy';
  if (n === 1) return 'ayer';
  return n < 7 ? `el ${diaSemana(f)}` : `el ${numero(f)} de ${nombreMes(f)}`;
}

/** «Hace 40 min», «Hoy, 09:20», «Ayer, 21:32» o «Lun 11 ene, 21:32». */
export function haceCuanto(cuando: { fecha: string; hora: string }, haceMin: number, hoy: string): string {
  if (haceMin < 1) return 'Ahora mismo';
  if (haceMin < 60) return `Hace ${haceMin} min`;
  const n = diasEntre(cuando.fecha, hoy);
  return `${n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : mayuscula(diaCorto(cuando.fecha))}, ${cuando.hora}`;
}

/** «Núria, Olga y Carla» (e «Inés» lleva «e»). */
export function lista(xs: string[]): string {
  if (xs.length < 2) return xs[0] ?? '';
  const ultimo = xs[xs.length - 1]!;
  return `${xs.slice(0, -1).join(', ')} ${/^h?i(?![aeou])/i.test(ultimo.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? 'e' : 'y'} ${ultimo}`;
}

// =============================================================================
// Cuentas de horarios del panel (Fase 4 · 4.3)
// =============================================================================
// Funciones puras (sin React ni red), para poder testearlas desde tests/:
//
//   · fueraDelLocal (PI-18): los tramos de un horario propio que caen, total o
//     parcialmente, fuera del horario del local ese día (o en un día que el
//     local cierra). Se PERMITE guardarlos (PD-01: el horario propio manda ese
//     día), pero el panel avisa y pide confirmación antes. No es una regla de
//     la base: es un aviso para no equivocarse al cargarlo.
//   · avisosHorario (PI-18): por cada profesional activa, sus tramos guardados
//     fuera del horario del local, para el panel "Publicar" de arriba.
//   · copiarDia: los tramos de un día, copiados a otros días (sustituyen los
//     que tuvieran). Mejora de la interfaz, sin regla de negocio.
//   · estadoDia, ponerEstado y copiarLibres (PI-19): cada día de una
//     profesional es "como el local", "no trabaja" u "horas propias". Copiar
//     un día copia también su estado.
//   · leerSemana y escribirSemana (PC-26, portal nuevo · N.9): el horario como
//     se edita (de qué hora a qué hora cada día y la pausa una sola vez) y
//     como se guarda (los tramos de siempre). Una pausa distinta un día no se
//     iguala nunca: la semana pasa a ir «por día».
//   · horasTexto, notaSemana, semanaEnPalabras: lo mismo, en palabras.
//
// Horas 'HH:MM' locales del negocio; '24:00' es la medianoche del cierre.
// weekday: 0 = domingo … 6 = sábado (D-10).
// =============================================================================

export interface TramoDia {
  weekday: number;
  apertura: string;
  cierre: string;
}

function minutos(h: string): number {
  return Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
}

/** ¿Queda algún trozo de [desde, hasta) sin cubrir por los tramos del local? */
function quedaFuera(desde: number, hasta: number, local: { desde: number; hasta: number }[]): boolean {
  let cursor = desde;
  for (const t of [...local].sort((a, b) => a.desde - b.desde)) {
    if (t.hasta <= cursor) continue;
    if (t.desde > cursor) return true; // hueco sin cubrir
    cursor = t.hasta;
    if (cursor >= hasta) return false;
  }
  return cursor < hasta;
}

/** PI-18: los tramos propios que no caben enteros dentro del horario del local de su día. */
export function fueraDelLocal<T extends TramoDia>(propios: T[], local: TramoDia[]): T[] {
  return propios.filter((p) => {
    const delDia = local.filter((l) => l.weekday === p.weekday).map((l) => ({ desde: minutos(l.apertura), hasta: minutos(l.cierre) }));
    return quedaFuera(minutos(p.apertura), minutos(p.cierre), delDia);
  });
}

/** PI-18: las profesionales activas con tramos guardados fuera del horario del local. */
export function avisosHorario<T extends TramoDia & { staffId: string | null }>(
  horario: T[],
  profesionales: { id: string; nombre: string; activo: boolean }[],
): { nombre: string; tramos: T[] }[] {
  const local = horario.filter((t) => t.staffId === null);
  return profesionales
    .filter((p) => p.activo)
    .map((p) => ({ nombre: p.nombre, tramos: fueraDelLocal(horario.filter((t) => t.staffId === p.id), local) }))
    .filter((a) => a.tramos.length > 0);
}

/** Copia los tramos del día `origen` a los días `destinos`, sustituyendo los que tuvieran. */
export function copiarDia<T extends TramoDia>(tramos: T[], origen: number, destinos: number[]): T[] {
  const aCopiar = tramos.filter((t) => t.weekday === origen);
  const otros = destinos.filter((d) => d !== origen);
  return [
    ...tramos.filter((t) => !otros.includes(t.weekday)),
    ...otros.flatMap((d) => aCopiar.map((t) => ({ ...t, weekday: d }))),
  ];
}

/** Días laborables (lunes a viernes) y toda la semana, para "Copiar a…". */
export const LABORABLES = [1, 2, 3, 4, 5];
export const TODA_LA_SEMANA = [1, 2, 3, 4, 5, 6, 0];

// -----------------------------------------------------------------------------
// PI-19: los tres estados de un día de una profesional
// -----------------------------------------------------------------------------

export type EstadoDia = 'local' | 'libre' | 'propias';

/** "No trabaja" gana a las horas propias, como en el motor. */
export function estadoDia(tramos: TramoDia[], libres: number[], weekday: number): EstadoDia {
  if (libres.includes(weekday)) return 'libre';
  return tramos.some((t) => t.weekday === weekday) ? 'propias' : 'local';
}

/**
 * Cambia el estado de un día. "Horas propias" empieza con el horario del local
 * de ese día (o 10:00–14:00 si el local cierra), para editarlo.
 */
export function ponerEstado<T extends TramoDia>(
  tramos: T[],
  libres: number[],
  weekday: number,
  estado: EstadoDia,
  nuevo: (t: TramoDia) => T,
  local: TramoDia[],
): { tramos: T[]; libres: number[] } {
  const sinDia = tramos.filter((t) => t.weekday !== weekday);
  const sinLibre = libres.filter((w) => w !== weekday);
  if (estado === 'local') return { tramos: sinDia, libres: sinLibre };
  if (estado === 'libre') return { tramos: sinDia, libres: [...sinLibre, weekday].sort() };
  if (tramos.some((t) => t.weekday === weekday)) return { tramos, libres: sinLibre };
  const delLocal = local.filter((t) => t.weekday === weekday);
  const base = delLocal.length > 0 ? delLocal : [{ weekday, apertura: '10:00', cierre: '14:00' }];
  return { tramos: [...sinDia, ...base.map((t) => nuevo({ weekday, apertura: t.apertura, cierre: t.cierre }))], libres: sinLibre };
}

/** "Copiar a…" también copia si ese día no trabaja: los destinos quedan igual que el origen. */
export function copiarLibres(libres: number[], origen: number, destinos: number[]): number[] {
  const otros = destinos.filter((d) => d !== origen);
  const quedan = libres.filter((w) => !otros.includes(w));
  return (libres.includes(origen) ? [...quedan, ...otros] : quedan).sort();
}


/**
 * PI-20 (Mariana, 13/11/2026): ¿esta profesional trabaja algún día? Trabaja si
 * tiene tramos propios algún día (ese día manda su horario, PD-01) o si hereda
 * el del local un día que el local abre y ella no tiene marcado "no trabaja"
 * (PI-19). Si no trabaja ninguno, no tendrá ni un hueco: el panel la marca en
 * ámbar y no cuenta para activar el negocio (lo garantiza la base,
 * negocio_lo_que_falta).
 */
export function trabajaAlgunDia(
  tramos: (TramoDia & { staffId: string | null })[],
  staffId: string,
  libres: number[],
): boolean {
  if (tramos.some((t) => t.staffId === staffId)) return true;
  return tramos.some((t) => t.staffId === null && !libres.includes(t.weekday));
}

// -----------------------------------------------------------------------------
// PC-26: el horario como se edita
// -----------------------------------------------------------------------------

export interface Pausa {
  de: string;
  a: string;
}
export interface DiaEditor {
  /** 'local': como el local ese día. 'libre': no trabaja (o el local cierra). 'propias': sus horas. */
  estado: EstadoDia;
  de: string;
  a: string;
  /** Solo cuentan cuando la semana va «por día». */
  pausas: Pausa[];
}
export interface SemanaEditor {
  dias: Record<number, DiaEditor>;
  /** La pausa única: vale para todos los días en los que cabe. */
  pausa: Pausa | null;
  porDia: boolean;
}

const LIBRE: DiaEditor = { estado: 'libre', de: '', a: '', pausas: [] };
const delDia = (tramos: TramoDia[], w: number) => tramos.filter((t) => t.weekday === w).sort((x, y) => x.apertura.localeCompare(y.apertura));
const mismaPausa = (x: Pausa, y: Pausa) => x.de === y.de && x.a === y.a;
/** ¿Cabe la pausa dentro del día, con un rato abierto a cada lado? */
const cabe = (d: { de: string; a: string }, p: Pausa) => d.de < p.de && p.de < p.a && p.a < d.a;

function diaDe(tramos: TramoDia[], estado: EstadoDia): DiaEditor {
  if (tramos.length === 0) return { ...LIBRE, estado };
  return { estado, de: tramos[0]!.apertura, a: tramos.at(-1)!.cierre, pausas: tramos.slice(1).map((t, i) => ({ de: tramos[i]!.cierre, a: t.apertura })) };
}

/** Los tramos guardados, como se editan. `local`: el horario del local, o null si lo que se edita es el del local. */
export function leerSemana(tramos: TramoDia[], libres: number[], local: TramoDia[] | null): SemanaEditor {
  const dias: Record<number, DiaEditor> = {};
  for (const w of TODA_LA_SEMANA) {
    const propios = delDia(tramos, w);
    if (local === null) dias[w] = propios.length ? diaDe(propios, 'propias') : LIBRE;
    else if (libres.includes(w)) dias[w] = LIBRE;
    else dias[w] = propios.length ? diaDe(propios, 'propias') : diaDe(delDia(local, w), 'local');
  }
  const conHoras = Object.values(dias).filter((d) => d.de !== '');
  const pausa = conHoras.find((d) => d.pausas.length > 0)?.pausas[0] ?? null;
  // Una sola pausa para todos… o cada día la suya, y entonces no se toca ninguna.
  const porDia = pausa !== null && conHoras.some((d) => d.pausas.length > 1 || (d.pausas.length === 1 ? !mismaPausa(d.pausas[0]!, pausa) : cabe(d, pausa)));
  return { dias, pausa: porDia ? null : pausa, porDia };
}

/** Los tramos que salen de un día. */
export function tramosDe(s: SemanaEditor, w: number): TramoDia[] {
  const d = s.dias[w]!;
  if (d.de === '' && d.a === '') return [];
  const pausas = (s.porDia ? d.pausas : s.pausa ? [s.pausa] : []).filter((p) => cabe(d, p));
  const cortes = [d.de, ...pausas.flatMap((p) => [p.de, p.a]), d.a];
  return Array.from({ length: cortes.length / 2 }, (_, i) => ({ weekday: w, apertura: cortes[2 * i]!, cierre: cortes[2 * i + 1]! }));
}

/** Lo que se guarda. Un día «como el local» que sigue igual que el local se queda heredándolo (PD-01, PI-19). */
export function escribirSemana(s: SemanaEditor, local: TramoDia[] | null): { tramos: TramoDia[]; libres: number[] } {
  const tramos: TramoDia[] = [];
  const libres: number[] = [];
  const clave = (xs: TramoDia[]) => xs.map((t) => `${t.apertura}-${t.cierre}`).join();
  for (const w of TODA_LA_SEMANA) {
    const suyos = tramosDe(s, w);
    const { estado } = s.dias[w]!;
    if (local !== null && estado === 'libre') libres.push(w);
    else if (local !== null && estado === 'local' && clave(suyos) === clave(delDia(local, w))) continue;
    else tramos.push(...suyos);
  }
  return { tramos, libres: libres.sort() };
}

/** Deja los días `destinos` como el día `origen`. */
export function copiarDiaEditor(s: SemanaEditor, origen: number, destinos: number[], local: TramoDia[] | null): SemanaEditor {
  const dias = { ...s.dias };
  for (const w of destinos.filter((d) => d !== origen)) {
    const o = s.dias[origen]!;
    // «Como el local» es como el local de cada día, no como el de ese.
    dias[w] = o.estado === 'local' && local ? diaDe(delDia(local, w), 'local') : { ...o };
  }
  return { ...s, dias };
}

/** «Como el local» o «Poner horas» en un día (las del local, o 10 a 14 si cierra). */
export function ponerDia(s: SemanaEditor, w: number, estado: EstadoDia, local: TramoDia[] | null): SemanaEditor {
  const base = local ? diaDe(delDia(local, w), estado) : LIBRE;
  const otro = TODA_LA_SEMANA.map((x) => s.dias[x]!).find((d) => d.de !== '');
  const dia: DiaEditor =
    estado === 'libre' ? LIBRE : estado === 'local' || base.de !== '' ? base : { estado, de: local === null && otro ? otro.de : '10:00', a: local === null && otro ? otro.a : '14:00', pausas: [] };
  return { ...s, dias: { ...s.dias, [w]: dia } };
}

// -----------------------------------------------------------------------------
// El horario en palabras
// -----------------------------------------------------------------------------

/** «9», «9:30». */
export const horaCorta = (h: string) => `${Number(h.slice(0, 2))}${h.slice(3) === '00' ? '' : `:${h.slice(3)}`}`;
/** «9 a 14 y de 16 a 20». */
export const horasTexto = (tramos: TramoDia[]) => tramos.map((t) => `${horaCorta(t.apertura)} a ${horaCorta(t.cierre)}`).join(' y de ');

const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const enPlural = (w: number) => (w === 0 || w === 6 ? `${NOMBRES[w]}s` : NOMBRES[w]!);

/** Lo que trabaja de verdad cada día: sus horas, o las del local si lo hereda. */
export function tramosEfectivos(tramos: (TramoDia & { staffId: string | null })[], libres: number[], staffId: string | null, w: number): TramoDia[] {
  const propios = delDia(tramos.filter((t) => t.staffId === staffId), w);
  if (staffId === null || propios.length) return libres.includes(w) ? [] : propios;
  return libres.includes(w) ? [] : delDia(tramos.filter((t) => t.staffId === null), w);
}

/** «Lunes a viernes de 9 a 20, sábado de 10 a 14». Vacío si no abre ningún día. */
export function semanaEnPalabras(tramos: TramoDia[]): string {
  const grupos: { dias: number[]; horas: string }[] = [];
  for (const w of TODA_LA_SEMANA) {
    const horas = horasTexto(delDia(tramos, w));
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.horas === horas) ultimo.dias.push(w);
    else grupos.push({ dias: [w], horas });
  }
  const texto = grupos
    .filter((g) => g.horas !== '')
    .map(({ dias, horas }) => {
      const [a, b] = [NOMBRES[dias[0]!]!, NOMBRES[dias.at(-1)!]!];
      return `${dias.length === 1 ? a : dias.length === 2 ? `${a} y ${b}` : `${a} a ${b}`} de ${horas}`;
    })
    .join(', ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Lo de debajo de su nombre: «Libra los sábados», «Solo tardes», «Como el local». */
export function notaSemana(tramos: (TramoDia & { staffId: string | null })[], staffId: string, libres: number[]): string {
  const suyos = TODA_LA_SEMANA.map((w) => ({ w, t: tramosEfectivos(tramos, libres, staffId, w) }));
  const trabaja = suyos.filter((d) => d.t.length > 0);
  if (trabaja.length === 0) return 'No trabaja ningún día';
  if (trabaja.length > 2 && trabaja.filter((d) => d.t[0]!.apertura >= '14:00').length >= trabaja.length - 1) return 'Solo tardes';
  if (trabaja.length > 2 && trabaja.filter((d) => d.t.at(-1)!.cierre <= '15:00').length >= trabaja.length - 1) return 'Solo mañanas';
  const libra = suyos.filter((d) => d.t.length === 0 && tramos.some((t) => t.staffId === null && t.weekday === d.w)).map((d) => enPlural(d.w));
  if (libra.length === 0) return tramos.some((t) => t.staffId === staffId) ? 'Con sus horas' : 'Como el local';
  if (libra.length > 2) return `Trabaja ${trabaja.length === 1 ? 'un día' : `${trabaja.length} días`}`;
  return `Libra los ${libra.join(' y ')}`;
}

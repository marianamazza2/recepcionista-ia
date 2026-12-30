// =============================================================================
// Equipo y horarios (PC-26 · N.9)
// =============================================================================
// «Una semana normal» con el local y cada persona en su color; al elegir una
// fila se edita su horario (PD-01, PI-19) y qué hace. Debajo, los días
// especiales: festivos, ausencias (PI-12) y días extra (PC-06) en una lista.
//
//   · La pausa del mediodía se pone una vez y vale para todos los días en los
//     que cabe; se guarda como dos tramos (horario.ts). Con pausas distintas
//     según el día se avisa y no se iguala ninguna: en el portal se cambian
//     con el Asistente; en el panel, ahí mismo.
//   · Nadie se borra: «Ya no trabaja aquí» la desactiva (PI-04) y se puede
//     volver a activar. Sin un solo día de trabajo, lo dice (PI-20).
//   · Horario propio fuera del del local (PI-18): se avisa a la vista y se
//     pregunta al guardar. Citas que se quedan fuera (PI-21): también.
//   · En el móvil, la semana son pastillas de persona y las secciones se pliegan.
// =============================================================================

import { useState, type ReactNode } from 'react';

import type { Negocio, Profesional } from '../api';
import { diaCorto, mayuscula } from '../fechas';
import { copiarDiaEditor, escribirSemana, fueraDelLocal, horaCorta, LABORABLES, leerSemana, notaSemana, ponerDia, TODA_LA_SEMANA, trabajaAlgunDia, tramosEfectivos, type DiaEditor, type SemanaEditor } from '../horario';
import { useApiNegocio } from '../negocio-api';
import { colorDePersona, Icono, SEMANA, useAccion, useMovil } from '../ui';
import { Campo, Casilla, nada, Nota, Pastillas, Pideselo, Pie, Pregunta, Seccion, useFormulario, usePreguntarCitas, useSinGuardar, type Props } from './comun';
import { diasEspeciales, resumenEspeciales, resumenHorario } from './resumen';

const libresDe = (n: Negocio, staffId: string | null) => n.diasLibres.filter((d) => d.staffId === staffId).map((d) => d.weekday);
const nombreDia = (w: number) => SEMANA.find((d) => d.weekday === w)!.nombre;

/** `quien`: la fila elegida al llegar (null: el local). */
export function Equipo({ negocio: n, poner, quien, guia, children }: Props & { quien: string | null; guia?: string; children?: ReactNode }) {
  const { ver } = useApiNegocio();
  const movil = useMovil() && ver === 'portal';
  const activas = n.profesionales.filter((p) => p.activo);
  const [elegida, setElegida] = useState<string | null>(quien);
  const [nueva, setNueva] = useState(false);
  const persona = activas.find((p) => p.id === elegida) ?? null;
  const id = persona?.id ?? null;
  const elegir = (x: string | null) => {
    setElegida(x);
    setNueva(false);
  };
  const formNueva = nueva ? <div className="tq-hundido my-3.5" role="group" aria-label="Alguien nuevo"><FormPersona negocio={n} poner={poner} alTerminar={(x) => elegir(x ?? elegida)} /></div> : null;
  return (
    <>
      {movil ? (
        <div data-guia={guia} className="min-w-0">
          <div role="group" aria-label="De quién es el horario" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
            <button type="button" className={`tq-filtro tq-local ${id === null ? '!border-negro' : ''}`} aria-pressed={id === null} onClick={() => elegir(null)}>El local</button>
            {activas.map((p) => <button key={p.id} type="button" className={`tq-filtro ${colorDePersona(p.orden)} ${p.id === id ? '!border-negro' : ''}`} aria-pressed={p.id === id} onClick={() => elegir(p.id)}>{p.nombre}</button>)}
            <button type="button" aria-label="Añadir a alguien" aria-expanded={nueva} className="tq-redondo border border-dashed !border-borde" onClick={() => setNueva(!nueva)}><Icono n="mas" /></button>
          </div>
          <Pideselo vacio={n.profesionales.length === 0} texto="Todavía no has dado de alta a tu equipo." seccion="profesionales" />
          {nueva ? <div className="tq-tarjeta mt-2">{formNueva}</div> : null}
          <Antiguas negocio={n} poner={poner} />
        </div>
      ) : (
        <section id="equipo" aria-label="La semana" data-guia={guia} className="tq-tarjeta scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="tq-titulo-tarjeta">Una semana normal</h2>
            {nueva ? null : <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={() => setNueva(true)}>Añadir a alguien</button>}
          </div>
          {formNueva}
          <div className="mt-3.5"><Pideselo vacio={n.profesionales.length === 0} texto="Todavía no has dado de alta a tu equipo." seccion="profesionales" /></div>
          <SemanaNormal negocio={n} elegida={id} elegir={elegir} />
          <Antiguas negocio={n} poner={poner} />
        </section>
      )}
      <div className="grid items-start gap-3 md:gap-6 xl:grid-cols-[10fr_11fr]">
        <Seccion id="horario" titulo={persona ? `Horario de ${persona.nombre}` : 'Horario del local'} resumen={persona ? notaSemana(n.horario, persona.id, libresDe(n, persona.id)) : resumenHorario(n)}>
          <EditorHorario key={id ?? 'local'} negocio={n} poner={poner} staffId={id} />
        </Seccion>
        <div className="flex min-w-0 flex-col gap-3 md:gap-6">
          {persona ? (
            <Seccion id="hace" titulo={`Qué hace ${persona.nombre}`} resumen={n.servicios.filter((s) => persona.servicioIds.includes(s.id)).map((s) => s.nombre).join(', ') || 'Todavía nada'}>
              <QueHace key={persona.id} negocio={n} poner={poner} persona={persona} />
            </Seccion>
          ) : null}
          {children}
        </div>
      </div>
    </>
  );
}

function SemanaNormal({ negocio: n, elegida, elegir }: { negocio: Negocio; elegida: string | null; elegir: (id: string | null) => void }) {
  const filas = [{ id: null, nombre: 'El local', orden: null, nota: 'Cuándo abres' }, ...n.profesionales.filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre, orden: p.orden, nota: notaSemana(n.horario, p.id, libresDe(n, p.id)) }))];
  const rejilla = 'grid grid-cols-[minmax(132px,1.5fr)_repeat(7,minmax(56px,1fr))] items-center gap-1.5';
  return (
    <div className="-mx-2.5 mt-4 overflow-x-auto">
      <div className="flex min-w-[600px] flex-col gap-1 pb-1">
        <div aria-hidden="true" className={`${rejilla} px-2.5 pb-1.5`}>
          <span />
          {SEMANA.map((d) => <span key={d.weekday} className="text-center text-sm text-suave">{d.nombre.slice(0, 3)}</span>)}
        </div>
        {filas.map((p) => (
          <button key={p.id ?? 'local'} type="button" aria-pressed={p.id === elegida} className={`${rejilla} w-full cursor-pointer rounded-[14px] border-2 p-2 text-left ${p.id === elegida ? 'border-negro' : 'border-transparent hover:border-borde'}`} onClick={() => elegir(p.id)}>
            <span className="flex min-w-0 flex-col gap-px"><span className="truncate text-base font-semibold">{p.nombre}</span><span className="text-[13px] text-suave">{p.nota}</span></span>
            {SEMANA.map((d) => {
              const tramos = tramosEfectivos(n.horario, libresDe(n, p.id), p.id, d.weekday);
              return (
                <span key={d.weekday} className={`flex min-h-11 flex-col items-center justify-center rounded-campo font-mono text-[13px] leading-[1.35] ${tramos.length ? colorDePersona(p.orden) : 'text-suave'}`}>
                  <span className="tq-solo-lector">{d.nombre}: </span>
                  {tramos.length ? tramos.map((t) => <span key={t.apertura}>{horaCorta(t.apertura)}–{horaCorta(t.cierre)}</span>) : p.id === null ? 'Cerrado' : 'Libre'}
                </span>
              );
            })}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Quien ya no trabaja aquí: no da citas, pero puede volver. */
function Antiguas({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const a = useAccion();
  const antiguas = n.profesionales.filter((p) => !p.activo);
  if (antiguas.length === 0) return null;
  const vuelve = (p: Profesional) => void a.hacer(async () => poner(await pedir('PUT', `profesionales/${p.id}`, { nombre: p.nombre, servicioIds: p.servicioIds, activo: true, version: n.versiones.profesionales[p.id] })), `${p.nombre} vuelve a dar citas.`);
  return (
    <details className="mt-3">
      <summary className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">Ya no trabajan aquí ({antiguas.length})</summary>
      <ul>
        {antiguas.map((p) => (
          <li key={p.id} className="flex min-h-14 items-center justify-between gap-3 border-t border-linea">
            <span className="text-suave">{p.nombre}</span>
            <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => vuelve(p)}>Vuelve a trabajar aquí</button>
          </li>
        ))}
      </ul>
      {a.error ? <p role="alert" className="tq-aviso tq-aviso--error">{a.error}</p> : null}
    </details>
  );
}

function FormPersona({ negocio: n, poner, alTerminar }: Props & { alTerminar: (id: string | null) => void }) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({ nombre: '', servicioIds: [] as string[] });
  useSinGuardar(f.nombre !== '');
  const a = useAccion();
  const activos = n.servicios.filter((s) => s.activo);
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('POST', 'profesionales', { ...f, activo: true });
          poner(r);
          alTerminar(r.profesionales.find((p) => !n.profesionales.some((x) => x.id === p.id))?.id ?? null);
        });
      }}
    >
      <Campo etiqueta="Nombre"><input type="text" autoFocus value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
      {activos.length ? (
        <div>
          <p className="mb-2">Qué hace</p>
          <Pastillas etiqueta="Qué hace" opciones={activos.map((s) => [s.id, s.nombre] as const)} elegidas={f.servicioIds} tocar={(id) => setF({ ...f, servicioIds: cambiar(f.servicioIds, id) })} />
        </div>
      ) : <p className="text-suave">Cuando añadas tus servicios, podrás decir cuáles hace.</p>}
      <Pie a={a}>
        <button type="submit" className="tq-boton" disabled={a.ocupado || !f.nombre.trim()}>Añadir</button>
        <button type="button" className="tq-boton tq-boton--secundario" onClick={() => alTerminar(null)}>Cancelar</button>
      </Pie>
    </form>
  );
}
const cambiar = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

function QueHace({ negocio: n, poner, persona: p }: Props & { persona: Profesional }) {
  const { pedir } = useApiNegocio();
  const [modo, setModo] = useState<'nombre' | 'baja' | null>(null);
  const [nombre, setNombre] = useState(p.nombre);
  useSinGuardar(modo === 'nombre' && nombre !== p.nombre);
  const a = useAccion();
  const guardar = (cambio: Partial<Pick<Profesional, 'nombre' | 'servicioIds' | 'activo'>>) =>
    // Los servicios se guardan al tocarlos: mientras uno se guarda, no se toca otro (PI-22).
    void (a.ocupado
      ? undefined
      : a.hacer(async () => {
          poner(await pedir('PUT', `profesionales/${p.id}`, { nombre: p.nombre, activo: true, servicioIds: p.servicioIds, ...cambio, version: n.versiones.profesionales[p.id] }));
          setModo(null);
        }));
  const servicios = n.servicios.filter((s) => s.activo || p.servicioIds.includes(s.id));
  return (
    <>
      {servicios.length ? <Pastillas etiqueta={`Servicios que hace ${p.nombre}`} opciones={servicios.map((s) => [s.id, s.nombre] as const)} elegidas={p.servicioIds} tocar={(id) => guardar({ servicioIds: cambiar(p.servicioIds, id) })} /> : <p className="text-suave">Primero añade tus servicios.</p>}
      {trabajaAlgunDia(n.horario, p.id, libresDe(n, p.id)) ? null : <div className="mt-3.5"><Nota>{p.nombre} no trabaja ningún día, así que no tiene huecos. Ponle sus horas o, si ya no está, toca «Ya no trabaja aquí».</Nota></div>}
      <div className="mt-3.5 border-t border-linea pt-2">
        {modo === 'nombre' ? (
          <form
            className="flex flex-wrap items-end gap-2 pt-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              guardar({ nombre: nombre.trim() });
            }}
          >
            <Campo etiqueta="Nombre" clase="flex-1 basis-40"><input type="text" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
            <button type="submit" className="tq-boton" disabled={a.ocupado || !nombre.trim()}>Guardar</button>
            <button type="button" className="tq-boton tq-boton--secundario" onClick={() => { setNombre(p.nombre); setModo(null); }}>Cancelar</button>
          </form>
        ) : modo === 'baja' ? (
          <Pregunta
            nombre={`${p.nombre} ya no trabaja aquí`}
            botones={
              <>
                <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => guardar({ activo: false })}>Ya no trabaja aquí</button>
                <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setModo(null)}>No</button>
              </>
            }
          >
            <p><strong className="font-semibold">¿{p.nombre} ya no trabaja aquí?</strong> Tiqsi deja de darle citas.{p.citasFuturas ? ` Tiene ${p.citasFuturas === 1 ? '1 cita por venir, que sigue' : `${p.citasFuturas} citas por venir, que siguen`} en pie.` : ''}</p>
          </Pregunta>
        ) : (
          <div className="flex flex-wrap gap-x-6">
            <button type="button" className="tq-boton tq-boton--texto" onClick={() => setModo('nombre')}>Cambiar su nombre</button>
            <button type="button" className="tq-boton tq-boton--texto" onClick={() => setModo('baja')}>Ya no trabaja aquí</button>
          </div>
        )}
      </div>
      {a.ocupado || a.ok || a.error ? <Pie a={a}>{null}</Pie> : null}
    </>
  );
}

// -----------------------------------------------------------------------------
// El horario de una semana normal
// -----------------------------------------------------------------------------

function EditorHorario({ negocio: n, poner, staffId }: Props & { staffId: string | null }) {
  const { pedir, ver, pedirAlAgente } = useApiNegocio();
  const localDe = (x: Negocio) => (staffId === null ? null : x.horario.filter((t) => t.staffId === null));
  const { f: s, set, sucio, version, guardado } = useFormulario<SemanaEditor>(
    n,
    (x) => leerSemana(x.horario.filter((t) => t.staffId === staffId), libresDe(x, staffId), localDe(x)),
    (x) => x.versiones.horario[staffId ?? 'local'],
  );
  const [copiando, setCopiando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const a = useAccion();
  const citas = usePreguntarCitas(a);
  const local = localDe(n);
  const quien = n.profesionales.find((p) => p.id === staffId)?.nombre ?? '';
  const { tramos, libres } = escribirSemana(s, local);
  // PI-18: se puede salir del horario del local, pero se avisa y se pregunta.
  const fuera = local ? fueraDelLocal(tramos, local) : [];
  const listaFuera = fuera.map((t) => `${nombreDia(t.weekday).toLowerCase()} de ${horaCorta(t.apertura)} a ${horaCorta(t.cierre)}`).join(', ');
  const editaPausas = s.porDia && ver === 'panel';

  const guardar = () => {
    setConfirmar(false);
    citas.enviar(async (d) => {
      const r = await pedir<Negocio>('PUT', 'horario', { staffId, tramos: tramos.map((t) => ({ ...t, staffId })), ...(staffId ? { diasLibres: libres } : {}), ...(d ? { citas: d } : {}), version });
      guardado(r);
      poner(r);
    });
  };
  const ponDia = (w: number, d: Partial<DiaEditor>) => set({ ...s, dias: { ...s.dias, [w]: { ...s.dias[w]!, ...d } } });
  const hora = (etiqueta: string, v: string, cambio: (v: string) => void) => <input type="time" className="tq-hora" aria-label={etiqueta} value={v} onChange={(e) => cambio(e.target.value)} />;
  // La medianoche del cierre se guarda como 24:00, que un campo de hora no sabe enseñar.
  const cierre = (v: string) => (v === '24:00' ? '00:00' : v);
  const deCierre = (v: string) => (v === '00:00' ? '24:00' : v);
  const primeraPausa = (): { de: string; a: string } => {
    const medio = Object.values(s.dias).some((d) => d.de !== '' && d.a > '16:00');
    return medio ? { de: '14:00', a: '16:00' } : { de: '12:00', a: '12:30' };
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (fuera.length) setConfirmar(true);
        else guardar();
      }}
    >
      {staffId === null ? <Pideselo vacio={n.horario.every((t) => t.staffId !== null)} texto="Todavía no has cargado los horarios." seccion="horario" /> : null}
      {staffId !== null && Object.values(s.dias).some((d) => d.estado === 'local') ? <p className="mb-3 text-suave">Los días que no toques siguen el horario del local.</p> : null}
      {s.porDia ? (
        <div className="mb-3.5">
          <Nota nombre="Pausas distintas">
            Hay pausas distintas según el día.{editaPausas ? '' : ' Se quedan como están: para cambiarlas, '}
            {editaPausas ? null : pedirAlAgente ? <button type="button" className="cursor-pointer font-semibold underline underline-offset-4" onClick={() => pedirAlAgente('horario')}>pídeselo al Asistente</button> : 'pídeselo al Asistente'}
            {editaPausas ? null : '.'}
          </Nota>
        </div>
      ) : null}
      {SEMANA.map(({ weekday: w, nombre }) => {
        const d = s.dias[w]!;
        const abre = local?.some((t) => t.weekday === w);
        return (
          <div key={w} role="group" aria-label={nombre} className="grid min-h-[60px] grid-cols-[84px_minmax(0,1fr)] items-center gap-2 border-t border-linea py-2">
            <span className="font-semibold">{nombre}</span>
            {d.de !== '' || d.a !== '' || d.estado === 'propias' ? (
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-1.5">
                  {hora(`${nombre}, desde`, d.de, (v) => ponDia(w, { de: v }))}
                  <span className="text-suave">a</span>
                  {hora(`${nombre}, hasta`, cierre(d.a), (v) => ponDia(w, { a: deCierre(v) }))}
                  <button type="button" aria-label={staffId === null ? `Cerrar el ${nombre.toLowerCase()}` : `No trabaja el ${nombre.toLowerCase()}`} title={staffId === null ? 'Cerrar ese día' : 'No trabaja ese día'} className="tq-redondo -mr-2.5" onClick={() => set(ponerDia(s, w, 'libre', local))}><Icono n="cerrar" tam={16} /></button>
                </span>
                {s.porDia && !editaPausas && d.pausas.length ? <span className="text-sm text-suave">Con pausa de {d.pausas.map((p) => `${horaCorta(p.de)} a ${horaCorta(p.a)}`).join(' y de ')}</span> : null}
                {editaPausas
                  ? d.pausas.map((p, i) => (
                      <span key={i} className="flex items-center gap-1.5 text-suave">
                        Pausa
                        {hora(`${nombre}, pausa desde`, p.de, (v) => ponDia(w, { pausas: d.pausas.map((x, j) => (j === i ? { ...x, de: v } : x)) }))}
                        a
                        {hora(`${nombre}, pausa hasta`, p.a, (v) => ponDia(w, { pausas: d.pausas.map((x, j) => (j === i ? { ...x, a: v } : x)) }))}
                        <button type="button" aria-label={`Quitar la pausa del ${nombre.toLowerCase()}`} className="tq-redondo -mr-2.5" onClick={() => ponDia(w, { pausas: d.pausas.filter((_, j) => j !== i) })}><Icono n="cerrar" tam={16} /></button>
                      </span>
                    ))
                  : null}
                {editaPausas ? <button type="button" className="tq-boton tq-boton--texto self-start" onClick={() => ponDia(w, { pausas: [...d.pausas, primeraPausa()] })}>Añadir pausa</button> : null}
              </div>
            ) : (
              <span className="flex flex-wrap items-center justify-between gap-x-4 text-suave">
                {staffId === null ? 'Cerrado' : d.estado === 'local' ? 'El local cierra' : 'No trabaja'}
                <span className="flex flex-wrap gap-x-4">
                  {staffId !== null && d.estado === 'libre' ? <button type="button" className="tq-boton tq-boton--texto" onClick={() => set(ponerDia(s, w, 'local', local))}>Como el local</button> : null}
                  {staffId === null || d.estado === 'local' || !abre ? <button type="button" className="tq-boton tq-boton--texto" onClick={() => set(ponerDia(s, w, 'propias', local))}>Poner horas</button> : null}
                </span>
              </span>
            )}
          </div>
        );
      })}
      {s.pausa ? (
        <div role="group" aria-label="Pausa" className="grid min-h-[60px] grid-cols-[84px_minmax(0,1fr)] items-center gap-2 border-t border-linea py-2">
          <span className="font-semibold">Pausa</span>
          <span className="flex items-center gap-1.5">
            {hora('Pausa, desde', s.pausa.de, (v) => set({ ...s, pausa: { ...s.pausa!, de: v } }))}
            <span className="text-suave">a</span>
            {hora('Pausa, hasta', s.pausa.a, (v) => set({ ...s, pausa: { ...s.pausa!, a: v } }))}
          </span>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-6 border-t border-linea py-2">
        {s.porDia ? null : s.pausa ? (
          <button type="button" className="tq-boton tq-boton--texto" onClick={() => set({ ...s, pausa: null })}>Quitar la pausa</button>
        ) : (
          <button type="button" className="tq-boton tq-boton--texto" onClick={() => set({ ...s, pausa: primeraPausa() })}>Añadir una pausa</button>
        )}
        {ver === 'panel' && !s.porDia ? (
          <button type="button" className="tq-boton tq-boton--texto" onClick={() => set({ ...s, pausa: null, porDia: true, dias: Object.fromEntries(TODA_LA_SEMANA.map((w) => { const d = s.dias[w]!; const p = s.pausa; return [w, p && d.de < p.de && p.a < d.a && d.de !== '' ? { ...d, pausas: [p] } : d]; })) })}>Una pausa distinta cada día</button>
        ) : null}
        <button type="button" className="tq-boton tq-boton--texto" aria-expanded={copiando} onClick={() => setCopiando(!copiando)}>Copiar un día a otros</button>
      </div>
      {copiando ? <Copiar cerrar={() => setCopiando(false)} copiar={(o, d) => set(copiarDiaEditor(s, o, d, local))} /> : null}
      {fuera.length && !confirmar ? <Nota nombre="Aviso de horario">Fuera del horario del local: {listaFuera}. Se puede, y Tiqsi dará esas horas.</Nota> : null}
      {confirmar ? (
        <Pregunta
          nombre="Fuera del horario del local"
          botones={
            <>
              <button type="button" className="tq-boton" onClick={guardar}>Sí, guardar</button>
              <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setConfirmar(false)}>No</button>
            </>
          }
        >
          <p><strong className="font-semibold">{quien} trabajaría fuera del horario del local:</strong> {listaFuera}. ¿Lo guardamos así?</p>
        </Pregunta>
      ) : null}
      {citas.cartel}
      <Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar horario</button></Pie>
    </form>
  );
}

function Copiar({ copiar, cerrar }: { copiar: (origen: number, destinos: number[]) => void; cerrar: () => void }) {
  const [origen, setOrigen] = useState(1);
  const [destinos, setDestinos] = useState<number[]>([]);
  return (
    <div role="group" aria-label="Copiar un día a otros" className="tq-hundido mb-3.5 flex flex-col gap-3.5">
      <Campo etiqueta="Copiar el"><select value={origen} onChange={(e) => { setOrigen(Number(e.target.value)); setDestinos([]); }}>{SEMANA.map((d) => <option key={d.weekday} value={d.weekday}>{d.nombre}</option>)}</select></Campo>
      <div>
        <p className="mb-2">A estos días</p>
        <Pastillas etiqueta="A estos días" opciones={SEMANA.filter((d) => d.weekday !== origen).map((d) => [String(d.weekday), d.nombre] as const)} elegidas={destinos.map(String)} tocar={(v) => setDestinos(destinos.includes(Number(v)) ? destinos.filter((x) => x !== Number(v)) : [...destinos, Number(v)])} />
        <button type="button" className="tq-boton tq-boton--texto mt-1" onClick={() => setDestinos(LABORABLES.filter((w) => w !== origen))}>De lunes a viernes</button>
      </div>
      <div className="tq-acciones">
        <button type="button" className="tq-boton" disabled={destinos.length === 0} onClick={() => { copiar(origen, destinos); cerrar(); }}>Copiar</button>
        <button type="button" className="tq-boton tq-boton--secundario" onClick={cerrar}>Cancelar</button>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Días especiales (PI-12, PC-06): festivos, ausencias y días extra
// -----------------------------------------------------------------------------

type Tipo = 'cierre' | 'ausencia' | 'extra';
const VACIO = { tipo: 'cierre' as Tipo, staffId: '', dia: '', hasta: '', horas: false, de: '', a: '', motivo: '' };

export function DiasEspeciales({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const movil = useMovil();
  const [anadir, setAnadir] = useState(false);
  const a = useAccion();
  const orden = (id: string | null) => (id ? n.profesionales.find((p) => p.id === id)?.orden : null);
  const dias = diasEspeciales(n);
  return (
    <Seccion
      id="especiales"
      titulo="Días especiales"
      resumen={resumenEspeciales(n, true)}
      ayuda="Festivos, ausencias y días extra, todo junto."
      accion={anadir ? null : <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={() => setAnadir(true)}>Añadir un día</button>}
    >
      {anadir ? <FormDia negocio={n} poner={poner} cerrar={() => setAnadir(false)} avisar={(t) => void a.hacer(async () => undefined, t)} /> : null}
      <ul aria-label="Los próximos">
        {dias.map((e) => (
          <li key={e.id} className="grid min-h-14 grid-cols-[92px_minmax(0,1fr)_auto_auto] items-center gap-2 border-t border-linea">
            <span className="font-mono text-sm">{mayuscula(diaCorto(e.fecha))}</span>
            <span className="py-2 font-semibold [overflow-wrap:anywhere]">{e.que}</span>
            {movil ? <span /> : <span className={`tq-persona ${colorDePersona(orden(e.staffId))}`}>{e.tipo}</span>}
            <button type="button" aria-label={`Borrar: ${mayuscula(diaCorto(e.fecha))}, ${e.que}`} className="tq-redondo -mr-3" disabled={a.ocupado} onClick={() => void a.hacer(async () => poner(await pedir('DELETE', e.borrar)), 'Borrado')}><Icono n="cerrar" tam={16} /></button>
          </li>
        ))}
        {dias.length === 0 && !anadir ? <li className="border-t border-linea py-4 text-suave">Todavía no hay ninguno.</li> : null}
      </ul>
      {a.ok || a.error ? <Pie a={a}>{null}</Pie> : null}
    </Seccion>
  );
}

function FormDia({ negocio: n, poner, cerrar, avisar }: Props & { cerrar: () => void; avisar: (texto: string) => void }) {
  const { pedir } = useApiNegocio();
  const activas = n.profesionales.filter((p) => p.activo);
  const [f, setF] = useState({ ...VACIO, staffId: activas[0]?.id ?? '' });
  useSinGuardar(f.dia !== '' || f.motivo !== '');
  const [falta, setFalta] = useState<string | null>(null);
  const a = useAccion();
  const citas = usePreguntarCitas(a);
  const c = (k: 'staffId' | 'dia' | 'hasta' | 'de' | 'a' | 'motivo') => ({ value: f[k], onChange: (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setFalta(null); } });
  const extra = f.tipo === 'extra';
  const conHoras = extra || f.horas;
  const tipos = [['cierre', 'Cerramos'], ['ausencia', 'Alguien no viene'], ['extra', 'Alguien trabaja un día extra']] as const;
  const enviar = async (d?: 'dejar' | 'cancelar') => {
    const comun = { motivo: nada(f.motivo) };
    const hasta = f.a === '00:00' ? '24:00' : f.a; // la medianoche del final
    poner(
      extra
        ? await pedir('POST', 'turnos-sueltos', { ...comun, staffId: f.staffId, fecha: f.dia, apertura: f.de, cierre: hasta })
        : await pedir('POST', 'festivos', { ...comun, staffId: f.tipo === 'ausencia' ? f.staffId : null, fechaDesde: f.dia, ...(f.horas ? { horaDesde: f.de, horaHasta: hasta } : f.hasta ? { fechaHasta: f.hasta } : {}), ...(d ? { citas: d } : {}) }),
    );
    avisar(d === 'dejar' ? 'Añadido. Las citas siguen en pie.' : d === 'cancelar' ? 'Añadido. Citas canceladas; a cada clienta con email le llega un aviso.' : 'Añadido');
    cerrar();
  };
  return (
    <form
      className="tq-hundido mb-3.5 flex flex-col gap-3.5"
      aria-label="Un día especial"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.dia) return setFalta('Falta el día.');
        if (conHoras && (!f.de || !f.a)) return setFalta('Faltan las horas.');
        citas.enviar(enviar);
      }}
    >
      <Pastillas etiqueta="Qué pasa ese día" opciones={activas.length ? tipos : tipos.slice(0, 1)} elegidas={[f.tipo]} tocar={(tipo) => setF({ ...f, tipo })} />
      <div className="flex flex-wrap gap-3">
        {f.tipo !== 'cierre' ? <Campo etiqueta="Quién" clase="flex-1 basis-32"><select {...c('staffId')}>{activas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Campo> : null}
        <Campo etiqueta="Día" clase="flex-1 basis-40"><input type="date" {...c('dia')} /></Campo>
        {conHoras ? (
          <div className="flex flex-[1_1_240px] gap-3">
            <Campo etiqueta="De" clase="flex-1"><input type="time" {...c('de')} /></Campo>
            <Campo etiqueta="A" clase="flex-1"><input type="time" {...c('a')} /></Campo>
          </div>
        ) : <Campo etiqueta="Hasta, si son varios" clase="flex-1 basis-40"><input type="date" min={f.dia || undefined} {...c('hasta')} /></Campo>}
        <Campo etiqueta="Motivo, si quieres" clase="flex-1 basis-32"><input type="text" {...c('motivo')} /></Campo>
      </div>
      {extra ? null : <Casilla marcada={f.horas} cambiar={(horas) => setF({ ...f, horas })}>Solo unas horas</Casilla>}
      {falta ? <p role="alert" className="tq-aviso tq-aviso--error"><Icono n="aviso" />{falta}</p> : null}
      {citas.cartel}
      <div className="-mt-2">
        <Pie a={a}>
          <button type="submit" className="tq-boton" disabled={a.ocupado}>Añadir</button>
          <button type="button" className="tq-boton tq-boton--secundario" onClick={cerrar}>Cancelar</button>
        </Pie>
      </div>
    </form>
  );
}

// =============================================================================
// El Inicio del portal (PC-24)
// =============================================================================

import { NOMBRE_SECCION, SECCIONES_ALTA, VACIO } from './pedir';
import type { Negocio } from '../api';

/** El inicio del portal: lo que falta del alta, con un botón para pedírselo al Asistente. */
export function InicioPortal({ negocio: n, alta }: { negocio: Negocio; alta: { terminada: boolean; hechas: string[]; faltan: string[] } }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tu portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Aquí ves y cambias todo lo de tu recepcionista: a mano, en <a className="underline" href="#/configuracion">Configuración</a>, o pidiéndoselo al Asistente.
        </p>
      </div>
      <section className="tarjeta" aria-label="Tu alta" data-guia="alta">
        <h2 className="text-base font-semibold">{alta.terminada ? 'Tu alta está completa' : 'Tu alta'}</h2>
        {!alta.terminada ? <p className="mt-1 text-sm text-slate-500">Puedes hacerla en el orden que quieras.</p> : null}
        <ul className="mt-4 divide-y divide-slate-100">
          {SECCIONES_ALTA.map((s) => {
            const hecha = alta.terminada || alta.hechas.includes(s);
            return (
              <li key={s} className="flex items-center justify-between gap-3 py-3">
                <span className="flex min-w-0 flex-1 items-center gap-3 text-sm">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${hecha ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`} aria-hidden="true">{hecha ? '✓' : '·'}</span>
                  <span className="min-w-0">
                    <span className={`block ${hecha ? 'text-slate-900' : 'text-slate-700'}`}>{NOMBRE_SECCION[s]}</span>
                    {!hecha ? <span className="block text-xs text-slate-400">{VACIO[s]}</span> : null}
                  </span>
                </span>
                {!hecha ? <a className="boton-suave shrink-0" href={`#/nuevo/${s}`}>Pídeselo al Asistente</a> : null}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <a href="#/agenda" className="tarjeta block hover:border-slate-300">
          <h2 className="text-base font-semibold">Agenda</h2>
          <p className="mt-1 text-sm text-slate-600">Las citas del día y de la semana. Pincha un hueco para cargar una cita.</p>
        </a>
        <a href="#/configuracion" className="tarjeta block hover:border-slate-300">
          <h2 className="text-base font-semibold">Configuración</h2>
          <p className="mt-1 text-sm text-slate-600">Servicios, equipo, horarios, festivos, preguntas frecuentes y el chat en tu web.</p>
        </a>
        <a href="#/privacidad" className="tarjeta block hover:border-slate-300">
          <h2 className="text-base font-semibold">Privacidad</h2>
          <p className="mt-1 text-sm text-slate-600">Si una clienta pide sus datos o que la borres, y quién de MAZZMKT ha leído conversaciones.</p>
        </a>
      </div>
      {alta.terminada ? (
        n.loQueFalta.length > 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="font-semibold">Falta algo antes de que tu chat salga en tu web</p>
            <ul className="mt-1 list-disc pl-5">{n.loQueFalta.map((f) => <li key={f.codigo}>{f.texto}</li>)}</ul>
            <p className="mt-1">Lo arreglas en <a className="underline" href="#/configuracion">Configuración</a>.</p>
          </div>
        ) : (
          <p className="text-sm text-emerald-700">No falta nada: MAZZMKT revisa tu configuración y publica tu chat.</p>
        )
      ) : null}
    </div>
  );
}

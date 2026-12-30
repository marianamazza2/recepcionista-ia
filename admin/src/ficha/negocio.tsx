// =============================================================================
// Tu negocio: datos del local, servicios, reservas y cancelación (PC-26 · N.9)
// =============================================================================
// Las mismas secciones en el portal y en el panel (PC-05). Un servicio no se
// borra: se deja de ofrecer (PI-04). Uno que no hace nadie lo dice sin abrirlo.
// Datos del local comparte guardado (`PUT datos`) con «Cómo habla» (sabe.tsx):
// cada una manda lo de la otra como está.
// =============================================================================

import { useState } from 'react';

import type { Negocio, Servicio } from '../api';
import { lista } from '../fechas';
import { useApiNegocio } from '../negocio-api';
import { useAccion } from '../ui';
import { aNumero, Campo, Casilla, Desplegable, nada, Pastillas, Pideselo, Pie, Pregunta, Seccion, telefonoLegible, useFormulario, useLista, type Props } from './comun';
import { detalleServicio, resumenDatos, resumenReglas, resumenServicios } from './resumen';

/** Lo que guarda `PUT datos`, tal como está ahora: quien guarda una parte no pierde la otra. */
export const datosDe = (n: Negocio) => ({ nombre: n.nombre, sector: n.sector, timezone: n.timezone, direccion: n.direccion, telefonoHumano: n.telefonoHumano, tonoDeVoz: n.tonoDeVoz, mensajeBienvenida: n.mensajeBienvenida });

const PRINCIPALES: [string, string][] = [['Europe/Madrid', 'Madrid'], ['Atlantic/Canary', 'Canarias']];
const ciudad = (z: string) => z.split('/').at(-1)!.replace(/_/g, ' ');

export function Datos(p: Props) {
  return (
    <Seccion id="datos" titulo="Datos del local" resumen={resumenDatos(p.negocio)}>
      <FormDatos {...p} />
    </Seccion>
  );
}

function FormDatos({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    (x) => ({ nombre: x.nombre, sector: x.sector ?? '', timezone: x.timezone, direccion: x.direccion ?? '', telefonoHumano: telefonoLegible(x.telefonoHumano) }),
    (x) => x.versiones.datos,
  );
  const a = useAccion();
  const c = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) });
  const otras = Intl.supportedValuesOf('timeZone').filter((z) => !PRINCIPALES.some(([p]) => p === z));
  if (!otras.includes(f.timezone) && !PRINCIPALES.some(([p]) => p === f.timezone)) otras.push(f.timezone);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('PUT', 'datos', { ...datosDe(n), nombre: f.nombre, sector: nada(f.sector), timezone: f.timezone, direccion: nada(f.direccion), telefonoHumano: nada(f.telefonoHumano), version });
          guardado(r);
          poner(r);
        });
      }}
    >
      <Pideselo vacio={!n.direccion || !n.telefonoHumano} texto="Todavía no has cargado los datos de tu negocio." seccion="negocio" />
      <div className="flex flex-col gap-3.5">
        <Campo etiqueta="Nombre"><input type="text" {...c('nombre')} /></Campo>
        <Campo etiqueta="Dirección"><input type="text" {...c('direccion')} /></Campo>
        <Campo etiqueta="Teléfono" ayuda="Tiqsi lo da cuando pasa a una clienta con tu equipo."><input type="tel" placeholder="+34 910 000 000" {...c('telefonoHumano')} /></Campo>
        <div className="grid grid-cols-2 gap-3.5">
          <Campo etiqueta="Sector"><input type="text" placeholder="Estética, peluquería…" {...c('sector')} /></Campo>
          <Campo etiqueta="Zona horaria">
            <select {...c('timezone')}>
              {PRINCIPALES.map(([z, t]) => <option key={z} value={z}>{t}</option>)}
              <optgroup label="Otras ciudades">{otras.map((z) => <option key={z} value={z}>{ciudad(z)}</option>)}</optgroup>
            </select>
          </Campo>
        </div>
      </div>
      <Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar</button></Pie>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Servicios
// -----------------------------------------------------------------------------

export function Servicios({ negocio: n, poner }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null);
  // Los que ya no se ofrecen, al final.
  const { visibles, verTodo } = useLista([...n.servicios].sort((x, y) => Number(y.activo) - Number(x.activo)), 6);
  const quien = (s: Servicio) => n.profesionales.filter((p) => p.activo && p.servicioIds.includes(s.id)).map((p) => p.nombre);
  return (
    <Seccion
      id="servicios"
      titulo="Servicios"
      resumen={resumenServicios(n)}
      accion={abierto === 'nuevo' ? null : <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={() => setAbierto('nuevo')}>Añadir</button>}
    >
      <Pideselo vacio={n.servicios.length === 0} texto="Todavía no has cargado tus servicios." seccion="servicios" />
      {abierto === 'nuevo' ? <div className="tq-hundido mb-3.5" role="group" aria-label="Servicio nuevo"><FormServicio negocio={n} poner={poner} servicio={null} cerrar={() => setAbierto(null)} /></div> : null}
      <ul>
        {visibles.map((s) => (
          <Desplegable
            key={s.id}
            titulo={s.nombre}
            detalle={s.activo ? detalleServicio(s) : 'No se ofrece'}
            aviso={s.activo && quien(s).length === 0 ? 'No lo hace nadie, así que no se ofrece' : null}
            abierto={abierto === s.id}
            tocar={() => setAbierto(abierto === s.id ? null : s.id)}
          >
            <FormServicio negocio={n} poner={poner} servicio={s} quien={quien(s)} />
          </Desplegable>
        ))}
      </ul>
      {verTodo(`Ver los ${n.servicios.length} servicios`)}
    </Seccion>
  );
}

function FormServicio({ negocio: n, poner, servicio: s, quien = [], cerrar }: Props & { servicio: Servicio | null; quien?: string[]; cerrar?: () => void }) {
  const { pedir, pedirAlAgente } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    (x) => {
      const y = s ? x.servicios.find((z) => z.id === s.id) : undefined;
      return { nombre: y?.nombre ?? '', descripcion: y?.descripcion ?? '', duracionMin: String(y?.duracionMin ?? 60), bufferMin: String(y?.bufferMin ?? 0), precio: y?.precio === null || !y ? '' : String(y.precio).replace('.', ','), precioVisible: y?.precioVisible ?? true };
    },
    (x) => (s ? x.versiones.servicios[s.id] : undefined),
  );
  const [quitar, setQuitar] = useState(false);
  const a = useAccion();
  const c = (k: 'nombre' | 'descripcion' | 'duracionMin' | 'bufferMin' | 'precio') => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) });
  const guardar = (activo: boolean) =>
    void a.hacer(async () => {
      const r = await pedir<Negocio>(s ? 'PUT' : 'POST', s ? `servicios/${s.id}` : 'servicios', {
        nombre: f.nombre,
        descripcion: nada(f.descripcion),
        duracionMin: aNumero(f.duracionMin),
        bufferMin: aNumero(f.bufferMin),
        precio: aNumero(f.precio),
        precioVisible: f.precioVisible,
        activo,
        ...(s ? { version } : {}),
      });
      setQuitar(false);
      guardado(r);
      poner(r);
      cerrar?.();
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        guardar(s?.activo ?? true);
      }}
    >
      {s ? (
        <p className="mb-3.5">
          {quien.length ? `Quién lo hace: ${lista(quien)}. ` : 'No lo hace nadie: Tiqsi no lo ofrece hasta que se lo asignes a alguien. '}
          {pedirAlAgente ? <a href="#/configuracion/equipo/hace">Cambiarlo en Equipo</a> : null}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3.5">
        <Campo etiqueta="Nombre" clase="col-span-2"><input type="text" {...c('nombre')} /></Campo>
        <Campo etiqueta="Precio, en euros" clase="justify-end"><input type="text" inputMode="decimal" placeholder="Sin precio" {...c('precio')} /></Campo>
        <Campo etiqueta="Duración, en minutos" clase="justify-end"><input type="number" min={1} {...c('duracionMin')} /></Campo>
        <Campo etiqueta="Margen después, en minutos" clase="col-span-2"><input type="number" min={0} {...c('bufferMin')} /></Campo>
        <Campo etiqueta="Cómo lo explica Tiqsi" clase="col-span-2"><textarea rows={2} placeholder="Qué es y para quién va bien" {...c('descripcion')} /></Campo>
      </div>
      <Casilla marcada={f.precioVisible} cambiar={(v) => set({ ...f, precioVisible: v })}>Tiqsi puede decir el precio</Casilla>
      {quitar && s ? (
        <Pregunta
          nombre={`Dejar de ofrecer ${s.nombre}`}
          botones={
            <>
              <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => guardar(false)}>Dejar de ofrecerlo</button>
              <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setQuitar(false)}>No</button>
            </>
          }
        >
          <p><strong className="font-semibold">¿Dejar de ofrecer {s.nombre}?</strong> Tiene {s.citasFuturas === 1 ? '1 cita por venir, que sigue' : `${s.citasFuturas} citas por venir, que siguen`} en pie.</p>
        </Pregunta>
      ) : null}
      <Pie a={a} sucio={sucio}>
        <button type="submit" className="tq-boton" disabled={a.ocupado}>{s ? 'Guardar' : 'Añadir'}</button>
        {cerrar ? <button type="button" className="tq-boton tq-boton--secundario" onClick={cerrar}>Cancelar</button> : null}
        {s?.activo && !quitar ? <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => (s.citasFuturas > 0 ? setQuitar(true) : guardar(false))}>Dejar de ofrecerlo</button> : null}
        {s && !s.activo ? <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => guardar(true)}>Volver a ofrecerlo</button> : null}
      </Pie>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Reservas y cancelación (PD-03, PD-05, PR-01, PR-02, PR-07)
// -----------------------------------------------------------------------------

export function Reglas(p: Props) {
  return (
    <Seccion id="reglas" titulo="Reservas y cancelación" resumen={resumenReglas(p.negocio)}>
      <FormReglas {...p} />
    </Seccion>
  );
}

function FormReglas({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    ({ reglas: r }) => ({ ...r, antelacionMinHoras: String(r.antelacionMinHoras), intervaloHuecosMin: String(r.intervaloHuecosMin), cancelacionPlazoHoras: String(r.cancelacionPlazoHoras), politicaCancelacion: r.politicaCancelacion ?? '' }),
    (x) => x.versiones.reglas,
  );
  const a = useAccion();
  const numero = (k: 'antelacionMinHoras' | 'intervaloHuecosMin' | 'cancelacionPlazoHoras', etiqueta: string, min: number, max?: number) => (
    <input type="number" className="tq-numero" aria-label={etiqueta} min={min} max={max} value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} />
  );
  const tu = ver === 'portal' ? 'tu' : 'su';
  return (
    <form
      className="tq-reglas"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('PUT', 'reglas', { ...f, antelacionMinHoras: aNumero(f.antelacionMinHoras), intervaloHuecosMin: aNumero(f.intervaloHuecosMin), cancelacionPlazoHoras: aNumero(f.cancelacionPlazoHoras), politicaCancelacion: nada(f.politicaCancelacion), version });
          guardado(r);
          poner(r);
        });
      }}
    >
      <p>Se reserva hasta {numero('antelacionMinHoras', 'Horas de antelación para reservar', 0)} horas antes</p>
      <p>Se ofrecen horas cada {numero('intervaloHuecosMin', 'Cada cuántos minutos se ofrece una hora', 1, 240)} min</p>
      <div>
        <p>Si la clienta no pide a nadie</p>
        <Pastillas etiqueta="Si la clienta no pide a nadie" opciones={[['preguntar', 'Tiqsi pregunta'], ['automatica', 'Tiqsi elige']] as const} elegidas={[f.asignacionProfesional]} tocar={(v) => set({ ...f, asignacionProfesional: v })} />
      </div>
      <div>
        <p>Si quiere cancelar o cambiar la cita con menos de {numero('cancelacionPlazoHoras', 'Horas del plazo de cancelación', 0)} horas</p>
        <Pastillas etiqueta="Si cancela fuera de plazo" opciones={[['informar', 'Puede hacerlo'], ['bloquear', `Pasa a ${tu} equipo`]] as const} elegidas={[f.cancelacionModo]} tocar={(v) => set({ ...f, cancelacionModo: v })} />
        <p className="text-suave">{f.cancelacionModo === 'informar' ? `Tiqsi le explica ${tu} política y hace el cambio.` : `Tiqsi no hace el cambio y la pasa con ${tu} equipo.`}</p>
      </div>
      <div>
        <Campo etiqueta={`${tu === 'tu' ? 'Tu' : 'Su'} política, tal cual la explica Tiqsi`}><textarea rows={3} value={f.politicaCancelacion} onChange={(e) => set({ ...f, politicaCancelacion: e.target.value })} /></Campo>
        <Casilla marcada={f.margenDentroHorario} cambiar={(v) => set({ ...f, margenDentroHorario: v })}>El margen de la última cita también tiene que caber antes de cerrar</Casilla>
      </div>
      <Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar</button></Pie>
    </form>
  );
}

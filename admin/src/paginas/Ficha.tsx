// =============================================================================
// Ficha de un negocio: alta y edición por bloques (Fase 4 · 4.3; Fase 9 · 9.4)
// =============================================================================
// LA MISMA ficha en los dos sitios (PC-05): el panel interno de Mariana y el
// portal del cliente. No habla con una API concreta: usa la de su contexto
// (negocio-api.tsx) con caminos relativos al negocio, y `ver` decide lo
// único que cambia — con 'portal' no se ve el tope mensual, ni activar o
// pausar, ni la clave del widget (PC-09): eso es de MAZZMKT.
// =============================================================================
// En el orden del cuestionario de alta: negocio, servicios, profesionales,
// horarios, festivos, reglas, preguntas frecuentes, documentos (Fase 5), el
// chat en su web y Google Calendar (Fase 7, en Google.tsx). Arriba,
// "Publicar": lo que falta y lo que conviene revisar (PI-03, PI-18), activar/pausar y el código del widget
// (PI-09). En horarios: "Copiar a…" entre días y el aviso de PI-18 (horario
// propio fuera del horario del local: tramos en ámbar, un aviso fijo debajo y
// confirmación al guardar). Cada bloque se guarda por separado; la API devuelve el negocio
// entero ya actualizado (PI-05: el agente lo usa en el siguiente mensaje).
// Aceptación (caso 27): un servicio activo que no hace nadie se marca en ámbar.
// PI-21: si un festivo, una ausencia o un horario nuevo dejan fuera citas, la
// API no guarda y devuelve la lista; aquí sale un cartel que pregunta si se
// dejan programadas o se cancelan (con su email de aviso) y se vuelve a enviar.
// =============================================================================

import { useEffect, useState, type ReactNode } from 'react';

import { ErrorApi, type AvisoDeValor, type CitaAfectada, type Documento, type Documentos as DocumentosNegocio, type Negocio, type PrivacidadNegocio, type Profesional, type Servicio, type Tramo } from '../api';
import { useApiNegocio } from '../negocio-api';
import { avisosHorario, copiarDia, copiarLibres, estadoDia, fueraDelLocal, LABORABLES, ponerEstado, TODA_LA_SEMANA, trabajaAlgunDia, type EstadoDia } from '../horario';
import { GoogleCalendar } from './Google';
import { LogoNoValido, prepararLogo, textoSobre } from '../logo';
import { Aviso, Bloque, fechaCorta, SEMANA, useAccion, useCarga } from '../ui';

type Props = { negocio: Negocio; poner: (n: Negocio) => void };

/**
 * PI-22: tras guardar una sección que no se recarga sola (datos, reglas,
 * chat), su versión pasa a ser la nueva; luego se pone la ficha. Si otra
 * persona la cambió antes, la API responde 409 con el aviso y no se guarda.
 */
function guardado(setVersion: (v: string) => void, de: (n: Negocio) => string, poner: (n: Negocio) => void, r: Negocio): void {
  setVersion(de(r));
  poner(r);
}

export function Ficha(p: Props) {
  const { ver } = useApiNegocio();
  const secciones: [string, string][] = [
    ['publicar', ver === 'panel' ? 'Publicar' : 'Lo que falta'],
    ['datos', ver === 'panel' ? 'Negocio' : 'Tu negocio'],
    ['servicios', 'Servicios'],
    ['profesionales', 'Profesionales'],
    ['horarios', 'Horarios'],
    ['turnos', 'Turnos sueltos'],
    ['festivos', 'Festivos y ausencias'],
    ['reglas', 'Reservas y cancelación'],
    ['recordatorios', 'Recordatorios'],
    ['preguntas', 'Preguntas frecuentes'],
    ['documentos', 'Documentos'],
    ['chat', ver === 'panel' ? 'El chat en su web' : 'El chat en tu web'],
    ['google', 'Google Calendar'],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[180px_1fr]">
      <nav className="hidden text-sm lg:block">
        <ul className="sticky top-20 space-y-1 text-slate-500">
          {secciones.map(([id, t]) => (
            <li key={id}>
              <button type="button" className="hover:text-slate-900" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}>{t}</button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-6">
        <Publicar {...p} />
        <Datos {...p} />
        <Servicios {...p} />
        <Profesionales {...p} />
        <Horarios {...p} />
        <TurnosSueltos {...p} />
        <Festivos {...p} />
        <Reglas {...p} />
        <Recordatorios {...p} />
        <Preguntas {...p} />
        <Documentos {...p} />
        <Chat {...p} />
        <GoogleCalendar negocio={p.negocio} />
      </div>
    </div>
  );
}

function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="etiqueta">{etiqueta}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-slate-500">{ayuda}</span> : null}
    </label>
  );
}

const nada = (s: string) => (s.trim() === '' ? null : s);

// -----------------------------------------------------------------------------
// PI-21: citas afectadas por un festivo, una ausencia o un horario nuevo
// -----------------------------------------------------------------------------

type DecisionCitas = 'dejar' | 'cancelar';
interface Pendiente {
  citas: CitaAfectada[];
  seguir: (d: DecisionCitas) => Promise<void>;
}

/** Envía; si la API contesta "citas_afectadas", guarda la pregunta y no enseña error. */
function usePreguntarCitas() {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const intentar = async (enviar: (d?: DecisionCitas) => Promise<void>) => {
    setPendiente(null);
    try {
      await enviar();
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 409 && e.datos.error === 'citas_afectadas') {
        setPendiente({ citas: e.datos.citas as CitaAfectada[], seguir: (d) => enviar(d) });
        throw new ErrorApi(409, ''); // sin mensaje: lo explica el cartel
      }
      throw e;
    }
  };
  return { pendiente, setPendiente, intentar };
}

function CartelCitas({ pendiente, ocupado, decidir, cerrar }: { pendiente: Pendiente; ocupado: boolean; decidir: (d: DecisionCitas) => void; cerrar: () => void }) {
  const n = pendiente.citas.length;
  return (
    <div role="alertdialog" aria-label="Citas afectadas" className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-medium">Hay {n} cita{n > 1 ? 's' : ''} afectada{n > 1 ? 's' : ''}:</p>
      <ul className="mt-1 list-disc pl-5">
        {pendiente.citas.map((c) => (
          <li key={c.id}>{fechaCorta(c.fecha)} · {c.hora} · {c.clienta} · {c.servicio} con {c.profesional}</li>
        ))}
      </ul>
      <p className="mt-2">De todos modos, ¿quieres que se dejen esas citas? ¿Las dejamos programadas o las cancelo?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="boton" disabled={ocupado} onClick={() => decidir('dejar')}>Dejarlas programadas</button>
        <button type="button" className="boton-peligro" disabled={ocupado} onClick={() => decidir('cancelar')}>Cancelarlas (cada clienta con email recibe un aviso)</button>
        <button type="button" className="boton-suave" disabled={ocupado} onClick={cerrar}>No guardar</button>
      </div>
    </div>
  );
}

const OK_CITAS: Record<DecisionCitas, string> = {
  dejar: 'Guardado. Las citas siguen programadas.',
  cancelar: 'Guardado. Las citas se han cancelado y cada clienta con email recibe un aviso.',
};

// -----------------------------------------------------------------------------
// Publicar (PI-03, PI-09, PI-18)
// -----------------------------------------------------------------------------

/** Dónde se arregla cada cosa que falta (códigos de negocio_lo_que_falta, PI-03). */
const SECCION_DE_FALTA: Record<string, string> = {
  servicio: 'servicios',
  profesional: 'profesionales',
  horario: 'horarios',
  telefono: 'datos',
  dominio: 'chat',
  privacidad: 'chat',
};

function IrA({ seccion }: { seccion: string | undefined }) {
  if (!seccion) return null;
  return (
    <button type="button" className="ml-1 text-xs underline opacity-80 hover:opacity-100" onClick={() => document.getElementById(seccion)?.scrollIntoView({ behavior: 'smooth' })}>
      Ir
    </button>
  );
}

/** PL-01: la fecha de firma. Mariana la pone; el negocio solo la ve. */
function Contrato({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const [fecha, setFecha] = useState(n.contratoFirmadoEl ?? '');
  const [version, setVersion] = useState(n.versiones.contrato); // PI-22
  const a = useAccion();
  if (ver === 'portal') {
    return <p className="mt-4 text-sm">Contrato de protección de datos: {n.contratoFirmadoEl ? `firmado el ${fechaCorta(n.contratoFirmadoEl)}` : 'sin firmar'}.</p>;
  }
  return (
    <div className="mt-4">
      <label className="block">
        <span className="etiqueta">Contrato de protección de datos: firmado el</span>
        <span className="flex flex-wrap items-center gap-2">
          <input className="campo max-w-48" type="date" min="2026-01-01" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <button
            type="button"
            className="boton-suave"
            disabled={a.ocupado || fecha === (n.contratoFirmadoEl ?? '')}
            onClick={() => void a.hacer(async () => guardado(setVersion, (r) => r.versiones.contrato, poner, await pedir('PUT', 'contrato', { fecha: fecha || null, version })))}
          >
            Guardar la fecha
          </button>
        </span>
      </label>
      <p className="mt-1 text-xs text-slate-500">Sin esta fecha no se puede activar. El negocio la ve en su portal, pero no la cambia.</p>
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

/** PL-07: el texto que añade a la política de privacidad de su web. */
function TextoPrivacidad() {
  const { pedir } = useApiNegocio();
  const { datos } = useCarga(() => pedir<PrivacidadNegocio>('GET', 'privacidad'), []);
  const [copiado, setCopiado] = useState(false);
  if (!datos) return null;
  if (!datos.texto) return <p className="mt-4 text-sm text-slate-500">El texto para la política de privacidad de la web todavía no está listo. MAZZMKT avisará.</p>;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(datos.texto!);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <details className="mt-4 rounded-md border border-slate-200 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Texto para la política de privacidad de la web</summary>
      <p className="mt-2 text-slate-600">Se añade a la política de privacidad que ya tiene la web. Hay que rellenar lo que va entre [corchetes].</p>
      <pre aria-label="Texto de privacidad" className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 font-sans text-sm">{datos.texto}</pre>
      <button type="button" className="boton-suave mt-2" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar el texto'}</button>
    </details>
  );
}

function Publicar({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const a = useAccion();
  const [copiado, setCopiado] = useState(false);
  const codigo = `<script src="${n.widgetJs}" data-key="${n.widgetKey}" async></script>`;
  // PI-03 (lo que falta, bloquea "Activar") y PI-18 (avisos, no bloquean), juntos arriba.
  const avisos = avisosHorario(n.horario, n.profesionales);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <Bloque
      id="publicar"
      titulo={ver === 'panel' ? 'Publicar' : 'Lo que falta'}
      ayuda={ver === 'portal' ? 'Cuando no falte nada, MAZZMKT revisa tu configuración y publica tu chat.' : undefined}
    >
      {n.loQueFalta.length > 0 ? (
        <div role="group" aria-label="Falta para activar" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          <p className="font-semibold">Falta para poder activarlo</p>
          <ul className="mt-1 space-y-0.5">
            {n.loQueFalta.map((f) => (
              <li key={f.codigo}>
                {f.texto.charAt(0).toUpperCase() + f.texto.slice(1)}{ver === 'portal' && f.codigo === 'contrato' ? ' (lo gestiona MAZZMKT contigo)' : ''} <IrA seccion={SECCION_DE_FALTA[f.codigo]} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-emerald-700">Tiene lo mínimo para atender.</p>
      )}
      {avisos.length > 0 ? (
        <div role="group" aria-label="Para revisar" className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-semibold">Para revisar <span className="font-normal">(no impide activarlo)</span></p>
          <ul className="mt-1 space-y-0.5">
            {avisos.map((av) => (
              <li key={av.nombre}>
                {av.nombre} trabaja fuera del horario del local: {av.tramos.map((t) => `${SEMANA.find((d) => d.weekday === t.weekday)!.nombre.toLowerCase()} ${t.apertura}–${t.cierre}`).join(' · ')} <IrA seccion="horarios" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {ver === 'portal' ? (
        <p className="mt-4 text-sm text-slate-500">
          Tu chat lo publica MAZZMKT: cuando aquí no falte nada, lo revisan y lo activan en tu web.
        </p>
      ) : null}
      <Contrato negocio={n} poner={poner} />
      {ver === 'panel' ? (
      <>
      <div className="mt-4 flex flex-wrap gap-2">
        {n.estado !== 'activo' ? (
          <button type="button" className="boton" disabled={a.ocupado || n.loQueFalta.length > 0} onClick={() => a.hacer(async () => poner(await pedir('POST', 'activar')), 'Negocio activado.')}>
            Activar
          </button>
        ) : null}
        {n.estado !== 'pausado' ? (
          <button
            type="button"
            className="boton-suave"
            disabled={a.ocupado}
            onClick={() => confirm('Al pausarlo, el chat de su web deja de responder y el agente no atiende. ¿Pausar?') && a.hacer(async () => poner(await pedir('POST', 'pausar')), 'Negocio pausado.')}
          >
            Pausar
          </button>
        ) : null}
        <a className="boton-suave" href={`#/negocios/${n.id}/probar`}>Probar el chat</a>
      </div>
      <Aviso error={a.error} ok={a.ok} />
      <div className="mt-5">
        <span className="etiqueta">Código para pegar en su web (antes de &lt;/body&gt;)</span>
        <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100">{codigo}</pre>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="boton-suave" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</button>
          <button
            type="button"
            className="boton-peligro"
            disabled={a.ocupado}
            onClick={() =>
              confirm('La clave actual dejará de funcionar AL MOMENTO y el negocio tendrá que pegar el código nuevo en su web. ¿Cambiar la clave?') &&
              a.hacer(async () => poner(await pedir('POST', 'clave')), 'Clave cambiada. Manda el código nuevo al negocio.')
            }
          >
            Cambiar la clave
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">El chat aparece en su web cuando el negocio está <strong>activo</strong> y en los dominios de "El chat en su web" (PI-16): en prueba o pausado, no sale aunque el código esté pegado. Antes de activar, usa "Probar el chat". Ya activo, para verlo en local añade <code>localhost</code> y abre la web de prueba: <code>http://localhost:4310/prueba.html?key={n.widgetKey}</code></p>
      </div>
      </>
      ) : null}
      {ver === 'portal' ? <Aviso error={a.error} ok={a.ok} /> : null}
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Datos del negocio
// -----------------------------------------------------------------------------

function Datos({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({
    nombre: n.nombre,
    sector: n.sector ?? '',
    timezone: n.timezone,
    direccion: n.direccion ?? '',
    telefonoHumano: n.telefonoHumano ?? '',
    tonoDeVoz: n.tonoDeVoz ?? '',
    mensajeBienvenida: n.mensajeBienvenida ?? '',
  });
  // PI-22: la versión con la que se abrió esta sección (el formulario no se recarga solo).
  const [version, setVersion] = useState(n.versiones.datos);
  const a = useAccion();
  const c = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const guardar = () =>
    a.hacer(async () =>
      guardado(
        setVersion,
        (r) => r.versiones.datos,
        poner,
        await pedir('PUT', 'datos', {
          nombre: f.nombre,
          sector: nada(f.sector),
          timezone: f.timezone,
          direccion: nada(f.direccion),
          telefonoHumano: nada(f.telefonoHumano),
          tonoDeVoz: nada(f.tonoDeVoz),
          mensajeBienvenida: nada(f.mensajeBienvenida),
          version,
        }),
      ),
    );
  return (
    <Bloque id="datos" titulo="El negocio">
      <Pideselo vacio={!n.direccion || !n.telefonoHumano} texto="Todavía no has cargado los datos de tu negocio." seccion="negocio" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre"><input className="campo" {...c('nombre')} /></Campo>
        <Campo etiqueta="Sector"><input className="campo" placeholder="estética, peluquería…" {...c('sector')} /></Campo>
        <Campo etiqueta="Dirección"><input className="campo" {...c('direccion')} /></Campo>
        <Campo etiqueta="Teléfono del local" ayuda="El agente lo da cuando pasa la conversación a una persona."><input className="campo" placeholder="+34 910 000 000" {...c('telefonoHumano')} /></Campo>
        <Campo etiqueta="Zona horaria"><input className="campo" {...c('timezone')} /></Campo>
        <Campo etiqueta="Tono de voz" ayuda="Opcional. Por ejemplo: cercano, tratando de tú."><input className="campo" {...c('tonoDeVoz')} /></Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Mensaje de bienvenida del chat" ayuda="Si empieza por «¡Hola!», el widget lo cambia según la hora (buenos días, buenas tardes…). Que diga «asistente virtual IA» (aviso de IA, PW-02).">
            <textarea className="campo" rows={2} placeholder={`¡Hola! Soy la asistente virtual IA de ${f.nombre || 'tu negocio'}. ¿En qué puedo ayudarte?`} {...c('mensajeBienvenida')} />
          </Campo>
        </div>
      </div>
      <button type="button" className="boton mt-4" disabled={a.ocupado} onClick={() => void guardar()}>Guardar</button>
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Servicios (PI-04: se desactivan, no se borran)
// -----------------------------------------------------------------------------

const SERVICIO_NUEVO = { nombre: '', descripcion: '', duracionMin: 60, bufferMin: 0, precio: '', precioVisible: true, activo: true };

/**
 * PC-19 (Fase 9b): en el portal, lo vacío lo dice y ofrece pedírselo al
 * agente. En el panel de Mariana no sale (no hay `pedirAlAgente`).
 */
function Pideselo({ vacio, texto, seccion }: { vacio: boolean; texto: string; seccion: Parameters<NonNullable<ReturnType<typeof useApiNegocio>['pedirAlAgente']>>[0] }) {
  const { pedirAlAgente } = useApiNegocio();
  if (!vacio || !pedirAlAgente) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span>{texto}</span>
      <button type="button" className="boton" onClick={() => pedirAlAgente(seccion)}>Pídeselo al agente</button>
    </div>
  );
}

function Servicios({ negocio: n, poner }: Props) {
  return (
    <Bloque id="servicios" titulo="Servicios" ayuda="Un servicio con citas no se borra: se desactiva y el agente deja de ofrecerlo; sus citas siguen ahí.">
      <Pideselo vacio={n.servicios.length === 0} texto="Todavía no has cargado tus servicios." seccion="servicios" />
      <div className="space-y-3">
        {n.servicios.map((s) => <FilaServicio key={s.id} negocio={n} poner={poner} servicio={s} />)}
        <FilaServicio negocio={n} poner={poner} servicio={null} />
      </div>
    </Bloque>
  );
}

function FilaServicio({ negocio: n, poner, servicio: s }: Props & { servicio: Servicio | null }) {
  const { pedir } = useApiNegocio();
  const inicial = s ? { ...s, descripcion: s.descripcion ?? '', precio: s.precio === null ? '' : String(s.precio) } : SERVICIO_NUEVO;
  const [f, setF] = useState(inicial);
  useEffect(() => setF(inicial), [s]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAccion();
  const guardar = (activo = f.activo) => {
    if (s && s.activo && !activo && s.citasFuturas > 0 && !confirm(`${s.nombre} tiene ${s.citasFuturas} cita${s.citasFuturas > 1 ? 's' : ''} futura${s.citasFuturas > 1 ? 's' : ''}. Siguen en pie, pero el agente dejará de ofrecerlo. ¿Desactivar?`)) return;
    const body = {
      nombre: f.nombre,
      descripcion: nada(f.descripcion),
      duracionMin: Number(f.duracionMin),
      bufferMin: Number(f.bufferMin),
      precio: f.precio === '' ? null : Number(String(f.precio).replace(',', '.')),
      precioVisible: f.precioVisible,
      activo,
      // PI-22: la fila se recarga con cada ficha nueva, así que su huella es la de ahora.
      ...(s ? { version: n.versiones.servicios[s.id] } : {}),
    };
    void a.hacer(async () => {
      poner(await pedir(s ? 'PUT' : 'POST', s ? `servicios/${s.id}` : 'servicios', body));
      if (!s) setF(SERVICIO_NUEVO);
    }, s ? 'Guardado.' : 'Servicio añadido.');
  };
  return (
    <div className={`rounded-md border p-3 ${s && !s.activo ? 'border-dashed border-slate-300 bg-slate-50' : 'border-slate-200'}`}>
      {!s ? <p className="mb-2 text-xs font-medium text-slate-500">Añadir un servicio</p> : null}
      <div className="grid gap-3 sm:grid-cols-[2fr_repeat(3,1fr)]">
        <Campo etiqueta="Nombre"><input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
        <Campo etiqueta="Duración (min)"><input className="campo" type="number" min={1} value={f.duracionMin} onChange={(e) => setF({ ...f, duracionMin: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Margen después (min)"><input className="campo" type="number" min={0} value={f.bufferMin} onChange={(e) => setF({ ...f, bufferMin: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Precio (€)"><input className="campo" inputMode="decimal" placeholder="sin precio" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} /></Campo>
        <div className="sm:col-span-4">
          <Campo etiqueta="Descripción (el agente la usa para explicar el servicio)"><textarea className="campo" rows={2} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} /></Campo>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.precioVisible} onChange={(e) => setF({ ...f, precioVisible: e.target.checked })} /> El agente puede decir el precio</label>
        <button type="button" className="boton ml-auto" disabled={a.ocupado} onClick={() => guardar()}>{s ? 'Guardar' : 'Añadir'}</button>
        {s ? (
          <button type="button" className={s.activo ? 'boton-peligro' : 'boton-suave'} disabled={a.ocupado} onClick={() => guardar(!s.activo)}>
            {s.activo ? 'Desactivar' : 'Reactivar'}
          </button>
        ) : null}
      </div>
      {s && !s.activo ? <p className="mt-2 text-xs text-slate-500">Desactivado: el agente no lo ofrece.</p> : null}
      {s && s.activo && !n.profesionales.some((p) => p.activo && p.servicioIds.includes(s.id)) ? (
        <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">Ninguna profesional activa lo hace: el agente no lo ofrece hasta que se lo asignes a alguien (en Profesionales).</p>
      ) : null}
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Profesionales (qué hace cada una; PI-04)
// -----------------------------------------------------------------------------

function Profesionales({ negocio: n, poner }: Props) {
  return (
    <Bloque id="profesionales" titulo="Profesionales" ayuda="Y qué servicios hace cada una. Una profesional con citas no se borra: se desactiva.">
      <Pideselo vacio={n.profesionales.length === 0} texto="Todavía no has dado de alta a tu equipo." seccion="profesionales" />
      <div className="space-y-3">
        {n.profesionales.map((p) => <FilaProfesional key={p.id} negocio={n} poner={poner} profesional={p} />)}
        <FilaProfesional negocio={n} poner={poner} profesional={null} />
      </div>
    </Bloque>
  );
}

function FilaProfesional({ negocio: n, poner, profesional: p }: Props & { profesional: Profesional | null }) {
  const { pedir } = useApiNegocio();
  const inicial = { nombre: p?.nombre ?? '', servicioIds: p?.servicioIds ?? [] };
  const [f, setF] = useState(inicial);
  useEffect(() => setF(inicial), [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAccion();
  const guardar = (activo = p?.activo ?? true) => {
    if (p && p.activo && !activo && p.citasFuturas > 0 && !confirm(`${p.nombre} tiene ${p.citasFuturas} cita${p.citasFuturas > 1 ? 's' : ''} futura${p.citasFuturas > 1 ? 's' : ''}. Siguen en pie, pero el agente dejará de darle citas. ¿Desactivar?`)) return;
    void a.hacer(async () => {
      poner(await pedir(p ? 'PUT' : 'POST', p ? `profesionales/${p.id}` : 'profesionales', { nombre: f.nombre, activo, servicioIds: f.servicioIds, ...(p ? { version: n.versiones.profesionales[p.id] } : {}) }));
      if (!p) setF({ nombre: '', servicioIds: [] });
    }, p ? 'Guardado.' : 'Profesional añadida.');
  };
  const alternar = (id: string) => setF({ ...f, servicioIds: f.servicioIds.includes(id) ? f.servicioIds.filter((x) => x !== id) : [...f.servicioIds, id] });
  return (
    <div className={`rounded-md border p-3 ${p && !p.activo ? 'border-dashed border-slate-300 bg-slate-50' : 'border-slate-200'}`}>
      {!p ? <p className="mb-2 text-xs font-medium text-slate-500">Añadir una profesional</p> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1"><Campo etiqueta="Nombre"><input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo></div>
        <button type="button" className="boton" disabled={a.ocupado} onClick={() => guardar()}>{p ? 'Guardar' : 'Añadir'}</button>
        {p ? (
          <button type="button" className={p.activo ? 'boton-peligro' : 'boton-suave'} disabled={a.ocupado} onClick={() => guardar(!p.activo)}>{p.activo ? 'Desactivar' : 'Reactivar'}</button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {n.servicios.filter((s) => s.activo || f.servicioIds.includes(s.id)).map((s) => (
          <label key={s.id} className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={f.servicioIds.includes(s.id)} onChange={() => alternar(s.id)} /> {s.nombre}
          </label>
        ))}
        {n.servicios.length === 0 ? <span className="text-xs text-slate-500">Primero añade los servicios.</span> : null}
      </div>
      {p && p.activo && !trabajaAlgunDia(n.horario, p.id, n.diasLibres.filter((d) => d.staffId === p.id).map((d) => d.weekday)) ? (
        <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
          {p.nombre} no trabaja ningún día, así que no tiene huecos. Si ya no trabaja aquí, desactívala; si vuelve, ponle sus días (en Horarios).
        </p>
      ) : null}
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Horarios (PD-01): el del local y los propios
// -----------------------------------------------------------------------------

function Horarios({ negocio: n, poner }: Props) {
  return (
    <Bloque
      id="horarios"
      titulo="Horarios"
      ayuda="Cada día, cada profesional trabaja como el local (de serie), no trabaja (aunque el local abra) o con sus horas propias, que ese día reemplazan a las del local."
    >
      <Pideselo vacio={n.horario.every((t) => t.staffId !== null)} texto="Todavía no has cargado los horarios." seccion="horario" />
      <EditorHorario negocio={n} poner={poner} staffId={null} titulo="Horario del local" />
      {n.profesionales.filter((p) => p.activo).map((p) => (
        <div key={p.id} className="mt-6 border-t border-slate-100 pt-4">
          <EditorHorario negocio={n} poner={poner} staffId={p.id} titulo={`Horario propio de ${p.nombre}`} />
        </div>
      ))}
    </Bloque>
  );
}

const ESTADOS_DIA: { valor: EstadoDia; texto: string }[] = [
  { valor: 'local', texto: 'Como el local' },
  { valor: 'libre', texto: 'No trabaja' },
  { valor: 'propias', texto: 'Horas propias' },
];

function EditorHorario({ negocio: n, poner, staffId, titulo }: Props & { staffId: string | null; titulo: string }) {
  const { pedir } = useApiNegocio();
  const deServidor = () => ({
    tramos: n.horario.filter((t) => t.staffId === staffId),
    libres: staffId === null ? [] : n.diasLibres.filter((l) => l.staffId === staffId).map((l) => l.weekday),
  });
  const [tramos, setTramos] = useState<Tramo[]>(() => deServidor().tramos);
  // PI-19: los días que esta profesional no trabaja (el local no tiene).
  const [libres, setLibres] = useState<number[]>(() => deServidor().libres);
  const [copiando, setCopiando] = useState<number | null>(null);
  const [destinos, setDestinos] = useState<number[]>([]);
  useEffect(() => {
    const v = deServidor();
    setTramos(v.tramos);
    setLibres(v.libres);
  }, [n, staffId]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAccion();
  const esProfesional = staffId !== null;
  const local = n.horario.filter((t) => t.staffId === null);
  const cambiar = (i: number, k: 'apertura' | 'cierre', v: string) => setTramos(tramos.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const nombreDia = (w: number) => SEMANA.find((d) => d.weekday === w)!.nombre.toLowerCase();

  const cambiarEstado = (w: number, estado: EstadoDia) => {
    const r = ponerEstado(tramos, libres, w, estado, (t) => ({ ...t, staffId }), local);
    setTramos(r.tramos);
    setLibres(r.libres);
  };
  const anadirTramo = (w: number) => {
    // Añadir un tramo es tener horas propias ese día (PI-19).
    setTramos([...tramos, { staffId, weekday: w, apertura: '10:00', cierre: '14:00' }]);
    setLibres(libres.filter((x) => x !== w));
  };
  const empezarCopia = (w: number) => {
    setCopiando(copiando === w ? null : w);
    setDestinos([]);
  };
  const copiar = () => {
    if (copiando === null) return;
    setTramos(copiarDia(tramos, copiando, destinos));
    setLibres(copiarLibres(libres, copiando, destinos));
    setCopiando(null);
    setDestinos([]);
  };

  // PI-18: un horario propio puede salirse del horario del local (PD-01: manda
  // el propio). Se avisa siempre en pantalla (también con lo ya guardado) y se
  // pide confirmación al guardar, por si es un error al cargarlo.
  const fuera = esProfesional ? fueraDelLocal(tramos, local) : [];
  const quien = n.profesionales.find((p) => p.id === staffId)?.nombre ?? 'Esta profesional';
  const listaFuera = fuera.map((t) => `${nombreDia(t.weekday)} ${t.apertura}–${t.cierre}`).join(' · ');

  const pc = usePreguntarCitas();
  const enviar = async (citas?: DecisionCitas) =>
    poner(await pedir('PUT', 'horario', { staffId, tramos, ...(esProfesional ? { diasLibres: libres } : {}), ...(citas ? { citas } : {}), version: n.versiones.horario[staffId ?? 'local'] }));
  const guardar = () => {
    if (fuera.length > 0 && !confirm(`${quien} trabajaría fuera del horario del local: ${listaFuera}. ¿Guardar igual?`)) return;
    void a.hacer(() => pc.intentar(enviar));
  };
  const decidir = (d: DecisionCitas) => {
    const p = pc.pendiente;
    if (p) void a.hacer(async () => { await p.seguir(d); pc.setPendiente(null); }, OK_CITAS[d]);
  };

  return (
    <div role="group" aria-label={titulo}>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      {esProfesional && tramos.length === 0 && libres.length === 0 ? <p className="mt-1 text-xs text-slate-500">Trabaja todos los días como el local.</p> : null}
      <div className="mt-2 space-y-1.5">
        {SEMANA.map((d) => {
          const estado = esProfesional ? estadoDia(tramos, libres, d.weekday) : null;
          const conTramos = tramos.some((t) => t.weekday === d.weekday);
          return (
            <div key={d.weekday}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-24 text-slate-600">{d.nombre}</span>
                {estado !== null ? (
                  <select
                    aria-label={`${d.nombre}, cómo trabaja`}
                    className={`rounded border px-1.5 py-1 text-xs ${estado === 'libre' ? 'border-slate-300 bg-slate-100 text-slate-600' : estado === 'propias' ? 'border-slate-400 bg-white' : 'border-slate-200 bg-white text-slate-500'}`}
                    value={estado}
                    onChange={(e) => cambiarEstado(d.weekday, e.target.value as EstadoDia)}
                  >
                    {ESTADOS_DIA.map((o) => (
                      <option key={o.valor} value={o.valor}>{o.texto}</option>
                    ))}
                  </select>
                ) : null}
                {estado !== 'libre'
                  ? tramos.map((t, i) =>
                      t.weekday === d.weekday ? (
                        <span key={i} title={fuera.includes(t) ? 'Fuera del horario del local' : undefined} className={`flex items-center gap-1 rounded-md px-1.5 py-1 ${fuera.includes(t) ? 'bg-amber-100 ring-1 ring-amber-400' : 'bg-slate-100'}`}>
                          <input type="time" aria-label={`${d.nombre}, apertura`} className="rounded border border-slate-300 px-1 text-sm" value={t.apertura} onChange={(e) => cambiar(i, 'apertura', e.target.value)} />
                          –
                          <input type="text" aria-label={`${d.nombre}, cierre`} className="w-16 rounded border border-slate-300 px-1 text-sm" value={t.cierre} onChange={(e) => cambiar(i, 'cierre', e.target.value)} placeholder="HH:MM" />
                          <button type="button" aria-label="Quitar tramo" className="px-1 text-slate-400 hover:text-red-600" onClick={() => setTramos(tramos.filter((_, j) => j !== i))}>×</button>
                        </span>
                      ) : null,
                    )
                  : null}
                {!esProfesional && !conTramos ? <span className="text-xs text-slate-400">cerrado</span> : null}
                {estado === 'local' ? (
                  <span className="text-xs text-slate-400">{local.filter((t) => t.weekday === d.weekday).map((t) => `${t.apertura}–${t.cierre}`).join(' y ') || 'el local cierra'}</span>
                ) : null}
                {estado !== 'libre' ? (
                  <button type="button" className="text-xs text-slate-500 underline hover:text-slate-900" onClick={() => anadirTramo(d.weekday)}>+ tramo</button>
                ) : null}
                {conTramos || esProfesional ? (
                  <button type="button" aria-expanded={copiando === d.weekday} className="text-xs text-slate-500 underline hover:text-slate-900" onClick={() => empezarCopia(d.weekday)}>Copiar a…</button>
                ) : null}
              </div>
              {copiando === d.weekday ? (
                <div role="group" aria-label={`Copiar el ${nombreDia(d.weekday)} a otros días`} className="ml-26 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-600">Copiar el {nombreDia(d.weekday)} a:</span>
                  <button type="button" className="boton-suave px-2 py-1 text-xs" onClick={() => setDestinos(LABORABLES.filter((w) => w !== d.weekday))}>Días laborables</button>
                  <button type="button" className="boton-suave px-2 py-1 text-xs" onClick={() => setDestinos(TODA_LA_SEMANA.filter((w) => w !== d.weekday))}>Toda la semana</button>
                  {SEMANA.filter((o) => o.weekday !== d.weekday).map((o) => (
                    <label key={o.weekday} className="flex items-center gap-1">
                      <input type="checkbox" checked={destinos.includes(o.weekday)} onChange={(e) => setDestinos(e.target.checked ? [...destinos, o.weekday] : destinos.filter((w) => w !== o.weekday))} />
                      {o.nombre.slice(0, 3)}
                    </label>
                  ))}
                  <button type="button" className="boton px-2 py-1 text-xs" disabled={destinos.length === 0} onClick={copiar}>Copiar</button>
                  <button type="button" className="text-slate-500 underline" onClick={() => setCopiando(null)}>Cancelar</button>
                  <span className="basis-full text-slate-500">Sustituye lo que tuvieran esos días{esProfesional ? ' (también si no trabaja)' : ''}. Después, "Guardar horario".</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {fuera.length > 0 ? (
        <p role="note" aria-label="Aviso de horario" className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <strong>Fuera del horario del local:</strong> {listaFuera}. Se puede (ese día manda su horario) y el agente ofrecerá esas horas; revisa que no sea un error al cargarlo.
        </p>
      ) : null}
      <button type="button" className="boton mt-3" disabled={a.ocupado} onClick={guardar}>Guardar horario</button>
      {pc.pendiente ? <CartelCitas pendiente={pc.pendiente} ocupado={a.ocupado} decidir={decidir} cerrar={() => pc.setPendiente(null)} /> : null}
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Turnos sueltos (PC-06)
// -----------------------------------------------------------------------------
// Una profesional trabaja un día CONCRETO fuera de su horario de siempre. Ese
// día manda sobre su horario y sobre "no trabaja"; si es festivo del local,
// abre la agenda solo para ella y esas horas. Lo aplica el motor, no esto.

function TurnosSueltos({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({ staffId: '', fecha: '', apertura: '', cierre: '', motivo: '' });
  const a = useAccion();
  const activas = n.profesionales.filter((p) => p.activo);
  const nombre = (id: string) => n.profesionales.find((p) => p.id === id)?.nombre ?? 'Profesional';
  const anadir = () =>
    a.hacer(async () => {
      poner(await pedir('POST', 'turnos-sueltos', { staffId: f.staffId || activas[0]?.id, fecha: f.fecha, apertura: f.apertura, cierre: f.cierre, motivo: nada(f.motivo) }));
      setF({ ...f, fecha: '', apertura: '', cierre: '', motivo: '' });
    }, 'Añadido.');
  return (
    <Bloque
      id="turnos"
      titulo="Turnos sueltos"
      ayuda="Un día concreto en el que una profesional trabaja fuera de su horario de siempre. Si ese día el local está cerrado o es festivo, se abre la agenda solo para ella y solo esas horas."
    >
      <ul className="divide-y divide-slate-100 text-sm">
        {n.turnosSueltos.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2">
            <span className="w-28 font-medium">{nombre(t.staffId)}</span>
            <span>{fechaCorta(t.fecha)} de {t.apertura} a {t.cierre}</span>
            <span className="text-slate-500">{t.motivo}</span>
            <button
              type="button"
              className="ml-auto text-xs text-red-700 hover:underline"
              onClick={() => void a.hacer(async () => poner(await pedir('DELETE', `turnos-sueltos/${t.id}`)), 'Borrado.')}
            >
              Borrar
            </button>
          </li>
        ))}
        {n.turnosSueltos.length === 0 ? <li className="py-2 text-slate-500">No hay ninguno.</li> : null}
      </ul>
      {activas.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Primero da de alta a alguna profesional.</p>
      ) : (
        <div className="mt-4 grid gap-3 rounded-md bg-slate-50 p-3 sm:grid-cols-3">
          <Campo etiqueta="Quién">
            <select className="campo" value={f.staffId || activas[0]!.id} onChange={(e) => setF({ ...f, staffId: e.target.value })}>
              {activas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Día"><input className="campo" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
          <div className="flex gap-2">
            <Campo etiqueta="De"><input className="campo" type="time" value={f.apertura} onChange={(e) => setF({ ...f, apertura: e.target.value })} /></Campo>
            <Campo etiqueta="A"><input className="campo" type="time" value={f.cierre} onChange={(e) => setF({ ...f, cierre: e.target.value })} /></Campo>
          </div>
          <Campo etiqueta="Motivo (opcional)"><input className="campo" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder="Puente, refuerzo…" /></Campo>
          <div className="flex items-end sm:col-span-2">
            <button type="button" className="boton" disabled={a.ocupado || !f.fecha || !f.apertura || !f.cierre} onClick={() => void anadir()}>Añadir</button>
          </div>
        </div>
      )}
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Festivos y ausencias (PI-12)
// -----------------------------------------------------------------------------

function Festivos({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({ staffId: '', fechaDesde: '', fechaHasta: '', porHoras: false, horaDesde: '', horaHasta: '', motivo: '' });
  const a = useAccion();
  const nombre = (id: string | null) => (id ? (n.profesionales.find((p) => p.id === id)?.nombre ?? 'Profesional') : 'Local');
  const pc = usePreguntarCitas();
  const enviar = async (citas?: DecisionCitas) => {
    poner(
      await pedir('POST', 'festivos', {
        staffId: f.staffId || null,
        fechaDesde: f.fechaDesde,
        ...(f.porHoras ? { horaDesde: f.horaDesde, horaHasta: f.horaHasta } : f.fechaHasta ? { fechaHasta: f.fechaHasta } : {}),
        motivo: nada(f.motivo),
        ...(citas ? { citas } : {}),
      }),
    );
    setF({ ...f, fechaDesde: '', fechaHasta: '', horaDesde: '', horaHasta: '', motivo: '' });
  };
  const anadir = () => a.hacer(() => pc.intentar(enviar), 'Añadido.');
  const decidir = (d: DecisionCitas) => {
    const p = pc.pendiente;
    if (p) void a.hacer(async () => { await p.seguir(d); pc.setPendiente(null); }, OK_CITAS[d]);
  };
  return (
    <Bloque id="festivos" titulo="Festivos y ausencias" ayuda="Del local (cierra todo el mundo) o de una profesional; de días enteros o de unas horas. Se ven los próximos.">
      <ul className="divide-y divide-slate-100 text-sm">
        {n.festivos.map((x) => (
          <li key={x.id} className="flex items-center gap-3 py-2">
            <span className="w-28 font-medium">{nombre(x.staffId)}</span>
            <span>
              {x.diaEntero
                ? x.fechaDesde === x.fechaHasta ? fechaCorta(x.fechaDesde) : `del ${fechaCorta(x.fechaDesde)} al ${fechaCorta(x.fechaHasta)}`
                : `${fechaCorta(x.fechaDesde)} de ${x.horaDesde} a ${x.horaHasta}`}
            </span>
            <span className="text-slate-500">{x.motivo}</span>
            <button type="button" className="ml-auto text-xs text-red-700 hover:underline" onClick={() => void a.hacer(async () => poner(await pedir('DELETE', `festivos/${x.id}`)), 'Borrado.')}>Borrar</button>
          </li>
        ))}
        {n.festivos.length === 0 ? <li className="py-2 text-slate-500">No hay próximos.</li> : null}
      </ul>
      <div className="mt-4 grid gap-3 rounded-md bg-slate-50 p-3 sm:grid-cols-3">
        <Campo etiqueta="Quién">
          <select className="campo" value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}>
            <option value="">El local (festivo)</option>
            {n.profesionales.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta={f.porHoras ? 'Día' : 'Desde el día'}><input className="campo" type="date" value={f.fechaDesde} onChange={(e) => setF({ ...f, fechaDesde: e.target.value })} /></Campo>
        {f.porHoras ? (
          <div className="flex gap-2">
            <Campo etiqueta="De"><input className="campo" type="time" value={f.horaDesde} onChange={(e) => setF({ ...f, horaDesde: e.target.value })} /></Campo>
            <Campo etiqueta="A"><input className="campo" type="time" value={f.horaHasta} onChange={(e) => setF({ ...f, horaHasta: e.target.value })} /></Campo>
          </div>
        ) : (
          <Campo etiqueta="Hasta el día (incluido)" ayuda="Vacío: solo un día."><input className="campo" type="date" value={f.fechaHasta} onChange={(e) => setF({ ...f, fechaHasta: e.target.value })} /></Campo>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.porHoras} onChange={(e) => setF({ ...f, porHoras: e.target.checked })} /> Solo unas horas</label>
        <Campo etiqueta="Motivo (opcional)"><input className="campo" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder="Festivo local, formación…" /></Campo>
        <div className="flex items-end"><button type="button" className="boton" disabled={a.ocupado || !f.fechaDesde} onClick={() => void anadir()}>Añadir</button></div>
      </div>
      {pc.pendiente ? <CartelCitas pendiente={pc.pendiente} ocupado={a.ocupado} decidir={decidir} cerrar={() => pc.setPendiente(null)} /> : null}
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Reglas de reserva y cancelación (PD-03, PD-05, PR-01, PR-02, PR-07)
// -----------------------------------------------------------------------------

function Reglas({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({ ...n.reglas, politicaCancelacion: n.reglas.politicaCancelacion ?? '' });
  const [version, setVersion] = useState(n.versiones.reglas); // PI-22
  const a = useAccion();
  return (
    <Bloque id="reglas" titulo="Reservas y cancelación">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Antelación mínima para reservar (horas)" ayuda="De serie, 2."><input className="campo" type="number" min={0} value={f.antelacionMinHoras} onChange={(e) => setF({ ...f, antelacionMinHoras: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Cada cuánto se ofrecen horarios (min)" ayuda="Desde la apertura. De serie, 30."><input className="campo" type="number" min={1} max={240} value={f.intervaloHuecosMin} onChange={(e) => setF({ ...f, intervaloHuecosMin: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Quién atiende si la clienta no pide a nadie">
          <select className="campo" value={f.asignacionProfesional} onChange={(e) => setF({ ...f, asignacionProfesional: e.target.value as 'preguntar' | 'automatica' })}>
            <option value="preguntar">El agente pregunta (de serie)</option>
            <option value="automatica">Se asigna sola</option>
          </select>
        </Campo>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={f.margenDentroHorario} onChange={(e) => setF({ ...f, margenDentroHorario: e.target.checked })} />
          El margen de la última cita cuenta dentro del horario
        </label>
        <Campo etiqueta="Cancelar o mover dentro del plazo">
          <select className="campo" value={f.cancelacionModo} onChange={(e) => setF({ ...f, cancelacionModo: e.target.value as 'informar' | 'bloquear' })}>
            <option value="informar">Solo informar de la política (de serie)</option>
            <option value="bloquear">Bloquear y pasar con una persona</option>
          </select>
        </Campo>
        <Campo etiqueta="Plazo (horas)" ayuda="De serie, 24."><input className="campo" type="number" min={0} value={f.cancelacionPlazoHoras} onChange={(e) => setF({ ...f, cancelacionPlazoHoras: Number(e.target.value) })} /></Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Política de cancelación (el agente la explica tal cual)"><textarea className="campo" rows={2} value={f.politicaCancelacion} onChange={(e) => setF({ ...f, politicaCancelacion: e.target.value })} /></Campo>
        </div>
      </div>
      <button type="button" className="boton mt-4" disabled={a.ocupado} onClick={() => void a.hacer(async () => guardado(setVersion, (r) => r.versiones.reglas, poner, await pedir('PUT', 'reglas', { ...f, politicaCancelacion: nada(f.politicaCancelacion), version })))}>Guardar</button>
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Recordatorios y remitente de los emails (Fase 6: PN-01, PN-02, PN-09)
// -----------------------------------------------------------------------------

function Recordatorios({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const r = n.recordatorios;
  const [f, setF] = useState({ activos: r.activos, horasAntes: r.horasAntes, emailNegocio: r.emailNegocio ?? '', dominioRemitente: r.dominioRemitente ?? '' });
  const [version, setVersion] = useState(n.versiones.recordatorios); // PI-22
  const a = useAccion();
  const su = ver === 'panel' ? 'sus' : 'tus';
  return (
    <Bloque
      id="recordatorios"
      titulo="Recordatorios"
      ayuda={`Un email antes de cada cita, con un enlace para cancelarla si no puede venir. Solo recuerda: la cita ya está confirmada. Nunca sale de noche (de 21:00 a 9:00 se adelanta a las 20:00) y siempre a tiempo de cancelar según el plazo de cancelación.`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={f.activos} onChange={(e) => setF({ ...f, activos: e.target.checked })} />
          Mandar recordatorios a {su} clientas
        </label>
        <Campo etiqueta="Cuántas horas antes" ayuda="De serie, 24. Si el plazo de cancelación es mayor, sale 2 horas antes de que se cierre.">
          <input className="campo" type="number" min={1} max={168} value={f.horasAntes} disabled={!f.activos} onChange={(e) => setF({ ...f, horasAntes: Number(e.target.value) })} />
        </Campo>
        <Campo
          etiqueta={ver === 'panel' ? 'Email del negocio' : 'Email de tu negocio'}
          ayuda={`Si una clienta contesta a un email (confirmación, recordatorio o cancelación), la respuesta llega aquí. Vacío = no se puede contestar.`}
        >
          <input className="campo" type="email" placeholder="hola@sunegocio.es" value={f.emailNegocio} onChange={(e) => setF({ ...f, emailNegocio: e.target.value })} />
        </Campo>
        {/* PN-09 (B): solo Mariana, después de verificar el dominio en el proveedor. */}
        {ver === 'panel' ? (
          <Campo etiqueta="Dominio propio del remitente" ayuda="Solo si el negocio lo pidió y su dominio ya está verificado en Resend. Vacío = salen del dominio de MAZZMKT, con el nombre del negocio.">
            <input className="campo font-mono" placeholder="esteticaaurora.com" value={f.dominioRemitente} onChange={(e) => setF({ ...f, dominioRemitente: e.target.value })} />
          </Campo>
        ) : null}
      </div>
      <button
        type="button"
        className="boton mt-4"
        disabled={a.ocupado}
        onClick={() =>
          void a.hacer(async () =>
            guardado(
              setVersion,
              (x) => x.versiones.recordatorios,
              poner,
              await pedir('PUT', 'recordatorios', {
                activos: f.activos,
                horasAntes: f.horasAntes,
                emailNegocio: nada(f.emailNegocio),
                ...(ver === 'panel' ? { dominioRemitente: nada(f.dominioRemitente) } : {}),
                version,
              }),
            ),
          )
        }
      >
        Guardar
      </button>
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

// -----------------------------------------------------------------------------
// Preguntas frecuentes (PI-08)
// -----------------------------------------------------------------------------

const MAX_PREGUNTAS = 20;
const MAX_CARACTERES = 4000;

function Preguntas({ negocio: n, poner }: Props) {
  const usados = n.preguntas.reduce((t, q) => t + q.pregunta.length + q.respuesta.length, 0);
  return (
    <Bloque id="preguntas" titulo="Preguntas frecuentes" ayuda="Cortas: el agente las responde tal cual. Si preguntan algo que no está, lo pasa al equipo.">
      <p className="mb-3 text-xs text-slate-500">{n.preguntas.length} de {MAX_PREGUNTAS} preguntas · {usados.toLocaleString('es-ES')} de {MAX_CARACTERES.toLocaleString('es-ES')} caracteres</p>
      <div className="space-y-3">
        {n.preguntas.map((q, i) => <FilaPregunta key={q.id} negocio={n} poner={poner} id={q.id} inicial={{ pregunta: q.pregunta, respuesta: q.respuesta, orden: q.orden || i + 1 }} />)}
        <FilaPregunta negocio={n} poner={poner} id={null} inicial={{ pregunta: '', respuesta: '', orden: n.preguntas.length + 1 }} />
      </div>
    </Bloque>
  );
}

function FilaPregunta({ negocio: n, poner, id, inicial }: Props & { id: string | null; inicial: { pregunta: string; respuesta: string; orden: number } }) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState(inicial);
  useEffect(() => setF(inicial), [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAccion();
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
        <input className="campo" aria-label="Pregunta" placeholder="¿Hay aparcamiento?" maxLength={200} value={f.pregunta} onChange={(e) => setF({ ...f, pregunta: e.target.value })} />
        <textarea className="campo" aria-label="Respuesta" rows={2} maxLength={1000} placeholder="Sí, el parking de la plaza está a 2 minutos." value={f.respuesta} onChange={(e) => setF({ ...f, respuesta: e.target.value })} />
      </div>
      <div className="mt-2 flex justify-end gap-2">
        {id ? <button type="button" className="boton-peligro" disabled={a.ocupado} onClick={() => void a.hacer(async () => poner(await pedir('DELETE', `preguntas/${id}`)), 'Borrada.')}>Borrar</button> : null}
        <button type="button" className="boton" disabled={a.ocupado} onClick={() => void a.hacer(async () => poner(await pedir(id ? 'PUT' : 'POST', id ? `preguntas/${id}` : 'preguntas', { ...f, ...(id ? { version: n.versiones.preguntas[id] } : {}) })), id ? 'Guardada.' : 'Añadida.')}>{id ? 'Guardar' : 'Añadir'}</button>
      </div>
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Documentos: lo que sabe el negocio (Fase 5 · 5.4: PB-01 a PB-08)
// -----------------------------------------------------------------------------
// Su carta, sus hojas de cuidados, un folleto o un texto: el agente de las
// clientas los busca cuando preguntan algo que no está en el resto de la
// configuración. Por cada dato que no coincide al subirlo, «¿cuál es el
// correcto?» con un botón por valor (PB-04); si la configuración cambia
// después, «quedó viejo» con Corregirlo o Reemplazar (PB-01).

function Documentos({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const [d, setD] = useState<DocumentosNegocio | null>(null);
  const [texto, setTexto] = useState({ titulo: '', texto: '' });
  const [escribir, setEscribir] = useState(false);
  const a = useAccion();
  // La comparación es con la configuración de AHORA: se vuelve a pedir cuando cambia (D-98).
  useEffect(() => {
    void pedir<DocumentosNegocio>('GET', 'documentos').then(setD, () => setD({ documentos: [], usados: { documentos: 0, paginas: 0 }, limites: { documentos: 20, paginas: 100, bytes: 4194304 } }));
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  const subir = (archivo: File | undefined) => {
    if (!archivo) return;
    void a.hacer(async () => setD(await pedir<DocumentosNegocio>('POST', 'documentos', archivo)), `«${archivo.name}» subido. Tu recepcionista ya lo sabe.`);
  };
  const subirTexto = () =>
    void a.hacer(async () => {
      setD(await pedir<DocumentosNegocio>('POST', 'documentos', { texto: texto.texto, titulo: nada(texto.titulo) }));
      setTexto({ titulo: '', texto: '' });
      setEscribir(false);
    }, 'Guardado. Tu recepcionista ya lo sabe.');
  const lleno = d ? d.usados.documentos >= d.limites.documentos : false;

  return (
    <Bloque
      id="documentos"
      titulo="Documentos"
      ayuda={ver === 'panel' ? 'Lo que el agente busca cuando una clienta pregunta algo que no está en la configuración: la carta, los cuidados, un folleto.' : 'Lo que tu recepcionista busca cuando una clienta pregunta algo que no está en tu configuración: tu carta, los cuidados de antes y después, un folleto.'}
    >
      <Pideselo vacio={d !== null && d.documentos.length === 0} texto="Todavía no has subido ningún documento." seccion="documento" />
      {/* PB-08: nada de datos de clientas. */}
      <p className="mb-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">No subas datos de tus clientas: solo información de tu negocio (tratamientos, precios, cuidados…). PDF o fotos de hasta 4 MB, o un texto.</p>
      {d ? (
        <p className="mb-3 text-xs text-slate-500">
          {d.usados.documentos} de {d.limites.documentos} documentos · {d.usados.paginas} de {d.limites.paginas} páginas
        </p>
      ) : (
        <p className="text-sm text-slate-500">Cargando…</p>
      )}

      <ul className="space-y-3">
        {d?.documentos.map((doc) => <FilaDocumento key={doc.id} doc={doc} setD={setD} poner={poner} />)}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className={`boton cursor-pointer ${a.ocupado || lleno ? 'pointer-events-none opacity-50' : ''}`}>
          Subir un PDF o una foto
          <input
            type="file"
            className="sr-only"
            aria-label="Elegir un documento"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            disabled={a.ocupado || lleno}
            onChange={(e) => {
              subir(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className="boton-suave" disabled={a.ocupado || lleno} onClick={() => setEscribir(!escribir)}>
          Escribir un texto
        </button>
        {a.ocupado ? <span className="text-sm text-slate-500">Leyendo el documento… puede tardar hasta un minuto.</span> : null}
      </div>
      {escribir ? (
        <div className="mt-3 space-y-2 rounded-md bg-slate-50 p-3">
          <input className="campo" aria-label="Título del texto" placeholder="Cuidados después del láser" maxLength={200} value={texto.titulo} onChange={(e) => setTexto({ ...texto, titulo: e.target.value })} />
          <textarea className="campo" aria-label="Texto del documento" rows={6} maxLength={30000} placeholder="Escribe aquí lo que quieres que sepa tu recepcionista." value={texto.texto} onChange={(e) => setTexto({ ...texto, texto: e.target.value })} />
          <div className="flex justify-end">
            <button type="button" className="boton" disabled={a.ocupado || texto.texto.trim() === ''} onClick={subirTexto}>Guardar el texto</button>
          </div>
        </div>
      ) : null}
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

const ORIGEN: Record<Documento['origen'], string> = { portal: 'subido en Configuración', panel: 'subido por MAZZMKT', chat: 'subido por el chat' };

function FilaDocumento({ doc, setD, poner }: { doc: Documento; setD: (d: DocumentosNegocio) => void; poner: (n: Negocio) => void }) {
  const { pedir } = useApiNegocio();
  const [titulo, setTitulo] = useState(doc.titulo);
  useEffect(() => setTitulo(doc.titulo), [doc.titulo]);
  const a = useAccion();
  const pc = usePreguntarCitas();
  const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

  /** PB-04 / PB-01: qué valor vale. Si gana el del documento, cambia la configuración (con confirmación). */
  const resolver = (v: AvisoDeValor, usar: 'configuracion' | 'documento') => {
    if (usar === 'documento' && !window.confirm(`Se cambiará ${v.que} en tu configuración: pasará a ${v.documento}. ¿Seguro?`)) return;
    const enviar = async (citas?: DecisionCitas) => {
      setD(await pedir<DocumentosNegocio>('POST', `documentos/${doc.id}/valores/${v.valorId}`, { usar, ...(citas ? { citas } : {}) }));
      if (usar === 'documento') poner(await pedir<Negocio>('GET', ''));
    };
    void a.hacer(() => pc.intentar(enviar), usar === 'documento' ? 'Cambiado en tu configuración.' : 'Corregido en el documento.');
  };
  const decidir = (dc: DecisionCitas) => {
    const p = pc.pendiente;
    if (p) void a.hacer(async () => { await p.seguir(dc); pc.setPendiente(null); }, OK_CITAS[dc]);
  };
  const reemplazar = (archivo: File | undefined) => {
    if (!archivo) return;
    void a.hacer(async () => setD(await pedir<DocumentosNegocio>('POST', `documentos/${doc.id}/reemplazar`, archivo)), 'Reemplazado. Tu recepcionista ya sabe la versión nueva.');
  };
  const inputReemplazo = (
    <label className={`boton-suave cursor-pointer ${a.ocupado ? 'pointer-events-none opacity-50' : ''}`}>
      Reemplazar
      <input type="file" className="sr-only" aria-label={`Reemplazar ${doc.titulo}`} accept="application/pdf,image/jpeg,image/png,image/webp" disabled={a.ocupado} onChange={(e) => { reemplazar(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );

  return (
    <li className="rounded-md border border-slate-200 p-3" data-documento={doc.titulo}>
      {/* En el móvil, el título y su texto a todo el ancho y los botones debajo (plan de pruebas, caso 56). */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <input className="campo font-medium" aria-label="Título del documento" maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          {doc.resumen ? <p className="mt-1 text-sm text-slate-600">{doc.resumen}</p> : null}
          <p className="mt-1 text-xs text-slate-400">
            {doc.tipo === 'pdf' ? 'PDF' : doc.tipo === 'imagen' ? 'Foto' : 'Texto'} · {doc.paginas} {doc.paginas === 1 ? 'página' : 'páginas'} · {ORIGEN[doc.origen]} el {fecha(doc.creado)}
            {doc.reemplazado ? ` · reemplazado el ${fecha(doc.reemplazado)}` : ''}
          </p>
        </div>
        <div className="flex flex-none flex-wrap gap-2">
          {titulo.trim() && titulo !== doc.titulo ? (
            <button type="button" className="boton" disabled={a.ocupado} onClick={() => void a.hacer(async () => setD(await pedir<DocumentosNegocio>('PUT', `documentos/${doc.id}`, { titulo: titulo.trim() })), 'Título cambiado.')}>Guardar título</button>
          ) : null}
          {inputReemplazo}
          <button
            type="button"
            className="boton-peligro"
            disabled={a.ocupado}
            onClick={() => {
              if (window.confirm(`¿Borrar «${doc.titulo}»? Tu recepcionista dejará de saberlo al momento.`)) void a.hacer(async () => setD(await pedir<DocumentosNegocio>('DELETE', `documentos/${doc.id}`)), 'Borrado.');
            }}
          >
            Borrar
          </button>
        </div>
      </div>

      {doc.paginasIlegibles.length ? (
        <p className="mt-2 text-xs text-amber-800">No se pudo leer {doc.paginasIlegibles.length === 1 ? `la página ${doc.paginasIlegibles[0]}` : `las páginas ${doc.paginasIlegibles.join(', ')}`}: lo que diga no lo sabe tu recepcionista.</p>
      ) : null}
      {doc.sinServicio.length ? (
        <p className="mt-2 text-xs text-slate-600">Explica {doc.sinServicio.join(', ')}, que no {doc.sinServicio.length === 1 ? 'está' : 'están'} en tus Servicios: tu recepcionista lo explica, pero no puede dar cita. Si lo ofreces, dalo de alta en Servicios.</p>
      ) : null}

      {doc.preguntas.map((v) => (
        <div key={v.valorId} role="group" aria-label={`Dato que no coincide: ${v.que}`} className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p>Este documento dice que {v.que} es <strong>{v.documento}</strong>, y en tu configuración pone <strong>{v.configuracion}</strong>. ¿Cuál es el correcto?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="boton" disabled={a.ocupado} onClick={() => resolver(v, 'configuracion')}>Es {v.configuracion} (lo de mi configuración)</button>
            <button type="button" className="boton-suave" disabled={a.ocupado} onClick={() => resolver(v, 'documento')}>Es {v.documento} (lo del documento): cámbialo</button>
          </div>
        </div>
      ))}
      {doc.viejos.map((v) => (
        <div key={v.valorId} role="group" aria-label={`Documento viejo: ${v.que}`} className="mt-3 rounded-md border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800">
          <p>Este documento quedó viejo: dice que {v.que} es <strong>{v.documento}</strong>, y ahora tu configuración dice <strong>{v.configuracion}</strong>. Tu recepcionista usa el de tu configuración.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="boton" disabled={a.ocupado} onClick={() => resolver(v, 'configuracion')}>Corregirlo</button>
            {inputReemplazo}
          </div>
        </div>
      ))}
      {pc.pendiente ? <CartelCitas pendiente={pc.pendiente} ocupado={a.ocupado} decidir={decidir} cerrar={() => pc.setPendiente(null)} /> : null}
      <Aviso error={a.error} ok={a.ok} />
    </li>
  );
}

// -----------------------------------------------------------------------------
// El chat en su web (PW-01, PW-02, PW-04, PW-06, PW-17, PI-10)
// -----------------------------------------------------------------------------

function Chat({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const [f, setF] = useState({ dominios: n.chat.dominios.join('\n'), color: n.chat.color, logo: n.chat.logo, privacidadUrl: n.chat.privacidadUrl ?? '', topeMensualUsd: n.chat.topeMensualUsd, topePortalUsd: n.chat.topePortalUsd });
  const [avisoLogo, setAvisoLogo] = useState<string | null>(null);
  const [version, setVersion] = useState(n.versiones.chat); // PI-22
  const a = useAccion();
  const subir = async (archivo: File | undefined) => {
    setAvisoLogo(null);
    if (!archivo) return;
    try {
      const r = await prepararLogo(archivo);
      setF({ ...f, logo: r.dataUrl });
      setAvisoLogo(r.reducido ? `Pesaba ${Math.round(archivo.size / 1024)} KB: se ha reducido a 256 × 256. Guarda para aplicarlo.` : 'Guarda para aplicarlo.');
    } catch (e) {
      setAvisoLogo(e instanceof LogoNoValido ? e.message : 'No se ha podido leer el logo.');
    }
  };
  const sobre = textoSobre(f.color);
  return (
    <Bloque id="chat" titulo="El chat en su web" ayuda="Los cambios de aspecto pueden tardar hasta 5 minutos en verse en su web (el navegador los guarda un rato).">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Dominios donde aparece (uno por línea)" ayuda="Exactos: esteticaaurora.es y www.esteticaaurora.es son dos. Vacío = en ninguna web.">
          <textarea className="campo font-mono" rows={4} value={f.dominios} onChange={(e) => setF({ ...f, dominios: e.target.value })} placeholder={'www.sunegocio.es\nsunegocio.es'} />
        </Campo>
        <div className="space-y-4">
          <Campo etiqueta="Color de su marca">
            <div className="flex items-center gap-2">
              <input type="color" aria-label="Elegir color" value={/^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#4f6d7a'} onChange={(e) => setF({ ...f, color: e.target.value })} />
              <input className="campo font-mono" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
            </div>
          </Campo>
          <Campo etiqueta="Política de privacidad (enlace)"><input className="campo" placeholder="https://…" value={f.privacidadUrl} onChange={(e) => setF({ ...f, privacidadUrl: e.target.value })} /></Campo>
          {/* PC-09: el tope lo pone MAZZMKT según el plan; el cliente ni lo ve. */}
          {ver === 'panel' ? (
            <Campo etiqueta="Tope mensual de la IA (US$)" ayuda="Al llegar, el chat da el teléfono del local sin llamar a la IA."><input className="campo" type="number" min={0} step="1" value={f.topeMensualUsd ?? 0} onChange={(e) => setF({ ...f, topeMensualUsd: Number(e.target.value) })} /></Campo>
          ) : null}
          {/* PC-22: el del chat del portal (el alta y los cambios), que paga MAZZMKT. */}
          {ver === 'panel' ? (
            <Campo etiqueta="Tope mensual del chat del portal (US$)" ayuda="Lo paga MAZZMKT. Al llegar, el chat del portal se pausa hasta el mes siguiente; Configuración a mano sigue."><input className="campo" type="number" min={0} step="1" value={f.topePortalUsd ?? 5} onChange={(e) => setF({ ...f, topePortalUsd: Number(e.target.value) })} /></Campo>
          ) : null}
        </div>
        <div className="sm:col-span-2">
          <span className="etiqueta">Logo (PNG, JPG, SVG o WebP; si pesa más de 150 KB se reduce solo)</span>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex w-72 items-center gap-2.5 rounded-t-xl px-3 py-2.5" style={{ background: f.color, color: sobre }} aria-label="Vista previa de la cabecera del chat">
              <span className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-full bg-white text-base font-semibold" style={{ color: f.color }}>
                {f.logo ? <img src={f.logo} alt="" className="h-full w-full object-cover" /> : n.nombre.trim().charAt(0).toUpperCase()}
              </span>
              <span className="truncate text-sm font-semibold">{n.nombre}</span>
            </div>
            <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={(e) => void subir(e.target.files?.[0])} className="text-sm" />
            {f.logo ? <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => setF({ ...f, logo: null })}>Quitar logo</button> : null}
          </div>
          {avisoLogo ? <p className="mt-2 text-xs text-slate-600">{avisoLogo}</p> : null}
        </div>
      </div>
      <TextoPrivacidad />
      <button
        type="button"
        className="boton mt-4"
        disabled={a.ocupado}
        onClick={() =>
          void a.hacer(async () =>
            guardado(
              setVersion,
              (r) => r.versiones.chat,
              poner,
              await pedir('PUT', 'chat', {
                dominios: f.dominios.split(/[\n,]+/).map((d) => d.trim()).filter(Boolean),
                color: f.color.trim(),
                logo: f.logo,
                privacidadUrl: nada(f.privacidadUrl),
                // PC-09: el portal no lo manda; la API conserva el que puso Mariana.
                ...(ver === 'panel' ? { topeMensualUsd: f.topeMensualUsd, topePortalUsd: f.topePortalUsd } : {}),
                version,
              }),
            ),
          )
        }
      >
        Guardar
      </button>
      <Aviso error={a.error} ok={a.ok} />
    </Bloque>
  );
}

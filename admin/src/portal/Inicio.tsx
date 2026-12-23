// =============================================================================
// El Inicio del portal (portal nuevo · N.5; PC-24)
// =============================================================================
// Dos pantallas en la misma dirección:
//   · Durante el alta (PC-30): qué hay que completar, con el Asistente o a mano,
//     y los cinco pasos. Hechos los cinco, el botón que lo envía a revisión
//     (PC-32): lo mismo que decírselo al Asistente. Una línea de tiempo dice en
//     qué punto está, y sigue a la vista después de enviarlo.
//   · Con el alta terminada, qué ha hecho Tiqsi: lo reservado desde el último
//     cierre (o, si no hay nada, lo de la semana), quién espera una llamada,
//     las citas de hoy y la semana. Todo llega contado del servidor.
//
// En el ordenador, de lo reservado se ve una sola fila; el resto, con «Ver
// todas»; debajo, la semana en una franja y, a la par, «Hoy» (cuatro citas
// alrededor de la siguiente; pulsar una la abre en la Agenda) y «Esperan tu llamada» (dos). Sin información,
// cada tarjeta dice qué saldrá ahí; y al marcar la última llamada, Tiqsi lo
// celebra. En el móvil, la versión corta: las reservas se despliegan con «Ver cuáles»,
// «Hoy» enseña las tres próximas y la semana va en una fila. «Esperan tu
// llamada» no se pliega y va antes: es lo urgente.
//
// Lo lee el cliente: español de España, de tú.
// =============================================================================

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { api, type EstadoAlta, type InicioDia, type SesionPortal } from './api';
import { Pantalla } from './Marco';
import { NOMBRE_SECCION, SECCIONES_ALTA, type SeccionAlta } from './pedir';
import type { Negocio } from '../api';
import { diaDeCita, diaLargo, diaPasado, haceCuanto, lista, mayuscula } from '../fechas';
import { Aviso, Cargando, Icono, Mascota, Persona, telefonoEscrito, TiqsiContenta, useAccion, useMovil, type NombreIcono } from '../ui';

export interface PropsInicio {
  sesion: SesionPortal;
  alta: EstadoAlta;
  /** «Buenos días», con la hora del negocio (la pone el servidor: PC-19). */
  saludo: string;
  negocio: Negocio;
  /** El alta se ha enviado a revisión: se vuelve a pedir su estado. */
  alTerminar: () => Promise<unknown>;
}

export function InicioPortal(p: PropsInicio) {
  return p.alta.terminada ? <DiaADia {...p} /> : <Alta {...p} />;
}

/** El recuadro negro de arriba. */
function Banda({ etiqueta, encima, titular, debajo, ancha, noche, children }: { etiqueta: string; ancha?: boolean; encima?: string; titular: string; debajo?: string; noche?: boolean; children?: ReactNode }) {
  const movil = useMovil();
  return (
    <section aria-label={etiqueta} className="tq-banda tq-sobre-negro">
      <div className="flex items-start justify-between gap-6">
        <div>
          {encima ? <p className="!mb-2.5 text-texto-sobre-negro">{encima}</p> : null}
          <h2 className="tq-titular !mt-0">{titular}</h2>
          {debajo ? <p className={`!mt-3.5 text-[17px] leading-normal text-texto-sobre-negro ${ancha ? 'max-w-[540px]' : 'max-w-[460px]'}`}>{debajo}</p> : null}
        </div>
        <div className="mr-1 mt-1.5 shrink-0 md:mr-2.5"><Mascota tam={movil ? 56 : 104} tipo={noche ? 'noche' : 'normal'} /></div>
      </div>
      {children}
    </section>
  );
}

const CAMINO = [
  { largo: 'Completas los 5 pasos', corto: '5 pasos' },
  { largo: 'Lo envías a revisión', corto: 'Revisión' },
  { largo: 'Publicamos el chat en tu web', corto: 'En tu web' },
];

/** El camino hasta publicar (PC-30). El primer tramo es el progreso de los cinco pasos. */
function LineaDeTiempo({ hechas, enviada = false }: { hechas: number; enviada?: boolean }) {
  const total = SECCIONES_ALTA.length;
  const actual = enviada ? 2 : hechas === total ? 1 : 0;
  const rayita = (llena: boolean, clave: number) => <span key={clave} className={`h-1 flex-1 rounded-full ${llena ? 'bg-blanco' : 'bg-blanco/25'}`} />;
  return (
    <ol aria-label="El camino hasta publicar" className="mt-7 flex max-md:mt-5">
      {CAMINO.map((c, i) => {
        const hecho = i < actual;
        return (
          <li key={c.corto} aria-current={i === actual ? 'step' : undefined} className={i < 2 ? 'min-w-0 flex-1' : 'shrink-0'}>
            <div className={`flex items-center gap-1.5 md:gap-2.5 ${i < 2 ? 'pr-1.5 md:pr-2.5' : ''}`}>
              {hecho ? (
                <span role="img" aria-label="Hecho" className="inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full bg-blanco text-negro"><Icono n="hecho" tam={16} /></span>
              ) : (
                <span className={`inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${i === actual ? 'border-2 border-blanco' : 'border border-borde text-texto-suave-sobre-negro'}`}>{i + 1}</span>
              )}
              {i === 0 ? <span role="img" aria-label={`${hechas} de ${total} pasos hechos`} className="flex flex-1 gap-1">{SECCIONES_ALTA.map((_, k) => rayita(k < hechas, k))}</span> : null}
              {i === 1 ? <span aria-hidden="true" className="flex flex-1">{rayita(hecho, 0)}</span> : null}
            </div>
            <p className={`!mt-2.5 whitespace-nowrap text-sm lg:text-[15px] ${i === actual ? 'font-semibold' : 'font-medium'} ${i > actual ? 'text-texto-suave-sobre-negro' : ''}`}>
              <span className="lg:hidden">{c.corto}</span><span className="max-lg:hidden">{c.largo}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}

const citas = (n: number) => (n === 1 ? '1\u00a0cita' : `${n}\u00a0citas`);

// -----------------------------------------------------------------------------
// El día a día
// -----------------------------------------------------------------------------

function DiaADia({ sesion, saludo }: PropsInicio) {
  const movil = useMovil();
  const [d, setD] = useState<InicioDia | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      api<InicioDia>('GET', 'inicio').then(
        (r) => {
          if (!vivo) return;
          setD(r);
          setError(null);
        },
        (e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se ha podido cargar.'),
      );
    void cargar();
    // Quien lo deja abierto en recepción ve lo nuevo al volver a la pestaña y cada pocos minutos.
    const alVolver = () => document.visibilityState === 'visible' && void cargar();
    document.addEventListener('visibilitychange', alVolver);
    const reloj = setInterval(alVolver, 3 * 60_000);
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(reloj);
    };
  }, []);

  const titulo = movil ? saludo : `${saludo}, ${sesion.negocio.nombre}`;
  return (
    <Pantalla
      titulo={titulo}
      sub={d ? mayuscula(diaLargo(d.ahora.fecha)) : undefined}
      acciones={<a className="tq-boton !min-h-12 !px-[22px] !text-base" href="#/agenda/nueva">Nueva cita</a>}
      accionesMovil={<a className="tq-redondo !bg-negro !text-blanco" aria-label="Nueva cita" href="#/agenda/nueva"><Icono n="mas" tam={22} /></a>}
    >
      {error ? <Aviso error={error} /> : null}
      {!d ? (error ? null : <Cargando />) : (
        <>
          <Reservado d={d} estado={sesion.negocio.estado} />
          {movil ? (
            <>
              <Esperan d={d} poner={setD} />
              <Hoy d={d} />
              <Semana d={d} />
            </>
          ) : (
            <>
              <Semana d={d} />
              <div className="grid gap-6 lg:grid-cols-2">
                <Hoy d={d} />
                <Esperan d={d} poner={setD} />
              </div>
            </>
          )}
        </>
      )}
    </Pantalla>
  );
}

// La rejilla de las reservas: el ancho mínimo de cada cita y el hueco entre dos.
const ANCHO_RESERVA = 200;
const HUECO_RESERVA = 28;

/** Cuántas citas caben en una fila, según el ancho que tenga ahora la lista. */
function useCabenEnFila() {
  const lista = useRef<HTMLUListElement>(null);
  const [caben, setCaben] = useState(4);
  useLayoutEffect(() => {
    const ul = lista.current;
    if (!ul) return;
    const medir = () => setCaben(Math.max(1, Math.floor((ul.clientWidth + HUECO_RESERVA) / (ANCHO_RESERVA + HUECO_RESERVA))));
    medir();
    const o = new ResizeObserver(medir);
    o.observe(ul);
    return () => o.disconnect();
  });
  return { lista, caben };
}

/** Lo reservado desde el cierre; sin nada, lo de la semana. */
function Reservado({ d, estado }: { d: InicioDia; estado: SesionPortal['negocio']['estado'] }) {
  const movil = useMovil();
  const [abierto, setAbierto] = useState(false);
  const { lista: filas, caben } = useCabenEnFila();
  const hoy = d.ahora.fecha;
  const xs = d.desdeElCierre;
  if (estado === 'trial' && d.semana.reservas === 0 && xs.length === 0) {
    return <Banda etiqueta="Tu alta" titular="Por tu parte está todo listo" debajo="MAZZMKT revisa contigo la configuración y el contrato de protección de datos, y publica el chat en tu web."><LineaDeTiempo hechas={SECCIONES_ALTA.length} enviada /></Banda>;
  }
  if (!d.cierre || xs.length === 0) {
    const n = d.semana.reservas;
    return <Banda etiqueta="Lo que ha hecho Tiqsi" encima="Esta semana" titular={n === 0 ? 'Todavía no hay reservas nuevas' : `Tiqsi ha reservado ${citas(n)}`} noche />;
  }
  const cuando = `${diaPasado(d.cierre.fecha, hoy)} a las ${d.cierre.hora}`;
  // En el ordenador, una sola fila; el resto, con «Ver todas» (Mariana, 23/12/2026).
  const ver = movil ? (abierto ? xs : []) : abierto ? xs : xs.slice(0, caben);
  return (
    <Banda etiqueta="Mientras estaba cerrado" encima={movil ? `Desde ${cuando}` : `Desde que cerraste ${cuando}`} titular={`Tiqsi ha reservado ${citas(xs.length)}`} noche>
      {movil ? (
        <button type="button" aria-expanded={abierto} className="-mb-5 mt-4 flex min-h-13 w-full items-center justify-between border-t border-negro-suave text-left font-medium" onClick={() => setAbierto((a) => !a)}>
          Ver cuáles<span className={`flex motion-safe:transition-transform ${abierto ? 'rotate-90' : ''}`}><Icono n="adelante" tam={18} /></span>
        </button>
      ) : null}
      {ver.length > 0 ? (
        <ul ref={filas} className="mt-7 grid max-md:mt-5" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${ANCHO_RESERVA}px, 1fr))`, columnGap: HUECO_RESERVA }} aria-label="Citas reservadas">
          {ver.map((r) => (
            <li key={r.id} className="flex flex-col gap-[3px] border-t border-negro-suave py-3.5">
              <span className="text-base font-semibold">{r.clienta}</span>
              <span className="text-texto-sobre-negro">{r.servicio}</span>
              <span>{diaDeCita(r.cita.fecha, hoy)}, {r.cita.hora}</span>
              <span className="mt-1 font-mono text-[13px] text-texto-suave-sobre-negro">Reservó {r.reservada.fecha === hoy || r.reservada.fecha === d.cierre!.fecha ? '' : `${diaPasado(r.reservada.fecha, hoy)} `}a las {r.reservada.hora}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {!movil && xs.length > caben ? <button type="button" aria-expanded={abierto} className="tq-boton tq-boton--sobre-negro mt-3" onClick={() => setAbierto((a) => !a)}>{abierto ? 'Ver menos' : 'Ver todas'}</button> : null}
    </Banda>
  );
}

/** Una tarjeta sin información: nunca desaparece, dice qué saldrá ahí. */
function Vacia({ etiqueta, icono, titulo, enFila, children }: { etiqueta: string; icono: NombreIcono; titulo: string; enFila?: boolean; children: ReactNode }) {
  return (
    <section aria-label={etiqueta} className={`tq-tarjeta flex gap-4 max-md:gap-3.5 ${enFila ? 'md:items-center md:!py-5' : 'md:flex-col md:gap-3'}`}>
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fondo"><Icono n={icono} /></span>
      <div className={`min-w-0 ${enFila ? 'md:flex md:flex-wrap md:items-baseline md:gap-x-4' : ''}`}>
        <h2 className="tq-titulo-tarjeta">{titulo}</h2>
        {children}
      </div>
    </section>
  );
}

/**
 * Nadie espera: Tiqsi, contenta. Al marcar la última con «Hecho» lo celebra una vez, con
 * confeti; al volver a entrar está tranquila (en el móvil no sale, para no alargar).
 */
function NadieEspera({ celebra, movil }: { celebra: boolean; movil: boolean }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  // El botón «Hecho» acaba de desaparecer: quien va con teclado o lector sigue aquí.
  useEffect(() => {
    if (celebra) titulo.current?.focus({ preventScroll: true });
  }, [celebra]);
  return (
    <section aria-label="Esperan tu llamada" className="tq-tarjeta flex flex-col">
      <div className="flex items-center gap-3.5">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fondo"><Icono n="llamar" /></span>
        <h2 ref={titulo} tabIndex={-1} className="tq-titulo-tarjeta">Nadie espera tu llamada</h2>
      </div>
      <p className="!mt-3 text-suave">{celebra ? '¡Buen trabajo! Has terminado con todas las llamadas.' : 'Si Tiqsi no puede resolver algo, la clienta sale aquí con su teléfono.'}</p>
      {celebra || !movil ? <div className="flex flex-1 items-center justify-center pt-6"><TiqsiContenta celebra={celebra} tam={movil ? 104 : 128} /></div> : null}
    </section>
  );
}

/** En el ordenador, cuántas llamadas se ven sin pulsar «Ver todas». */
const LLAMADAS = 2;

function Esperan({ d, poner }: { d: InicioDia; poner: (d: InicioDia) => void }) {
  const { ocupado, error, hacer } = useAccion();
  const movil = useMovil();
  const [todas, setTodas] = useState(false);
  const [celebra, setCelebra] = useState(false);
  const n = d.esperan.length;
  const ver = movil || todas ? d.esperan : d.esperan.slice(0, LLAMADAS);
  const hecho = (id: string) => hacer(async () => {
    await api('POST', `esperan/${id}/hecho`);
    const quedan = d.esperan.filter((e) => e.id !== id);
    setCelebra(quedan.length === 0);
    poner({ ...d, esperan: quedan });
  });
  // Si vuelve a esperar alguien, la fiesta se acabó: la próxima vez se celebra de nuevo.
  useEffect(() => {
    if (n > 0) setCelebra(false);
  }, [n]);
  if (n === 0) return <NadieEspera celebra={celebra} movil={movil} />;
  return (
    <section aria-label="Esperan tu llamada" className="tq-tarjeta">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 className="tq-titulo-tarjeta">Esperan tu llamada</h2>
        {n > 0 ? <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-negro px-2 text-sm font-semibold text-blanco">{n}</span> : null}
      </div>
      <ul>
        {ver.map((e) => (
          <li key={e.id} className="border-b border-linea py-[18px] first:pt-4 last:border-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-base font-semibold [overflow-wrap:anywhere]">{e.nombre ?? 'Sin nombre'}</span>
              <span className="shrink-0 text-[13px] text-suave">{haceCuanto(e.cuando, e.haceMin, d.ahora.fecha)}</span>
            </div>
            <p className="!mt-0.5 text-suave">{e.motivo}</p>
            <div className="tq-acciones mt-3">
              <a className="tq-boton !px-[18px]" href={`tel:${e.telefono}`}>Llamar al {telefonoEscrito(e.telefono)}</a>
              <button type="button" className="tq-boton tq-boton--secundario !px-[18px]" disabled={ocupado} onClick={() => void hecho(e.id)}>Hecho</button>
            </div>
          </li>
        ))}
      </ul>
      {!movil && n > LLAMADAS ? <button type="button" aria-expanded={todas} className="tq-boton tq-boton--texto mt-3" onClick={() => setTodas((t) => !t)}>{todas ? 'Ver menos' : 'Ver todas'}</button> : null}
      {error ? <div className="mt-3"><Aviso error={error} /></div> : null}
    </section>
  );
}

/** En el ordenador, cuántas citas de hoy se ven; el resto, en la Agenda. */
const CITAS_HOY = 4;

/** Las de alrededor de la siguiente: una de antes y las que vienen. Al final del día, las últimas. */
function alrededor(xs: InicioDia['hoy']) {
  const s = xs.findIndex((c) => !c.pasada);
  const desde = Math.max(0, Math.min((s < 0 ? xs.length : s) - 1, xs.length - CITAS_HOY));
  return xs.slice(desde, desde + CITAS_HOY);
}

function Hoy({ d }: { d: InicioDia }) {
  const movil = useMovil();
  const n = d.hoy.length;
  const ver = movil ? d.hoy.filter((c) => !c.pasada).slice(0, 3) : alrededor(d.hoy);
  const enlace = (texto: string) => <a className="inline-flex min-h-11 items-center font-medium" href="#/agenda">{texto}</a>;
  if (n === 0) {
    return <Vacia etiqueta="Citas de hoy" icono="agenda" titulo="Hoy no tienes citas"><p className="!mt-1.5 text-suave">Cuando alguien reserve para hoy, la verás aquí.</p>{enlace('Ver la agenda')}</Vacia>;
  }
  return (
    <section aria-label="Citas de hoy" className="tq-tarjeta flex flex-col">
      <div className="mb-2 flex min-h-8 items-center justify-between gap-4">
        <h2 className="tq-titulo-tarjeta">{`Hoy, ${citas(n)}`}</h2>
        {movil ? enlace('Ver la agenda') : null}
      </div>
      {ver.length === 0 ? <p className="text-suave">Ya no quedan citas hoy.</p> : null}
      <ul>
        {ver.map((c) => (
          <li key={c.id} className="border-t border-linea py-1">
            <a href={`#/agenda/cita/${c.id}`} className="-mx-3 grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3.5 rounded-xl px-3 py-2 no-underline hover:bg-fondo">
              <span className={`font-mono font-medium ${c.pasada ? 'text-suave' : ''}`}>{c.hora}</span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={`flex flex-wrap items-center gap-2.5 text-base font-semibold [overflow-wrap:anywhere] ${c.pasada ? 'text-suave' : ''}`}>
                  {c.clienta}
                  {c.siguiente ? <span className="rounded-full bg-negro px-2.5 py-[3px] text-[13px] font-medium text-blanco">Siguiente</span> : null}
                </span>
                <span className="text-suave">{c.servicio}</span>
              </span>
              <Persona nombre={c.profesional} orden={c.orden} />
            </a>
          </li>
        ))}
      </ul>
      {movil ? null : <div className="-mb-2 mt-auto border-t border-linea pt-2">{enlace(n > CITAS_HOY ? `Ver las ${n} en la agenda` : 'Ver la agenda')}</div>}
    </section>
  );
}

/** La semana en tres cifras: en el ordenador, una franja a todo el ancho. */
function Semana({ d }: { d: InicioDia }) {
  const movil = useMovil();
  const s = d.semana;
  if (s.reservas + s.conLocalCerrado + s.conversaciones === 0) {
    return <Vacia etiqueta="Esta semana" icono="semana" titulo="Esta semana, sin actividad todavía" enFila><p className="text-suave max-md:!mt-1.5">Aquí verás lo que reserva y atiende Tiqsi.</p></Vacia>;
  }
  const cifras: [number, string][] = [
    [s.reservas, movil ? 'citas por Tiqsi' : s.reservas === 1 ? 'cita reservada por Tiqsi' : 'citas reservadas por Tiqsi'],
    [s.conLocalCerrado, 'con el local cerrado'],
    [s.conversaciones, movil ? 'chats atendidos' : s.conversaciones === 1 ? 'conversación atendida' : 'conversaciones atendidas'],
  ];
  return (
    <section aria-label="Esta semana" className="tq-tarjeta md:flex md:flex-wrap md:items-center md:gap-x-8 md:gap-y-3 md:!py-5">
      <h2 className="tq-titulo-tarjeta max-md:mb-2.5">Esta semana</h2>
      <ul className="grid grid-cols-3 gap-3 md:min-w-0 md:flex-[1_1_440px] md:gap-5 lg:flex-[1_1_560px]">
        {cifras.map(([n, texto]) => (
          <li key={texto} className="flex min-w-0 flex-col gap-1 md:border-l md:border-linea md:pl-5 lg:flex-row lg:items-center lg:gap-3">
            <span className="tq-titulo-pantalla !text-[36px]">{n}</span>
            <span className="text-suave max-md:text-sm">{texto}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// -----------------------------------------------------------------------------
// Durante el alta
// -----------------------------------------------------------------------------

const PIDE: Record<SeccionAlta, string> = {
  negocio: 'El sector, la dirección completa y el teléfono del local.',
  servicios: 'Qué haces, cuánto dura, cuánto cuesta y una descripción breve.',
  profesionales: 'El nombre de cada persona y qué servicios hace.',
  horario: 'Qué días y a qué horas abres, y si alguien tiene otro horario.',
  reglas: 'Hasta cuándo se puede reservar y cancelar, y tu política de cancelación.',
};
const DONDE: Record<SeccionAlta, string> = {
  negocio: 'configuracion/negocio',
  servicios: 'configuracion/negocio/servicios',
  profesionales: 'configuracion/equipo',
  horario: 'configuracion/equipo/horario',
  reglas: 'configuracion/negocio/reglas',
};

/** Lo que ya sabe Tiqsi de cada paso, en una línea. */
function loCargado(s: SeccionAlta, n: Negocio): string {
  const cuenta = (x: number, uno: string, varios: string) => (x === 1 ? `1 ${uno}` : `${x} ${varios}`);
  if (s === 'negocio') return [n.sector ? mayuscula(n.sector) : null, n.direccion].filter(Boolean).join(', ') || PIDE.negocio;
  if (s === 'servicios') return cuenta(n.servicios.filter((x) => x.activo).length, 'servicio', 'servicios');
  if (s === 'profesionales') return lista(n.profesionales.filter((x) => x.activo).map((x) => x.nombre)) || PIDE.profesionales;
  if (s === 'horario') return `Abres ${cuenta(new Set(n.horario.filter((t) => !t.staffId).map((t) => t.weekday)).size, 'día', 'días')} a la semana`;
  return `Reservas con ${n.reglas.antelacionMinHoras} h de antelación, cancelación hasta ${n.reglas.cancelacionPlazoHoras} h antes`;
}

function Alta({ sesion, alta, saludo, negocio, alTerminar }: PropsInicio) {
  const movil = useMovil();
  const envio = useAccion();
  const total = SECCIONES_ALTA.length;
  const hechas = SECCIONES_ALTA.filter((s) => alta.hechas.includes(s));
  const faltan = total - hechas.length;
  const nada = hechas.length === 0;
  const siguiente = SECCIONES_ALTA.find((s) => !alta.hechas.includes(s)) ?? null;
  // En el móvil los pasos se pliegan: sale abierto el siguiente, y de uno en uno.
  const [elegido, setElegido] = useState<SeccionAlta | null | undefined>(undefined);
  const abierto = elegido === undefined ? siguiente : elegido;
  const titular = nada ? 'Configura tu negocio en 5 pasos' : faltan === 0 ? 'Envía tu configuración a revisión' : faltan === 1 ? 'Te queda 1 de los 5 pasos' : `Te quedan ${faltan} de los 5 pasos`;
  const debajo = nada
    ? 'Tiqsi los necesita para atender a tus clientas. Puedes completarlos hablando con el asistente o rellenarlos a mano en Configuración.'
    : faltan === 0
      ? 'Ya has completado los 5 pasos. Ahora solo te queda enviar la información a revisión: MAZZMKT repasa contigo la configuración y el contrato de protección de datos y, por último, publica el chat en tu web.'
      : 'Sigue donde lo dejaste, hablando con el asistente o a mano en Configuración. Lo que ya has hecho está guardado.';
  const grande = '!min-h-12 !px-[22px] !text-base max-md:w-full';
  return (
    <Pantalla titulo={movil ? saludo : `${saludo}, ${sesion.negocio.nombre}`} sub={nada ? 'Vamos a preparar tu recepcionista' : 'Tu recepcionista está casi lista'}>
      <Banda etiqueta="Tu alta" titular={titular} debajo={debajo} ancha>
        <div className="mb-7 max-md:mb-5"><LineaDeTiempo hechas={hechas.length} /></div>
        {faltan === 0 ? (
          <>
            <button type="button" className={`tq-boton tq-boton--sobre-negro ${grande}`} disabled={envio.ocupado} onClick={() => void envio.hacer(async () => { await api('POST', 'alta/terminar'); await alTerminar(); })}>Enviar a revisión</button>
            <Aviso error={envio.error} />
          </>
        ) : (
          <div className="flex flex-wrap gap-3 max-md:gap-2.5">
            <a className={`tq-boton tq-boton--sobre-negro ${grande}`} href={`#/nuevo/${nada ? 'empezar' : 'seguir'}`}>Asistente</a>
            <a className={`tq-boton tq-boton--contorno ${grande}`} href="#/configuracion">Configuración</a>
          </div>
        )}
      </Banda>
      <section aria-label="Lo que necesitas completar en Tiqsi" data-guia="alta" className="tq-tarjeta !pb-3.5 max-md:!pb-1.5">
        <h2 className="tq-titulo-tarjeta mb-4.5 max-md:mb-3.5">Lo que necesitas completar en Tiqsi</h2>
        <ol>
          {SECCIONES_ALTA.map((s, i) => {
            const nombre = NOMBRE_SECCION[s];
            const actual = s === siguiente;
            const hecha = alta.hechas.includes(s);
            const marca = hecha ? (
              <span role="img" aria-label="Hecho" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-negro text-blanco"><Icono n="hecho" tam={16} /></span>
            ) : (
              <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold ${actual ? 'border-2 border-negro' : 'border border-borde'}`}>{i + 1}</span>
            );
            const completar = <a className={`tq-boton !px-[18px] ${actual || movil ? '' : 'tq-boton--secundario !border-negro'}`} href={`#/nuevo/${s}`} aria-label={`Completar ${nombre}`}>Completar</a>;
            if (movil && !hecha) {
              return (
                <li key={s} aria-current={actual ? 'step' : undefined} className="border-t border-linea">
                  <h3>
                    <button type="button" aria-expanded={abierto === s} className="flex min-h-16 w-full items-center gap-3 text-left text-base font-semibold" onClick={() => setElegido(abierto === s ? null : s)}>
                      {marca}<span className="min-w-0 flex-1">{nombre}</span>
                      <span className={`flex motion-safe:transition-transform ${abierto === s ? '-rotate-90' : 'rotate-90'}`}><Icono n="adelante" tam={20} /></span>
                    </button>
                  </h3>
                  {abierto === s ? <div className="pb-4.5 pl-11"><p className="mb-3.5">{PIDE[s]}</p>{completar}</div> : null}
                </li>
              );
            }
            return (
              <li key={s} aria-current={actual ? 'step' : undefined} className="flex items-center gap-4 border-t border-linea py-3.5 max-md:gap-3">
                {marca}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-0.5">
                  <h3 className="flex-[1_1_190px] text-base font-semibold">{nombre}</h3>
                  <p className="min-w-0 flex-[3_1_330px] text-suave [overflow-wrap:anywhere] max-md:flex-[1_1_100%]">{hecha ? loCargado(s, negocio) : PIDE[s]}</p>
                </div>
                <span className="flex shrink-0 justify-end md:min-w-[108px]">
                  {hecha ? <a className="inline-flex min-h-11 items-center font-medium" href={`#/${DONDE[s]}`} aria-label={`Cambiar ${nombre}`}>Cambiar</a> : completar}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </Pantalla>
  );
}

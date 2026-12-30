// =============================================================================
// La agenda visual (Fase 9 · 9.4b, PC-16; aspecto de PC-27, portal nuevo · N.7)
// =============================================================================
// La misma en el portal y en el panel. Es lo que espera una recepción:
//
//   · vista de DÍA con una columna por persona, cada una de su color, y una
//     línea en la hora que es. Lo que está fuera de horario, en gris;
//   · vista de SEMANA: igual, con un día por columna; abrir, apuntar o cambiar
//     una cita no saca de ella (la vista la elige quien mira). Los días cerrados no salen, salvo que alguien trabaje (o
//     quede alguna cita);
//   · el botón de filtro, arriba, abre las casillas del equipo (`Filtro`): una,
//     dos o las que se marquen, en el día, en la semana y en el móvil. Nada
//     marcado es todo el equipo. Con una sola persona no sale. En la semana,
//     cada cita dice de quién es si cabe;
//   · el calendario se ve siempre: mientras falten servicios, equipo u horario,
//     un aviso encima dice qué toca y pinchar el calendario lleva a él. La
//     franja en blanco es solo un dibujo (`rellenoDe`), no el horario;
//   · una cita se apunta pinchando un hueco libre, que trae puestas la persona
//     y la hora; con el ratón encima se ve cuál. Con teclado, cada hueco es un
//     botón. No hay botón «Nueva cita» (el del Inicio sigue). A cualquier hora, pero nunca fuera de horario, en
//     festivo ni pisando otra (PI-14): eso lo decide la base, aquí no se
//     repite ninguna regla;
//   · la cita y el formulario salen en una ventana sobre el calendario, al lado
//     de su hueco, como en Google Calendar: el calendario no se achica (en el
//     móvil, desde abajo). Lo que se está apuntando se ve ya en su sitio, y no
//     se pierde sin preguntar. Desde la cita se llama o se cancela, con su email
//     de aviso (PW-10);
//   · la cita se mueve arrastrándola (en la semana, también a otro día) y se
//     alarga o se acorta desde su borde de abajo (../arrastre.ts). Al soltarla
//     se confirma, porque a la clienta le llega un email. Es el mismo camino
//     que al moverla en Google (PG-10);
//   · al pinchar una cita también se editan su día y sus horas, y se ve en vivo;
//   · en el móvil es la misma rejilla, del día elegido en la tira de arriba, con
//     una columna por persona o solo las que se elijan. La cita se coge
//     manteniendo el dedo encima;
//   · PG-05: lo ocupado en el Google del negocio, rayado y sin títulos. No
//     impide apuntar una cita a mano;
//   · la cancelada sigue tachada en su sitio y el hueco queda libre; si fue
//     borrando su entrada en Google, lo dice (PG-06).
//
// Se pide siempre la semana entera: con eso se dibujan el día, la semana y la
// tira de días del móvil, y cambiar de día no espera a nadie.
//
// Sin librería de calendario: una rejilla propia con CSS (D-82). Los tramos los
// calcula la base (app.tramos_efectivos: PD-01, PI-19, PC-06).
// =============================================================================

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from 'react';

import type { Agenda as AgendaDatos, CitaAgenda, DiaAgenda, Negocio } from '../api';
import { useArrastre, type Cambio } from '../arrastre';
import { carriles } from '../carriles';
import { diaLargo, diaSemana, lunesDe, masDias, mayuscula, nombreMes, numero } from '../fechas';
import { horaCorta } from '../horario';
import { huecosLibres, minutos, hhmm } from '../huecos';
import { useApiNegocio } from '../negocio-api';
import { Aviso, Cargando, Icono, Persona, Selector, colorDePersona, telefonoEscrito, useAccion, useCarga, useMovil, Ventana } from '../ui';

const ESTADO: Record<string, string> = { completada: 'Completada', no_show: 'No se presentó' };
const ORIGEN: Record<string, string> = { agente: 'La reservó Tiqsi', manual: 'La apuntaste tú', externo: 'Viene de fuera' };

/** Alto de la rejilla por minuto (72 px cada hora). */
const PX = 1.2;

/** El marco de la pantalla: en el portal, el suyo; en el panel, uno sencillo. */
export interface PropsMarcoAgenda {
  titulo: string;
  sub?: string | undefined;
  acciones?: ReactNode;
  accionesMovil?: ReactNode;
  children: ReactNode;
}

interface Persona {
  id: string;
  nombre: string;
  orden: number;
}
interface Hueco {
  fecha: string;
  hora: string;
  staffId: string | null;
}
/** La cita que se está apuntando, para dibujarla ya en su sitio. */
interface Borrador extends Hueco {
  min: number;
  clienta: string;
}
/** Un día con lo que se dibuja en blanco mientras no hay equipo u horario: solo se ve, no es el horario del negocio. */
type DiaVisto = DiaAgenda & { relleno: { desde: string; hasta: string }[] };
type Falta = 'servicios' | 'profesionales' | 'horario';
type Abierto = { filtro: true } | { ver: string } | { nueva: Hueco } | { cambio: Cambio } | null;

const deTramo = (t: { desde: string; hasta: string }) => [minutos(t.desde), minutos(t.hasta)] as const;
const vivas = (d: DiaAgenda) => d.citas.filter((c) => c.estado !== 'cancelada');
const cuantas = (n: number) => (n === 1 ? '1 cita' : `${n} citas`);
const etiquetaCita = (c: CitaAgenda) => `${c.horaInicio} ${c.clienta.nombre ?? c.clienta.telefono}, ${c.servicio}, con ${c.profesional}${c.estado === 'cancelada' ? ', cancelada' : ''}`;

/** Lo que hace falta para apuntar una cita y aún no está, en el orden del alta. */
function loQueFalta(n: Negocio): Falta[] {
  const activas = n.profesionales.filter((p) => p.activo);
  return [
    ...(n.servicios.some((s) => s.activo) ? [] : (['servicios'] as const)),
    ...(activas.length ? [] : (['profesionales'] as const)),
    ...(n.horario.some((t) => !t.staffId || activas.some((p) => p.id === t.staffId)) ? [] : (['horario'] as const)),
  ];
}
const FALTA: Record<Falta, { solo: string; varios: string }> = {
  servicios: { solo: 'Todavía no has cargado tus servicios.', varios: 'tus servicios' },
  profesionales: { solo: 'Todavía no has dado de alta a tu equipo.', varios: 'tu equipo' },
  horario: { solo: 'Todavía no has cargado los horarios.', varios: 'tus horarios' },
};
/** Un solo mensaje, falte lo que falte, con lo siguiente que toca. */
function textoFalta(falta: Falta[]): string {
  if (falta.length === 1) return FALTA[falta[0]!].solo;
  const xs = falta.map((f) => FALTA[f].varios);
  return `Para apuntar citas faltan ${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}. Empieza por ${xs[0]}.`;
}
/** Sin equipo u horario: el horario del local ese día, si ya está, o una franja neutra. */
function rellenoDe(n: Negocio, falta: Falta[], d: DiaAgenda): DiaVisto['relleno'] {
  if (d.tramos.length > 0 || falta.every((f) => f === 'servicios')) return [];
  const local = n.horario.filter((t) => !t.staffId);
  if (local.length === 0) return [{ desde: '09:00', hasta: '20:00' }];
  if (n.festivos.some((f) => !f.staffId && f.diaEntero && f.fechaDesde <= d.fecha && d.fecha <= f.fechaHasta)) return [];
  const dia = new Date(`${d.fecha}T12:00:00Z`).getUTCDay();
  return local.filter((t) => t.weekday === dia).map((t) => ({ desde: t.apertura, hasta: t.cierre }));
}

/** De qué hora a qué hora se dibuja: lo que abarcan los tramos y las citas, en horas enteras. */
function franja(dias: DiaVisto[]): { desde: number; hasta: number } {
  const xs = dias.flatMap((d) => [...d.tramos.map(deTramo), ...d.relleno.map(deTramo), ...d.citas.map((c) => deTramo({ desde: c.horaInicio, hasta: c.horaFin }))]);
  if (xs.length === 0) return { desde: 9 * 60, hasta: 20 * 60 };
  return { desde: Math.floor(Math.min(...xs.map((x) => x[0])) / 60) * 60, hasta: Math.min(24 * 60, Math.ceil(Math.max(...xs.map((x) => x[1])) / 60) * 60) };
}

/** «11 al 16 de enero» o «28 de diciembre al 2 de enero». */
function tituloSemana(a: string, b: string): string {
  if (a === b) return mayuscula(diaLargo(a));
  return `${numero(a)}${a.slice(0, 7) === b.slice(0, 7) ? '' : ` de ${nombreMes(a)}`} al ${numero(b)} de ${nombreMes(b)}`;
}

export function Agenda({ negocio: n, Marco, nueva, ver, verDia, alCerrar }: { negocio: Negocio; Marco: (p: PropsMarcoAgenda) => ReactNode; /** Abrir directamente «Nueva cita». */ nueva?: boolean; /** Abrir directamente esta cita, de esta semana o de la de `verDia`. */ ver?: string; verDia?: string; alCerrar?: () => void }) {
  const { pedir, pedirAlAgente } = useApiNegocio();
  const movil = useMovil();
  const [elegida, setElegida] = useState<string | null>(verDia ?? null);
  const [vista, setVista] = useState<'dia' | 'semana'>('dia');
  // De quién se ven las citas; vacío, de todo el equipo. Vale igual al cambiar de día o de vista.
  const [filtro, setFiltro] = useState<string[]>([]);
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [guardada, setGuardada] = useState<string | null>(null);
  // Hay algo escrito en «Nueva cita»: nada la cierra sin preguntar antes.
  const escrito = useRef(false);
  const [descartar, setDescartar] = useState<{ seguir: () => void } | null>(null);
  // Lo que se está cambiando en la ventana de una cita, para verlo ya en su sitio.
  const [editada, setEditada] = useState<Cambio | null>(null);
  const hoyAqui = new Intl.DateTimeFormat('en-CA', { timeZone: n.timezone }).format(new Date());
  const lunes = lunesDe(elegida ?? hoyAqui);
  const pedirSemana = () => pedir<AgendaDatos>('GET', `agenda?fecha=${lunes}&dias=7`);
  const { datos, error, recargar, poner } = useCarga(pedirSemana, [n.id, lunes]);
  const ahora = useAhora(datos);
  const arrastre = useArrastre({
    px: PX,
    alEmpezar: () => {
      if (!escrito.current) quitar();
    },
    alSoltar: (cambio) => sinPerder(() => setAbierto({ cambio })),
  });

  useEffect(() => {
    if (!guardada) return;
    const t = setTimeout(() => setGuardada(null), 6000);
    return () => clearTimeout(t);
  }, [guardada]);

  // Al volver a la pestaña se pone al día: Tiqsi reserva mientras tanto.
  useEffect(() => {
    const alVolver = () => document.visibilityState === 'visible' && recargar();
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [recargar]);

  const fecha = elegida ?? datos?.hoy ?? hoyAqui;
  const listo = datos !== null && datos.desde === lunes;
  const falta = loQueFalta(n);
  const avisoFalta = useRef<HTMLElement>(null);
  /** Aún no se puede apuntar una cita: en vez del formulario, se señala el aviso que dice qué falta. */
  const avisar = () => {
    const e = avisoFalta.current;
    e?.closest('main')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
    e?.focus({ preventScroll: true });
  };

  // «Nueva cita» desde el Inicio.
  const yaAbierta = useRef(false);
  useEffect(() => {
    if (nueva && listo && !yaAbierta.current) {
      yaAbierta.current = true;
      nuevaCita();
    }
  });

  // Una cita pinchada en el Inicio.
  const yaVista = useRef<string | null>(null);
  useEffect(() => {
    if (!ver || !listo || yaVista.current === ver) return;
    yaVista.current = ver;
    const suyo = datos.dias.find((d) => d.citas.some((c) => c.id === ver));
    if (suyo) {
      setElegida(suyo.fecha);
      setAbierto({ ver });
    } else {
      // La movieron a otra semana mientras el Inicio estaba abierto.
      setGuardada(verDia ? 'Esa cita ya no está en esa semana.' : 'Esa cita ya no está en esta semana.');
    }
  });

  if (!datos || (!listo && !error)) {
    return <Marco titulo={vista === 'dia' || movil ? mayuscula(diaLargo(fecha)) : tituloSemana(lunes, masDias(lunes, 6))}>{error ? <Aviso error={error} /> : <Cargando />}</Marco>;
  }

  const dias: DiaVisto[] = datos.dias.map((d) => ({ ...d, relleno: rellenoDe(n, falta, d) }));
  const dia = dias.find((d) => d.fecha === fecha) ?? dias[0]!;
  const { hoy } = datos;
  const semana = vista === 'semana' && !movil;
  const visibles = dias.filter((d) => d.tramos.length > 0 || d.relleno.length > 0 || vivas(d).length > 0);
  // Quien ya no está pero aún tiene citas ese día también lleva su columna.
  const equipoDe = (citas: CitaAgenda[]): Persona[] => {
    const conCitas = new Map(citas.map((c) => [c.staffId, { id: c.staffId, nombre: c.profesional, orden: c.orden }]));
    return [...datos.profesionales, ...[...conCitas.values()].filter((p) => !datos.profesionales.some((x) => x.id === p.id))].sort((a, b) => a.orden - b.orden);
  };
  const equipo = semana ? equipoDe(visibles.flatMap(vivas)) : equipoDe(dia.citas);
  // Si nadie de lo elegido está aquí (alguien que ya no trabaja, otra semana), se ve a todo el equipo.
  const elegidas = equipo.filter((p) => filtro.includes(p.id)).map((p) => p.id);
  const seVe = (staffId: string) => elegidas.length === 0 || elegidas.includes(staffId);
  // La persona de la cita que se está apuntando se ve siempre, aunque no esté elegida.
  const columnas = equipo.filter((p) => seVe(p.id) || p.id === borrador?.staffId);

  const huecosDe = (p: Persona, d: DiaAgenda = dia) =>
    d.fecha < hoy ? [] : huecosLibres(d.tramos.filter((t) => t.staffId === p.id), vivas(d).filter((c) => c.staffId === p.id), d.fecha === hoy ? ahora : 0);

  function quitar() {
    escrito.current = false;
    setDescartar(null);
    setBorrador(null);
    setEditada(null);
    setAbierto(null);
  }
  /** Lo que cerraría «Nueva cita»: si hay algo escrito, primero se pregunta. */
  function sinPerder(hacer: () => void) {
    const seguir = () => {
      quitar();
      hacer();
    };
    if (escrito.current) setDescartar({ seguir });
    else seguir();
  }
  const irA = (f: string) => sinPerder(() => setElegida(f));
  const cerrar = () => sinPerder(() => alCerrar?.());
  const verCita = (c: CitaAgenda) => sinPerder(() => setAbierto({ ver: c.id }));
  function nuevaCita(h?: Hueco) {
    if (falta.length > 0) return avisar();
    // Sin hueco pinchado: el primero que quede libre ese día o, en la semana, esa semana.
    const hueco = h ?? primerHueco() ?? { fecha: dia.fecha < hoy ? hoy : dia.fecha, hora: '10:00', staffId: null };
    const abrir = () => {
      setDescartar(null);
      // Ya, sin esperar al formulario: la ventana se coloca a su lado.
      setBorrador((b) => ({ min: 30, clienta: '', ...b, ...hueco }));
      setAbierto({ nueva: hueco });
    };
    // Otro hueco se lleva allí lo escrito; pero si se estaba cambiando una cita, primero se pregunta.
    if (abierto && !('nueva' in abierto)) sinPerder(abrir);
    else abrir();
  }
  function primerHueco(): Hueco | null {
    for (const d of semana ? visibles : [dia]) {
      const [x] = (semana ? datos!.profesionales.filter((p) => seVe(p.id)) : columnas).flatMap((p) => huecosDe(p, d).slice(0, 1).map((h) => ({ p, h }))).sort((a, b) => a.h.desde - b.h.desde);
      if (x) return { fecha: d.fecha, hora: hhmm(x.h.desde), staffId: x.p.id };
    }
    return null;
  }
  /** En la semana no se pincha a nadie en concreto: de quien se ve, quien esté libre a esa hora o, si no, quien trabaje. */
  const enLaSemana = (d: DiaAgenda, m: number) => {
    const candidatas = datos.profesionales.filter((p) => seVe(p.id));
    const libre = candidatas.find((p) => huecosDe(p, d).some((h) => h.desde <= m && m < h.hasta)) ?? candidatas.find((p) => d.tramos.some((t) => t.staffId === p.id && minutos(t.desde) <= m && m < minutos(t.hasta)));
    nuevaCita({ fecha: d.fecha, hora: hhmm(m), staffId: libre?.id ?? null });
  };

  const suDia = abierto && 'ver' in abierto ? datos.dias.find((d) => d.citas.some((c) => c.id === abierto.ver)) : undefined;
  const cita = suDia?.citas.find((c) => abierto && 'ver' in abierto && c.id === abierto.ver);
  // La cita que se arrastra, o la que se acaba de soltar y espera el sí.
  const cambio = arrastre.enCurso ?? (abierto && 'cambio' in abierto ? abierto.cambio : editada);
  /** Ya está guardado: la agenda al día, sin que la cita salte atrás mientras vuelve. */
  const alGuardar = async (aviso: string, f: string) => {
    if (lunesDe(f) === lunes) await pedirSemana().then(poner, recargar);
    quitar();
    setElegida(f);
    setGuardada(aviso);
  };
  const agarrar: Agarre = {
    cambio,
    coger: arrastre.coger,
    esArrastre: arrastre.esArrastre,
    // Solo lo que aún no ha terminado: mover el pasado le mandaría un email sin sentido.
    sePuede: (c, f) => c.estado === 'confirmada' && (f > hoy || (f === hoy && minutos(c.horaFin) > ahora)),
  };
  const todas = semana ? visibles.flatMap(vivas) : vivas(dia);
  const total = todas.length;
  const vistas = todas.filter((c) => seVe(c.staffId)).length;
  const filtrando = abierto !== null && 'filtro' in abierto;
  const filtrar = equipo.length > 1 && !falta.includes('profesionales') ? <BotonFiltro cuantas={elegidas.length} abierto={filtrando} movil={movil} alPulsar={() => sinPerder(() => setAbierto(filtrando ? null : { filtro: true }))} /> : null;
  const titulo = semana ? tituloSemana(visibles[0]?.fecha ?? lunes, visibles.at(-1)?.fecha ?? masDias(lunes, 6)) : mayuscula(diaLargo(dia.fecha));
  const cerrado = semana ? visibles.length === 0 : dia.tramos.length === 0 && dia.relleno.length === 0 && total === 0;
  const mover = (veces: number) => irA(masDias(fecha, veces * (semana ? 7 : 1)));

  return (
    <Marco
      titulo={titulo}
      sub={cerrado ? 'Cerrado' : elegidas.length ? `${vistas} de ${cuantas(total)}` : cuantas(total)}
      acciones={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center">
            <button type="button" className="tq-redondo" aria-label="Anterior" onClick={() => mover(-1)}><Icono n="atras" /></button>
            <button type="button" className="tq-boton tq-boton--texto !no-underline" onClick={() => irA(hoy)}>Hoy</button>
            <button type="button" className="tq-redondo" aria-label="Siguiente" onClick={() => mover(1)}><Icono n="adelante" /></button>
            <OtroDia fecha={dia.fecha} ir={irA} />
          </div>
          <Selector etiqueta="Vista" valor={vista} opciones={[['dia', 'Día'], ['semana', 'Semana']] as const} elegir={(v) => sinPerder(() => setVista(v))} />
          {filtrar}
        </div>
      }
      accionesMovil={
        <>
          <OtroDia fecha={dia.fecha} ir={irA} />
          {filtrar}
        </>
      }
    >
      {error ? <Aviso error={error} /> : null}
      {falta.length > 0 ? (
        <section ref={avisoFalta} tabIndex={-1} aria-label="Lo que falta para apuntar citas" className="tq-tarjeta flex flex-wrap items-center justify-between gap-x-6 gap-y-3 !py-3.5 focus:outline-3 focus:outline-offset-0 focus:outline-negro">
          <p className="min-w-0 flex-[1_1_240px]">{textoFalta(falta)}</p>
          {pedirAlAgente ? <button type="button" className="tq-boton" onClick={() => pedirAlAgente(falta[0]!)}>Pídeselo al Asistente</button> : null}
        </section>
      ) : null}
      <div data-guia="agenda">
        <div>
          {movil ? (
            <>
              <Tira dias={visibles.some((d) => d.fecha === dia.fecha) ? visibles : [...visibles, dia].sort((a, b) => a.fecha.localeCompare(b.fecha))} dia={dia} hoy={hoy} irA={irA} />
              {cerrado ? <p className="!my-6 text-center text-base text-suave">Este día está cerrado.</p> : <Dia movil dia={dia} personas={columnas} ahora={dia.fecha === hoy ? ahora : null} elegida={cita?.id ?? null} borrador={borrador?.fecha === dia.fecha ? borrador : null} huecosDe={huecosDe} agarrar={agarrar} abrir={verCita} nueva={nuevaCita} />}
              <div className="mt-4 flex items-center justify-between">
                <button type="button" className="tq-boton tq-boton--texto" onClick={() => irA(masDias(dia.fecha, -7))}><Icono n="atras" tam={16} />Semana anterior</button>
                {dia.fecha === hoy ? null : <button type="button" className="tq-boton tq-boton--texto" onClick={() => irA(hoy)}>Hoy</button>}
                <button type="button" className="tq-boton tq-boton--texto" onClick={() => irA(masDias(dia.fecha, 7))}>Semana siguiente<Icono n="adelante" tam={16} /></button>
              </div>
            </>
          ) : semana ? (
            <Semana dias={visibles} hoy={hoy} conNombres={equipo.length > 1} seVe={seVe} personas={datos.profesionales} agarrar={agarrar} irA={(f) => sinPerder(() => { setElegida(f); setVista('dia'); })} ahora={ahora} elegida={cita?.id ?? null} borrador={borrador} abrir={verCita} nueva={enLaSemana} />
          ) : (
            <Dia dia={dia} personas={columnas} ahora={dia.fecha === hoy ? ahora : null} elegida={cita?.id ?? null} borrador={borrador?.fecha === dia.fecha ? borrador : null} huecosDe={huecosDe} agarrar={agarrar} abrir={verCita} nueva={nuevaCita} />
          )}
        </div>
        {filtrando && filtrar ? (
          <Ventana nombre="Filtrar por persona" clave="filtro" debajo ancla={() => document.querySelector('[data-filtro]')} cerrar={cerrar}>
            <Filtro personas={equipo} elegidas={elegidas} cerrar={cerrar} elegir={(ids) => sinPerder(() => setFiltro(ids))} />
          </Ventana>
        ) : null}
        {abierto && !('filtro' in abierto) ? (
          <Ventana
            nombre={'ver' in abierto ? 'La cita' : 'nueva' in abierto ? 'Nueva cita' : 'Cambiar la cita'}
            clave={'ver' in abierto ? `${abierto.ver} ${cita ? 'ya' : ''}` : JSON.stringify(abierto)}
            ancla={() => document.querySelector('[data-guia="agenda"] :is([data-borrador], .tq-bloque[aria-pressed="true"])')}
            cerrar={cerrar}
          >
            {'nueva' in abierto ? (
              <NuevaCita
                negocio={n}
                hueco={abierto.nueva}
                cerrar={cerrar}
                alCambiar={(b, hayAlgo) => {
                  escrito.current = hayAlgo;
                  setBorrador(b);
                }}
                descartar={descartar}
                noDescartar={() => setDescartar(null)}
                alCrear={(f) => {
                  // Que la recién guardada no quede escondida por el filtro.
                  const suya = borrador?.staffId;
                  if (suya && !seVe(suya)) setFiltro([...elegidas, suya]);
                  quitar();
                  setElegida(f);
                  recargar();
                  setGuardada('Cita guardada. Ya tiene su email.');
                  alCerrar?.();
                }}
              />
            ) : 'cambio' in abierto ? (
              <Confirmar
                key={JSON.stringify(abierto)}
                cambio={abierto.cambio}
                cerrar={cerrar}
                alGuardar={alGuardar}
              />
            ) : cita ? (
              <Detalle
                key={cita.id}
                cita={cita}
                fecha={suDia!.fecha}
                alCancelar={recargar}
                editable={agarrar.sePuede(cita, suDia!.fecha)}
                alCambiar={(x) => {
                  escrito.current = x !== null;
                  setEditada(x);
                }}
                alGuardar={alGuardar}
                descartar={descartar}
                noDescartar={() => setDescartar(null)}
                cerrar={cerrar}
              />
            ) : (
              // Desde la semana: aparece en cuanto vuelve la agenda.
              <Cargando />
            )}
          </Ventana>
        ) : null}
      </div>
      {/* Con una ventana abierta estorba: taparía sus botones. */}
      <div role="status">{guardada && !abierto ? <p className="tq-toast">{guardada}</p> : null}</div>
    </Marco>
  );
}

/** Lo que hace falta para arrastrar una cita en la rejilla. */
interface Agarre {
  cambio: Cambio | null;
  coger: ReturnType<typeof useArrastre>['coger'];
  esArrastre: (detalle: number) => boolean;
  sePuede: (c: CitaAgenda, fecha: string) => boolean;
}

/** La hora del negocio en minutos, al día desde que se cargó. */
function useAhora(datos: AgendaDatos | null): number {
  const desde = useRef<{ datos: AgendaDatos | null; cuando: number }>({ datos: null, cuando: 0 });
  if (datos && desde.current.datos !== datos) desde.current = { datos, cuando: Date.now() };
  const [, latir] = useState(0);
  useEffect(() => {
    const reloj = setInterval(() => latir((v) => v + 1), 30_000);
    return () => clearInterval(reloj);
  }, []);
  return datos ? minutos(datos.ahora) + Math.floor((Date.now() - desde.current.cuando) / 60_000) : 0;
}

/** Ir a cualquier día: el calendario del propio navegador. */
function OtroDia({ fecha, ir }: { fecha: string; ir: (f: string) => void }) {
  return (
    <span className="tq-redondo relative focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-negro">
      <Icono n="agenda" tam={20} />
      <input
        type="date"
        aria-label="Ir a otro día"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={fecha}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // Los navegadores que no lo tienen lo abren solos.
          }
        }}
        onChange={(e) => e.target.value && ir(e.target.value)}
      />
    </span>
  );
}

// -----------------------------------------------------------------------------
// El día y la semana, en rejilla
// -----------------------------------------------------------------------------

/** El botón del filtro: en negro y con cuántas personas, si hay alguna elegida. */
function BotonFiltro({ cuantas: c, abierto, movil, alPulsar }: { cuantas: number; abierto: boolean; movil?: boolean; alPulsar: () => void }) {
  return (
    <button type="button" data-filtro aria-haspopup="dialog" aria-expanded={abierto} aria-label={`Filtrar por persona${c ? `: ${c === 1 ? '1 elegida' : `${c} elegidas`}` : ''}`} className={`tq-filtrar ${c ? 'tq-filtrar--puesto' : ''} ${movil ? 'tq-filtrar--movil' : ''}`} onClick={alPulsar}>
      <Icono n="filtro" tam={22} />
      {c ? <span aria-hidden="true">{c}</span> : null}
    </button>
  );
}

/** De quién se ven las citas. Sin nadie marcado es todo el equipo, y marcar a todas es lo mismo. Nada cambia hasta «Aplicar». */
function Filtro({ personas, elegidas, elegir, cerrar }: { personas: Persona[]; elegidas: string[]; elegir: (ids: string[]) => void; cerrar: () => void }) {
  const [marcadas, setMarcadas] = useState(elegidas);
  const todas = marcadas.length === 0 || marcadas.length === personas.length;
  const marcar = (id: string) => setMarcadas(marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        elegir(todas ? [] : marcadas);
      }}
    >
      <CabezaPanel titulo="Filtrar por persona" cerrar={cerrar} />
      <ul className="!mt-3 max-h-[min(50vh,420px)] overflow-y-auto">
        <li><label className="tq-casilla font-semibold"><input type="checkbox" checked={todas} onChange={() => setMarcadas([])} />Todo el equipo</label></li>
        {personas.map((p) => <li key={p.id}><label className="tq-casilla"><input type="checkbox" checked={marcadas.includes(p.id)} onChange={() => marcar(p.id)} /><Persona nombre={p.nombre} orden={p.orden} /></label></li>)}
      </ul>
      <div className="mt-3 flex items-center justify-between gap-4 border-t border-linea pt-4">
        <button type="button" className="tq-boton tq-boton--texto !px-0" disabled={marcadas.length === 0 && elegidas.length === 0} onClick={() => elegir([])}>Limpiar</button>
        <button type="submit" className="tq-boton min-w-36">Aplicar</button>
      </div>
    </form>
  );
}

function horasEntre(desde: number, hasta: number): number[] {
  const out: number[] = [];
  for (let m = desde; m <= hasta; m += 60) out.push(m);
  return out;
}

/** Una columna: en blanco lo abierto, en gris lo cerrado, y encima lo que toque. */
function Columna({ fecha, persona, desde, hasta, tramos, relleno, avisar, ocupado, children }: { /** Franja neutra: aún no hay equipo u horario. */ relleno: DiaVisto['relleno']; avisar?: (() => void) | undefined; fecha: string; persona?: string; desde: number; hasta: number; tramos: { desde: string; hasta: string }[]; ocupado: { desde: string; hasta: string }[]; children: ReactNode }) {
  const caja = (a: number, b: number): CSSProperties => ({ top: (Math.max(a, desde) - desde) * PX, height: (Math.min(b, hasta) - Math.max(a, desde)) * PX });
  return (
    <div data-dia={fecha} data-persona={persona} data-desde={desde} data-hasta={hasta} className="relative rounded-md bg-local" style={{ height: (hasta - desde) * PX }}>
      {tramos.map((t, i) => <span key={i} className="absolute inset-x-0 bg-blanco" style={caja(...deTramo(t))} />)}
      {relleno.map((t, i) => <span key={i} data-relleno className="absolute inset-x-0 bg-blanco" style={caja(...deTramo(t))} />)}
      {horasEntre(desde, hasta).map((m) => <span key={m} className="pointer-events-none absolute inset-x-0 border-t border-linea" style={{ top: (m - desde) * PX }} />)}
      {ocupado.map((o, i) => {
        const [a, b] = deTramo(o);
        if (b <= desde || a >= hasta) return null;
        return <span key={i} title={`Ocupado en Google de ${o.desde} a ${o.hasta}: Tiqsi no lo ofrece`} className="tq-ocupado pointer-events-none absolute inset-x-0 z-[1] overflow-hidden px-2 pt-1 text-[13px]" style={caja(a, b)}><span className="bg-blanco px-1">Ocupado en Google</span></span>;
      })}
      {/* Pinchar aquí no abre nada: lleva al aviso de lo que falta. */}
      {relleno.length > 0 && avisar ? <button type="button" className="absolute inset-0 w-full cursor-pointer" aria-label="Nueva cita: antes falta completar tu negocio" onClick={avisar} /> : null}
      {children}
    </div>
  );
}

function Horas({ movil, desde, hasta }: { movil?: boolean; desde: number; hasta: number }) {
  return (
    <div className="relative" aria-hidden="true">
      {horasEntre(desde, hasta).map((m) => <span key={m} className={`absolute -translate-y-1/2 font-mono text-xs text-suave ${movil ? 'right-1' : 'right-2.5'}`} style={{ top: (m - desde) * PX }}>{hhmm(m)}</span>)}
    </div>
  );
}

/** Una cita en la rejilla, en el color de su persona. */
function Bloque({ c, fecha, agarrar, desde, lugar, elegida, semana, conNombre, estrecho = semana, abrir }: { /** Decir también de quién es: en la semana no hay una columna por persona. */ conNombre?: boolean; c: CitaAgenda; fecha: string; agarrar: Agarre; desde: number; lugar: { carril: number; de: number }; elegida?: boolean; semana?: boolean; /** Poco sitio: la hora y el nombre de pila. */ estrecho?: boolean | undefined; abrir: () => void }) {
  const [a, b] = deTramo({ desde: c.horaInicio, hasta: c.horaFin });
  const alto = Math.max(22, (b - a) * PX - 2);
  const cancelada = c.estado === 'cancelada';
  const nombre = c.clienta.nombre ?? c.clienta.telefono;
  const suelta = agarrar.sePuede(c, fecha);
  // En la semana queda un margen a la derecha: a esa hora puede haber otra persona libre, y ahí se pincha.
  const ancho = semana ? 86 : 100;
  return (
    <button
      type="button"
      aria-label={etiquetaCita(c)}
      aria-pressed={elegida ?? false}
      title={conNombre ? `Con ${c.profesional}` : undefined}
      className={`tq-bloque ${cancelada ? 'tq-bloque--cancelada' : colorDePersona(c.orden)} ${elegida ? '!border-negro' : ''} ${estrecho ? '!px-[7px] !py-1' : ''} ${agarrar.cambio?.cita.id === c.id ? 'opacity-40' : ''}`}
      style={{ top: (a - desde) * PX + 1, height: alto, left: `${(lugar.carril / lugar.de) * ancho}%`, width: `${ancho / lugar.de}%` }}
      onPointerDown={suelta ? (e) => agarrar.coger(e, c, fecha) : undefined}
      onClick={(e) => !agarrar.esArrastre(e.detail) && abrir()}
    >
      {estrecho ? (
        <>
          {/* En una cita corta solo cabe una línea: el nombre; la hora la da la rejilla. */}
          {alto >= 42 ? <span className="w-full truncate text-xs leading-[1.4]"><span className="font-mono font-medium">{c.horaInicio}</span>{conNombre ? <> <span data-de>{c.profesional.split(' ')[0]}</span></> : null}</span> : null}
          <span className="w-full truncate text-sm font-semibold leading-[1.3]">{nombre.split(' ')[0]}</span>
        </>
      ) : (
        <>
          <span className={`flex w-full items-baseline gap-2 font-semibold ${alto < 28 ? 'text-[13px] leading-none' : 'text-[15px] leading-[1.35]'}`}><span className="font-mono text-[13px] font-medium">{c.horaInicio}</span><span className="truncate">{nombre}</span></span>
          {alto >= 40 ? <span className="w-full truncate text-sm leading-[1.3]">{c.canceladaDesde === 'google_calendar' ? 'Cancelada desde Google Calendar' : c.servicio}</span> : null}
        </>
      )}
      {suelta ? <span data-estirar className="tq-estirar" /> : null}
    </button>
  );
}

/** La cita que se está apuntando o arrastrando, en su sitio y con lo que dura. Lo cuenta ya la ventana: aquí solo se ve. */
function EnBorrador({ b, orden, desde, hasta }: { b: Pick<Borrador, 'hora' | 'min' | 'clienta'>; orden: number; desde: number; hasta: number }) {
  const m = minutos(b.hora);
  const alto = Math.max(24, (Math.min(m + b.min, hasta) - m) * PX - 2);
  return (
    <div data-borrador aria-hidden="true" className={`tq-bloque tq-bloque--borrador inset-x-0 ${colorDePersona(orden)}`} style={{ top: (m - desde) * PX + 1, height: alto }}>
      <span className={`flex w-full items-baseline gap-2 font-semibold ${alto < 28 ? 'text-[13px] leading-none' : 'text-[15px] leading-[1.35]'}`}><span className="font-mono text-[13px] font-medium">{b.hora}{alto < 40 ? `-${hhmm(m + b.min)}` : ''}</span><span className="truncate">{b.clienta || 'Nueva cita'}</span></span>
      {alto >= 40 ? <span className="text-sm leading-[1.3]">Hasta las {hhmm(m + b.min)}</span> : null}
    </div>
  );
}

const mudanza = (x: Cambio) => ({ hora: x.hora, min: x.min, clienta: x.cita.clienta.nombre ?? x.cita.clienta.telefono });

/** Un rato libre: se pincha a cualquier hora y, con el ratón encima, se ve cuál. En el día lleva un «+» fijo, y si es de una hora o menos empieza al principio. */
function HuecoLibre({ t, desde, etiqueta, enElDia, nueva }: { t: { desde: number; hasta: number }; desde: number; etiqueta: string; enElDia?: boolean; nueva: (m: number) => void }) {
  const [encima, setEncima] = useState<number | null>(null);
  const horaDe = (e: { clientY: number; currentTarget: Element }) =>
    enElDia && t.hasta - t.desde <= 60 ? t.desde : Math.max(t.desde, Math.min(t.hasta - 15, Math.floor((t.desde + (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX) / 15) * 15));
  return (
    <button type="button" className="tq-hueco" aria-label={etiqueta} style={{ top: (t.desde - desde) * PX, height: (t.hasta - t.desde) * PX }} onPointerMove={(e) => e.pointerType === 'mouse' && setEncima(horaDe(e))} onPointerLeave={() => setEncima(null)} onClick={(e) => nueva(e.detail === 0 ? t.desde : horaDe(e))}>
      {encima !== null ? <span aria-hidden="true" style={{ top: (encima - t.desde) * PX, height: Math.min(36, (t.hasta - encima) * PX) }}><Icono n="mas" tam={14} />{hhmm(encima)}</span> : enElDia ? <Icono n="mas" tam={20} /> : null}
    </button>
  );
}

type HuecosDe = (p: Persona) => { desde: number; hasta: number }[];

/** Qué día es, arriba a la izquierda del calendario, como en Google Calendar: hoy, en un círculo negro. Ya lo dice el título: aquí solo se ve. */
function FechaDelDia({ fecha, hoy, movil }: { fecha: string; hoy: boolean; movil: boolean }) {
  return (
    <div data-fecha={hoy ? 'hoy' : 'otro'} aria-hidden="true" className={`flex flex-col items-center gap-1 ${movil ? 'w-11' : 'w-14'}`}>
      <span className={`text-xs font-semibold uppercase leading-none tracking-wide ${hoy ? '' : 'text-suave'}`}>{diaSemana(fecha).slice(0, 3)}</span>
      <span className={`tq-titulo-tarjeta flex items-center justify-center rounded-full !leading-none ${movil ? 'h-9 w-9 !text-lg' : 'h-11 w-11 !text-[22px]'} ${hoy ? 'bg-negro !text-blanco' : ''}`}>{numero(fecha)}</span>
    </div>
  );
}

function Dia({ movil, dia, personas: conocidas, ahora, elegida, borrador, huecosDe, agarrar, abrir, nueva }: { movil?: boolean; dia: DiaVisto; personas: Persona[]; ahora: number | null; elegida: string | null; borrador: Borrador | null; huecosDe: HuecosDe; agarrar: Agarre; abrir: (c: CitaAgenda) => void; nueva: (h: Hueco) => void }) {
  const { desde, hasta } = franja([dia]);
  // Sin equipo todavía, una columna sin nombre: el calendario se ve igual.
  const personas: Persona[] = conocidas.length > 0 ? conocidas : [{ id: '', nombre: 'Tu equipo', orden: 0 }];
  const [margen, ancho] = movil ? [44, 96] : [56, 158];
  const columnas: CSSProperties = { gridTemplateColumns: `${margen}px repeat(${personas.length}, minmax(0, 1fr))`, minWidth: margen + personas.length * ancho };
  const hueco = movil ? 'gap-1' : 'gap-2';
  return (
    <section aria-label="El día" className={`overflow-x-auto rounded-2xl bg-blanco ${movil ? 'px-2 pb-5 pt-3.5' : 'pb-7 pl-2 pr-5 pt-5'}`}>
      <div className={`mb-[18px] grid items-start ${hueco}`} style={columnas}>
        <FechaDelDia fecha={dia.fecha} hoy={ahora !== null} movil={movil ?? false} />
        {personas.map((p) => {
          const tramos = dia.tramos.filter((t) => t.staffId === p.id);
          return (
            // El horario, pegado a su nombre y nunca a la columna de al lado; si no cabe, debajo.
            // El aire de arriba centra los nombres con la fecha y los deja a la misma altura aunque alguno lleve el horario debajo.
            <div key={p.id} data-cabecera className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pr-3 ${movil ? 'pt-[11px]' : 'pt-[15px]'}`}>
              <h2 className="flex min-w-0">{p.id === '' ? <span className="text-[15px] font-normal text-suave">{p.nombre}</span> : <Persona nombre={movil && personas.length > 1 ? p.nombre.split(' ')[0]! : p.nombre} orden={p.orden} />}</h2>
              <span className={`text-[13px] text-suave ${movil && personas.length > 1 && tramos.length ? 'tq-solo-lector' : ''}`}>{tramos.length ? tramos.map((t, i) => <Fragment key={t.desde}>{i > 0 ? ', ' : ''}<span className="whitespace-nowrap">{horaCorta(t.desde)} a {horaCorta(t.hasta)}</span></Fragment>) : p.id === '' ? '' : dia.relleno.length ? 'Sin horario' : 'No trabaja'}</span>
            </div>
          );
        })}
      </div>
      <div className={`relative grid ${hueco}`} style={columnas}>
        <Horas movil={movil ?? false} desde={desde} hasta={hasta} />
        {personas.map((p) => {
          const citas = dia.citas.filter((c) => c.staffId === p.id);
          const lugar = carriles(citas);
          return (
            <Columna key={p.id} fecha={dia.fecha} persona={p.id} desde={desde} hasta={hasta} tramos={dia.tramos.filter((t) => t.staffId === p.id)} relleno={dia.relleno} avisar={() => nueva({ fecha: dia.fecha, hora: hhmm(desde), staffId: null })} ocupado={dia.ocupado}>
              {huecosDe(p).map((h) => <HuecoLibre key={h.desde} t={h} desde={desde} enElDia etiqueta={`Nueva cita con ${p.nombre} a las ${hhmm(h.desde)}`} nueva={(m) => nueva({ fecha: dia.fecha, hora: hhmm(m), staffId: p.id })} />)}
              {citas.map((c) => <Bloque key={c.id} c={c} fecha={dia.fecha} agarrar={agarrar} desde={desde} lugar={lugar.get(c.id) ?? { carril: 0, de: 1 }} estrecho={movil === true && personas.length > 1} elegida={c.id === elegida} abrir={() => abrir(c)} />)}
              {agarrar.cambio?.fecha === dia.fecha && agarrar.cambio.cita.staffId === p.id ? <EnBorrador b={mudanza(agarrar.cambio)} orden={p.orden} desde={desde} hasta={hasta} /> : null}
              {borrador?.staffId === p.id && borrador.hora && minutos(borrador.hora) >= desde && minutos(borrador.hora) < hasta ? <EnBorrador b={borrador} orden={p.orden} desde={desde} hasta={hasta} /> : null}
            </Columna>
          );
        })}
        {ahora !== null && ahora >= desde && ahora <= hasta ? (
          <div className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 items-center" style={{ top: (ahora - desde) * PX }}>
            <span className="rounded-full bg-negro px-2 py-[3px] font-mono text-xs font-medium text-blanco"><span className="tq-solo-lector">Ahora son las </span>{hhmm(ahora)}</span>
            <span className="h-0.5 flex-1 bg-negro" />
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Lo abierto de un día para quien se ve, sin repetir y desde ahora. */
function abiertoDe(d: DiaAgenda, hoy: string, ahora: number): { desde: number; hasta: number }[] {
  if (d.fecha < hoy) return [];
  const minimo = d.fecha === hoy ? Math.ceil(ahora / 15) * 15 : 0;
  const out: { desde: number; hasta: number }[] = [];
  for (const [a, b] of d.tramos.map(deTramo).sort((x, y) => x[0] - y[0])) {
    const ultimo = out.at(-1);
    if (ultimo && a <= ultimo.hasta) ultimo.hasta = Math.max(ultimo.hasta, b);
    else out.push({ desde: a, hasta: b });
  }
  return out.map((t) => ({ desde: Math.max(t.desde, minimo), hasta: t.hasta })).filter((t) => t.hasta - t.desde >= 15);
}

function Semana({ dias, hoy, ahora, conNombres, seVe, personas, agarrar, elegida, borrador, irA, abrir, nueva }: { dias: DiaVisto[]; hoy: string; conNombres: boolean; seVe: (staffId: string) => boolean; personas: Persona[]; agarrar: Agarre; ahora: number; elegida: string | null; borrador: Borrador | null; irA: (f: string) => void; abrir: (c: CitaAgenda) => void; nueva: (d: DiaAgenda, m: number) => void }) {
  if (dias.length === 0) return <section aria-label="La semana" className="tq-tarjeta text-center text-suave">Esta semana está cerrado.</section>;
  const { desde, hasta } = franja(dias);
  const columnas: CSSProperties = { gridTemplateColumns: `56px repeat(${dias.length}, minmax(0, 1fr))`, minWidth: 56 + dias.length * 116 };
  return (
    <section aria-label="La semana" className="overflow-x-auto rounded-2xl bg-blanco pb-7 pl-2 pr-5 pt-5">
      <div className="mb-3.5 grid gap-1.5" style={columnas}>
        <span />
        {dias.map((d) => (
          <button key={d.fecha} type="button" aria-label={`Ver el ${diaLargo(d.fecha)}`} aria-current={d.fecha === hoy ? 'date' : undefined} className={`min-h-11 cursor-pointer rounded-full text-[15px] font-semibold ${d.fecha === hoy ? 'bg-negro text-blanco' : 'hover:bg-fondo'}`} onClick={() => irA(d.fecha)}>{mayuscula(diaSemana(d.fecha).slice(0, 3))} {numero(d.fecha)}</button>
        ))}
      </div>
      <div className="grid gap-1.5" style={columnas}>
        <Horas desde={desde} hasta={hasta} />
        {dias.map((d) => {
          const citas = vivas(d).filter((c) => seVe(c.staffId));
          const tramos = d.tramos.filter((t) => seVe(t.staffId));
          const lugar = carriles(citas);
          return (
            // En la semana se junta a quien se ve: en blanco, cuando trabaja alguien.
            <Columna key={d.fecha} fecha={d.fecha} desde={desde} hasta={hasta} tramos={tramos} relleno={d.relleno} avisar={() => nueva(d, desde)} ocupado={d.ocupado}>
              {abiertoDe({ ...d, tramos }, hoy, ahora).map((t) => <HuecoLibre key={t.desde} t={t} desde={desde} etiqueta={`Nueva cita el ${diaLargo(d.fecha)} desde las ${hhmm(t.desde)}`} nueva={(m) => nueva(d, m)} />)}
              {citas.map((c) => <Bloque key={c.id} c={c} fecha={d.fecha} agarrar={agarrar} semana conNombre={conNombres} elegida={c.id === elegida} desde={desde} lugar={lugar.get(c.id) ?? { carril: 0, de: 1 }} abrir={() => abrir(c)} />)}
              {borrador?.fecha === d.fecha && borrador.hora && minutos(borrador.hora) >= desde && minutos(borrador.hora) < hasta ? <EnBorrador b={borrador} orden={personas.find((p) => p.id === borrador.staffId)?.orden ?? 0} desde={desde} hasta={hasta} /> : null}
              {agarrar.cambio?.fecha === d.fecha ? <EnBorrador b={mudanza(agarrar.cambio)} orden={agarrar.cambio.cita.orden} desde={desde} hasta={hasta} /> : null}
            </Columna>
          );
        })}
      </div>
    </section>
  );
}

// -----------------------------------------------------------------------------
// El día en el móvil
// -----------------------------------------------------------------------------

/** Los días de la semana. */
function Tira({ dias, dia, hoy, irA }: { dias: DiaAgenda[]; dia: DiaAgenda; hoy: string; irA: (f: string) => void }) {
  // Pasar el dedo por los días cambia de semana.
  const toque = useRef(0);
  const alSoltar = (e: TouchEvent) => {
    const d = (e.changedTouches[0]?.clientX ?? 0) - toque.current;
    if (Math.abs(d) > 60) irA(masDias(dia.fecha, d > 0 ? -7 : 7));
  };
  return (
    <div className="mb-4 flex flex-col gap-4">
      <div role="group" aria-label="Días" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${dias.length}, minmax(0, 1fr))` }} onTouchStart={(e) => { toque.current = e.touches[0]?.clientX ?? 0; }} onTouchEnd={alSoltar}>
        {dias.map((d) => (
          <button key={d.fecha} type="button" aria-label={`Ver el ${diaLargo(d.fecha)}`} aria-pressed={d.fecha === dia.fecha} aria-current={d.fecha === hoy ? 'date' : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-[14px] ${d.fecha === dia.fecha ? 'bg-negro text-blanco' : 'bg-blanco'}`} onClick={() => irA(d.fecha)}>
            <span className="text-[13px]">{mayuscula(diaSemana(d.fecha).slice(0, 3))}</span>
            <span className="tq-titulo-tarjeta !text-xl !leading-[1.1]">{numero(d.fecha)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// La ventana: la cita y la cita nueva
// -----------------------------------------------------------------------------

function CabezaPanel({ titulo, sub, cerrar }: { titulo: string; sub?: string; cerrar: () => void }) {
  return (
    <div className="flex justify-between gap-3">
      <div className="min-w-0">
        <h2 className="tq-titulo-panel [overflow-wrap:anywhere]">{titulo}</h2>
        {sub ? <p className="!mt-1.5 text-base text-suave">{sub}</p> : null}
      </div>
      <button type="button" aria-label="Cerrar" className="tq-redondo -mr-2.5 -mt-2" onClick={cerrar}><Icono n="cerrar" /></button>
    </div>
  );
}

interface PropsDetalle {
  cita: CitaAgenda;
  fecha: string;
  /** Aún se puede cambiar de hora. */
  editable: boolean;
  /** Lo que se va cambiando, para verlo en el calendario; null, nada. */
  alCambiar: (x: Cambio | null) => void;
  alGuardar: AlGuardar;
  descartar: { seguir: () => void } | null;
  noDescartar: () => void;
  alCancelar: () => void;
  cerrar: () => void;
}

function Detalle({ cita: c, fecha, editable, alCambiar, alGuardar, descartar, noDescartar, alCancelar, cerrar }: PropsDetalle) {
  const { pedir, ver } = useApiNegocio();
  const [cancelando, setCancelando] = useState(false);
  const a = useAccion();
  const [f, setF] = useState({ fecha, desde: c.horaInicio, hasta: c.horaFin });
  const g = useGuardarCambio(alGuardar);
  const completo = f.fecha !== '' && f.desde !== '' && f.hasta !== '';
  const min = completo ? minutos(f.hasta) - minutos(f.desde) : 0;
  const distinta = f.fecha !== fecha || f.desde !== c.horaInicio || f.hasta !== c.horaFin;
  const cambio: Cambio = { cita: c, de: fecha, fecha: f.fecha, hora: f.desde, min };
  const pon = (x: Partial<typeof f>) => {
    g.olvidar();
    const y = { ...f, ...x };
    // Como en Google: cambiar cuándo empieza la mueve entera, con lo que dura.
    if (x.desde && f.desde && f.hasta) y.hasta = hhmm(Math.min(24 * 60 - 1, minutos(x.desde) + Math.max(5, minutos(f.hasta) - minutos(f.desde))));
    setF(y);
    const igual = y.fecha === fecha && y.desde === c.horaInicio && y.hasta === c.horaFin;
    const dura = y.desde && y.hasta ? minutos(y.hasta) - minutos(y.desde) : 0;
    alCambiar(igual ? null : { cita: c, de: fecha, fecha: y.fecha, hora: y.desde || c.horaInicio, min: Math.max(15, dura) });
  };
  const nombre = c.clienta.nombre ?? 'Sin nombre';
  const [mas, setMas] = useState(false);
  // El contacto, plegado: la ficha enseña primero lo que se toca. Lo que pide atención se ve siempre.
  const contacto: [string, string | null][] = [
    ['Teléfono', c.clienta.telefono ? telefonoEscrito(c.clienta.telefono) : null],
    ['Email', c.clienta.email ?? null],
    ['Reserva', c.origen === 'manual' && ver === 'panel' ? 'Apuntada a mano' : (ORIGEN[c.origen] ?? null)],
  ];
  const aLaVista: [string, string | null][] = [
    ['Estado', ESTADO[c.estado] ?? null],
    ['Notas', c.notas],
  ];
  const cancelar = () =>
    a.hacer(async () => {
      await pedir('POST', `citas/${c.id}/cancelar`);
      setCancelando(false);
      alCancelar();
    });
  return (
    <>
      <CabezaPanel titulo={nombre} sub={editable ? `${c.servicio}, con ${c.profesional}` : c.servicio} cerrar={cerrar} />
      {editable ? (
        <form
          className="flex flex-col gap-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (distinta && min >= 5) g.guardar(cambio);
          }}
        >
          <div className={`flex flex-col gap-3 rounded-[14px] p-4 ${colorDePersona(c.orden)}`}>
            <label><span className="etiqueta">Día</span><input className="campo" type="date" value={f.fecha} onChange={(e) => pon({ fecha: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="min-w-0"><span className="etiqueta">Empieza</span><input className="campo !px-2.5" type="time" value={f.desde} onChange={(e) => pon({ desde: e.target.value })} /></label>
              <label className="min-w-0"><span className="etiqueta">Termina</span><input className="campo !px-2.5" type="time" value={f.hasta} onChange={(e) => pon({ hasta: e.target.value })} /></label>
            </div>
          </div>
          {distinta && !descartar ? (
            <>
              {completo && min < 5 ? <p className="font-semibold text-peligro">Tiene que terminar después de empezar.</p> : <AvisaClienta c={c} que="con el cambio" />}
              {g.error ? <p role="alert" className="font-semibold text-peligro">{g.error}</p> : null}
              <button type="submit" className="tq-boton !min-h-12" disabled={g.ocupado || !completo || min < 5}>{g.ocupado ? 'Guardando' : c.clienta.email ? 'Guardar y avisar' : 'Guardar cambios'}</button>
            </>
          ) : null}
        </form>
      ) : (
        <div className={`rounded-[14px] px-[18px] py-4 ${c.estado === 'cancelada' ? 'bg-fondo text-suave line-through' : colorDePersona(c.orden)}`}>
          <p className="tq-titulo-tarjeta">{c.horaInicio} a {c.horaFin}</p>
          <p className="!mt-1 text-[15px] font-medium">{mayuscula(diaLargo(fecha))}, con {c.profesional}</p>
        </div>
      )}
      {descartar ? <Descartar titulo="¿Descartar los cambios?" texto="La cita se queda como estaba." descartar={descartar} no={noDescartar} /> : null}
      {aLaVista.some(([, v]) => v) ? <dl className="tq-datos tq-datos--panel">{aLaVista.map(([k, v]) => (v ? <div key={k}><dt>{k}</dt><dd>{v}</dd></div> : null))}</dl> : null}
      <div>
        <button type="button" className="tq-mas-info" aria-expanded={mas} aria-controls="cita-contacto" onClick={() => setMas(!mas)}>
          {mas ? 'Ver menos' : 'Ver más información'}
          <span className={`motion-safe:transition-transform ${mas ? '-rotate-90' : 'rotate-90'}`}><Icono n="adelante" tam={18} /></span>
        </button>
        <dl id="cita-contacto" hidden={!mas} className="tq-datos tq-datos--panel">
          {contacto.map(([k, v]) => (v ? <div key={k}><dt>{k}</dt><dd>{v}</dd></div> : null))}
        </dl>
      </div>
      {c.estado === 'cancelada' ? <p role="status" className="font-semibold">{c.canceladaDesde === 'google_calendar' ? 'Cancelada desde Google Calendar.' : 'Cita cancelada.'} El hueco vuelve a estar libre.</p> : null}
      {distinta ? null : !cancelando ? (
        <div className="tq-acciones">
          {c.clienta.telefono ? <a className="tq-boton tq-boton--secundario !border-negro" href={`tel:${c.clienta.telefono}`}>Llamar</a> : null}
          {c.estado === 'confirmada' ? <button type="button" className="tq-boton tq-boton--peligro-texto" onClick={() => setCancelando(true)}>Cancelar cita</button> : null}
        </div>
      ) : (
        <div role="alertdialog" aria-label="Cancelar la cita" className="flex flex-col gap-3.5 rounded-[14px] bg-fondo p-4">
          <p className="text-base"><strong className="font-semibold">¿Cancelar la cita de {nombre.split(' ')[0]}?</strong></p>
          <AvisaClienta c={c} que="avisando de que su cita queda cancelada" />
          {a.error ? <p role="alert" className="font-semibold text-peligro">{a.error}</p> : null}
          <div className="tq-acciones">
            <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => void cancelar()}>{c.clienta.email ? 'Cancelarla y avisar' : 'Sí, cancelarla'}</button>
            <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setCancelando(false)}>No</button>
          </div>
        </div>
      )}
    </>
  );
}

type AlGuardar = (aviso: string, fecha: string) => Promise<void>;

/** Lo que de verdad importa al cambiar o cancelar una cita: a la clienta se le escribe, y no se puede deshacer. */
function AvisaClienta({ c, que }: { c: CitaAgenda; que: string }) {
  const nombre = (c.clienta.nombre ?? '').split(' ')[0] || 'La clienta';
  return (
    <div className="tq-importante">
      <Icono n="aviso" tam={20} />
      <p><b>IMPORTANTE</b>{c.clienta.email ? `${nombre} recibirá un email ${que}.` : `${nombre} no tiene email: tendrás que avisarle tú.`}</p>
    </div>
  );
}

/** Mover o cambiar lo que dura: lo mismo al soltarla que al escribirlo en su ventana. */
function useGuardarCambio(alGuardar: AlGuardar) {
  const { pedir } = useApiNegocio();
  const a = useAccion();
  const [visto, setVisto] = useState(false);
  const guardar = (x: Cambio) => {
    setVisto(true);
    void a.hacer(async () => {
      const r = await pedir<{ email: string | null }>('POST', `citas/${x.cita.id}/mover`, { fecha: x.fecha, hora: x.hora, duracionMin: x.min });
      const hecho = x.fecha !== x.de || x.hora !== x.cita.horaInicio ? 'Cita movida.' : 'Duración cambiada.';
      await alGuardar(r.email === null || r.email === 'fallido' ? `${hecho} No hemos podido avisarle por email.` : `${hecho} Ya tiene su email.`, x.fecha);
    });
  };
  return { guardar, ocupado: a.ocupado, error: visto ? a.error : null, olvidar: () => setVisto(false) };
}

function Descartar({ titulo, texto, descartar, no }: { titulo: string; texto: string; descartar: { seguir: () => void }; no: () => void }) {
  return (
    <div role="alertdialog" aria-label="Descartar" className="flex flex-col gap-3.5 rounded-[14px] bg-fondo p-4">
      <p className="text-base"><strong className="font-semibold">{titulo}</strong><br />{texto}</p>
      <div className="tq-acciones">
        <button type="button" autoFocus className="tq-boton" onClick={no}>Seguir con ella</button>
        <button type="button" className="tq-boton tq-boton--peligro-texto" onClick={descartar.seguir}>Descartar</button>
      </div>
    </div>
  );
}

/** Se ha soltado en otro sitio: antes de guardarlo se pregunta, porque a la clienta le llega un email. */
function Confirmar({ cambio: x, cerrar, alGuardar }: { cambio: Cambio; cerrar: () => void; alGuardar: AlGuardar }) {
  const a = useGuardarCambio(alGuardar);
  const c = x.cita;
  const sitio = x.fecha !== x.de || x.hora !== c.horaInicio;
  const fin = hhmm(minutos(x.hora) + x.min);
  return (
    <>
      <CabezaPanel titulo={sitio ? '¿Mover la cita?' : '¿Cambiar la duración?'} sub={[c.clienta.nombre, c.servicio].filter(Boolean).join(', ')} cerrar={cerrar} />
      {/* Antes que el horario: es lo primero que hay que leer (Mariana, 23/12/2026). */}
      <AvisaClienta c={c} que="con el cambio" />
      <div className={`rounded-[14px] px-[18px] py-4 ${colorDePersona(c.orden)}`}>
        <p className="tq-titulo-tarjeta">{x.hora} a {fin}</p>
        <p className="!mt-1 text-[15px] font-medium">{mayuscula(diaLargo(x.fecha))}, con {c.profesional}</p>
        <p className="!mt-2.5 text-[15px]">Antes: {x.fecha !== x.de ? `${diaLargo(x.de)}, ` : ''}{c.horaInicio} a {c.horaFin}</p>
      </div>
      {a.error ? <p role="alert" className="font-semibold text-peligro">{a.error}</p> : null}
      <div className="tq-acciones">
        {/* Si no cabe ahí, insistir no sirve: se deja como estaba y se arrastra a otro sitio. */}
        {a.error ? null : <button type="button" autoFocus className="tq-boton" disabled={a.ocupado} onClick={() => a.guardar(x)}>{a.ocupado ? 'Guardando' : c.clienta.email ? 'Confirmar y avisar' : 'Confirmar'}</button>}
        <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado} onClick={cerrar}>No cambiar</button>
      </div>
    </>
  );
}

interface PropsNuevaCita {
  negocio: Negocio;
  hueco: Hueco;
  cerrar: () => void;
  /** Lo que se dibuja en el calendario, y si ya hay algo escrito. */
  alCambiar: (b: Borrador, escrito: boolean) => void;
  descartar: { seguir: () => void } | null;
  noDescartar: () => void;
  alCrear: (fecha: string) => void;
}

function NuevaCita({ negocio: n, hueco, cerrar, alCambiar, descartar, noDescartar, alCrear }: PropsNuevaCita) {
  const { pedir } = useApiNegocio();
  const personas = n.profesionales.filter((p) => p.activo);
  const servicios = n.servicios.filter((s) => s.activo && personas.some((p) => p.servicioIds.includes(s.id)));
  // El primer servicio que haga la persona de ese hueco.
  const hace = (staffId: string | null, serviceId: string) => personas.some((p) => p.id === staffId && p.servicioIds.includes(serviceId));
  const suyo = servicios.find((s) => hace(hueco.staffId, s.id));
  const [f, setF] = useState({ serviceId: (suyo ?? servicios[0])?.id ?? '', staffId: hueco.staffId ?? '', fecha: hueco.fecha, hora: hueco.hora, nombre: '', telefono: '', email: '', notas: '' });
  const [falta, setFalta] = useState<string | null>(null);
  const a = useAccion();
  const quienes = personas.filter((p) => p.servicioIds.includes(f.serviceId));
  const staff = quienes.some((p) => p.id === f.staffId) ? f.staffId : (quienes[0]?.id ?? '');
  // Pinchar otro hueco la lleva allí con lo que ya estaba escrito.
  const antes = useRef(hueco);
  useEffect(() => {
    if (antes.current === hueco) return;
    antes.current = hueco;
    setFalta(null);
    setF((x) => ({ ...x, fecha: hueco.fecha, hora: hueco.hora, staffId: hueco.staffId ?? x.staffId, serviceId: hueco.staffId && !hace(hueco.staffId, x.serviceId) && suyo ? suyo.id : x.serviceId }));
  }, [hueco]);
  const min = servicios.find((s) => s.id === f.serviceId)?.duracionMin ?? 30;
  // Lo que se escribe se ve a la vez en el calendario.
  useLayoutEffect(() => {
    alCambiar({ fecha: f.fecha, hora: f.hora, staffId: staff || null, min, clienta: f.nombre.trim() }, [f.nombre, f.telefono, f.email, f.notas].some((x) => x.trim() !== ''));
  }, [f, staff, min]);
  const pon = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value });
    setFalta(null);
  };
  const guardar = () => {
    // PN-07: sin email no se reserva, tampoco a mano.
    if (!f.nombre.trim() || !f.telefono.trim() || !f.email.trim()) return setFalta('Faltan su nombre, su teléfono o su email.');
    void a.hacer(async () => {
      await pedir('POST', 'citas', { serviceId: f.serviceId, staffId: staff, fecha: f.fecha, hora: f.hora, email: f.email.trim(), telefono: f.telefono, nombre: f.nombre, notas: f.notas || null });
      alCrear(f.fecha);
    });
  };
  if (servicios.length === 0) {
    return (
      <>
        <CabezaPanel titulo="Nueva cita" cerrar={cerrar} />
        <p>Para apuntar una cita hace falta al menos un servicio que haga alguien de tu equipo. Se añade en Configuración.</p>
      </>
    );
  }
  return (
    <form
      className="flex flex-col gap-3.5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <CabezaPanel titulo="Nueva cita" cerrar={cerrar} />
      <label><span className="etiqueta">Servicio</span><select className="campo" value={f.serviceId} onChange={pon('serviceId')}>{servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre}, {s.duracionMin} min</option>)}</select></label>
      <label><span className="etiqueta">Con</span><select className="campo" value={staff} onChange={pon('staffId')}>{quienes.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
      <div className="grid grid-cols-[4fr_3fr] gap-2">
        <label className="min-w-0"><span className="etiqueta">Día</span><input className="campo !px-2.5" type="date" value={f.fecha} onChange={pon('fecha')} /></label>
        <label className="min-w-0"><span className="etiqueta">Hora</span><input className="campo !px-2.5" type="time" value={f.hora} onChange={pon('hora')} /></label>
      </div>
      <label><span className="etiqueta">Nombre de la clienta</span><input className="campo" autoComplete="off" value={f.nombre} onChange={pon('nombre')} /></label>
      <div className="grid gap-3.5 md:grid-cols-[2fr_3fr] md:gap-x-2.5">
        <label className="min-w-0"><span className="etiqueta">Teléfono</span><input className="campo" type="tel" autoComplete="off" value={f.telefono} onChange={pon('telefono')} /></label>
        <label className="min-w-0"><span className="etiqueta">Email, para su confirmación</span><input className="campo" type="email" autoComplete="off" value={f.email} onChange={pon('email')} /></label>
      </div>
      <label><span className="etiqueta">Notas, si quieres</span><input className="campo" autoComplete="off" value={f.notas} onChange={pon('notas')} /></label>
      {falta || a.error ? <p role="alert" className="font-semibold text-peligro">{falta ?? a.error}</p> : null}
      {descartar ? (
        <Descartar titulo="¿Descartar esta cita?" texto="Lo que has escrito se perderá." descartar={descartar} no={noDescartar} />
      ) : (
        <button type="submit" className="tq-boton !min-h-12" disabled={a.ocupado || !staff || !f.fecha || !f.hora}>{a.ocupado ? 'Guardando' : 'Guardar cita'}</button>
      )}
    </form>
  );
}

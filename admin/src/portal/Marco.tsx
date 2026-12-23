// =============================================================================
// El marco del portal: un solo menú (portal nuevo · N.2; PC-25, PC-29)
// =============================================================================
// Inicio, Agenda, Asistente y Configuración, igual en todas las pantallas.
//
//   · En el ordenador, el menú negro fijo a la izquierda. La cuenta (email, la
//     guía otra vez y cerrar sesión) se abre pinchando el nombre del negocio.
//     Cada opción dice para qué es (PC-31): al lado con el ratón o el teclado;
//     sin ratón (tableta y móvil), escrito debajo del nombre.
//   · De «Asistente» cuelgan los chats (PC-25), como en ChatGPT: una flecha los
//     abre y los cierra, si hay alguno, y a la derecha está «Nuevo chat». En el
//     Asistente salen abiertos; lo que se elija con la flecha se recuerda en
//     este navegador. Pulsar «Asistente» lleva al último chat, no a uno nuevo:
//     para eso está el icono.
//   · En el móvil, una sola fila arriba: el título, los botones de la pantalla
//     y la hamburguesa, siempre la última. Se esconde al bajar y vuelve al
//     subir. El menú se abre a pantalla completa, con la cuenta abajo, y se
//     cierra con la cruz, con Esc y con la flecha de volver del móvil (al
//     abrirlo se añade una entrada al historial; volver la gasta).
//
// Cada pantalla se pinta con <Pantalla>, que pone el título y sus botones donde
// toca en cada tamaño: hay un solo h1.
//
// Lo lee el cliente: español de España, de tú.
// =============================================================================

import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { salir, type SesionPortal } from './api';
import { ListaChats, type PropsChats } from './Chats';
import { Icono, ir, Mascota, useMovil, type NombreIcono } from '../ui';

export type Seccion = 'inicio' | 'agenda' | 'asistente' | 'configuracion';

/** Cada opción y para qué es (PC-31). */
const MENU: [Seccion, string, string][] = [
  ['inicio', 'Inicio', 'Lo que te falta para empezar. Después, tu día de un vistazo.'],
  ['agenda', 'Agenda', 'Las citas de tu equipo, día a día: verlas, moverlas o apuntar una.'],
  ['asistente', 'Asistente', 'El chat donde preparas y cambias tu negocio hablando. Tus clientas no lo ven.'],
  ['configuracion', 'Configuración', 'Lo que Tiqsi sabe de tu negocio, para revisarlo o cambiarlo a mano.'],
];

interface ValorMarco {
  menuAbierto: boolean;
  abrirMenu: () => void;
  /** En el móvil: la fila de arriba está escondida porque se está bajando. */
  escondida: boolean;
}
const Contexto = createContext<ValorMarco>({ menuAbierto: false, abrirMenu: () => undefined, escondida: false });

/** Si el chat ya está en la web del negocio: lo que dice su estado (PI-03). */
function EstadoEnLaWeb({ estado }: { estado: SesionPortal['negocio']['estado'] }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${estado === 'activo' ? 'bg-activo' : 'border border-texto-suave-sobre-negro'}`} />
      {estado === 'activo' ? 'Atendiendo en tu web' : estado === 'pausado' ? 'En pausa' : 'Todavía sin publicar'}
    </span>
  );
}

function Marca() {
  return (
    <div role="img" aria-label="Tiqsi by MAZZMKT" className="tq-menu__marca">
      <Mascota tam={40} />
      <small><b>Tiqsi</b> by MAZZMKT</small>
    </div>
  );
}

interface PropsMarco {
  sesion: SesionPortal;
  seccion: Seccion;
  chats: PropsChats;
  verGuia: () => void;
  /** El Asistente lleva su propio desplazamiento: la página no se mueve. */
  quieta?: boolean;
  /** Con la guía abierta, sitio para el cartel: abajo en el móvil, al lado de la agenda en el ordenador. */
  conGuia?: boolean;
  children: ReactNode;
}

export function Marco({ sesion, seccion, chats, verGuia, quieta, conGuia, children }: PropsMarco) {
  const movil = useMovil();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [escondida, setEscondida] = useState(false);
  const zona = useRef<HTMLElement>(null);
  const desplegable = useChatsAbiertos(seccion === 'asistente');
  useAltoVisible();

  // La fila de arriba se va al bajar y vuelve al subir (solo en el móvil).
  const antes = useRef(0);
  const alMover = () => {
    const y = zona.current?.scrollTop ?? 0;
    const d = y - antes.current;
    if (Math.abs(d) < 6 && y > 0) return;
    setEscondida(d > 0 && y > 64);
    antes.current = y;
  };

  // Abrir añade un paso al historial: así la flecha de volver lo cierra.
  const abrirMenu = () => {
    window.history.pushState({ menu: true }, '');
    setMenuAbierto(true);
  };
  useEffect(() => {
    if (!menuAbierto) return;
    const volver = () => setMenuAbierto(false);
    window.addEventListener('popstate', volver);
    window.addEventListener('hashchange', volver);
    return () => {
      window.removeEventListener('popstate', volver);
      window.removeEventListener('hashchange', volver);
    };
  }, [menuAbierto]);
  useEffect(() => {
    if (!movil && menuAbierto) window.history.back();
  }, [movil, menuAbierto]);

  return (
    <Contexto.Provider value={{ menuAbierto, abrirMenu, escondida }}>
      <div className="flex h-(--alto) bg-fondo text-negro">
        <aside aria-label="Menú" data-guia="menu" className="tq-menu tq-sobre-negro hidden shrink-0 overflow-y-auto md:flex">
          <Marca />
          <nav aria-label="Principal">
            {MENU.map((opcion) => {
              const enlace = <Opcion key={opcion[0]} opcion={opcion} a={destinoDe(opcion[0], chats)} alPulsar={opcion[0] === 'asistente' ? desplegable.desplegar : undefined} actual={opcion[0] === seccion} callada={conGuia ?? false} />;
              return opcion[0] === 'asistente' ? <ConChats key={opcion[0]} {...chats} {...desplegable} navegar={ir} callada={conGuia ?? false}>{enlace}</ConChats> : enlace;
            })}
          </nav>
          <Cuenta sesion={sesion} verGuia={verGuia} />
        </aside>
        <main ref={zona} onScroll={alMover} className={`relative min-w-0 flex-1 ${quieta ? 'overflow-hidden' : 'overflow-y-auto'} ${conGuia && !quieta ? 'max-md:pb-[60vh]' : ''} ${conGuia && seccion === 'agenda' ? 'xl:pr-[400px]' : ''}`}>
          {children}
        </main>
      </div>
      {menuAbierto ? <MenuMovil sesion={sesion} seccion={seccion} chats={{ ...chats, ...desplegable }} verGuia={verGuia} /> : null}
    </Contexto.Provider>
  );
}

/** Si la lista de chats está abierta: en el Asistente, sí; fuera, no. Lo que se elija con la flecha manda y se recuerda. */
const CLAVE_CHATS = 'recepcionista-portal:chats-abiertos';
interface Desplegable {
  abiertos: boolean;
  alternar: () => void;
  /** Al pulsar «Asistente»: vuelve a lo de siempre, abierta ahí y cerrada fuera. */
  desplegar: () => void;
}

/** A dónde lleva «Asistente»: al chat que se está viendo o al último; sin ninguno, a empezar. */
function destinoDe(clave: Seccion, { chats, chatId }: PropsChats): string {
  const chat = clave === 'asistente' ? (chatId ?? chats[0]?.id) : undefined;
  return chat ? `chat/${chat}` : clave;
}
function useChatsAbiertos(enAsistente: boolean): Desplegable {
  const [elegido, setElegido] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(CLAVE_CHATS);
    } catch {
      return null;
    }
  });
  const abiertos = elegido === null ? enAsistente : elegido === 'si';
  const desplegar = () => {
    setElegido(null);
    try {
      window.localStorage.removeItem(CLAVE_CHATS);
    } catch {
      // Igual que abajo.
    }
  };
  const alternar = () => {
    const v = abiertos ? 'no' : 'si';
    setElegido(v);
    try {
      window.localStorage.setItem(CLAVE_CHATS, v);
    } catch {
      // Sin permiso para guardar, vale para esta visita.
    }
  };
  return { abiertos, alternar, desplegar };
}

/** Lo que aguanta abierta la ayuda de «Asistente» mientras el ratón cruza sus botones (ms). */
const AL_CRUZAR = 200;

/** La fila de «Asistente»: su enlace, la flecha, «Nuevo chat» y, debajo, los chats (PC-25). */
function ConChats({ children, abiertos, alternar, navegar, callada, ...p }: PropsChats & Desplegable & { navegar: (a: string) => void; callada?: boolean; children: ReactNode }) {
  const [sitio, setSitio] = useState<{ left: number; top: number } | null>(null);
  const hay = p.chats.length > 0;
  // Con el ratón espera un poco: quien solo cruza el icono va a leer la ayuda de «Asistente».
  const espera = useRef(0);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  const quitar = () => {
    window.clearTimeout(espera.current);
    setSitio(null);
  };
  const etiquetar = (boton: HTMLElement) => {
    const r = boton.getBoundingClientRect();
    setSitio({ left: r.right, top: r.top + r.height / 2 });
  };
  return (
    <>
      <div className="tq-asistente">
        {children}
        {hay ? (
          <button type="button" aria-label="Tus chats" aria-expanded={abiertos} aria-controls={abiertos ? 'tus-chats' : undefined} className="tq-asistente__flecha" onClick={alternar}><Icono n="adelante" tam={16} /></button>
        ) : null}
        <button
          type="button"
          aria-label="Nuevo chat"
          className="tq-asistente__nuevo"
          onMouseEnter={(e) => {
            const boton = e.currentTarget;
            espera.current = window.setTimeout(() => etiquetar(boton), AL_CRUZAR + 50);
          }}
          onMouseLeave={quitar}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && etiquetar(e.currentTarget)}
          onBlur={quitar}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && sitio) setSitio(null);
          }}
          onClick={() => {
            quitar();
            p.nuevoChat();
            navegar('asistente');
          }}
        >
          <Icono n="nuevo" />
        </button>
        {sitio && !callada ? <div aria-hidden="true" className="tq-ayuda tq-ayuda--corta" style={sitio}><p>Nuevo chat</p></div> : null}
      </div>
      {hay && abiertos ? <ListaChats {...p} navegar={navegar} /> : null}
    </>
  );
}

/**
 * Una opción del menú con su ayuda (PC-31): al lado, al pasar el ratón o al
 * llegar con el tabulador. Se puede llevar el ratón encima y Esc la cierra. En
 * una tableta no hay ratón: la misma frase va escrita debajo (tiqsi.css). Va
 * con `position: fixed` porque el menú recorta lo que sobresale.
 */
function Opcion({ opcion: [clave, texto, ayuda], a, alPulsar, actual, callada }: { opcion: (typeof MENU)[number]; a: string; alPulsar?: (() => void) | undefined; actual: boolean; callada: boolean }) {
  const enlace = useRef<HTMLAnchorElement>(null);
  const [sitio, setSitio] = useState<{ left: number; top: number } | null>(null);
  const espera = useRef(0);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  const abrir = () => {
    window.clearTimeout(espera.current);
    // En la fila de «Asistente», al lado del menú y no encima de sus botones.
    const r = (enlace.current!.closest('.tq-asistente') ?? enlace.current!).getBoundingClientRect();
    setSitio({ left: r.right, top: r.top + r.height / 2 });
  };
  const cerrar = () => {
    window.clearTimeout(espera.current);
    setSitio(null);
  };
  // Los botones de «Asistente» están entre el enlace y su ayuda: cruzarlos no la cierra.
  const alSalir = (e: React.MouseEvent) => {
    const hacia = e.relatedTarget;
    if (hacia instanceof Element && hacia.closest('.tq-asistente button')) espera.current = window.setTimeout(cerrar, AL_CRUZAR);
    else cerrar();
  };
  const abierta = sitio !== null && !callada;
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [abierta]);
  return (
    <div onMouseEnter={abrir} onMouseLeave={alSalir}>
      <a ref={enlace} href={`#/${a}`} aria-current={actual ? 'page' : undefined} aria-describedby={`ayuda-${clave}`} onFocus={(e) => e.currentTarget.matches(':focus-visible') && abrir()} onBlur={cerrar} onClick={() => { cerrar(); alPulsar?.(); }}>
        <Icono n={clave as NombreIcono} />
        <span>{texto}<small aria-hidden="true">{ayuda}</small></span>
      </a>
      <div role="tooltip" id={`ayuda-${clave}`} className="tq-ayuda" hidden={!abierta} style={sitio ?? undefined}><p>{ayuda}</p></div>
    </div>
  );
}

/** El teclado de iOS no encoge la página: se mide lo que se ve para que la caja del chat quede a la vista. */
function useAltoVisible() {
  useEffect(() => {
    const v = window.visualViewport;
    const medir = () => {
      const conTeclado = v && window.innerHeight - v.height > 120;
      document.documentElement.style.setProperty('--alto', conTeclado ? `${v.height}px` : '100dvh');
      if (conTeclado) window.scrollTo(0, 0);
    };
    medir();
    v?.addEventListener('resize', medir);
    return () => v?.removeEventListener('resize', medir);
  }, []);
}

/** El nombre del negocio, abajo a la izquierda: abre la cuenta. */
function Cuenta({ sesion, verGuia }: { sesion: SesionPortal; verGuia: () => void }) {
  const [abierta, setAbierta] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useCerrarFuera(abierta, caja, (conTecla) => {
    setAbierta(false);
    if (conTecla) boton.current?.focus();
  });
  const opcion = 'min-h-11 w-full rounded-lg px-3 text-left text-[15px] hover:bg-fondo';
  return (
    <div ref={caja} className="relative mt-auto border-t border-negro-suave pt-3">
      {abierta ? (
        <div className="absolute inset-x-0 bottom-full z-40 rounded-bloque bg-blanco p-2 text-negro shadow-flotante [&_:focus-visible]:outline-negro">
          <p className="px-3 py-2 text-[13px] text-suave [overflow-wrap:anywhere]">{sesion.email}</p>
          <button type="button" className={opcion} onClick={() => { setAbierta(false); boton.current?.focus(); verGuia(); }}>Ver la guía otra vez</button>
          <button type="button" className={opcion} onClick={() => void salir()}>Cerrar sesión</button>
        </div>
      ) : null}
      <button ref={boton} type="button" aria-label={`Tu cuenta, ${sesion.negocio.nombre}`} aria-expanded={abierta} className="flex min-h-14 w-full items-center justify-between gap-2 rounded-campo px-3 text-left hover:bg-negro-suave" onClick={() => setAbierta((a) => !a)}>
        <span className="min-w-0">
          <span className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">{sesion.negocio.nombre}</span>
          <span className="mt-1 block text-[13px] text-texto-suave-sobre-negro"><EstadoEnLaWeb estado={sesion.negocio.estado} /></span>
        </span>
        <Icono n="cuenta" tam={18} />
      </button>
    </div>
  );
}

/** Cierra un desplegable al pinchar fuera o con Esc. */
export function useCerrarFuera(abierto: boolean, caja: RefObject<HTMLElement | null>, cerrar: (conTecla: boolean) => void): void {
  const ultimo = useRef(cerrar);
  ultimo.current = cerrar;
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) ultimo.current(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ultimo.current(true);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto, caja]);
}

/** El menú del móvil, a pantalla completa. Detrás, la página queda inerte. */
function MenuMovil({ sesion, seccion, chats, verGuia }: { sesion: SesionPortal; seccion: Seccion; chats: PropsChats & Desplegable; verGuia: () => void }) {
  const cruz = useRef<HTMLButtonElement>(null);
  const cerrar = () => window.history.back();
  // El paso del menú se cambia por la pantalla nueva: volver lleva a donde se estaba.
  const navegar = (a: string) => {
    const igual = window.location.hash === `#/${a}`;
    window.location.replace(`#/${a}`);
    if (igual) cerrarSinVolver();
  };
  useEffect(() => {
    const app = document.getElementById('app');
    if (app) app.inert = true;
    cruz.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      if (app) app.inert = false;
      document.querySelector<HTMLElement>('[aria-label="Abrir el menú"]')?.focus();
    };
  }, []);
  const opcion = 'min-h-12 px-4 text-left text-base';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Menú" className="tq-menu-abierto tq-sobre-negro fixed inset-0 z-50 w-full overflow-y-auto">
      <div className="tq-menu-abierto__arriba">
        <Marca />
        <button ref={cruz} type="button" aria-label="Cerrar el menú" className="tq-redondo" onClick={cerrar}><Icono n="cerrar" tam={24} /></button>
      </div>
      <nav aria-label="Principal">
        {MENU.map(([clave, texto, ayuda]) => {
          const enlace = (
          <a
            key={clave}
            href={`#/${destinoDe(clave, chats)}`}
            aria-current={clave === seccion ? 'page' : undefined}
            aria-describedby={`ayuda-movil-${clave}`}
            onClick={(e) => {
              e.preventDefault();
              if (clave === 'asistente') chats.desplegar();
              navegar(destinoDe(clave, chats));
            }}
          >
            <Icono n={clave as NombreIcono} tam={24} />
            <span>{texto}<small id={`ayuda-movil-${clave}`} aria-hidden="true">{ayuda}</small></span>
          </a>
          );
          return clave === 'asistente' ? <ConChats key={clave} {...chats} navegar={navegar}>{enlace}</ConChats> : enlace;
        })}
      </nav>
      <div className="mt-auto flex flex-col border-t border-negro-suave pt-4">
        <div className="px-4 pb-2 text-sm text-texto-suave-sobre-negro">
          <p className="text-base font-semibold text-blanco [overflow-wrap:anywhere]">{sesion.negocio.nombre}</p>
          <p className="!mt-1"><EstadoEnLaWeb estado={sesion.negocio.estado} /></p>
          <p className="!mt-1 [overflow-wrap:anywhere]">{sesion.email}</p>
        </div>
        <button type="button" className={opcion} onClick={() => { cerrar(); verGuia(); }}>Ver la guía otra vez</button>
        <button type="button" className={opcion} onClick={() => void salir()}>Cerrar sesión</button>
      </div>
    </div>,
    document.body,
  );
}

/** Elegir en el menú la pantalla en la que ya se está no cambia la dirección: se avisa igual para cerrarlo. */
function cerrarSinVolver() {
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/**
 * Una pantalla del portal: su título, sus botones y su contenido. En el móvil,
 * todo en la fila de arriba, con la hamburguesa la última.
 */
export function Pantalla({
  titulo,
  sub,
  volver,
  acciones,
  accionesMovil,
  children,
}: {
  titulo: string;
  sub?: string | undefined;
  /** La pantalla de la que cuelga: «‹ Configuración». */
  volver?: { a: string; texto: string } | undefined;
  acciones?: ReactNode;
  /** Botones redondos en la fila del móvil. De serie, ninguno. */
  accionesMovil?: ReactNode;
  children: ReactNode;
}) {
  const movil = useMovil();
  // Lo de dentro cuelga siempre del mismo sitio: al girar la tableta o cambiar el ancho no se pierde lo escrito.
  return (
    <div className="md:px-[clamp(16px,3.2vw,44px)] md:pb-12 md:pt-9">
      <div className="mx-auto max-w-[1080px]">
        {movil ? (
          <Cabecera titulo={titulo} sub={sub} volver={volver} acciones={accionesMovil} />
        ) : (
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              {volver ? <a href={volver.a} className="mb-1 inline-flex min-h-11 items-center gap-1 text-[15px] no-underline hover:underline"><Icono n="atras" tam={18} />{volver.texto}</a> : null}
              <h1 className="tq-titulo-pantalla [overflow-wrap:anywhere]">{titulo}</h1>
              {sub ? <p className="!mt-1.5 text-base text-suave">{sub}</p> : null}
            </div>
            {acciones}
          </header>
        )}
        <div className="flex flex-col gap-3 px-4 pb-6 pt-1 md:gap-6 md:p-0">{children}</div>
      </div>
    </div>
  );
}

/** La fila de arriba en el móvil. */
export function Cabecera({ titulo, sub, volver, acciones }: { titulo: string; sub?: string | undefined; volver?: { a: string; texto: string } | undefined; acciones?: ReactNode }) {
  const { menuAbierto, abrirMenu, escondida } = useContext(Contexto);
  return (
    <header className={`tq-cabecera sticky top-0 z-20 !w-full motion-safe:transition-transform motion-safe:duration-200 focus-within:translate-y-0 ${escondida ? '-translate-y-full' : ''} ${volver ? '!pl-1' : ''}`}>
      {volver ? <a href={volver.a} aria-label={`Volver a ${volver.texto}`} className="tq-redondo"><Icono n="atras" tam={22} /></a> : null}
      <div>
        <h1 className="tq-titulo-tarjeta truncate">{titulo}</h1>
        {sub ? <p className="!mt-0.5 truncate text-sm text-suave">{sub}</p> : null}
      </div>
      {acciones}
      <button type="button" aria-label="Abrir el menú" aria-expanded={menuAbierto} data-guia="menu" className="tq-redondo" onClick={abrirMenu}><Icono n="menu" tam={24} /></button>
    </header>
  );
}

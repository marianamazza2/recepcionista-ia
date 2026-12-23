// =============================================================================
// El portal del cliente: sesión y rutas (Fase 9 · 9.4; portal nuevo · N.2)
// =============================================================================
// Un solo menú (PC-25, reemplaza a «Agente | Portal»): Inicio, Agenda,
// Asistente y Configuración. El marco está en Marco.tsx; los chats, en
// Chats.tsx. Al entrar: el Asistente durante el alta y el Inicio después.
//
//   · La primera vez, una guía de carteles (PC-23; guia.ts y CartelGuia.tsx),
//     que se repite desde la cuenta. Qué señala: los `data-guia` del portal.
//
//   #/invitacion/:token   crear la cuenta con el enlace (PC-02)
//   #/                    el Asistente (alta a medias) o el Inicio
//   #/inicio              el Inicio (PC-24)
//   #/agenda              la agenda (PC-16, PC-27)
//   #/agenda/cita/:id     la agenda con esa cita abierta, desde el Inicio (PC-24); con
//                         /:fecha detrás, la de otra semana
//   #/asistente           un chat nuevo: la pregunta y las sugerencias
//   #/chat/:id            un chat del historial
//   #/nuevo/:pedido       un chat nuevo con ese mensaje ya enviado (pedir.ts)
//   #/configuracion/…     la portada y sus cuatro pantallas (Configuracion.tsx, PC-26)
//   #/privacidad          los datos de una clienta y quién leyó chats (PL-05, PL-07, PL-10)
//   #/portal              la dirección de antes: lleva al Inicio
//
// Nada de esto recibe un id de negocio: el negocio es el de la sesión (PC-02).
// =============================================================================

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { api, alCambiarSesion, guardarSesion, sesionGuardada, type Historial, type SesionPortal } from './api';
import { Chat } from './Chat';
import { ColumnaChats, TarjetaChats } from './Chats';
import { Configuracion } from './Configuracion';
import { CrearCuenta, Entrar, Recuperar } from './Entrar';
import { Guia } from './CartelGuia';
import { recorridoQueToca, type GuiaVista, type Recorrido } from './guia';
import { InicioPortal } from './Inicio';
import { Cabecera, Marco, Pantalla, type Seccion } from './Marco';
import { esPedido, PEDIDOS, sugerencias, VACIO, type Pedido, type SeccionAlta } from './pedir';
import type { Negocio } from '../api';
import { ProveedorNegocio } from '../negocio-api';
import { Agenda } from '../paginas/Agenda';
import { Privacidad } from '../paginas/Privacidad';
import { Aviso, Cargando, Icono, ir, useCarga, useMovil, useRuta } from '../ui';

/** Las direcciones de antes de entrar (PC-02, PC-34). */
const SOLO_SIN_SESION = ['invitacion', 'recuperar'];

export function App() {
  const [sesion, setSesion] = useState<SesionPortal | null>(sesionGuardada());
  useEffect(() => alCambiarSesion(setSesion), []);
  const ruta = useRuta();

  // Ya dentro, ni el enlace ni la contraseña olvidada llevan a ninguna parte.
  useEffect(() => {
    if (sesion && SOLO_SIN_SESION.includes(ruta[0] ?? '')) ir('');
  }, [sesion, ruta]);

  // PC-02: la única puerta para crear la cuenta.
  if (ruta[0] === 'invitacion' && ruta[1] && !sesion) return <CrearCuenta token={ruta[1]} />;
  if (!sesion && ruta[0] === 'recuperar') return <Recuperar />;
  if (!sesion) return <Entrar />;
  if (SOLO_SIN_SESION.includes(ruta[0] ?? '')) return <Cargando />;
  return <Dentro sesion={sesion} ruta={ruta} />;
}

/** Qué opción del menú está encendida en cada dirección. */
const SECCION: Record<string, Seccion> = {
  inicio: 'inicio',
  agenda: 'agenda',
  asistente: 'asistente',
  chat: 'asistente',
  nuevo: 'asistente',
  configuracion: 'configuracion',
  privacidad: 'configuracion',
};

function Dentro({ sesion, ruta }: { sesion: SesionPortal; ruta: string[] }) {
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);
  const alta = historial?.alta ?? sesion.alta;
  // PC-25: al entrar, el Asistente durante el alta y el Inicio después. Las direcciones que no existen, igual.
  // PC-23: la primera vez, el Inicio, que es donde empieza la guía.
  const deEntrada = alta.terminada || (historial?.guia ?? sesion.guia)?.entrada === false ? 'inicio' : 'asistente';
  const pantalla = ruta[0] === 'portal' ? 'inicio' : ruta[0] && ruta[0] in SECCION ? ruta[0] : deEntrada;
  const seccion = SECCION[pantalla]!;
  const enAsistente = seccion === 'asistente';
  const movil = useMovil();
  const [chatsAbiertos, setChatsAbiertos] = useState(false);
  const alEntrar = useRef<{ entradaVista: boolean; terminada: boolean } | null>(null);
  const [guia, setGuia] = useState<Recorrido | null>(null);
  /** Lo visto en esta visita: aunque falle la API, no vuelve a salir hasta la próxima. */
  const [vistaAhora, setVistaAhora] = useState<Partial<GuiaVista>>({});

  const cargarHistorial = () =>
    api<Historial>('GET', 'chats').then(
      (h) => {
        setHistorial(h);
        // Cómo estaba al entrar: decide qué guía toca en esta visita (PC-23).
        alEntrar.current ??= { entradaVista: h.guia.entrada, terminada: h.alta.terminada };
        // El nombre del negocio, al día: si se cambia, el menú lo enseña sin volver a entrar.
        guardarSesion({ ...sesion, alta: h.alta, guia: h.guia, negocio: { ...sesion.negocio, nombre: h.negocio.nombre, estado: h.negocio.estado } });
      },
      (e: unknown) => setErrorHistorial(e instanceof Error ? e.message : 'No se ha podido cargar el historial.'),
    );
  useEffect(() => {
    void cargarHistorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setChatsAbiertos(false), [ruta.join('/')]);
  // La dirección dice siempre dónde se está, para que volver y recargar funcionen.
  useEffect(() => {
    if (ruta[0] !== pantalla) window.location.replace(`#/${pantalla}`);
  }, [ruta, pantalla]);

  // La vuelta de Google cae en su sección, que es la que dice cómo ha ido (PG-04).
  useEffect(() => {
    if (pantalla === 'configuracion' && ruta.length === 1 && new URLSearchParams(window.location.search).has('google')) window.location.replace('#/configuracion/web/google');
  }, [pantalla, ruta]);

  // El chat se vuelve a montar al cambiar de chat, salvo cuando el chat nuevo
  // que está en pantalla acaba de recibir su id (sigue siendo el mismo).
  const [vez, setVez] = useState(0);
  const recienCreado = useRef<string | null>(null);
  const claveNueva = useRef('');
  const chatId = pantalla === 'chat' ? (ruta[1] ?? null) : null;
  let claveChat: string;
  if (chatId && chatId === recienCreado.current) {
    claveChat = claveNueva.current;
  } else {
    recienCreado.current = null;
    claveChat = chatId ? `chat-${chatId}` : `nuevo-${vez}-${ruta.join('/')}`;
    if (!chatId) claveNueva.current = claveChat;
  }
  const nuevoChat = () => {
    recienCreado.current = null;
    setVez((v) => v + 1);
    setChatsAbiertos(false);
    ir('asistente');
  };

  // La configuración y la agenda son las del panel, contra /api/portal/negocio/… (PC-05).
  const { datos: n, error, poner } = useCarga(() => (!enAsistente ? api<Negocio>('GET', 'negocio') : Promise.resolve(null)), [enAsistente, pantalla]);
  const apiDelPortal = {
    ver: 'portal' as const,
    pedir: async <T,>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', camino: string, body?: unknown) => {
      const r = await api<T>(metodo, `negocio${camino ? `/${camino}` : ''}`, body);
      // PC-32: lo guardado a mano puede completar un paso del alta.
      if (metodo !== 'GET' && !alta.terminada) void cargarHistorial();
      return r;
    },
    // PC-19: «Pídeselo al Asistente» abre un chat nuevo con el mensaje ya enviado.
    pedirAlAgente: (p: Pedido) => ir(`nuevo/${p}`),
  };

  // PC-23: la guía sale sola la primera vez. Se guarda en la cuenta, no en el navegador.
  useEffect(() => {
    if (guia || !historial || !alEntrar.current) return;
    setGuia(recorridoQueToca({ vista: { ...historial.guia, ...vistaAhora }, terminada: historial.alta.terminada, pantalla, alEntrar: alEntrar.current }));
  }, [guia, historial, vistaAhora, pantalla]);
  const cerrarGuia = (p?: Pedido) => {
    if (!guia) return;
    api('POST', 'guia', { recorrido: guia }).catch(() => undefined);
    setVistaAhora((v) => ({ ...v, [guia]: true }));
    const antes = historial?.guia ?? sesion.guia;
    if (antes) guardarSesion({ ...sesion, alta, guia: { ...antes, ...vistaAhora, [guia]: true } });
    setGuia(null);
    if (p) ir(`nuevo/${p}`);
  };

  const pedido = pantalla === 'nuevo' && esPedido(ruta[1]) ? ruta[1] : undefined;

  let contenido: ReactNode;
  if (enAsistente) {
    contenido = (
      <div className="flex h-full max-md:flex-col">
        <ColumnaChats chats={historial?.chats ?? []} chatId={chatId} nuevoChat={nuevoChat} recargar={() => void cargarHistorial()} />
        {movil ? (
          <Cabecera
            titulo="Asistente"
            acciones={
              <>
                <button type="button" aria-label="Tus chats" aria-expanded={chatsAbiertos} className="tq-redondo" onClick={() => setChatsAbiertos((c) => !c)}><Icono n="historial" tam={22} /></button>
                <button type="button" aria-label="Nuevo chat" className="tq-redondo" onClick={nuevoChat}><Icono n="mas" tam={24} /></button>
              </>
            }
          />
        ) : null}
        {movil && chatsAbiertos ? <TarjetaChats chats={historial?.chats ?? []} chatId={chatId} nuevoChat={nuevoChat} recargar={() => void cargarHistorial()} cerrar={() => setChatsAbiertos(false)} /> : null}
        <div className="min-h-0 min-w-0 flex-1">
          {!historial ? (
            <div className="p-6">{errorHistorial ? <Aviso error={errorHistorial} /> : <Cargando />}</div>
          ) : (
            <Chat
              key={claveChat}
              chatId={chatId === recienCreado.current ? null : chatId}
              pregunta={alta.terminada ? '¿Qué quieres cambiar?' : 'Cuéntame tu negocio'}
              sugerencias={sugerencias(alta)}
              mensajeInicial={pedido ? PEDIDOS[pedido].mensaje : undefined}
              alCrear={(id) => {
                recienCreado.current = id;
                window.history.replaceState(null, '', `#/chat/${id}`);
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              }}
              alResponder={() => void cargarHistorial()}
            />
          )}
        </div>
      </div>
    );
  } else {
    const titulo = { inicio: 'Inicio', agenda: 'Agenda', privacidad: 'Privacidad' }[pantalla] ?? 'Configuración';
    contenido = !n || (pantalla === 'inicio' && !historial && !errorHistorial) ? (
      <Pantalla titulo={titulo}>{error ? <Aviso error={error} /> : <Cargando />}</Pantalla>
    ) : (
      <ProveedorNegocio valor={apiDelPortal}>
        {pantalla === 'agenda' ? (
          <Agenda negocio={n} Marco={Pantalla} nueva={ruta[1] === 'nueva'} ver={ruta[1] === 'cita' ? ruta[2] : undefined} verDia={ruta[1] === 'cita' && /^\d{4}-\d\d-\d\d$/.test(ruta[3] ?? '') ? ruta[3] : undefined} alCerrar={() => ruta[1] && ir('agenda')} />
        ) : pantalla === 'configuracion' ? (
          <Configuracion negocio={n} poner={poner} ruta={ruta.slice(1)} />
        ) : pantalla === 'privacidad' ? (
          <Pantalla titulo={titulo} volver={{ a: '#/configuracion', texto: 'Configuración' }}><Privacidad negocio={n} /></Pantalla>
        ) : (
          <InicioPortal sesion={sesion} negocio={n} alta={alta} saludo={(historial?.saludo ?? '').split(',')[0] || 'Hola'} alTerminar={cargarHistorial} />
        )}
      </ProveedorNegocio>
    );
  }

  return (
    <Marco sesion={sesion} seccion={seccion} verGuia={() => setGuia(alta.terminada ? 'portal' : 'entrada')} quieta={enAsistente} conGuia={guia !== null}>
      {contenido}
      {guia ? <Guia key={guia} recorrido={guia} alta={alta} cerrar={cerrarGuia} /> : null}
    </Marco>
  );
}

/** PC-19: «Todavía no has cargado… Pídeselo al Asistente». */
export function Pidelo({ seccion }: { seccion: SeccionAlta }) {
  return (
    <div className="tq-tarjeta flex flex-wrap items-center justify-between gap-3">
      <p>{VACIO[seccion]}</p>
      <a className="tq-boton" href={`#/nuevo/${seccion}`}>Pídeselo al Asistente</a>
    </div>
  );
}

// =============================================================================
// Los chats, dentro del menú negro (PC-17, PC-25)
// =============================================================================
// Como en ChatGPT (Mariana, 23/12/2026): cuelgan de «Asistente», con una flecha
// que los abre y los cierra. La flecha y «Nuevo chat» están en Marco.tsx; aquí,
// la lista. Es la misma en el menú del móvil.
//
//   · El más reciente arriba, con desplazamiento propio si no caben.
//   · Con más de cinco, una caja para buscar por el título, sin mirar
//     mayúsculas ni tildes. Intro abre el primero y Esc la vacía.
//   · Con «…», un chat se renombra o se borra. Borrar lo quita del historial;
//     lo que se guardó desde él no se borra.
// =============================================================================

import { useEffect, useRef, useState } from 'react';

import { api, type ChatResumido } from './api';
import { useCerrarFuera } from './Marco';
import { Icono } from '../ui';

export interface PropsChats {
  chats: ChatResumido[];
  chatId: string | null;
  /** Prepara un chat en blanco; a dónde se va lo decide el menú. */
  nuevoChat: () => void;
  recargar: () => void;
}

/** Desde cuántos chats merece la pena buscar. */
const CON_BUSCADOR = 6;

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** `navegar` cambia de pantalla: en el móvil, además, cierra el menú. */
export function ListaChats({ chats, chatId, recargar, navegar }: PropsChats & { navegar: (a: string) => void }) {
  const [busqueda, setBusqueda] = useState('');
  const conBuscador = chats.length >= CON_BUSCADOR;
  const buscado = conBuscador ? plano(busqueda.trim()) : '';
  const encontrados = buscado ? chats.filter((c) => plano(c.titulo).includes(buscado)) : chats;
  return (
    <section aria-label="Tus chats" id="tus-chats" className="tq-chats">
      {conBuscador ? (
        <label className="tq-chats__buscar">
          <Icono n="buscar" tam={16} />
          <input
            type="search"
            aria-label="Buscar por el título"
            placeholder="Buscar"
            enterKeyHint="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && busqueda) {
                e.stopPropagation();
                setBusqueda('');
              }
              if (e.key === 'Enter' && encontrados[0]) {
                setBusqueda('');
                navegar(`chat/${encontrados[0].id}`);
              }
            }}
          />
        </label>
      ) : null}
      {encontrados.length === 0 ? <p className="px-3 py-2 text-sm text-texto-suave-sobre-negro" role="status">Ningún chat con «{busqueda.trim()}».</p> : null}
      <ul>
        {encontrados.map((c) => <FilaChat key={c.id} chat={c} activo={c.id === chatId} recargar={recargar} navegar={navegar} />)}
      </ul>
    </section>
  );
}

/** Un chat del historial; con «…» se renombra o se borra (PC-17). */
function FilaChat({ chat, activo, recargar, navegar }: { chat: ChatResumido; activo: boolean; recargar: () => void; navegar: (a: string) => void }) {
  /** Dónde se pinta el menú de «…»: va con `position: fixed` porque la lista recorta lo que sobresale. */
  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  const [paso, setPaso] = useState<'' | 'editar' | 'borrar'>('');
  const [titulo, setTitulo] = useState(chat.titulo);
  const caja = useRef<HTMLLIElement>(null);
  const enlace = useRef<HTMLAnchorElement>(null);
  useCerrarFuera(menu !== null, caja, () => setMenu(null));
  useEffect(() => {
    if (activo) enlace.current?.scrollIntoView({ block: 'nearest' });
  }, [activo]);
  useEffect(() => {
    if (!menu) return;
    const cerrar = () => setMenu(null);
    document.addEventListener('scroll', cerrar, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [menu]);
  const abrirMenu = (boton: HTMLElement) => {
    const r = boton.getBoundingClientRect();
    const alto = 100;
    setMenu({ left: Math.max(8, r.right - 160), top: r.bottom + alto > window.innerHeight ? r.top - alto : r.bottom });
  };
  const renombrar = async () => {
    setPaso('');
    if (titulo.trim() && titulo.trim() !== chat.titulo) await api('PUT', `chats/${chat.id}`, { titulo: titulo.trim() }).catch(() => undefined);
    recargar();
  };
  const borrar = async () => {
    await api('DELETE', `chats/${chat.id}`).catch(() => undefined);
    if (activo) navegar('asistente');
    recargar();
  };
  if (paso === 'editar') {
    return (
      <li className="px-1 py-1">
        <input
          className="campo"
          aria-label="Nuevo título"
          value={titulo}
          autoFocus
          maxLength={80}
          onChange={(e) => setTitulo(e.target.value)}
          onBlur={() => void renombrar()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void renombrar();
            if (e.key === 'Escape') {
              e.stopPropagation();
              setTitulo(chat.titulo);
              setPaso('');
            }
          }}
        />
      </li>
    );
  }
  if (paso === 'borrar') {
    return (
      <li ref={(e) => e?.scrollIntoView({ block: 'nearest' })} role="alertdialog" aria-label="Borrar el chat" className="my-1 scroll-mt-12 rounded-campo bg-blanco p-3 text-sm text-negro [&_:focus-visible]:outline-negro">
        <p><strong>¿Borrar «{chat.titulo}»?</strong> Lo que se guardó desde él no se borra.</p>
        <div className="tq-acciones mt-3">
          <button type="button" className="tq-boton tq-boton--peligro !px-4" autoFocus onClick={() => void borrar()}>Sí, borrarlo</button>
          <button type="button" className="tq-boton tq-boton--secundario !px-4" onClick={() => setPaso('')}>No</button>
        </div>
      </li>
    );
  }
  const opcion = 'min-h-11 w-full rounded-lg px-3 text-left text-[15px] hover:bg-fondo';
  return (
    <li
      ref={caja}
      className="tq-chats__fila"
      onKeyDown={(e) => {
        // En el móvil, Esc cierra solo esto y no el menú entero.
        if (e.key === 'Escape' && menu) {
          e.stopPropagation();
          setMenu(null);
          caja.current?.querySelector('button')?.focus();
        }
      }}
    >
      <a
        ref={enlace}
        href={`#/chat/${chat.id}`}
        aria-current={activo ? 'page' : undefined}
        title={chat.titulo}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          navegar(`chat/${chat.id}`);
        }}
      >
        <span>{chat.titulo}</span>
      </a>
      <button type="button" aria-label={`Opciones de ${chat.titulo}`} aria-expanded={menu !== null} className="tq-redondo" onClick={(e) => (menu ? setMenu(null) : abrirMenu(e.currentTarget))}>
        <Icono n="opciones" tam={18} />
      </button>
      {menu ? (
        <div style={menu} className="fixed z-50 w-40 rounded-bloque bg-blanco p-1 text-negro shadow-flotante [&_:focus-visible]:outline-negro">
          <button type="button" className={opcion} onClick={() => { setMenu(null); setPaso('editar'); }}>Renombrar</button>
          <button type="button" className={`${opcion} text-peligro`} onClick={() => { setMenu(null); setPaso('borrar'); }}>Borrar</button>
        </div>
      ) : null}
    </li>
  );
}

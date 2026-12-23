// =============================================================================
// Los chats, dentro del Asistente (PC-17; portal nuevo · N.2 y N.6, PC-25)
// =============================================================================
// El historial, la búsqueda y «Nuevo chat». En el ordenador, una columna a la
// izquierda de la conversación; en el móvil, se abren desde el reloj de la fila
// de arriba, en una tarjeta encima de la conversación.
//
//   · Agrupados por día: «Hoy», «Esta semana» y, después, el mes.
//   · La lupa abre la búsqueda ahí mismo: busca por el título, sin mirar
//     mayúsculas ni tildes, e Intro abre el primero.
//   · Con «…», un chat se renombra o se borra. Borrar lo quita del historial;
//     lo que se guardó desde él no se borra.
// =============================================================================

import { useEffect, useRef, useState } from 'react';

import { api, type ChatResumido } from './api';
import { useCerrarFuera } from './Marco';
import { Icono, ir } from '../ui';

export interface PropsChats {
  chats: ChatResumido[];
  chatId: string | null;
  nuevoChat: () => void;
  recargar: () => void;
}

/** La columna del ordenador. */
export function ColumnaChats(p: PropsChats) {
  const [buscando, setBuscando] = useState(false);
  return (
    <section aria-label="Tus chats" className="hidden w-[272px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-local px-3.5 py-7 md:flex">
      <div className="flex items-center justify-between pl-3">
        <h1 className="tq-titulo-tarjeta">Asistente</h1>
        <button type="button" aria-label="Buscar en tus chats" aria-expanded={buscando} className="tq-redondo hover:bg-local" onClick={() => setBuscando((b) => !b)}><Icono n={buscando ? 'cerrar' : 'buscar'} tam={18} /></button>
      </div>
      <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={p.nuevoChat}><Icono n="mas" />Nuevo chat</button>
      <ListaChats {...p} buscando={buscando} terminar={() => setBuscando(false)} />
    </section>
  );
}

/** En el móvil: la tarjeta que cuelga del reloj. */
export function TarjetaChats({ cerrar, ...p }: PropsChats & { cerrar: () => void }) {
  const caja = useRef<HTMLElement>(null);
  useCerrarFuera(true, caja, cerrar);
  return (
    <section ref={caja} aria-label="Tus chats" className="absolute inset-x-2 top-[68px] z-30 flex max-h-[70%] flex-col gap-4 overflow-y-auto rounded-tarjeta bg-blanco px-1 py-4 shadow-flotante">
      <ListaChats {...p} buscando={p.chats.length > 0} sinFoco terminar={cerrar} />
    </section>
  );
}

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** «Hoy», «Esta semana» y luego el mes: «Diciembre», o «Diciembre de 2025» si hace más de once meses. */
export function grupoDe(iso: string, ahora = new Date()): string {
  const d = new Date(iso);
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  if (dia(d) >= dia(ahora)) return 'Hoy';
  const lunes = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ((ahora.getDay() + 6) % 7));
  if (dia(d) >= lunes.getTime()) return 'Esta semana';
  const mes = d.toLocaleDateString('es-ES', { month: 'long', ...((ahora.getFullYear() - d.getFullYear()) * 12 + ahora.getMonth() - d.getMonth() < 12 ? {} : { year: 'numeric' }) });
  return mes.charAt(0).toUpperCase() + mes.slice(1);
}

function ListaChats({ chats, chatId, recargar, buscando, sinFoco, terminar }: PropsChats & { buscando: boolean; sinFoco?: boolean; terminar: () => void }) {
  const [busqueda, setBusqueda] = useState('');
  useEffect(() => {
    if (!buscando) setBusqueda('');
  }, [buscando]);
  const buscado = plano(busqueda.trim());
  const encontrados = buscado ? chats.filter((c) => plano(c.titulo).includes(buscado)) : chats;
  const grupos: [string, ChatResumido[]][] = [];
  for (const c of encontrados) {
    const g = grupoDe(c.actualizado);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.[0] === g) ultimo[1].push(c);
    else grupos.push([g, [c]]);
  }
  return (
    <>
      {buscando ? (
        <div className="px-2">
          <input
            type="search"
            className="campo"
            aria-label="Buscar por el título"
            placeholder="Buscar"
            autoFocus={!sinFoco}
            enterKeyHint="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !sinFoco) terminar();
              if (e.key === 'Enter' && encontrados[0]) {
                ir(`chat/${encontrados[0].id}`);
                terminar();
              }
            }}
          />
        </div>
      ) : null}
      {chats.length === 0 ? <p className="px-3 text-suave">Todavía no hay chats.</p> : null}
      {chats.length > 0 && encontrados.length === 0 ? <p className="px-3 text-suave" role="status">Ningún chat con «{busqueda.trim()}».</p> : null}
      {grupos.map(([nombre, lista]) => (
        <div key={nombre}>
          <h2 className="!mb-1 px-3 text-[13px] font-medium text-suave">{nombre}</h2>
          <ul aria-label={`Chats: ${nombre}`}>
            {lista.map((c) => <FilaChat key={c.id} chat={c} activo={c.id === chatId} recargar={recargar} />)}
          </ul>
        </div>
      ))}
    </>
  );
}

/** Un chat del historial; con «…» se renombra o se borra (PC-17). */
function FilaChat({ chat, activo, recargar }: { chat: ChatResumido; activo: boolean; recargar: () => void }) {
  const [menu, setMenu] = useState(false);
  const [paso, setPaso] = useState<'' | 'editar' | 'borrar'>('');
  const [titulo, setTitulo] = useState(chat.titulo);
  const caja = useRef<HTMLLIElement>(null);
  useCerrarFuera(menu, caja, () => setMenu(false));
  const renombrar = async () => {
    setPaso('');
    if (titulo.trim() && titulo.trim() !== chat.titulo) await api('PUT', `chats/${chat.id}`, { titulo: titulo.trim() }).catch(() => undefined);
    recargar();
  };
  const borrar = async () => {
    await api('DELETE', `chats/${chat.id}`).catch(() => undefined);
    if (activo) ir('asistente');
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
      <li role="alertdialog" aria-label="Borrar el chat" className="tq-hundido my-1 !bg-local">
        <p><strong>¿Borrar «{chat.titulo}»?</strong> Lo que se guardó desde él no se borra.</p>
        <div className="tq-acciones mt-3">
          <button type="button" className="tq-boton tq-boton--peligro" autoFocus onClick={() => void borrar()}>Sí, borrarlo</button>
          <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setPaso('')}>No</button>
        </div>
      </li>
    );
  }
  const opcion = 'min-h-11 w-full rounded-lg px-3 text-left hover:bg-fondo';
  return (
    <li ref={caja} className={`group relative flex items-center rounded-campo ${activo ? 'bg-local' : 'hover:bg-local'}`}>
      <a href={`#/chat/${chat.id}`} aria-current={activo ? 'page' : undefined} className={`min-w-0 flex-1 truncate py-2.5 pl-3 text-[15px] no-underline ${activo ? 'font-semibold' : ''}`} title={chat.titulo}>{chat.titulo}</a>
      <button
        type="button"
        aria-label={`Opciones de ${chat.titulo}`}
        aria-expanded={menu}
        className={`tq-redondo ${menu ? '' : 'md:absolute md:right-0 md:bg-local md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100'}`}
        onClick={() => setMenu((m) => !m)}
      >
        <Icono n="opciones" tam={18} />
      </button>
      {menu ? (
        <div className="absolute right-0 top-full z-20 w-40 rounded-bloque bg-blanco p-1 shadow-flotante">
          <button type="button" className={opcion} onClick={() => { setMenu(false); setPaso('editar'); }}>Renombrar</button>
          <button type="button" className={`${opcion} text-peligro`} onClick={() => { setMenu(false); setPaso('borrar'); }}>Borrar</button>
        </div>
      ) : null}
    </li>
  );
}

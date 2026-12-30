// =============================================================================
// Panel interno: marco, sesión y rutas (Fase 4 · 4.3)
// =============================================================================
//   #/                       negocios
//   #/consumo                consumo del mes (PI-11)
//   #/negocios/:id/:seccion  ficha · probar · conversaciones(/:cid) · derivaciones · agenda
// Sin sesión, solo "Entrar" (PI-01).
// =============================================================================

import { useEffect, useState } from 'react';

import { alCambiarSesion, salir, sesionGuardada, type Sesion } from './api';
import { Consumo } from './paginas/Consumo';
import { Entrar } from './paginas/Entrar';
import { NegocioPagina } from './paginas/Negocio';
import { Negocios } from './paginas/Negocios';
import { useRuta } from './ui';

export function App() {
  const [sesion, setSesion] = useState<Sesion | null>(sesionGuardada());
  useEffect(() => alCambiarSesion(setSesion), []);
  const ruta = useRuta();

  if (!sesion) return <div className="tq min-h-screen bg-fondo"><Entrar /></div>;

  const [primera, id, seccion, sub] = ruta;
  return (
    <div className="tq min-h-screen bg-fondo">
      <header className="sticky top-0 z-10 border-b border-linea bg-blanco/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <a href="#/" className="font-semibold no-underline">Recepcionista IA · Panel</a>
          <nav className="flex gap-4 text-sm text-suave">
            <a href="#/" className={primera !== 'consumo' ? 'text-negro font-semibold no-underline' : 'no-underline hover:underline'}>Negocios</a>
            <a href="#/consumo" className={primera === 'consumo' ? 'text-negro font-semibold no-underline' : 'no-underline hover:underline'}>Consumo</a>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-suave">
            <span className="hidden sm:inline">{sesion.email}</span>
            <button type="button" className="tq-boton tq-boton--secundario" onClick={salir}>Salir</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        {primera === 'consumo' ? <Consumo /> : primera === 'negocios' && id ? <NegocioPagina id={id} seccion={seccion ?? 'ficha'} sub={sub ?? null} /> : <Negocios />}
      </main>
    </div>
  );
}

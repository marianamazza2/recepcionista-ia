// Un negocio: cabecera con su estado y las secciones del panel.
//
// Fase 9 (PC-05): la ficha y la agenda son las MISMAS pantallas que ve el
// cliente en su portal. Aquí se les da la API del panel con
// <ProveedorNegocio>, con `ver: panel` (Mariana sí ve el tope, activa/pausa y
// la clave del widget). La pestaña "Portal" le enseña su portal tal cual.

import { api, type Negocio } from '../api';
import { ProveedorNegocio } from '../negocio-api';
import { Aviso, Cargando, EtiquetaEstado, useCarga, useMovil } from '../ui';
import { Invitacion } from './Invitacion';
import { Agenda, type PropsMarcoAgenda } from './Agenda';
import { Conversaciones, Derivaciones } from './Conversaciones';
import { Ficha } from './Ficha';
import { Privacidad } from './Privacidad';
import { Probar } from './Probar';

const SECCIONES = [
  ['ficha', 'Ficha'],
  ['agenda', 'Agenda'],
  ['probar', 'Probar el chat'],
  ['conversaciones', 'Conversaciones'],
  ['derivaciones', 'Derivaciones'],
  ['privacidad', 'Privacidad'],
  ['portal', 'Su portal'],
] as const;

export function NegocioPagina({ id, seccion, sub }: { id: string; seccion: string; sub: string | null }) {
  const { datos: n, error, poner, recargar } = useCarga(() => api<Negocio>('GET', `negocios/${id}`), [id]);
  if (error) return <Aviso error={error} />;
  if (!n) return <Cargando />;
  const partes = [seccion, sub];
  // PC-05: la ficha y la agenda del panel hablan con /api/admin/negocios/:id/…
  const apiDelPanel = {
    ver: 'panel' as const,
    pedir: <T,>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', camino: string, body?: unknown) =>
      api<T>(metodo, `negocios/${id}${camino ? `/${camino}` : ''}`, body),
  };
  return (
    <div className="space-y-6">
      <div>
        <a href="#/" className="text-sm text-suave hover:text-negro">← Negocios</a>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="font-titulo text-[28px] font-semibold tracking-tight">{n.nombre}</h1>
          <EtiquetaEstado estado={n.estado} />
          <span className="text-sm text-suave">{n.slug}</span>
        </div>
        <nav className="mt-4 flex flex-wrap gap-1 border-b border-linea">
          {SECCIONES.map(([clave, texto]) => (
            <a
              key={clave}
              href={`#/negocios/${id}/${clave}`}
              className={`-mb-px flex min-h-11 items-center border-b-2 px-3 no-underline ${partes[0] === clave ? 'border-negro font-medium text-negro' : 'border-transparent text-suave hover:text-negro'}`}
            >
              {texto}
            </a>
          ))}
        </nav>
      </div>
      <ProveedorNegocio valor={apiDelPanel}>
        {partes[0] === 'probar' ? (
          <Probar negocio={n} />
        ) : partes[0] === 'conversaciones' ? (
          <Conversaciones negocio={n} abierta={sub} />
        ) : partes[0] === 'derivaciones' ? (
          <Derivaciones negocio={n} onCambio={recargar} />
        ) : partes[0] === 'agenda' ? (
          <Agenda negocio={n} Marco={MarcoPanel} />
        ) : partes[0] === 'privacidad' ? (
          <Privacidad negocio={n} />
        ) : partes[0] === 'portal' ? (
          <Invitacion negocio={n} poner={poner} />
        ) : (
          <Ficha negocio={n} poner={poner} />
        )}
      </ProveedorNegocio>
    </div>
  );
}

/** El marco de las pantallas compartidas, en el panel. */
function MarcoPanel({ titulo, sub, acciones, accionesMovil, children }: PropsMarcoAgenda) {
  const movil = useMovil();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="tq-titulo-tarjeta">{titulo}</h2>
          {sub ? <p className="text-suave">{sub}</p> : null}
        </div>
        <div className="flex items-center">{movil ? accionesMovil : acciones}</div>
      </div>
      {children}
    </div>
  );
}

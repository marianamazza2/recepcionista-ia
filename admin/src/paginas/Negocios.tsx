// Lista de negocios con su estado y lo que falta (PI-03), y alta de uno nuevo.
// PC-13 (Fase 9): arriba, los clientes que acaban de terminar su alta por
// chat y todavía no has revisado.

import { useState, type FormEvent } from 'react';

import { api, type NegocioResumen } from '../api';
import { Aviso, Cargando, EtiquetaEstado, fechaHora, ir, useAccion, useCarga } from '../ui';

interface AltaTerminada {
  businessId: string;
  negocio: string;
  terminadaAt: string;
}

export function Negocios() {
  const { datos, error } = useCarga(() => api<NegocioResumen[]>('GET', 'negocios'), []);
  const altas = useCarga(() => api<AltaTerminada[]>('GET', 'altas'), []);
  const [nombre, setNombre] = useState('');
  const a = useAccion();

  const crear = (e: FormEvent) => {
    e.preventDefault();
    void a.hacer(async () => {
      const r = await api<{ id: string }>('POST', 'negocios', { nombre });
      ir(`negocios/${r.id}/ficha`);
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-titulo text-[28px] font-semibold tracking-tight">Negocios</h1>
        <p className="text-sm text-suave">Un negocio nuevo empieza en prueba y sin dominios: su chat no aparece en ninguna web hasta que lo actives.</p>
      </div>
      {altas.datos && altas.datos.length > 0 ? (
        <div role="status" className="tq-hundido">
          <p className="font-semibold">{altas.datos.length === 1 ? 'Un cliente ha terminado su alta' : `${altas.datos.length} clientes han terminado su alta`}</p>
          <ul className="mt-2 space-y-1">
            {altas.datos.map((x) => (
              <li key={x.businessId}>
                <a className="underline hover:no-underline" href={`#/negocios/${x.businessId}/portal`}>{x.negocio}</a>
                <span className="ml-2">terminó el {fechaHora(x.terminadaAt)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2">Revisa su configuración y actívalo.</p>
        </div>
      ) : null}
      <form onSubmit={crear} className="tq-tarjeta flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <label className="etiqueta" htmlFor="nuevo">Dar de alta un negocio</label>
          <input id="nuevo" className="campo" placeholder="Nombre del negocio" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <button className="tq-boton" disabled={a.ocupado}>Crear</button>
        <div className="w-full"><Aviso error={a.error} /></div>
      </form>
      {error ? <Aviso error={error} /> : !datos ? <Cargando /> : (
        <ul className="divide-y divide-linea overflow-hidden rounded-tarjeta bg-blanco">
          {datos.map((n) => (
            <li key={n.id}>
              <a href={`#/negocios/${n.id}/ficha`} className="flex flex-wrap items-center gap-3 px-4 py-3 no-underline hover:bg-fondo">
                <span className="font-medium">{n.nombre}</span>
                <EtiquetaEstado estado={n.estado} />
                {n.derivacionesPendientes > 0 ? (
                  <span className="font-semibold text-peligro">{n.derivacionesPendientes} {n.derivacionesPendientes > 1 ? 'derivaciones pendientes' : 'derivación pendiente'}</span>
                ) : null}
                <span className="ml-auto text-sm text-suave">
                  {n.loQueFalta.length ? `Falta: ${n.loQueFalta.map((f) => f.texto).join(' · ')}` : 'Completo'}
                </span>
              </a>
            </li>
          ))}
          {datos.length === 0 ? <li className="px-4 py-6 text-sm text-suave">Todavía no hay negocios.</li> : null}
        </ul>
      )}
    </div>
  );
}

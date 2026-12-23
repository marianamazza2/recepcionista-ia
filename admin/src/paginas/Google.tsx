// =============================================================================
// Google Calendar del negocio (Fase 7) — una sección de la ficha compartida
// =============================================================================
// LA MISMA sección en el panel y en el portal (PC-05), con las mismas rutas
// (src/api/admin/negocio.ts · google/…). Lo único que cambia con `ver`:
//
//   · 'portal': el negocio conecta su cuenta (PG-04: solo él, con su Google);
//     al volver de Google la dirección trae ?google=conectado|cancelado|caducado|error
//     y aquí se dice qué pasó y se limpia la dirección.
//   · 'panel': Mariana ve el estado, el último error y la cola, puede
//     sincronizar ahora y desconectar, pero no conectar (no es su cuenta).
//
// Antes de conectar y mientras está conectado se explica PG-11: cambiar una
// entrada en Google avisa a la clienta. Lo que manda es la agenda de Tiqsi;
// Google la refleja y desde Google solo vuelven borrar (cancela) y mover o
// cambiar la duración (PG-06, PG-10).
//
// Avisos: lo que no se pudo aplicar desde Google (no_cabe), una cita que pisa
// algo ocupado (ocupado_encima), la desconexión (permiso retirado o
// calendario borrado) y la pregunta de los borrados en masa (PG-06), con sus
// dos botones.
// =============================================================================

import { useEffect, useState } from 'react';

import type { EstadoGoogle, Negocio } from '../api';
import { Casilla, Nota, Pie, Pregunta, Seccion } from '../ficha/comun';
import { resumenGoogle } from '../ficha/resumen';
import { useApiNegocio } from '../negocio-api';
import { Aviso, Cargando, fechaHora, useAccion } from '../ui';

const MOTIVO: Record<NonNullable<EstadoGoogle['desconexion']>, { panel: string; portal: string }> = {
  negocio: { panel: 'La desconectó el negocio.', portal: 'La desconectaste tú.' },
  mariana: { panel: 'La desconectaste tú (MAZZMKT).', portal: 'La desconectó MAZZMKT.' },
  permiso: { panel: 'Se retiró el permiso desde la cuenta de Google.', portal: 'Se retiró el permiso desde tu cuenta de Google.' },
  calendario_borrado: { panel: 'Se borró el calendario de Tiqsi en Google.', portal: 'Se borró el calendario de Tiqsi en tu Google.' },
};

const VUELTA: Record<string, { ok?: string; error?: string }> = {
  conectado: { ok: 'Conectado. Tus citas se están copiando a tu Google Calendar.' },
  cancelado: { error: 'No se ha conectado: cancelaste en Google.' },
  caducado: { error: 'Tardaste demasiado en Google; vuelve a pulsar Conectar.' },
  error: { error: 'No se ha podido conectar con Google. Vuelve a intentarlo; si sigue fallando, habla con MAZZMKT.' },
};

/** Lee y quita ?google=… de la dirección (la vuelta de Google al portal). */
function leerVuelta(): string | null {
  const url = new URL(window.location.href);
  const v = url.searchParams.get('google');
  if (v === null) return null;
  url.searchParams.delete('google');
  window.history.replaceState(null, '', url.toString());
  return v;
}

export function GoogleCalendar({ negocio: n }: { negocio: Negocio }) {
  const { pedir, ver } = useApiNegocio();
  const [g, setG] = useState<EstadoGoogle | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [vuelta] = useState(() => (ver === 'portal' ? leerVuelta() : null));
  const [seguro, setSeguro] = useState<'borrados' | 'desconectar' | null>(null);
  const a = useAccion();

  useEffect(() => {
    void pedir<EstadoGoogle>('GET', 'google').then(setG, () => setErrorCarga('No se ha podido leer el estado de Google Calendar.'));
  }, [n.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (vuelta) document.getElementById('google')?.scrollIntoView();
  }, [vuelta]);

  const tu = ver === 'portal';
  const conectar = () =>
    void a.hacer(async () => {
      const { url } = await pedir<{ url: string }>('POST', 'google/conectar');
      window.location.assign(url);
    }, 'Abriendo Google…');
  const accion = (metodo: 'POST' | 'PUT', camino: string, body: unknown, ok: string) => void a.hacer(async () => setG(await pedir<EstadoGoogle>(metodo, camino, body)), ok);

  const v = vuelta ? VUELTA[vuelta] : undefined;

  const cerrarY = (f: () => void) => () => {
    setSeguro(null);
    f();
  };

  return (
    <Seccion
      id="google"
      titulo="Google Calendar"
      resumen={resumenGoogle(g)}
      ayuda={tu ? 'Tus citas de Tiqsi, copiadas en un calendario propio de tu Google.' : 'Las citas de Tiqsi, copiadas en el Google Calendar del negocio. Lo conecta el negocio desde su portal, con su cuenta.'}
    >
      <div className="flex flex-col gap-3.5">
        {v ? <Aviso error={v.error ?? null} ok={v.ok ?? null} /> : null}
        {errorCarga ? <Aviso error={errorCarga} /> : null}
        {!g && !errorCarga ? <Cargando /> : null}
        {g ? (
          <>
            {g.disponible ? null : <p className="text-suave">Google Calendar todavía no está disponible.</p>}
            {/* PG-11: siempre a la vista, antes de conectar y mientras está conectado. */}
            <p className="tq-hundido">{g.aviso}</p>
            {tu && g.estado === 'sin_conectar' ? null : (
              <p>
                <strong className="font-semibold">{g.estado === 'conectada' ? 'Conectado' : g.estado === 'desconectada' ? 'Desconectado' : 'Sin conectar'}</strong>
                {g.estado === 'conectada' && g.calendario ? `, calendario «${g.calendario}»` : ''}
                {g.estado === 'conectada' && g.conectadaAt && !tu ? `, desde el ${fechaHora(g.conectadaAt)}` : ''}
                {g.estado === 'desconectada' && g.desconexion ? `. ${MOTIVO[g.desconexion][ver]}` : ''}
              </p>
            )}

            {g.borradosEnEspera.length > 0 ? (
              <div role="alert" className="tq-hundido">
                <p className="font-semibold">Se han borrado {g.borradosEnEspera.length} citas en Google en pocos minutos. Antes de cancelarlas, ¿{tu ? 'lo has hecho' : 'ha sido'} a propósito?</p>
                <ul className="my-2">{g.borradosEnEspera.map((b) => <li key={b.id}>{b.cuando}: {b.servicio} con {b.profesional}</li>)}</ul>
                <div className="tq-acciones mt-3">
                  <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => setSeguro('borrados')}>Sí, cancelarlas</button>
                  <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado} onClick={() => accion('POST', 'google/borrados', { cancelar: false }, 'No se cancela ninguna: vuelven a aparecer en Google.')}>No, devolverlas a Google</button>
                </div>
              </div>
            ) : null}
            {seguro === 'borrados' ? (
              <Pregunta
                nombre="Cancelar las citas borradas"
                botones={
                  <>
                    <button type="button" className="tq-boton tq-boton--peligro" onClick={cerrarY(() => accion('POST', 'google/borrados', { cancelar: true }, 'Citas canceladas. A las clientas les llega el aviso.'))}>Cancelarlas todas</button>
                    <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setSeguro(null)}>No</button>
                  </>
                }
              >
                <p>Se cancelan todas y a cada clienta con email le llega el aviso. ¿Seguro?</p>
              </Pregunta>
            ) : null}

            {g.avisos.filter((x) => x.tipo !== 'borrados_en_masa').map((x) => (
              <Nota key={x.id}>
                <p>{x.texto}</p>
                <p className="text-sm text-suave">{fechaHora(x.creado)}</p>
                <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => accion('POST', `google/avisos/${x.id}/visto`, undefined, 'Hecho')}>Visto</button>
              </Nota>
            ))}

            {g.estado === 'conectada' ? (
              <div>
                <Casilla
                  marcada={g.bloquearOcupado}
                  disabled={a.ocupado}
                  cambiar={(activo) => accion('PUT', 'google/ocupado', { activo }, activo ? 'Hecho. Lo ocupado en Google deja de ofrecerse.' : 'Hecho. Lo ocupado en Google vuelve a ofrecerse.')}
                >
                  No ofrecer las horas que {tu ? 'tengas' : 'tenga'} ocupadas en Google
                </Casilla>
                <p className="text-suave">Tiqsi no ve los títulos, y lo de todo el día no cuenta.</p>
              </div>
            ) : null}

            {ver === 'panel' && g.estado !== 'sin_conectar' ? (
              <dl className="tq-datos">
                <div><dt>Última lectura</dt><dd>{g.sincronizadaAt ? fechaHora(g.sincronizadaAt) : 'Ninguna'}</dd></div>
                <div><dt>Cola</dt><dd>{g.cola?.pendientes ?? 0} pendientes{g.cola?.atascadas ? `, ${g.cola.atascadas} atascadas` : ''}</dd></div>
                <div><dt>Último error</dt><dd>{g.ultimoError ? `${g.ultimoError.texto} (${fechaHora(g.ultimoError.cuando)})` : 'Ninguno'}</dd></div>
              </dl>
            ) : null}
            {!tu && g.estado !== 'conectada' ? <p className="text-suave">Lo conecta el negocio desde su portal, con su cuenta de Google (PG-04).</p> : null}

            {seguro === 'desconectar' ? (
              <Pregunta
                nombre="Desconectar Google Calendar"
                botones={
                  <>
                    <button type="button" className="tq-boton" onClick={cerrarY(() => accion('POST', 'google/desconectar', undefined, 'Desconectado. Lo que ya estaba en Google se queda ahí.'))}>Sí, desconectar</button>
                    <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setSeguro(null)}>No</button>
                  </>
                }
              >
                <p>Se deja de copiar {tu ? 'tus' : 'sus'} citas a Google. Lo que ya está allí se queda. ¿Desconectar?</p>
              </Pregunta>
            ) : null}
            <div className="-mt-3.5">
              <Pie a={a}>
                {tu && g.estado !== 'conectada' ? <button type="button" className="tq-boton" disabled={a.ocupado || !g.disponible} onClick={conectar}>{g.estado === 'desconectada' ? 'Volver a conectar Google Calendar' : 'Conectar Google Calendar'}</button> : null}
                {g.estado === 'conectada' ? <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado} onClick={() => accion('POST', 'google/sincronizar', undefined, 'Sincronizado')}>Sincronizar ahora</button> : null}
                {g.estado === 'conectada' && !seguro ? <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => setSeguro('desconectar')}>Desconectar</button> : null}
              </Pie>
            </div>
          </>
        ) : null}
      </div>
    </Seccion>
  );
}

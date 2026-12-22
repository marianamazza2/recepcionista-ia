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
import { useApiNegocio } from '../negocio-api';
import { Aviso, Bloque, fechaHora, useAccion } from '../ui';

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

  return (
    <Bloque
      id="google"
      titulo="Google Calendar"
      ayuda={
        tu
          ? 'Tus citas de Tiqsi, copiadas en tu Google Calendar, en un calendario propio. Lo que manda es la agenda de Tiqsi.'
          : 'Las citas de Tiqsi copiadas en el Google Calendar del negocio. Lo conecta el negocio desde su portal, con su cuenta.'
      }
    >
      {v ? <Aviso error={v.error ?? null} ok={v.ok ?? null} /> : null}
      {errorCarga ? <Aviso error={errorCarga} /> : null}
      {!g && !errorCarga ? <p className="text-sm text-slate-500">Cargando…</p> : null}
      {g ? (
        <div className="space-y-4">
          {!g.disponible ? (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">Google Calendar todavía no está disponible en este servidor.</p>
          ) : null}

          <p className="text-sm">
            {g.estado === 'conectada' ? (
              <>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900">Conectado</span>{' '}
                {g.calendario ? <>Calendario «{g.calendario}»</> : null}
                {g.conectadaAt ? <span className="text-slate-500"> · desde el {fechaHora(g.conectadaAt)}</span> : null}
              </>
            ) : g.estado === 'desconectada' ? (
              <>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Desconectado</span>{' '}
                {g.desconexion ? MOTIVO[g.desconexion][ver] : null}
              </>
            ) : (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Sin conectar</span>
            )}
          </p>

          {/* PG-11: siempre a la vista, antes de conectar y mientras está conectado. */}
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{g.aviso}</p>

          {g.borradosEnEspera.length > 0 ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <p className="font-medium">
                {tu ? 'Se han borrado' : 'Se borraron'} {g.borradosEnEspera.length} citas en Google en pocos minutos. Antes de cancelarlas, ¿{tu ? 'lo hiciste a propósito' : 'fue a propósito'}?
              </p>
              <ul className="mt-2 list-disc pl-5">
                {g.borradosEnEspera.map((b) => (
                  <li key={b.id}>{b.cuando} · {b.servicio} con {b.profesional}</li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="boton-peligro"
                  disabled={a.ocupado}
                  onClick={() => confirm('Se cancelan todas y a cada clienta con email le llega el aviso. ¿Seguro?') && accion('POST', 'google/borrados', { cancelar: true }, 'Citas canceladas. Les llega el aviso a las clientas.')}
                >
                  Sí, cancelarlas
                </button>
                <button type="button" className="boton-suave" disabled={a.ocupado} onClick={() => accion('POST', 'google/borrados', { cancelar: false }, 'No se cancela ninguna: vuelven a aparecer en Google.')}>
                  No, devolverlas a Google
                </button>
              </div>
            </div>
          ) : null}

          {g.avisos.filter((x) => x.tipo !== 'borrados_en_masa').length > 0 ? (
            <ul className="space-y-2">
              {g.avisos
                .filter((x) => x.tipo !== 'borrados_en_masa')
                .map((x) => (
                  <li key={x.id} className="flex items-start gap-3 rounded-md bg-slate-50 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      {x.texto} <span className="text-xs text-slate-400">· {fechaHora(x.creado)}</span>
                    </span>
                    <button type="button" className="boton-suave ml-auto py-1 text-xs" disabled={a.ocupado} onClick={() => accion('POST', `google/avisos/${x.id}/visto`, undefined, 'Hecho.')}>
                      Visto
                    </button>
                  </li>
                ))}
            </ul>
          ) : null}

          {g.estado === 'conectada' ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={g.bloquearOcupado}
                disabled={a.ocupado}
                onChange={(e) =>
                  accion(
                    'PUT',
                    'google/ocupado',
                    { activo: e.target.checked },
                    e.target.checked ? 'Hecho. Lo ocupado en Google deja de ofrecerse a las clientas.' : 'Hecho. Lo ocupado en Google vuelve a ofrecerse.',
                  )
                }
              />
              <span>
                No ofrecer a las clientas las horas que {tu ? 'tienes' : 'tiene'} ocupadas en {tu ? 'tu' : 'su'} Google Calendar
                <span className="block text-xs text-slate-500">
                  Se mira lo ocupado de {tu ? 'tu' : 'su'} calendario principal (sin ver los títulos); lo de todo el día no cuenta. En la agenda sale rayado. Tú puedes cargar una cita a mano encima.
                </span>
              </span>
            </label>
          ) : null}

          {ver === 'panel' && g.estado !== 'sin_conectar' ? (
            <dl className="grid gap-1 text-xs text-slate-500 sm:grid-cols-[10rem_1fr]">
              <dt>Última lectura de Google</dt>
              <dd>{g.sincronizadaAt ? fechaHora(g.sincronizadaAt) : '—'}</dd>
              <dt>Cola</dt>
              <dd>
                {g.cola?.pendientes ?? 0} pendientes{g.cola?.atascadas ? ` · ${g.cola.atascadas} atascadas` : ''}
              </dd>
              <dt>Último error</dt>
              <dd>{g.ultimoError ? `${g.ultimoError.texto} (${fechaHora(g.ultimoError.cuando)})` : 'Ninguno'}</dd>
            </dl>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {tu && g.estado !== 'conectada' ? (
              <button type="button" className="boton" disabled={a.ocupado || !g.disponible} onClick={conectar}>
                {g.estado === 'desconectada' ? 'Volver a conectar Google Calendar' : 'Conectar Google Calendar'}
              </button>
            ) : null}
            {g.estado === 'conectada' ? (
              <>
                <button type="button" className="boton-suave" disabled={a.ocupado} onClick={() => accion('POST', 'google/sincronizar', undefined, 'Sincronizado.')}>
                  Sincronizar ahora
                </button>
                <button
                  type="button"
                  className="boton-peligro"
                  disabled={a.ocupado}
                  onClick={() =>
                    confirm(
                      tu
                        ? 'Se deja de copiar tus citas a Google. Lo que ya está en tu Google se queda ahí. ¿Desconectar?'
                        : 'Se deja de copiar sus citas a Google y se retira el permiso. Lo que ya está en su Google se queda. ¿Desconectar?',
                    ) && accion('POST', 'google/desconectar', undefined, 'Desconectado. Lo que ya estaba en Google se queda ahí.')
                  }
                >
                  Desconectar
                </button>
              </>
            ) : null}
          </div>
          {!tu && g.estado !== 'conectada' ? <p className="text-xs text-slate-500">Lo conecta el negocio desde su portal, con su cuenta de Google (PG-04).</p> : null}
          <Aviso error={a.error} ok={a.ok} />
        </div>
      ) : null}
    </Bloque>
  );
}

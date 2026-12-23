// =============================================================================
// Privacidad de un negocio (RGPD · R.2, R.3 y R.6)
// =============================================================================
// LA MISMA pantalla en el panel y en el portal (PC-05), con las mismas rutas
// (src/api/admin/negocio.ts · privacidad y clientas/…):
//
//   · una clienta pide sus datos o que la borren: buscarla, descargar su
//     archivo y borrarla. Con citas por venir se avisa antes y, si se confirma,
//     se cancelan con su email (PL-10);
//   · quién de MAZZMKT ha leído conversaciones (PL-05, PL-09);
//   · qué se ha borrado, sin datos de nadie (PL-06);
//   · el contrato (PL-01): aquí solo se ve. Lo pone Mariana en la ficha.
// =============================================================================

import { useState, type FormEvent } from 'react';

import { ErrorApi, type CitaPorVenir, type ClientaEncontrada, type Negocio, type PrivacidadNegocio } from '../api';
import { useApiNegocio } from '../negocio-api';
import { Aviso, Bloque, Cargando, fechaCorta, fechaHora, mensajeDe, useCarga } from '../ui';

export function Privacidad({ negocio: n }: { negocio: Negocio }) {
  const { pedir } = useApiNegocio();
  const { datos, error, recargar } = useCarga(() => pedir<PrivacidadNegocio>('GET', 'privacidad'), [n.id]);
  if (error) return <Aviso error={error} />;
  if (!datos) return <Cargando />;
  return (
    <div className="space-y-6">
      <Clientas alBorrar={recargar} />
      <Accesos negocio={n} datos={datos} />
      <Bloque titulo="Clientas borradas" ayuda="Queda apuntado que se hizo, sin ningún dato de la clienta.">
        {datos.borrados.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no se ha borrado a ninguna.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" aria-label="Clientas borradas">
            {datos.borrados.map((b) => (
              <li key={b.id} className="py-2">
                {fechaHora(b.cuando, n.timezone)} · {b.origen === 'portal' ? 'desde el portal' : 'por MAZZMKT'}{b.hechoPor && b.hechoPor !== 'MAZZMKT' ? ` (${b.hechoPor})` : ''}
              </li>
            ))}
          </ul>
        )}
      </Bloque>
      <Bloque titulo="Contrato de protección de datos">
        <p className="text-sm">{datos.contratoFirmadoEl ? `Firmado el ${fechaCorta(datos.contratoFirmadoEl)}.` : 'Todavía no está firmado. Lo gestiona MAZZMKT.'}</p>
      </Bloque>
    </div>
  );
}

function Accesos({ negocio: n, datos }: { negocio: Negocio; datos: PrivacidadNegocio }) {
  const { ver } = useApiNegocio();
  return (
    <Bloque
      titulo="Quién ha leído conversaciones"
      ayuda={
        ver === 'portal'
          ? 'Cada vez que alguien de MAZZMKT abre una conversación de tus clientas para ayudarte, queda apuntado aquí. Se guarda un año y nadie lo puede cambiar.'
          : 'Lo mismo que ve el negocio en su portal. Se guarda un año y nadie lo puede cambiar.'
      }
    >
      {datos.accesos.length === 0 ? (
        <p className="text-sm text-slate-500">Nadie de MAZZMKT ha leído ninguna.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" aria-label="Accesos a conversaciones">
              <thead className="text-xs text-slate-500">
                <tr><th className="py-1 pr-4 font-medium">Cuándo</th><th className="py-1 pr-4 font-medium">Quién</th><th className="py-1 font-medium">Qué conversación</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {datos.accesos.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap py-2 pr-4">{fechaHora(a.cuando, n.timezone)}</td>
                    <td className="py-2 pr-4">{a.persona}{a.motivo ? <span className="block text-xs text-slate-500">Motivo: {a.motivo}</span> : null}</td>
                    <td className="py-2">
                      {a.conversacion.clienta ?? 'Sin identificar'} <span className="text-slate-500">· del {fechaHora(a.conversacion.empezo, n.timezone)}{a.conversacion.prueba ? ' · prueba' : ''}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {datos.totalAccesos > datos.accesos.length ? <p className="mt-2 text-xs text-slate-500">Se ven los últimos {datos.accesos.length} de {datos.totalAccesos}.</p> : null}
        </>
      )}
    </Bloque>
  );
}

function Clientas({ alBorrar }: { alBorrar: () => void }) {
  const { pedir } = useApiNegocio();
  const [texto, setTexto] = useState('');
  const [lista, setLista] = useState<ClientaEncontrada[] | null>(null);
  const [porBorrar, setPorBorrar] = useState<ClientaEncontrada | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const hacer = async (f: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    setOk(null);
    try {
      await f();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setOcupado(false);
    }
  };
  const buscar = async () => setLista((await pedir<{ clientas: ClientaEncontrada[] }>('POST', 'clientas/buscar', { texto })).clientas);

  const descargar = (c: ClientaEncontrada) =>
    hacer(async () => {
      const d = await pedir<{ archivo: string; html: string }>('GET', `clientas/${c.id}/datos`);
      const url = URL.createObjectURL(new Blob([d.html], { type: 'text/html;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = d.archivo;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setOk('Descargado. Dale el archivo solo a ella: lleva todos sus datos.');
    });

  const borrar = (c: ClientaEncontrada) =>
    hacer(async () => {
      try {
        const r = await pedir<{ yaBorrada: boolean; canceladas: number }>('POST', `clientas/${c.id}/borrar`, { citas: c.porVenir.length > 0 ? 'cancelar' : 'preguntar' });
        setPorBorrar(null);
        await buscar();
        alBorrar();
        setOk(r.yaBorrada ? 'Ya estaba borrada.' : r.canceladas > 0 ? `Borrada. Se ${r.canceladas === 1 ? 'ha cancelado su cita' : `han cancelado sus ${r.canceladas} citas`}.` : 'Borrada.');
      } catch (e) {
        // PL-10: reservó desde que se buscó. Se enseñan sus citas de ahora y se vuelve a preguntar.
        if (e instanceof ErrorApi && e.datos.error === 'citas_por_venir') setPorBorrar({ ...c, porVenir: e.datos.citas as CitaPorVenir[] });
        // Sus citas ya están canceladas: la ficha se vuelve a leer.
        else if (e instanceof ErrorApi && e.datos.error === 'aviso_no_enviado') {
          setPorBorrar(null);
          await buscar();
        }
        throw e;
      }
    });

  return (
    <Bloque titulo="Una clienta pide sus datos" ayuda="Si una clienta te pide una copia de sus datos o que la borres, búscala aquí. Tienes un mes para responderle.">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setPorBorrar(null);
          void hacer(buscar);
        }}
      >
        <label className="block min-w-0 flex-1 basis-64">
          <span className="etiqueta">Su nombre, su email o su teléfono</span>
          <input className="campo" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
        </label>
        <button type="submit" className="boton" disabled={ocupado || texto.trim().length < 2}>Buscar</button>
      </form>
      {lista && lista.length === 0 && !ok ? <p className="mt-4 text-sm text-slate-500">No hay ninguna clienta con eso.</p> : null}
      {lista && lista.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100" aria-label="Clientas encontradas">
          {lista.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-medium">{c.nombre ?? 'Sin nombre'}</p>
                <p className="break-words text-slate-500">{c.telefono}{c.email ? ` · ${c.email}` : ''} · {c.citas === 1 ? '1 cita' : `${c.citas} citas`}</p>
              </div>
              <button type="button" className="boton-suave" disabled={ocupado} onClick={() => void descargar(c)}>Descargar sus datos</button>
              <button type="button" className="boton-peligro" disabled={ocupado} onClick={() => { setError(null); setOk(null); setPorBorrar(c); }}>Borrar a esta clienta</button>
              {porBorrar?.id === c.id ? <Confirmar clienta={porBorrar} ocupado={ocupado} borrar={() => void borrar(porBorrar)} cerrar={() => setPorBorrar(null)} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {lista && lista.length >= 20 ? <p className="mt-2 text-xs text-slate-500">Se ven las 20 primeras: escribe algo más para afinar.</p> : null}
      <Aviso error={error} ok={ok} />
    </Bloque>
  );
}

function Confirmar({ clienta: c, ocupado, borrar, cerrar }: { clienta: ClientaEncontrada; ocupado: boolean; borrar: () => void; cerrar: () => void }) {
  const una = c.porVenir.length === 1;
  return (
    <div role="alertdialog" aria-label={`Borrar a ${c.nombre ?? 'esta clienta'}`} className="basis-full rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-950">
      <p className="font-semibold">¿Borrar a {c.nombre ?? 'esta clienta'}?</p>
      {c.porVenir.length > 0 ? (
        <div className="mt-2">
          <p>{una ? 'Tiene una cita por venir. Si la borras, se cancelará' : `Tiene ${c.porVenir.length} citas por venir. Si la borras, se cancelarán`}{c.email ? ' y le llegará un email para avisarla.' : '. No tiene email, así que no le llegará ningún aviso: llámala antes.'}</p>
          <ul className="mt-1 list-disc pl-5">
            {c.porVenir.map((x) => <li key={x.id}>{fechaCorta(x.fecha)} a las {x.hora}: {x.servicio} con {x.profesional}</li>)}
          </ul>
        </div>
      ) : null}
      <p className="mt-2">Se borran su nombre, su teléfono, su email, lo que escribió en el chat y los emails que le mandamos. Sus citas pasadas se quedan en tu agenda, sin nombre. No se puede deshacer.</p>
      <p className="mt-1 text-xs">Las copias de seguridad la conservan unos días más, hasta que se renuevan.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="boton-peligro" disabled={ocupado} onClick={borrar}>{c.porVenir.length === 0 ? 'Sí, borrarla' : una ? 'Cancelar su cita y borrarla' : 'Cancelar sus citas y borrarla'}</button>
        <button type="button" className="boton-suave" disabled={ocupado} onClick={cerrar}>No borrar</button>
      </div>
    </div>
  );
}

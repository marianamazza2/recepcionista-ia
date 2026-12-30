// =============================================================================
// El chat del portal (Fase 9 · 9.3 y 9.5; aspecto de la Fase 9b · PC-17, PC-19)
// =============================================================================
// Se ve como los chats de IA que todo el mundo conoce (decisión de Mariana,
// 20/11/2026):
//
//   · Un chat sin mensajes es una pregunta («¿Qué quieres cambiar?»; en el
//     alta, «Cuéntame tu negocio»), la caja para escribir y cuatro tarjetas que
//     se tocan (PC-19; portal nuevo · N.6). El saludo está ahora en el Inicio.
//     En el móvil, la caja abajo del todo y las tarjetas justo encima.
//   · En cuanto escribe, la conversación ocupa el centro y la caja baja al
//     pie.
//   · El primer mensaje abre el chat en el servidor (PC-17) y avisa a quien
//     lo contiene para que aparezca en el historial con su título.
//
// Los botones del resumen (N.6): «Sí, guardar» y «Cambiar algo» mandan un
// mensaje por el mismo camino que si lo escribiera, con el id del resumen. Solo
// salen en el último resumen sin contestar; si aun así era antiguo (otra
// pestaña), el servidor lo dice y aquí se vuelve a leer la conversación.
//
// PC-21 (21/11/2026): el «+» de la caja adjunta fotos y PDF, como ChatGPT.
// También se pueden arrastrar a la caja o pegar. Se suben en cuanto se
// eligen (las fotos, achicadas: adjuntar.ts) y van con el mensaje por su id.
// Debajo del «+», el aviso: nada de datos de clientas.
//
// El resumen de cada sección (PC-03) lo dibuja esta pantalla, no el modelo: la
// respuesta trae los datos (título, líneas y, si hace falta, una tabla) y aquí
// se pintan siempre igual. Se ve como texto: React escapa, así que lo que
// escriba el cliente nunca se interpreta como HTML.
// =============================================================================

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';

import { ArchivoNoValido, MAX_ADJUNTOS, prepararArchivo } from './adjuntar';
import { api, subirAdjunto, urlDeAdjunto, type AdjuntoChat, type MensajeChat, type RespuestaChat, type Resumen } from './api';
import { PEDIDOS, type Pedido } from './pedir';
import { Aviso, Cargando, Guardando, Icono } from '../ui';

type Linea = MensajeChat;

/** PC-21: un archivo elegido que todavía no se mandó. */
interface Pendiente {
  clave: string;
  nombre: string;
  esPdf: boolean;
  /** Vista previa local (solo imágenes). */
  url?: string;
  estado: 'subiendo' | 'listo';
  id?: string;
  tipo?: string;
}

/** Las vistas previas locales de lo que se mandó en esta sesión, para no volver a pedirlas. */
const urlsLocales = new Map<string, string>();

export interface PropsChat {
  /** null: un chat nuevo (la pantalla de inicio). */
  chatId: string | null;
  /** Lo que se pregunta en un chat nuevo. */
  pregunta: string;
  sugerencias: Pedido[];
  /** PC-19: lo que se manda solo al abrir (desde «Pídeselo al Asistente»). */
  mensajeInicial?: string | undefined;
  /** El servidor ya le dio id a este chat nuevo. */
  alCrear: (id: string) => void;
  /** Después de cada respuesta: para refrescar el historial y lo que falta del alta. */
  alResponder: (r: RespuestaChat) => void;
}

export function Chat({ chatId, pregunta, sugerencias, mensajeInicial, alCrear, alResponder }: PropsChat) {
  const [lineas, setLineas] = useState<Linea[] | null>(chatId ? null : []);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  /** El resumen cuyo botón se acaba de pulsar. */
  const [pulsado, setPulsado] = useState<{ id: string; guardar: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const id = useRef<string | null>(chatId);
  const fin = useRef<HTMLDivElement>(null);
  const yaMandado = useRef(false);

  useEffect(() => {
    if (!chatId) {
      // Desde «Pídeselo al Asistente»: el chat nuevo empieza con el mensaje ya enviado.
      if (mensajeInicial && !yaMandado.current) {
        yaMandado.current = true;
        void enviar(mensajeInicial, []);
      }
      return;
    }
    let vivo = true;
    api<{ mensajes: MensajeChat[] }>('GET', `chats/${chatId}`).then(
      (r) => vivo && setLineas(r.mensajes),
      (e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se ha podido abrir el chat.'),
    );
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lineas, enviando]);

  async function enviar(mensaje: string, previas: Linea[], adjuntos: AdjuntoChat[] = [], boton?: { id: string; guardar: boolean }): Promise<void> {
    setEnviando(true);
    setError(null);
    const conElMio: Linea[] = [...previas, { rol: 'cliente', texto: mensaje, ...(adjuntos.length ? { adjuntos } : {}) }];
    setLineas(conElMio);
    try {
      const r = await api<RespuestaChat>('POST', 'chat', {
        texto: mensaje,
        clientMessageId: crypto.randomUUID(),
        chatId: id.current,
        ...(adjuntos.length ? { adjuntos: adjuntos.map((a) => a.id) } : {}),
        ...(boton ? { resumenId: boton.id, cambiar: !boton.guardar } : {}),
      });
      setLineas([...conElMio, { rol: 'asistente', texto: r.respuesta, resumen: r.resumen, guardado: r.guardado }]);
      if (!id.current && r.chat.id) {
        id.current = r.chat.id;
        alCrear(r.chat.id);
      }
      alResponder(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido enviar. Inténtalo otra vez.');
      if (boton && id.current) {
        // Pudo guardarse aunque no llegara la respuesta, o contestarse en otra pestaña: se mira cómo está.
        const real = await api<{ mensajes: MensajeChat[] }>('GET', `chats/${id.current}`).catch(() => null);
        setLineas(real?.mensajes ?? previas);
        return;
      }
      setLineas(previas);
      setTexto(mensaje);
      // Los archivos vuelven a la caja para reintentar.
      if (adjuntos.length) setPendientes(adjuntos.map((a) => ({ clave: a.id, nombre: a.nombre, esPdf: a.tipo === 'application/pdf', url: urlsLocales.get(a.id), estado: 'listo', id: a.id, tipo: a.tipo })));
    } finally {
      setEnviando(false);
      setPulsado(null);
    }
  }

  const contestar = (resumenId: string, guardar: boolean) => {
    if (enviando) return;
    setPulsado({ id: resumenId, guardar });
    void enviar(guardar ? 'Sí, guardar' : 'Quiero cambiar algo', lineas ?? [], [], { id: resumenId, guardar });
  };

  const subiendo = pendientes.some((p) => p.estado === 'subiendo');
  const mandar = (t = texto) => {
    const limpio = t.trim();
    const listos = pendientes.filter((p) => p.estado === 'listo' && p.id);
    if ((!limpio && listos.length === 0) || enviando || subiendo) return;
    setTexto('');
    setPendientes([]);
    void enviar(
      limpio,
      lineas ?? [],
      listos.map((p) => ({ id: p.id!, nombre: p.nombre, tipo: p.tipo ?? '' })),
    );
  };

  /** PC-21: hasta 5; cada uno se prepara y se sube enseguida. */
  async function agregar(archivos: File[]): Promise<void> {
    if (archivos.length === 0) return;
    setError(null);
    const libres = MAX_ADJUNTOS - pendientes.length;
    if (libres <= 0 || archivos.length > libres) setError(`Puedes adjuntar hasta ${MAX_ADJUNTOS} archivos por mensaje.`);
    for (const f of archivos.slice(0, Math.max(0, libres))) {
      const clave = crypto.randomUUID();
      const esPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const url = esPdf ? undefined : URL.createObjectURL(f);
      setPendientes((ps) => [...ps, { clave, nombre: f.name, esPdf, url, estado: 'subiendo' }]);
      try {
        const listo = await prepararArchivo(f);
        const a = await subirAdjunto(listo.datos, listo.nombre);
        if (url) urlsLocales.set(a.id, url);
        setPendientes((ps) => ps.map((p) => (p.clave === clave ? { ...p, estado: 'listo', id: a.id, tipo: a.tipo, nombre: a.nombre } : p)));
      } catch (e) {
        setPendientes((ps) => ps.filter((p) => p.clave !== clave));
        setError(e instanceof ArchivoNoValido || e instanceof Error ? e.message : 'No se ha podido subir el archivo.');
      }
    }
  }
  const quitar = (clave: string) => setPendientes((ps) => ps.filter((p) => p.clave !== clave));

  if (error && !lineas) return <div className="mx-auto max-w-3xl p-6"><Aviso error={error} /></div>;
  if (!lineas) return <div className="p-6"><Cargando /></div>;

  const caja = (
    <Caja
      texto={texto}
      setTexto={setTexto}
      enviando={enviando}
      mandar={() => mandar()}
      pendientes={pendientes}
      agregar={(fs) => void agregar(fs)}
      quitar={quitar}
      nuevo={lineas.length === 0}
      puedeMandar={!enviando && !subiendo && (texto.trim() !== '' || pendientes.some((p) => p.estado === 'listo'))}
    />
  );

  // Un chat nuevo: la pregunta, la caja en el centro y las tarjetas.
  // En el móvil, como ChatGPT (Mariana, 20/11/2026): la caja abajo del todo y las tarjetas justo encima.
  if (lineas.length === 0 && !enviando) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[832px] flex-col justify-end px-3 pb-3 pt-6 md:justify-center md:px-14 md:py-9">
          <h1 className="tq-titulo-pregunta mb-7 text-center max-md:order-1 max-md:my-auto max-md:pb-6">{pregunta}</h1>
          <div data-guia="caja" className="max-md:order-3">{caja}</div>
          {error ? <div className="mt-3 max-md:order-4"><Aviso error={error} /></div> : null}
          {sugerencias.length > 0 ? (
            <ul className="mb-3 grid gap-2 max-md:order-2 md:mb-0 md:mt-7 md:grid-cols-2 md:gap-3" aria-label="Sugerencias" data-guia="sugerencias">
              {sugerencias.map((p) => (
                <li key={p}>
                  <button type="button" className="tq-sugerencia" onClick={() => mandar(PEDIDOS[p].mensaje)}>
                    <span className="text-base font-semibold">{PEDIDOS[p].boton}</span>{' '}
                    <span className="text-suave">{PEDIDOS[p].detalle}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    );
  }

  /** Cómo está cada resumen: por contestar, guardándose, guardado o ya pasado. */
  const estadoDe = (i: number): EstadoResumen => {
    const r = lineas[i]!.resumen;
    if (pulsado?.guardar && r?.id === pulsado.id) return 'guardando';
    const despues = lineas.slice(i + 1);
    if (despues.length === 0) return r?.id ? 'pendiente' : 'pasado';
    const respuesta = despues.find((l) => l.rol === 'asistente');
    return respuesta?.guardado?.length ? 'guardado' : 'pasado';
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="tq-chat mx-auto max-w-[832px] px-4 pb-6 pt-3 md:px-14 md:pt-9">
          {lineas.map((l, i) =>
            l.rol === 'cliente' ? (
              <div key={i} className="flex max-w-[82%] flex-col items-end gap-2 self-end">
                {l.adjuntos?.length ? <AdjuntosDelMensaje adjuntos={l.adjuntos} /> : null}
                {l.texto ? <div data-rol="cliente" className="tq-chat__tuyo !max-w-full whitespace-pre-wrap [overflow-wrap:anywhere]">{l.texto}</div> : null}
              </div>
            ) : (
              <div key={i} data-rol="asistente" className="flex flex-col gap-5">
                <div className="tq-chat__tiqsi whitespace-pre-wrap [overflow-wrap:anywhere]">{l.texto}</div>
                {l.resumen ? (
                  <BloqueResumen
                    resumen={l.resumen}
                    estado={estadoDe(i)}
                    guardado={lineas.slice(i + 1).find((x) => x.rol === 'asistente')?.guardado ?? []}
                    ocupado={enviando}
                    contestar={(si) => contestar(l.resumen!.id!, si)}
                  />
                ) : null}
              </div>
            ),
          )}
          {enviando && !pulsado?.guardar ? <Escribiendo /> : null}
          <div ref={fin} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[832px] px-3 pb-3 md:px-14 md:pb-6">
        {error ? <div className="mb-2"><Aviso error={error} /></div> : null}
        {caja}
        <p className="!mt-2.5 text-center text-[13px] text-suave max-md:hidden">Antes de guardar nada, te enseño un resumen para que lo confirmes.</p>
      </div>
    </div>
  );
}

/** La caja para escribir: blanca, redondeada, con el «+» a la izquierda y enviar a la derecha. */
function Caja({
  texto,
  setTexto,
  enviando,
  mandar,
  pendientes,
  agregar,
  quitar,
  puedeMandar,
  nuevo,
}: {
  texto: string;
  setTexto: (t: string) => void;
  enviando: boolean;
  mandar: () => void;
  pendientes: Pendiente[];
  agregar: (fs: File[]) => void;
  quitar: (clave: string) => void;
  puedeMandar: boolean;
  nuevo: boolean;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const selector = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [encima, setEncima] = useState(false);
  // Crece con el texto hasta un tope, como en cualquier chat.
  useEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = 'auto';
    a.style.height = `${Math.min(a.scrollHeight, 200)}px`;
  }, [texto]);
  useEffect(() => {
    // En el móvil no: abriría el teclado encima de lo que acaba de contestar.
    if (!enviando && window.matchMedia('(pointer: fine)').matches) area.current?.focus();
  }, [enviando]);
  useEffect(() => {
    if (!menu) return;
    const cerrar = () => setMenu(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('click', cerrar);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('click', cerrar);
      document.removeEventListener('keydown', tecla);
    };
  }, [menu]);

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    agregar([...e.dataTransfer.files]);
  };
  const pegar = (e: ClipboardEvent) => {
    const fs = [...e.clipboardData.files];
    if (fs.length) {
      e.preventDefault();
      agregar(fs);
    }
  };

  return (
    <div
      className={`tq-escribir relative !block !rounded-[30px] ${encima ? '!border-negro' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={soltar}
    >
      {pendientes.length > 0 ? (
        <ul className="flex flex-wrap gap-2 px-2 pb-2 pt-1" aria-label="Archivos para mandar">
          {pendientes.map((p) => (
            <li key={p.clave} className="relative">
              {p.esPdf ? (
                <div className="flex h-14 max-w-[13rem] items-center gap-2 rounded-xl border border-linea bg-blanco px-3 text-sm">
                  <IconoPdf />
                  <span className="truncate">{p.nombre}</span>
                </div>
              ) : (
                <img src={p.url} alt={p.nombre} className="h-14 w-14 rounded-xl border border-linea object-cover" />
              )}
              {p.estado === 'subiendo' ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-blanco/80 text-xs" role="status">Subiendo…</span>
              ) : null}
              <button
                type="button"
                aria-label={`Quitar ${p.nombre}`}
                className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center"
                onClick={() => quitar(p.clave)}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-negro text-blanco"><Icono n="cerrar" tam={12} /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-end gap-1">
        <div className="relative">
          <button
            type="button"
            aria-label="Adjuntar fotos o documentos"
            aria-expanded={menu}
            className="tq-redondo"
            disabled={enviando}
            onClick={(e) => {
              e.stopPropagation();
              setMenu((m) => !m);
            }}
          >
            <Icono n="mas" tam={20} />
          </button>
          {menu ? (
            <div role="menu" className="absolute bottom-12 left-0 z-30 w-72 rounded-2xl border border-linea bg-blanco p-1.5">
              <button
                role="menuitem"
                type="button"
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-fondo"
                onClick={() => {
                  setMenu(false);
                  selector.current?.click();
                }}
              >
                <IconoClip />
                Añadir fotos y documentos
              </button>
              {/* PC-21 · ⚠️ por confirmar con el RGPD (PD-11). */}
              <p className="px-3 pb-2 pt-1 text-[13px] text-suave">No subas datos de tus clientas: solo información de tu negocio (horarios, precios, tratamientos…).</p>
            </div>
          ) : null}
          <input
            ref={selector}
            type="file"
            multiple
            accept="image/*,application/pdf,.heic,.heif"
            className="hidden"
            aria-label="Elegir archivos"
            onChange={(e) => {
              agregar([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>
        <textarea
          ref={area}
          className="max-h-[200px] flex-1 resize-none px-1 py-[11px]"
          rows={1}
          aria-label="Escribe tu mensaje"
          placeholder={nuevo ? 'Escríbelo con tus palabras' : 'Escribe aquí'}
          value={texto}
          disabled={enviando}
          onChange={(e) => setTexto(e.target.value)}
          onPaste={pegar}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              mandar();
            }
          }}
        />
        <button
          type="button"
          aria-label="Enviar"
          className="tq-redondo !bg-negro !text-blanco disabled:cursor-default"
          disabled={!puedeMandar}
          onClick={mandar}
        >
          <Icono n="enviar" tam={20} />
        </button>
      </div>
    </div>
  );
}

/** PC-21: los archivos de un mensaje ya mandado. Pinchando se abren en otra pestaña. */
function AdjuntosDelMensaje({ adjuntos }: { adjuntos: AdjuntoChat[] }) {
  return (
    <ul className="flex flex-wrap justify-end gap-2" aria-label="Archivos del mensaje">
      {adjuntos.map((a) => (
        <li key={a.id}>
          <VistaAdjunto adjunto={a} />
        </li>
      ))}
    </ul>
  );
}

function VistaAdjunto({ adjunto: a }: { adjunto: AdjuntoChat }) {
  const [url, setUrl] = useState<string | null>(urlsLocales.get(a.id) ?? null);
  const esPdf = a.tipo === 'application/pdf';
  useEffect(() => {
    if (url || esPdf) return;
    let vivo = true;
    urlDeAdjunto(a.id).then(
      (u) => {
        if (!vivo) return;
        urlsLocales.set(a.id, u);
        setUrl(u);
      },
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [a.id, esPdf, url]);
  const abrir = async () => {
    try {
      window.open(url ?? (await urlDeAdjunto(a.id)), '_blank', 'noopener');
    } catch {
      // Si ya no está (caducó), no se abre.
    }
  };
  if (esPdf) {
    return (
      <button type="button" onClick={() => void abrir()} className="flex h-14 max-w-[15rem] items-center gap-2 rounded-xl border border-linea bg-blanco px-3 text-sm">
        <IconoPdf />
        <span className="truncate">{a.nombre}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={() => void abrir()} className="block overflow-hidden rounded-2xl border border-linea bg-blanco" aria-label={`Ver ${a.nombre}`}>
      {url ? <img src={url} alt={a.nombre} className="max-h-48 max-w-[14rem] object-cover" /> : <span className="block h-32 w-32" />}
    </button>
  );
}

function IconoPdf() {
  return (
    <svg viewBox="0 0 20 20" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 2.5h6.5L15.5 6.5v11h-10.5z" />
      <path d="M11.5 2.5v4h4" />
      <text x="5.6" y="15" fontSize="4.2" fill="currentColor" stroke="none" fontWeight="700">PDF</text>
    </svg>
  );
}

function IconoClip() {
  return (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 9.5l-5.8 5.8a3.5 3.5 0 0 1-5-5l6.2-6.2a2.3 2.3 0 0 1 3.3 3.3l-6 6a1.2 1.2 0 0 1-1.7-1.7l5.4-5.4" />
    </svg>
  );
}

function Escribiendo() {
  return (
    <div className="flex gap-1 py-2" aria-label="Escribiendo…" role="status">
      {[0, 150, 300].map((d) => (
        <span key={d} className="h-2 w-2 rounded-full bg-texto-suave motion-safe:animate-bounce" style={{ animationDelay: `${d}ms` }} />
      ))}
    </div>
  );
}

type EstadoResumen = 'pendiente' | 'guardando' | 'guardado' | 'pasado';

/** A dónde mirar lo que se acaba de guardar. */
function dondeVerlo(guardado: string[]): { href: string; texto: string } {
  if (guardado.some((g) => ['cerrar_dia', 'turno_suelto', 'quitar_dia_de_la_semana'].includes(g))) return { href: '#/agenda', texto: 'Ver en la agenda' };
  return { href: '#/configuracion', texto: 'Ver en Configuración' };
}

/** PC-03: el resumen para confirmar. El formato lo pone el portal, no el modelo. */
function BloqueResumen({ resumen: r, estado, guardado, ocupado, contestar }: { resumen: Resumen; estado: EstadoResumen; guardado: string[]; ocupado: boolean; contestar: (guardar: boolean) => void }) {
  const ver = dondeVerlo(guardado);
  return (
    <section aria-label="Resumen para confirmar" className="tq-tarjeta w-full max-w-[560px] !px-7 !py-6 !text-[15px] max-md:!p-5">
      <h2 className="tq-titulo-tarjeta mb-3">{r.titulo}</h2>
      {r.lineas.length > 0 ? (
        <dl className="tq-datos">
          {r.lineas.map((l, i) => (
            <div key={i}>
              <dt>{l.etiqueta}</dt>
              <dd>{l.valor}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {r.tabla ? (
        <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={r.titulo}>
          <table className="w-full text-left">
            <thead>
              <tr className="border-y border-linea text-suave">
                {r.tabla.columnas.map((c, i) => <th key={i} className="py-2.5 pr-4 font-normal">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {r.tabla.filas.map((f, i) => (
                <tr key={i} className="border-b border-linea last:border-0">
                  {f.map((c, j) => <td key={j} className={`py-2.5 pr-4 ${j === 0 ? 'font-semibold' : ''}`}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {estado === 'pasado' ? null : (
        <div className="border-t border-linea pt-4">
          {estado === 'pendiente' ? (
            <div className="tq-acciones">
              <button type="button" className="tq-boton" disabled={ocupado} onClick={() => contestar(true)}>Sí, guardar</button>
              <button type="button" className="tq-boton tq-boton--secundario" disabled={ocupado} onClick={() => contestar(false)}>Cambiar algo</button>
            </div>
          ) : estado === 'guardando' ? (
            <Guardando />
          ) : (
            <div role="status" className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-2 font-semibold"><Icono n="hecho" tam={18} />Guardado</span>
              <a className="inline-flex min-h-11 items-center" href={ver.href}>{ver.texto}</a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

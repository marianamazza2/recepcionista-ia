// =============================================================================
// Lo que sabe Tiqsi: documentos, preguntas frecuentes y cómo habla (PC-26 · N.9)
// =============================================================================
// Documentos (Fase 5 · PB-01 a PB-08): su carta, sus hojas de cuidados, un
// folleto o un texto; Tiqsi los busca cuando preguntan algo que no está en el
// resto de la configuración. Lo que no coincide se pregunta arriba del todo,
// con un botón por valor (PB-04); si la configuración cambió después, el
// documento quedó viejo y se corrige o se reemplaza (PB-01).
// Preguntas frecuentes: PI-08. Cómo habla se guarda con los datos del local.
// =============================================================================

import { useEffect, useState } from 'react';

import type { AvisoDeValor, Documento, Documentos as DocumentosNegocio, Negocio } from '../api';
import { lista, nombreMes, numero } from '../fechas';
import { useApiNegocio } from '../negocio-api';
import { Icono, useAccion } from '../ui';
import { BotonArchivo, Campo, Desplegable, nada, Pideselo, Pie, Pregunta, Seccion, useFormulario, useLista, usePreguntarCitas, useSinGuardar, type Props } from './comun';
import { datosDe } from './negocio';
import { resumenDocumentos, resumenHabla, resumenPreguntas } from './resumen';

const ACEPTA = 'application/pdf,image/jpeg,image/png,image/webp';

export function Documentos({ negocio: n, poner, guia }: Props & { guia?: string }) {
  const { pedir } = useApiNegocio();
  const [d, setD] = useState<DocumentosNegocio | null>(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const a = useAccion();
  // La comparación es con la configuración de AHORA: se vuelve a pedir cuando cambia (D-98).
  useEffect(() => {
    void pedir<DocumentosNegocio>('GET', 'documentos').then((x) => { setD(x); setErrorCarga(false); }, () => setErrorCarga(true));
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const lleno = d ? d.usados.documentos >= d.limites.documentos : true;
  const subir = (archivo: File) => void a.hacer(async () => setD(await pedir<DocumentosNegocio>('POST', 'documentos', archivo)), `«${archivo.name}» subido. Tiqsi ya lo sabe.`);
  return (
    <Seccion id="documentos" titulo="Documentos" {...(guia ? { guia } : {})} resumen={errorCarga ? undefined : resumenDocumentos(d, true)} ayuda="Tiqsi los lee cuando una clienta pregunta algo que no está en tu configuración.">
      <Pideselo vacio={d !== null && d.documentos.length === 0} texto="Todavía no has subido ningún documento." seccion="documento" />
      {d?.documentos.map((doc) => <Dudas key={doc.id} doc={doc} setD={setD} poner={poner} />)}
      {errorCarga ? <p role="alert" className="tq-aviso tq-aviso--error"><Icono n="aviso" />No se han podido leer tus documentos.</p> : null}
      <ul aria-label="Tus documentos">
        {d?.documentos.map((doc) => (
          <Desplegable
            key={doc.id}
            titulo={doc.titulo}
            detalle={`${{ pdf: 'PDF', imagen: 'Foto', texto: 'Texto' }[doc.tipo]}, ${doc.paginas} ${doc.paginas === 1 ? 'página' : 'páginas'}`}
            aviso={doc.paginasIlegibles.length ? `No se ${doc.paginasIlegibles.length === 1 ? 'pudo leer una página' : `pudieron leer ${doc.paginasIlegibles.length} páginas`}` : null}
            abierto={abierto === doc.id}
            tocar={() => setAbierto(abierto === doc.id ? null : doc.id)}
          >
            <FormDocumento doc={doc} setD={setD} />
          </Desplegable>
        ))}
      </ul>
      {abierto === 'texto' ? (
        <div className="tq-hundido my-3.5" role="group" aria-label="Un texto nuevo"><FormTexto setD={setD} cerrar={() => setAbierto(null)} avisar={(t) => void a.hacer(async () => undefined, t)} /></div>
      ) : (
        <div className="border-t border-linea">
          <Pie a={a}>
            <BotonArchivo texto="Subir PDF o foto" etiqueta="Elegir un documento" acepta={ACEPTA} disabled={a.ocupado || lleno} elegir={subir} />
            <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado || lleno} onClick={() => setAbierto('texto')}>Escribir un texto</button>
          </Pie>
          {a.ocupado ? <p className="!mt-2 text-suave">Leer un documento puede tardar hasta un minuto.</p> : null}
        </div>
      )}
      {/* PB-08: nada de datos de clientas. */}
      <p className="!mt-4 text-suave">
        No subas datos de tus clientas, solo información de tu negocio. Hasta {Math.round((d?.limites.bytes ?? 4_194_304) / 1_048_576)} MB.
        {d ? ` Llevas ${d.usados.documentos} de ${d.limites.documentos} documentos y ${d.usados.paginas} de ${d.limites.paginas} páginas.` : ''}
      </p>
    </Seccion>
  );
}

/** Lo que no coincide entre un documento y la configuración. */
function Dudas({ doc, setD, poner }: { doc: Documento; setD: (d: DocumentosNegocio) => void; poner: (n: Negocio) => void }) {
  const { pedir } = useApiNegocio();
  const [cambiar, setCambiar] = useState<AvisoDeValor | null>(null);
  const a = useAccion();
  const citas = usePreguntarCitas(a);
  if (doc.preguntas.length + doc.viejos.length === 0) return null;
  // Si gana el documento, cambia la configuración: antes se confirma.
  const resolver = (v: AvisoDeValor, usar: 'configuracion' | 'documento') => {
    setCambiar(null);
    citas.enviar(async (d) => {
      setD(await pedir<DocumentosNegocio>('POST', `documentos/${doc.id}/valores/${v.valorId}`, { usar, ...(d ? { citas: d } : {}) }));
      if (usar === 'documento') poner(await pedir<Negocio>('GET', ''));
    });
  };
  return (
    <div className="mb-3.5 flex flex-col gap-2">
      {doc.preguntas.map((v) => (
        <div key={v.valorId} role="group" aria-label={`Un dato no coincide: ${v.que}`} className="tq-hundido">
          <p>«{doc.titulo}» dice que {v.que} es <strong className="font-semibold">{v.documento}</strong> y en tu configuración pone <strong className="font-semibold">{v.configuracion}</strong>. ¿Cuál es el correcto?</p>
          <div className="tq-acciones mt-3">
            <button type="button" className="tq-boton" disabled={a.ocupado} onClick={() => resolver(v, 'configuracion')}>{v.configuracion}, el de tu configuración</button>
            <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado} onClick={() => setCambiar(v)}>{v.documento}, el del documento</button>
          </div>
        </div>
      ))}
      {doc.viejos.map((v) => (
        <div key={v.valorId} role="group" aria-label={`Documento viejo: ${v.que}`} className="tq-hundido">
          <p>«{doc.titulo}» se ha quedado viejo: dice que {v.que} es <strong className="font-semibold">{v.documento}</strong> y ahora es <strong className="font-semibold">{v.configuracion}</strong>. Tiqsi usa el de tu configuración.</p>
          <div className="tq-acciones mt-3">
            <button type="button" className="tq-boton" disabled={a.ocupado} onClick={() => resolver(v, 'configuracion')}>Corregirlo</button>
          </div>
        </div>
      ))}
      {cambiar ? (
        <Pregunta
          nombre="Cambiar tu configuración"
          botones={
            <>
              <button type="button" className="tq-boton" disabled={a.ocupado} onClick={() => resolver(cambiar, 'documento')}>Sí, cambiarlo</button>
              <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setCambiar(null)}>No</button>
            </>
          }
        >
          <p>En tu configuración, {cambiar.que} pasará de {cambiar.configuracion} a <strong className="font-semibold">{cambiar.documento}</strong>.</p>
        </Pregunta>
      ) : null}
      {citas.cartel}
      {a.error ? <Pie a={a}>{null}</Pie> : null}
    </div>
  );
}

function FormDocumento({ doc, setD }: { doc: Documento; setD: (d: DocumentosNegocio) => void }) {
  const { pedir } = useApiNegocio();
  const [titulo, setTitulo] = useState(doc.titulo);
  useEffect(() => setTitulo(doc.titulo), [doc.titulo]);
  const [borrar, setBorrar] = useState(false);
  const sucio = titulo !== doc.titulo;
  useSinGuardar(sucio);
  const a = useAccion();
  const dia = (iso: string) => { const f = new Date(iso).toLocaleDateString('en-CA'); return `${numero(f)} de ${nombreMes(f)}`; };
  const como = doc.tipo === 'texto' && doc.origen === 'portal' ? 'Lo escribiste' : { portal: 'Lo subiste', panel: 'Lo subió MAZZMKT', chat: 'Lo subiste por el Asistente' }[doc.origen];
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => setD(await pedir<DocumentosNegocio>('PUT', `documentos/${doc.id}`, { titulo: titulo.trim() })));
      }}
    >
      <Campo etiqueta="Título"><input type="text" maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Campo>
      {doc.resumen ? <p>{doc.resumen}</p> : null}
      <p className="text-suave">{como} el {dia(doc.creado)}.{doc.reemplazado ? ` Reemplazado el ${dia(doc.reemplazado)}.` : ''}</p>
      {doc.paginasIlegibles.length ? <p>No se {doc.paginasIlegibles.length === 1 ? `pudo leer la página ${doc.paginasIlegibles[0]}` : `pudieron leer las páginas ${lista(doc.paginasIlegibles.map(String))}`}: lo que diga ahí, Tiqsi no lo sabe.</p> : null}
      {doc.sinServicio.length ? <p>Habla de {lista(doc.sinServicio)}, que no {doc.sinServicio.length === 1 ? 'está' : 'están'} en tus servicios: Tiqsi lo explica, pero no da cita. Si lo ofreces, añádelo en Servicios.</p> : null}
      {borrar ? (
        <Pregunta
          nombre={`Borrar ${doc.titulo}`}
          botones={
            <>
              <button type="button" className="tq-boton tq-boton--peligro" disabled={a.ocupado} onClick={() => void a.hacer(async () => setD(await pedir<DocumentosNegocio>('DELETE', `documentos/${doc.id}`)))}>Sí, borrarlo</button>
              <button type="button" className="tq-boton tq-boton--secundario" onClick={() => setBorrar(false)}>No</button>
            </>
          }
        >
          <p><strong className="font-semibold">¿Borrar «{doc.titulo}»?</strong> Tiqsi deja de saberlo al momento.</p>
        </Pregunta>
      ) : null}
      <div className="-mt-3.5">
        <Pie a={a} sucio={sucio}>
          <button type="submit" className="tq-boton" disabled={a.ocupado || !titulo.trim()}>Guardar</button>
          <BotonArchivo secundario texto="Reemplazar" etiqueta={`Reemplazar ${doc.titulo}`} acepta={ACEPTA} disabled={a.ocupado} elegir={(f) => void a.hacer(async () => setD(await pedir<DocumentosNegocio>('POST', `documentos/${doc.id}/reemplazar`, f)), 'Reemplazado. Tiqsi ya sabe la versión nueva.')} />
          {borrar ? null : <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => setBorrar(true)}>Borrar</button>}
        </Pie>
      </div>
    </form>
  );
}

function FormTexto({ setD, cerrar, avisar }: { setD: (d: DocumentosNegocio) => void; cerrar: () => void; avisar: (t: string) => void }) {
  const { pedir } = useApiNegocio();
  const [f, setF] = useState({ titulo: '', texto: '' });
  useSinGuardar(f.titulo + f.texto !== '');
  const a = useAccion();
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          setD(await pedir<DocumentosNegocio>('POST', 'documentos', { texto: f.texto, titulo: nada(f.titulo) }));
          avisar('Guardado. Tiqsi ya lo sabe.');
          cerrar();
        });
      }}
    >
      <Campo etiqueta="Título"><input type="text" autoFocus maxLength={200} placeholder="Cuidados después del láser" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Campo>
      <Campo etiqueta="Texto"><textarea rows={5} maxLength={30000} placeholder="Escribe lo que quieres que sepa Tiqsi" value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} /></Campo>
      <div className="-mt-3.5">
        <Pie a={a}>
          <button type="submit" className="tq-boton" disabled={a.ocupado || !f.texto.trim()}>Guardar</button>
          <button type="button" className="tq-boton tq-boton--secundario" onClick={cerrar}>Cancelar</button>
        </Pie>
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Preguntas frecuentes (PI-08)
// -----------------------------------------------------------------------------

const MAX_PREGUNTAS = 20;
const MAX_CARACTERES = 4000;

export function Preguntas({ negocio: n, poner }: Props) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const { visibles, verTodo } = useLista(n.preguntas, 5);
  const usados = n.preguntas.reduce((t, q) => t + q.pregunta.length + q.respuesta.length, 0);
  return (
    <Seccion
      id="preguntas"
      titulo="Preguntas frecuentes"
      resumen={resumenPreguntas(n)}
      ayuda={`Tiqsi las responde tal cual. Llevas ${n.preguntas.length} de ${MAX_PREGUNTAS}${usados > MAX_CARACTERES * 0.75 ? `, y ${usados.toLocaleString('es-ES')} de ${MAX_CARACTERES.toLocaleString('es-ES')} letras` : ''}.`}
      accion={abierta === 'nueva' || n.preguntas.length >= MAX_PREGUNTAS ? null : <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={() => setAbierta('nueva')}>Añadir</button>}
    >
      {abierta === 'nueva' ? <div className="tq-hundido mb-3.5" role="group" aria-label="Pregunta nueva"><FormPregunta negocio={n} poner={poner} id={null} cerrar={() => setAbierta(null)} /></div> : null}
      <ul>
        {visibles.map((q) => (
          <Desplegable key={q.id} titulo={q.pregunta} detalle={q.respuesta} abierto={abierta === q.id} tocar={() => setAbierta(abierta === q.id ? null : q.id)}>
            <FormPregunta negocio={n} poner={poner} id={q.id} />
          </Desplegable>
        ))}
      </ul>
      {verTodo(`Ver las ${n.preguntas.length} preguntas`)}
    </Seccion>
  );
}

function FormPregunta({ negocio: n, poner, id, cerrar }: Props & { id: string | null; cerrar?: () => void }) {
  const { pedir } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    (x) => {
      const i = x.preguntas.findIndex((q) => q.id === id);
      const q = x.preguntas[i];
      return { pregunta: q?.pregunta ?? '', respuesta: q?.respuesta ?? '', orden: q ? q.orden || i + 1 : x.preguntas.length + 1 };
    },
    (x) => (id ? x.versiones.preguntas[id] : undefined),
  );
  const a = useAccion();
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>(id ? 'PUT' : 'POST', id ? `preguntas/${id}` : 'preguntas', { ...f, ...(id ? { version } : {}) });
          guardado(r);
          poner(r);
          cerrar?.();
        });
      }}
    >
      <Campo etiqueta="Pregunta"><input type="text" autoFocus={!id} maxLength={200} placeholder="¿Hay aparcamiento?" value={f.pregunta} onChange={(e) => set({ ...f, pregunta: e.target.value })} /></Campo>
      <Campo etiqueta="Respuesta"><textarea rows={3} maxLength={1000} placeholder="Tiqsi la dirá tal cual" value={f.respuesta} onChange={(e) => set({ ...f, respuesta: e.target.value })} /></Campo>
      <div className="-mt-3.5">
        <Pie a={a} sucio={sucio}>
          <button type="submit" className="tq-boton" disabled={a.ocupado}>{id ? 'Guardar' : 'Añadir'}</button>
          {cerrar ? <button type="button" className="tq-boton tq-boton--secundario" onClick={cerrar}>Cancelar</button> : null}
          {id ? <button type="button" className="tq-boton tq-boton--texto" disabled={a.ocupado} onClick={() => void a.hacer(async () => poner(await pedir('DELETE', `preguntas/${id}`)))}>Borrar</button> : null}
        </Pie>
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Cómo habla
// -----------------------------------------------------------------------------

export function ComoHabla(p: Props) {
  return (
    <Seccion id="habla" titulo="Cómo habla" resumen={resumenHabla(p.negocio)}>
      <FormHabla {...p} />
    </Seccion>
  );
}

function FormHabla({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(n, (x) => ({ tonoDeVoz: x.tonoDeVoz ?? '', mensajeBienvenida: x.mensajeBienvenida ?? '' }), (x) => x.versiones.datos);
  const a = useAccion();
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('PUT', 'datos', { ...datosDe(n), tonoDeVoz: nada(f.tonoDeVoz), mensajeBienvenida: nada(f.mensajeBienvenida), version });
          guardado(r);
          poner(r);
        });
      }}
    >
      <Campo etiqueta="Tono"><input type="text" placeholder="Cercana, de tú" value={f.tonoDeVoz} onChange={(e) => set({ ...f, tonoDeVoz: e.target.value })} /></Campo>
      <Campo etiqueta="Saludo del chat" ayuda="Si empieza por «¡Hola!», cambia según la hora. Deja que diga «asistente virtual IA».">
        <textarea rows={3} placeholder={`¡Hola! Soy la asistente virtual IA de ${n.nombre}. ¿En qué puedo ayudarte?`} value={f.mensajeBienvenida} onChange={(e) => set({ ...f, mensajeBienvenida: e.target.value })} />
      </Campo>
      <div className="-mt-1.5"><Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar</button></Pie></div>
    </form>
  );
}

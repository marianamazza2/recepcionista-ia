// =============================================================================
// Web y conexiones: el chat en su web y los recordatorios (PC-26 · N.9)
// =============================================================================
// El color y el logo son del chat de la web de la clínica, no del portal
// (PC-28): por eso es el único sitio con una vista previa en su color. PW-01,
// PW-02, PW-04, PW-06, PW-17, PI-10; los topes solo los ve el panel (PC-09,
// PC-22). Recordatorios: Fase 6 (PN-01, PN-02, PN-09). Google Calendar está en
// paginas/Google.tsx.
// =============================================================================

import { useState } from 'react';

import type { Negocio, PrivacidadNegocio } from '../api';
import { LogoNoValido, prepararLogo, textoSobre } from '../logo';
import { useApiNegocio } from '../negocio-api';
import { useAccion, useCarga } from '../ui';
import { aNumero, BotonArchivo, Campo, Casilla, nada, Pie, Seccion, useFormulario, type Props } from './comun';
import { resumenChat, resumenRecordatorios } from './resumen';

const DE_SERIE = '#4f6d7a';
const esColor = (c: string) => /^#[0-9a-f]{6}$/i.test(c);

export function Chat({ guia, ...p }: Props & { guia?: string }) {
  const { ver } = useApiNegocio();
  return (
    <Seccion id="chat" titulo={ver === 'portal' ? 'El chat en tu web' : 'El chat en su web'} resumen={resumenChat(p.negocio)} ayuda={`Los cambios tardan hasta 5 minutos en verse en ${ver === 'portal' ? 'tu' : 'su'} web.`} {...(guia ? { guia } : {})}>
      <FormChat {...p} />
    </Seccion>
  );
}

function FormChat({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    ({ chat: c }) => ({ dominios: c.dominios.join('\n'), color: c.color, logo: c.logo, privacidadUrl: c.privacidadUrl ?? '', topeMensualUsd: String(c.topeMensualUsd ?? 0), topePortalUsd: String(c.topePortalUsd ?? 5) }),
    (x) => x.versiones.chat,
  );
  const [avisoLogo, setAvisoLogo] = useState<{ texto: string; mal: boolean } | null>(null);
  const a = useAccion();
  const tu = ver === 'portal' ? 'tu' : 'su';
  const subir = async (archivo: File) => {
    setAvisoLogo(null);
    try {
      const r = await prepararLogo(archivo);
      set({ ...f, logo: r.dataUrl });
      setAvisoLogo({ mal: false, texto: r.reducido ? `Pesaba ${Math.round(archivo.size / 1024)} KB: se ha reducido a 256 × 256. Toca «Guardar» para ponerlo.` : 'Toca «Guardar» para ponerlo.' });
    } catch (e) {
      setAvisoLogo({ mal: true, texto: e instanceof LogoNoValido ? e.message : 'No se ha podido leer el logo.' });
    }
  };
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-6 lg:grid-cols-[1.2fr_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('PUT', 'chat', {
            dominios: f.dominios.split(/[\n,]+/).map((d) => d.trim()).filter(Boolean),
            color: f.color.trim(),
            logo: f.logo,
            privacidadUrl: nada(f.privacidadUrl),
            // PC-09: el portal no lo manda; la API conserva el que puso Mariana.
            ...(ver === 'panel' ? { topeMensualUsd: aNumero(f.topeMensualUsd), topePortalUsd: aNumero(f.topePortalUsd) } : {}),
            version,
          });
          setAvisoLogo(null);
          guardado(r);
          poner(r);
        });
      }}
    >
      <VistaPrevia negocio={n} color={esColor(f.color) ? f.color : DE_SERIE} logo={f.logo} />
      <div className="flex min-w-0 flex-col gap-4 lg:order-first">
        <div className="flex flex-wrap gap-x-4 gap-y-3.5">
          <div role="group" aria-label={`Color de ${tu} marca`} className="tq-campo flex-1 basis-48">
            Color de {tu} marca
            <span className="flex gap-2">
              <input type="color" aria-label="Elegir el color" className="!w-13 shrink-0 !p-1" value={esColor(f.color) ? f.color : DE_SERIE} onChange={(e) => set({ ...f, color: e.target.value })} />
              <input type="text" aria-label="Código del color" value={f.color} onChange={(e) => set({ ...f, color: e.target.value })} />
            </span>
          </div>
          <div role="group" aria-label="Logo" className="tq-campo">
            Logo
            <span className="flex gap-3">
              <BotonArchivo secundario texto={f.logo ? 'Cambiar logo' : 'Subir logo'} etiqueta="Elegir el logo" acepta="image/png,image/jpeg,image/svg+xml,image/webp" elegir={(x) => void subir(x)} />
              {f.logo ? <button type="button" className="tq-boton tq-boton--texto" onClick={() => { set({ ...f, logo: null }); setAvisoLogo(null); }}>Quitarlo</button> : null}
            </span>
          </div>
        </div>
        {avisoLogo ? <p role={avisoLogo.mal ? 'alert' : 'note'} className={avisoLogo.mal ? 'tq-aviso tq-aviso--error' : 'text-suave'}>{avisoLogo.texto}</p> : null}
        <Campo etiqueta="Webs donde aparece, una por línea" ayuda="Con www y sin www son dos."><textarea rows={2} autoCapitalize="none" placeholder={`www.${tu}negocio.es\n${tu}negocio.es`} value={f.dominios} onChange={(e) => set({ ...f, dominios: e.target.value })} /></Campo>
        <Campo etiqueta={`Enlace a ${tu} política de privacidad`}><input type="url" placeholder="https://" value={f.privacidadUrl} onChange={(e) => set({ ...f, privacidadUrl: e.target.value })} /></Campo>
        <TextoPrivacidad />
        {ver === 'panel' ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Campo etiqueta="Tope mensual de la IA (US$)" ayuda="Al llegar, el chat da el teléfono del local sin llamar a la IA."><input type="number" min={0} step="1" value={f.topeMensualUsd} onChange={(e) => set({ ...f, topeMensualUsd: e.target.value })} /></Campo>
            <Campo etiqueta="Tope mensual del chat del portal (US$)" ayuda="Lo paga MAZZMKT. Al llegar, el Asistente se pausa hasta el mes siguiente; Configuración a mano sigue."><input type="number" min={0} step="1" value={f.topePortalUsd} onChange={(e) => set({ ...f, topePortalUsd: e.target.value })} /></Campo>
          </div>
        ) : null}
        <div className="-mt-2"><Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar</button></Pie></div>
      </div>
    </form>
  );
}

/** Así se ve el chat en su web: el único sitio del portal con el color de la clínica (PC-28). */
function VistaPrevia({ negocio: n, color, logo }: { negocio: Negocio; color: string; logo: string | null }) {
  const suyo = { background: color, color: textoSobre(color) };
  const saludo = (n.mensajeBienvenida ?? `¡Hola! Soy la asistente virtual IA de ${n.nombre}. ¿En qué puedo ayudarte?`).replace(/^¡Hola!/, '¡Buenos días!');
  return (
    <div role="img" aria-label="Así se ve el chat en tu web" className="flex min-w-0 items-center justify-center rounded-bloque bg-local p-4 md:p-6">
      <div className="w-full max-w-[280px] overflow-hidden rounded-2xl bg-blanco text-sm shadow-flotante">
        <div className="flex items-center gap-2.5 px-3.5 py-3" style={suyo}>
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blanco font-semibold text-negro">{logo ? <img src={logo} alt="" className="size-full object-cover" /> : n.nombre.trim().charAt(0).toUpperCase()}</span>
          <span className="truncate text-[15px] font-semibold">{n.nombre}</span>
        </div>
        <div className="flex flex-col gap-2.5 p-3.5">
          <p className="text-xs text-suave">Soy la asistente virtual de {n.nombre}, al escribir aceptas nuestra <u>política de privacidad</u>.</p>
          <p className="rounded-xl bg-fondo px-3 py-2.5 [overflow-wrap:anywhere]">{saludo}</p>
          <p className="self-end rounded-xl px-3 py-2" style={suyo}>¿Tenéis hora mañana?</p>
        </div>
      </div>
    </div>
  );
}

/** PL-07: el texto que añade a la política de privacidad de su web. */
function TextoPrivacidad() {
  const { pedir } = useApiNegocio();
  const { datos } = useCarga(() => pedir<PrivacidadNegocio>('GET', 'privacidad'), []);
  const [copiado, setCopiado] = useState(false);
  const [ver, setVer] = useState(false);
  if (!datos) return null;
  if (!datos.texto) return <p className="text-suave">El texto para añadir a esa política todavía no está listo. MAZZMKT avisará.</p>;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(datos.texto!);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setVer(true); // sin permiso para copiar: que lo pueda seleccionar
    }
  };
  return (
    <div className="border-t border-linea pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex-1 basis-56">Texto para añadir a esa política. Rellena lo que va entre [corchetes]. <button type="button" aria-expanded={ver} className="cursor-pointer font-medium underline underline-offset-4" onClick={() => setVer(!ver)}>{ver ? 'Ocultarlo' : 'Leerlo'}</button></p>
        <button type="button" className="tq-boton tq-boton--secundario !border-negro" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar el texto'}</button>
      </div>
      {ver ? <pre aria-label="Texto de privacidad" tabIndex={0} className="tq-hundido mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap font-sans">{datos.texto}</pre> : null}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Recordatorios y remitente de los emails (Fase 6: PN-01, PN-02, PN-09)
// -----------------------------------------------------------------------------

export function Recordatorios(p: Props) {
  return (
    <Seccion id="recordatorios" titulo="Recordatorios" resumen={resumenRecordatorios(p.negocio)} ayuda="Lleva un enlace para cancelar si no puede venir.">
      <FormRecordatorios {...p} />
    </Seccion>
  );
}

function FormRecordatorios({ negocio: n, poner }: Props) {
  const { pedir, ver } = useApiNegocio();
  const { f, set, sucio, version, guardado } = useFormulario(
    n,
    ({ recordatorios: r }) => ({ activos: r.activos, horasAntes: String(r.horasAntes), emailNegocio: r.emailNegocio ?? '', dominioRemitente: r.dominioRemitente ?? '' }),
    (x) => x.versiones.recordatorios,
  );
  const a = useAccion();
  return (
    <form
      className="tq-reglas"
      onSubmit={(e) => {
        e.preventDefault();
        void a.hacer(async () => {
          const r = await pedir<Negocio>('PUT', 'recordatorios', { activos: f.activos, horasAntes: aNumero(f.horasAntes), emailNegocio: nada(f.emailNegocio), ...(ver === 'panel' ? { dominioRemitente: nada(f.dominioRemitente) } : {}), version });
          guardado(r);
          poner(r);
        });
      }}
    >
      <Casilla marcada={f.activos} cambiar={(activos) => set({ ...f, activos })}>Mandar un email antes de cada cita</Casilla>
      {f.activos ? (
        <div>
          <p>Sale <input type="number" className="tq-numero" aria-label="Horas antes de la cita" min={1} max={168} value={f.horasAntes} onChange={(e) => set({ ...f, horasAntes: e.target.value })} /> horas antes</p>
          <p className="text-suave">Nunca sale de noche, y siempre a tiempo de cancelar.</p>
        </div>
      ) : null}
      <Campo etiqueta={ver === 'portal' ? 'Email de tu negocio' : 'Email del negocio'} ayuda="Aquí llegan las respuestas de las clientas. Si está vacío, no pueden contestar.">
        <input type="email" placeholder="hola@tunegocio.es" value={f.emailNegocio} onChange={(e) => set({ ...f, emailNegocio: e.target.value })} />
      </Campo>
      {/* PN-09 (B): solo Mariana, después de verificar el dominio en el proveedor. */}
      {ver === 'panel' ? (
        <Campo etiqueta="Dominio propio del remitente" ayuda="Solo si el negocio lo pidió y su dominio ya está verificado en Resend. Vacío = salen del dominio de MAZZMKT, con el nombre del negocio.">
          <input type="text" placeholder="esteticaaurora.com" value={f.dominioRemitente} onChange={(e) => set({ ...f, dominioRemitente: e.target.value })} />
        </Campo>
      ) : null}
      <Pie a={a} sucio={sucio}><button type="submit" className="tq-boton" disabled={a.ocupado}>Guardar</button></Pie>
    </form>
  );
}

// =============================================================================
// Ficha de un negocio en el panel (Fase 4 · 4.3; Fase 9 · 9.4; portal · N.9)
// =============================================================================
// Las MISMAS secciones que ve el cliente en su portal (PC-05; carpeta ficha/),
// aquí todas seguidas y con un índice, en el orden del cuestionario de alta.
// En el portal van en cuatro pantallas (portal/Configuracion.tsx, PC-26).
// `ver` (negocio-api.tsx) decide lo único que cambia: el panel ve además los
// topes, el dominio del remitente y «Publicar» (PC-09).
//
// «Publicar» (PI-03, PI-09, PI-18): lo que falta, lo que conviene revisar, la
// fecha del contrato (PL-01), activar o pausar y el código del widget.
// =============================================================================

import { useState } from 'react';

import type { Negocio } from '../api';
import { type Props } from '../ficha/comun';
import { DiasEspeciales, Equipo } from '../ficha/equipo';
import { Datos, Reglas, Servicios } from '../ficha/negocio';
import { ComoHabla, Documentos, Preguntas } from '../ficha/sabe';
import { Chat, Recordatorios } from '../ficha/web';
import { avisosHorario, horaCorta } from '../horario';
import { useApiNegocio } from '../negocio-api';
import { Aviso, Bloque, SEMANA, useAccion } from '../ui';
import { GoogleCalendar } from './Google';

export function Ficha(p: Props) {
  const { ver } = useApiNegocio();
  const secciones: [string, string][] = [
    ...(ver === 'panel' ? [['publicar', 'Publicar'] as [string, string]] : []),
    ['datos', 'Datos del local'],
    ['servicios', 'Servicios'],
    ['equipo', 'Equipo'],
    ['horario', 'Horarios'],
    ['especiales', 'Días especiales'],
    ['reglas', 'Reservas y cancelación'],
    ['recordatorios', 'Recordatorios'],
    ['preguntas', 'Preguntas frecuentes'],
    ['documentos', 'Documentos'],
    ['habla', 'Cómo habla'],
    ['chat', ver === 'panel' ? 'El chat en su web' : 'El chat en tu web'],
    ['google', 'Google Calendar'],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
      <nav aria-label="Secciones de la ficha" className="hidden lg:block">
        <ul className="sticky top-20">
          {secciones.map(([id, t]) => (
            <li key={id}><button type="button" className="min-h-9 cursor-pointer text-left text-suave hover:text-negro hover:underline" onClick={() => irA(id)}>{t}</button></li>
          ))}
        </ul>
      </nav>
      <div className="flex min-w-0 flex-col gap-6">
        {ver === 'panel' ? <Publicar {...p} /> : null}
        <Datos {...p} />
        <Servicios {...p} />
        <Equipo {...p} quien={null}><DiasEspeciales {...p} /></Equipo>
        <Reglas {...p} />
        <Recordatorios {...p} />
        <Preguntas {...p} />
        <Documentos {...p} />
        <ComoHabla {...p} />
        <Chat {...p} />
        <GoogleCalendar negocio={p.negocio} />
      </div>
    </div>
  );
}

const irA = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

/** Dónde se arregla cada cosa que falta (códigos de negocio_lo_que_falta, PI-03). */
const SECCION_DE_FALTA: Record<string, string> = { servicio: 'servicios', profesional: 'equipo', horario: 'horario', telefono: 'datos', dominio: 'chat', privacidad: 'chat' };

function Ir({ seccion }: { seccion: string | undefined }) {
  if (!seccion) return null;
  return <button type="button" className="ml-1.5 cursor-pointer underline underline-offset-4" onClick={() => irA(seccion)}>Ir</button>;
}

/** PL-01: la fecha de firma. Mariana la pone; el negocio solo la ve (en Privacidad). */
function Contrato({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const [fecha, setFecha] = useState(n.contratoFirmadoEl ?? '');
  const [version, setVersion] = useState(n.versiones.contrato); // PI-22
  const a = useAccion();
  const guardar = () =>
    void a.hacer(async () => {
      const r = await pedir<Negocio>('PUT', 'contrato', { fecha: fecha || null, version });
      setVersion(r.versiones.contrato);
      poner(r);
    });
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-end gap-2">
        <label className="tq-campo">Contrato de protección de datos: firmado el<input type="date" min="2026-01-01" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <button type="button" className="tq-boton tq-boton--secundario" disabled={a.ocupado || fecha === (n.contratoFirmadoEl ?? '')} onClick={guardar}>Guardar la fecha</button>
      </div>
      <p className="!mt-1.5 text-suave">Sin esta fecha no se puede activar. El negocio la ve en su portal, pero no la cambia.</p>
      <Aviso error={a.error} ok={a.ok} />
    </div>
  );
}

function Publicar({ negocio: n, poner }: Props) {
  const { pedir } = useApiNegocio();
  const a = useAccion();
  const [copiado, setCopiado] = useState(false);
  const codigo = `<script src="${n.widgetJs}" data-key="${n.widgetKey}" async></script>`;
  // PI-03 (lo que falta, bloquea «Activar») y PI-18 (avisos, no bloquean), juntos arriba.
  const avisos = avisosHorario(n.horario, n.profesionales);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <Bloque id="publicar" titulo="Publicar">
      {n.loQueFalta.length > 0 ? (
        <div role="group" aria-label="Falta para activar" className="tq-hundido">
          <p className="font-semibold text-peligro">Falta para poder activarlo</p>
          <ul className="mt-1">
            {n.loQueFalta.map((f) => <li key={f.codigo}>{f.texto.charAt(0).toUpperCase() + f.texto.slice(1)} <Ir seccion={SECCION_DE_FALTA[f.codigo]} /></li>)}
          </ul>
        </div>
      ) : (
        <p>Tiene lo mínimo para atender.</p>
      )}
      {avisos.length > 0 ? (
        <div role="group" aria-label="Para revisar" className="tq-hundido mt-3">
          <p className="font-semibold">Para revisar <span className="font-normal">(no impide activarlo)</span></p>
          <ul className="mt-1">
            {avisos.map((av) => (
              <li key={av.nombre}>{av.nombre} trabaja fuera del horario del local: {av.tramos.map((t) => `${SEMANA.find((d) => d.weekday === t.weekday)!.nombre.toLowerCase()} de ${horaCorta(t.apertura)} a ${horaCorta(t.cierre)}`).join(', ')} <Ir seccion="horario" /></li>
            ))}
          </ul>
        </div>
      ) : null}
      <Contrato negocio={n} poner={poner} />
      <div className="tq-acciones mt-5">
        {n.estado !== 'activo' ? (
          <button type="button" className="tq-boton" disabled={a.ocupado || n.loQueFalta.length > 0} onClick={() => void a.hacer(async () => poner(await pedir('POST', 'activar')), 'Negocio activado.')}>Activar</button>
        ) : null}
        {n.estado !== 'pausado' ? (
          <button
            type="button"
            className="tq-boton tq-boton--secundario"
            disabled={a.ocupado}
            onClick={() => confirm('Al pausarlo, el chat de su web deja de responder y el agente no atiende. ¿Pausar?') && void a.hacer(async () => poner(await pedir('POST', 'pausar')), 'Negocio pausado.')}
          >
            Pausar
          </button>
        ) : null}
        <a className="tq-boton tq-boton--secundario" href={`#/negocios/${n.id}/probar`}>Probar el chat</a>
      </div>
      <Aviso error={a.error} ok={a.ok} />
      <div className="mt-6">
        <p className="mb-1.5 text-sm font-medium">Código para pegar en su web (antes de &lt;/body&gt;)</p>
        <pre className="overflow-x-auto rounded-bloque bg-negro p-4 font-mono text-[13px] text-blanco">{codigo}</pre>
        <div className="tq-acciones mt-3">
          <button type="button" className="tq-boton tq-boton--secundario" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</button>
          <button
            type="button"
            className="tq-boton tq-boton--peligro-texto"
            disabled={a.ocupado}
            onClick={() =>
              confirm('La clave actual dejará de funcionar AL MOMENTO y el negocio tendrá que pegar el código nuevo en su web. ¿Cambiar la clave?') &&
              void a.hacer(async () => poner(await pedir('POST', 'clave')), 'Clave cambiada. Manda el código nuevo al negocio.')
            }
          >
            Cambiar la clave
          </button>
        </div>
        <p className="!mt-3 text-suave">El chat aparece en su web cuando el negocio está <strong>activo</strong> y en las webs de «El chat en su web» (PI-16): en prueba o pausado, no sale aunque el código esté pegado. Antes de activar, usa «Probar el chat». Ya activo, para verlo en local añade <code>localhost</code> y abre la web de prueba: <code className="[overflow-wrap:anywhere]">http://localhost:4310/prueba.html?key={n.widgetKey}</code></p>
      </div>
    </Bloque>
  );
}

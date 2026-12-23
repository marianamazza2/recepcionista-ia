// =============================================================================
// Configuración del portal: la portada y sus cuatro pantallas (PC-26 · N.9)
// =============================================================================
//   #/configuracion                         la portada: cada línea dice lo que hay
//   #/configuracion/negocio[/seccion]       datos, servicios, reglas
//   #/configuracion/equipo[/seccion[/id]]   horario, hace, especiales
//   #/configuracion/sabe[/seccion]          documentos, preguntas, habla
//   #/configuracion/web[/seccion]           chat, recordatorios, google
//
// Con sección, se llega a ella: en el ordenador se baja hasta allí; en el
// móvil, se abre. Las secciones son las de ficha/, las mismas del panel
// (PC-05), contra las mismas rutas de la API.
// =============================================================================

import { useEffect, useState, type ReactNode } from 'react';

import type { Documentos as DocumentosNegocio, EstadoGoogle, Negocio } from '../api';
import { ProveedorAcordeon, type Props } from '../ficha/comun';
import { DiasEspeciales, Equipo } from '../ficha/equipo';
import { Datos, Reglas, Servicios } from '../ficha/negocio';
import { resumenChat, resumenDatos, resumenDocumentos, resumenEquipo, resumenEspeciales, resumenGoogle, resumenHabla, resumenHorario, resumenPreguntas, resumenRecordatorios, resumenReglas, resumenServicios } from '../ficha/resumen';
import { ComoHabla, Documentos, Preguntas } from '../ficha/sabe';
import { Chat, Recordatorios } from '../ficha/web';
import { useApiNegocio } from '../negocio-api';
import { GoogleCalendar } from '../paginas/Google';
import { Icono, useCarga, useMovil } from '../ui';
import { Pantalla } from './Marco';

const GRUPOS = {
  negocio: { titulo: 'Tu negocio', corto: 'Datos, servicios y reservas' },
  equipo: { titulo: 'Equipo y horarios', corto: 'Horarios, festivos y ausencias' },
  sabe: { titulo: 'Lo que sabe Tiqsi', corto: 'Documentos, preguntas y tono' },
  web: { titulo: 'Web y conexiones', corto: 'Chat, recordatorios y Google' },
} as const;
type Grupo = keyof typeof GRUPOS;

export function Configuracion({ ruta, ...p }: Props & { /** Lo que va detrás de `#/configuracion`. */ ruta: string[] }) {
  const [grupo, seccion, id] = ruta;
  if (!grupo || !(grupo in GRUPOS)) return <Portada negocio={p.negocio} />;
  return <PantallaDeGrupo key={grupo} grupo={grupo as Grupo} seccion={seccion ?? null} id={id ?? null} {...p} />;
}

function Portada({ negocio: n }: { negocio: Negocio }) {
  const { pedir } = useApiNegocio();
  const movil = useMovil();
  const { datos: docs } = useCarga(() => pedir<DocumentosNegocio>('GET', 'documentos'), [n.id]);
  const { datos: google } = useCarga(() => pedir<EstadoGoogle>('GET', 'google'), [n.id]);
  const filas: Record<Grupo, [string, string, string][]> = {
    negocio: [['datos', 'Datos del local', resumenDatos(n)], ['servicios', 'Servicios', resumenServicios(n)], ['reglas', 'Reservas y cancelación', resumenReglas(n)]],
    equipo: [['hace', 'Tu equipo', resumenEquipo(n)], ['horario', 'Horario', resumenHorario(n)], ['especiales', 'Días especiales', resumenEspeciales(n, false)]],
    sabe: [['preguntas', 'Preguntas frecuentes', resumenPreguntas(n)], ['documentos', 'Documentos', resumenDocumentos(docs, false)], ['habla', 'Cómo habla', resumenHabla(n)]],
    web: [['chat', 'El chat en tu web', resumenChat(n)], ['recordatorios', 'Recordatorios', resumenRecordatorios(n)], ['google', 'Google Calendar', resumenGoogle(google)]],
  };
  const grupos = Object.keys(GRUPOS) as Grupo[];
  const pideAtencion: Partial<Record<Grupo, string>> = {};
  for (const [g, texto] of [['sabe', filas.sabe[1]![2]], ['web', filas.web[2]![2]]] as const) if (/revisar/.test(texto)) pideAtencion[g] = texto.split('. ')[1]!;
  return (
    <Pantalla titulo="Configuración" sub={movil ? undefined : 'Todo lo que Tiqsi necesita para atender como tú'}>
      <section aria-label="Pídeselo al Asistente" className="tq-sobre-negro rounded-tarjeta bg-negro text-blanco">
        {movil ? (
          <a href="#/asistente" className="flex min-h-[84px] items-center gap-4 rounded-tarjeta px-5 no-underline">
            <Icono n="asistente" tam={24} />
            <span className="flex-1"><b className="block text-lg font-semibold">También puedes pedirlo</b>«El peeling ahora cuesta 65 €»</span>
            <Icono n="adelante" />
          </a>
        ) : (
          <div className="flex flex-wrap items-center gap-5 px-8 py-6">
            <Icono n="asistente" tam={24} />
            <div className="flex-1 basis-60"><h2 className="tq-titulo-tarjeta">También puedes pedirlo</h2><p className="!mt-1 text-base">«El peeling ahora cuesta 65 €»</p></div>
            <a className="tq-boton tq-boton--sobre-negro" href="#/asistente">Abrir el Asistente</a>
          </div>
        )}
      </section>
      <div className="grid gap-3 md:gap-6 lg:grid-cols-2">
        {grupos.map((g) => (
          <section key={g} aria-label={GRUPOS[g].titulo} data-guia={`config-${g}`} className={movil ? 'tq-seccion' : 'tq-tarjeta'}>
            {movil ? (
              <Entrada a={`#/configuracion/${g}`} titulo={GRUPOS[g].titulo} detalle={pideAtencion[g] ?? GRUPOS[g].corto} atencion={g in pideAtencion} />
            ) : (
              <>
                <h2 className="tq-titulo-tarjeta mb-3.5">{GRUPOS[g].titulo}</h2>
                {filas[g].map(([id, titulo, detalle]) => (
                  <a key={id} href={`#/configuracion/${g}/${id}`} className="tq-fila hover:bg-fondo">
                    <span className="tq-fila__texto"><b className="text-base font-semibold">{titulo}</b><span className={`truncate ${/revisar/.test(detalle) ? 'font-semibold' : 'text-suave'}`}>{detalle || '\u00a0'}</span></span>
                    <Icono n="adelante" />
                  </a>
                ))}
              </>
            )}
          </section>
        ))}
      </div>
      <section aria-label="Privacidad" className={movil ? 'tq-seccion' : 'tq-tarjeta !py-3'}>
        {movil ? (
          <Entrada a="#/privacidad" titulo="Privacidad" detalle="Los datos de tus clientas" />
        ) : (
          <a href="#/privacidad" className="tq-fila !border-0"><span className="tq-fila__texto"><b className="text-base font-semibold">Privacidad</b><span className="text-suave">Si una clienta pide sus datos o que la borres</span></span><Icono n="adelante" /></a>
        )}
      </section>
    </Pantalla>
  );
}

function Entrada({ a, titulo, detalle, atencion }: { a: string; titulo: string; detalle: string; atencion?: boolean }) {
  return (
    <a href={a} className="flex min-h-[76px] items-center justify-between gap-4 py-3.5 no-underline">
      <span className="flex min-w-0 flex-col gap-[3px]"><b className="tq-titulo-tarjeta">{titulo}</b><span className={atencion ? 'font-semibold' : 'text-suave'}>{detalle}</span></span>
      <Icono n="adelante" />
    </a>
  );
}

function PantallaDeGrupo({ grupo, seccion, id, ...p }: Props & { grupo: Grupo; seccion: string | null; id: string | null }) {
  const movil = useMovil();
  const [abierta, abrir] = useState<string | null>(seccion);
  // Un enlace directo abre su sección y lleva hasta ella.
  useEffect(() => {
    abrir(seccion);
    if (seccion) requestAnimationFrame(() => document.getElementById(seccion)?.scrollIntoView());
  }, [seccion]);
  // «Tu equipo» y «Cambiarlo en Equipo» abren a la primera persona; «Horario», el local.
  const activas = p.negocio.profesionales.filter((x) => x.activo);
  const quien = seccion === 'hace' || seccion === null ? (id ?? activas[0]?.id ?? null) : null;
  const dosColumnas = (a: ReactNode, b: ReactNode, clase = 'lg:grid-cols-2') => (
    <div className={`grid items-start gap-3 md:gap-6 ${clase}`}>
      <div className="flex min-w-0 flex-col gap-3 md:gap-6">{a}</div>
      <div className="flex min-w-0 flex-col gap-3 md:gap-6">{b}</div>
    </div>
  );
  return (
    <Pantalla titulo={GRUPOS[grupo].titulo} volver={{ a: '#/configuracion', texto: 'Configuración' }}>
      <ProveedorAcordeon value={{ plegable: movil, abierta, abrir }}>
        {grupo === 'negocio' ? (
          dosColumnas(<><Datos {...p} /><Servicios {...p} /></>, <Reglas {...p} />)
        ) : grupo === 'equipo' ? (
          <Equipo key={`${seccion}-${id}`} {...p} quien={quien}><DiasEspeciales {...p} /></Equipo>
        ) : grupo === 'sabe' ? (
          dosColumnas(<Documentos {...p} />, <><Preguntas {...p} /><ComoHabla {...p} /></>)
        ) : (
          <>
            <Chat {...p} />
            {dosColumnas(<Recordatorios {...p} />, <GoogleCalendar negocio={p.negocio} />)}
          </>
        )}
      </ProveedorAcordeon>
    </Pantalla>
  );
}

# admin/ — el panel interno y el portal del cliente

**Dos apps, un proyecto.** Desde la Fase 9, `admin/` tiene dos entradas:

| Entrada | Quién | Dónde | Habla con |
|---|---|---|---|
| `index.html` → `src/main.tsx` | **Mariana** (Fase 4) | `/panel/` | `/api/admin/…` |
| `portal.html` → `src/portal/main.tsx` | **el cliente** (Fase 9) | `/portal/` | `/api/portal/…` |

Están juntas a propósito (D-88): así el portal reutiliza **tal cual** la
ficha, la agenda, los estilos y las piezas comunes, en vez de duplicarlas y,
con ellas, las reglas (PC-05). Cada una tiene su config de Vite
(`vite.config.ts` y `vite.portal.config.ts`) y su carpeta de salida (`dist` y
`dist-portal`).

El panel ve todos los negocios, sus conversaciones y teléfonos: tiene que
estar cerrado. El portal ve **solo el suyo**. Qué hace cada uno y cómo se
usan: [`README.md`](README.md).

## El aspecto: un solo design system (PC-28)

Las dos apps llevan el mismo aspecto, el del design system «Tiqsi», en Design
(enlazado en el manual de producto):

- **`src/tiqsi.css` es el único sitio** con colores, letras y medidas (tokens)
  y con las piezas (`.tq-…`). Todo va dentro del contenedor `.tq`. Las letras
  se sirven desde nuestro servidor, nunca desde Google.
- **Ninguna pantalla escribe un color a mano**: lo comprueba
  `tests/aspecto.test.ts`. Las excepciones son las que manejan el color del
  negocio o una imagen: `ficha/web.tsx`, `logo.ts` y `portal/adjuntar.ts`.
- **Igual para todos los clientes**: nada de temas, ni colores o logo del
  negocio en el portal, salvo la vista previa del chat de su web.
- El color significa algo: de quién es una cita (`colorDePersona(orden)`; el
  orden lo da la API) o que algo va mal. Nunca va solo: está escrito al lado.
- Si falta una pieza, se añade también al design system.
- **Accesible**: se llega a todo con el teclado y se ve dónde se está,
  contraste AA (también los textos de ejemplo de los campos), 44 px lo que se
  toca en el móvil y nada se mueve de lado desde 320 px. Lo mide
  `tests/e2e/aceptacion.e2e.ts` en todas las pantallas del portal.

## Pantallas compartidas: `negocio-api.tsx`

Las secciones de la ficha (`src/ficha/`) y la agenda (`src/paginas/Agenda.tsx`)
son las mismas en los dos sitios; cambia cómo se juntan: el panel las pone todas
en `src/paginas/Ficha.tsx`, con Publicar, y el portal las reparte en
`src/portal/Configuracion.tsx` (PC-26): la portada y cuatro pantallas,
`#/configuracion/{negocio|equipo|sabe|web}[/seccion]`. En el móvil van plegadas
(`Seccion` y `ProveedorAcordeon`, en `ficha/comun.tsx`): abrir una cierra la
anterior sin desmontarla, y dice «Sin guardar» si falta guardar. No llaman a una API concreta: piden la de su
contexto con `useApiNegocio()` y usan caminos **relativos al negocio**
(`datos`, `servicios/:id`, `agenda`). Cada app pone el suyo con
`<ProveedorNegocio>`.

`ver` ('panel' | 'portal') es lo **único** que cambia: con `'portal'` no se
ven el tope mensual, activar/pausar, la clave del widget ni el código para
pegar en la web (PC-09). **No cambia ninguna validación.** Si hace falta algo
que solo vale en un sitio, va detrás de `ver`, nunca en una copia de la
pantalla.

## Reglas

1. **Solo habla con nuestra API** (`/api/admin/…` el panel, `/api/portal/…`
   el portal; mismo origen), nunca con Supabase directamente: ni
   `supabase-js`, ni claves en el navegador. El login también pasa por la API
   (`POST /api/admin/sesion`, `POST /api/portal/sesion`).
2. **La sesión, en `sessionStorage`** (se pierde al cerrar la pestaña), en
   `try/catch`. El token va en `Authorization`; nada de cookies. Un 401 se
   intenta renovar una vez y, si no, vuelta a "Entrar" (`src/api.ts`). El
   portal tiene su propia sesión y su propia clave de almacenamiento
   (`src/portal/api.ts`): son dos mundos y un token de uno no vale en el otro.
   `ErrorApi` sí es **la misma clase** para los dos (`src/error-api.ts`), para
   que `mensajeDe()` enseñe la frase que mandó la API.
3. **Las reglas de negocio no se repiten aquí.** El panel no valida horarios,
   solapes, colores ni límites: los valida la base y la API devuelve el error
   con palabras, que se enseña tal cual (`Aviso`). Aquí solo hay ayudas de
   forma (tipos de campo, `maxLength`).
4. **Lo que borra o corta, con confirmación:** pausar, cambiar la clave del
   widget (PI-09), desactivar algo con citas futuras (PI-04), cancelar una
   cita. Y un aviso que sí es del panel y no de la base: un horario propio
   fuera del horario del local se puede guardar (PD-01), pero se confirma
   antes (PI-18). Un festivo, una ausencia o un horario que deja fuera citas
   ya dadas: la API contesta `citas_afectadas` y el panel enseña el cartel
   (dejarlas o cancelarlas, PI-21). Cada guardado de una sección manda su
   `version` (PI-22): datos, reglas y chat guardan la de cuando se abrieron
   (sus formularios no se recargan solos) y la renuevan al guardar; las filas
   y el horario usan la de la ficha actual, porque se recargan con ella. Las cuentas de horarios son funciones puras en
   `src/horario.ts`, testeadas desde `tests/panel-horario.test.ts` y
   `tests/borrado.test.ts` (`trabajaAlgunDia`, PI-20). Los avisos en **ámbar**
   no impiden guardar, solo advierten: un servicio que no hace nadie, un
   horario propio fuera del local (PI-18) y una profesional que no trabaja
   ningún día (PI-20, 13/11/2026); esa última además hace que el negocio no se
   pueda activar, y eso lo impide la base (PI-03).
5. **Lo que se ve de una conversación se pinta como texto** (React escapa):
   nunca `dangerouslySetInnerHTML`. Lo escribe gente de fuera.
6. **El logo se reduce en el navegador** (`src/logo.ts`, PI-10): el servidor
   no tiene librerías de imagen. Antes de aceptar cualquier tamaño, se intenta
   decodificar la imagen: un archivo renombrado se rechaza y conserva el logo
   anterior (aceptación 15). El límite final lo pone la base (D-75).
7. **Textos para Mariana en español de España, de tú** (como verá el cliente
   la Fase 9). Usable en portátil; en el móvil, que no se rompa.
8. **Sin router ni librería de estado**: rutas por hash (`#/negocios/…`,
   `useRuta`) y `useCarga`/`useAccion` en `src/ui.tsx`. Dependencias solo de
   desarrollo (React, Vite, Tailwind): lo publicado son estáticos.
9. `dist/` y `dist-portal/` son generados (los compilan `npm run dev`,
   `npm run build:panel`, `npm run build:portal` y `npm run build:vercel`); no
   se editan a mano.
10. **La agenda es visual** (PC-16, PC-27) y la dibuja una rejilla propia con
    CSS, sin librería de calendario (D-89). **Qué horas están abiertas no se
    calcula aquí**: viene de la API (`app.tramos_efectivos`), así que lo
    sombreado es exactamente lo que el motor considera cerrado. La cita y «Nueva
    cita» se abren en `Ventana` (`ui.tsx`), que flota al lado de su hueco sin mover el
    calendario (en el móvil, desde abajo). Lo que se apunta se dibuja ya en la rejilla
    (`[data-borrador]`), y todo lo que lo cerraría pasa por `sinPerder`, que pregunta si
    hay algo escrito; lo cubre `tests/e2e/agenda.e2e.ts`. Una cita se
    mueve y cambia de duración arrastrándola (`arrastre.ts`): solo dice dónde se soltó;
    `Confirmar` pregunta y llama a `citas/:id/mover` con `duracionMin`. Nunca se guarda
    sin ese sí: sale un email. La semana hace lo
    mismo que el día (`HuecoSemana` para apuntar) y nada saca de la vista elegida. Al
    pincharla se editan su día y sus horas (`Detalle`), por la misma ruta. El
    botón de filtro abre las casillas del equipo (`Filtro`, varias a la vez) en las tres vistas;
    no hay «Nueva cita» en la Agenda: se apunta en un hueco (`HuecoLibre`, un botón también para el teclado);
    las cuentas salen de `seVe`, y en la semana se apunta con alguien de lo elegido. En el móvil es
    la misma rejilla (`Dia movil`) y se coge con el dedo, manteniendo pulsado.
11. **El portal tiene un solo menú** (PC-25, `portal/Marco.tsx`): Inicio,
    Agenda, Asistente y Configuración; la cuenta, en el nombre del negocio. En
    el móvil, una fila arriba y el menú tras la hamburguesa. Una cita de «Hoy»
    abre `#/agenda/cita/:id`: la Agenda con esa cita abierta, no otra ficha. Las del
    recuadro negro, igual, con `/:fecha` detrás: pueden ser de otra semana. Al entrar: el
    Asistente durante el alta (la primera vez, el Inicio, por la guía), el Inicio después (`portal/Inicio.tsx`, PC-24).
    Su mascota suena una vez al entrar (`Mascota tipo="noche"`, `.tq-timbre`, PC-29): todo
    en CSS y dentro de `prefers-reduced-motion: no-preference`.
    El logo es `Logo` (`ui.tsx`, PC-29): el nombre con la q hecha timbre, en el menú y en la entrada.
    `Mascota` es el timbre suelto: personaje e icono. «by mazzmkt» (en minúsculas) solo va en la entrada.
    Cada opción dice para qué es (PC-31): una frase por opción en `MENU`, al
    lado con ratón o teclado y escrita debajo donde no hay ratón
    (`@media (hover: none)`); va con `position: fixed` porque el menú recorta.
    **El acceso** (`portal/Entrar.tsx`, PC-33): todo va en el marco `Recepcion`,
    con el logo pequeño y la mascota asomada (`.tq-asoma`). Al abrir la página sube (`tq-sube`) y, al llegar, suena
    con la animación del Inicio (`.tq-timbre`; `--timbre-espera` dice cuándo empieza). Una vez por carga de la página
    (`yaSubio`), no en cada pantalla del acceso, y nada con «reducir movimiento». El formulario usa una sola escala: el título
    (`tq-titulo-pantalla`), 16 px para leer y escribir y 14 px para etiquetas, ayudas y enlaces; lo mide `acceso.e2e.ts`.
    La primera vez, el email viene del enlace y no se edita (PC-35). La contraseña
    olvidada (`#/recuperar`, PC-34) nunca dice si un email tiene cuenta.
    En el ordenador, el recuadro negro del Inicio enseña una fila de reservas y «Ver todas»
    (PC-24): cuántas caben lo mide `useCabenEnFila`; lo cubre `tests/e2e/inicio.e2e.ts`.
    Debajo, la semana en una franja y, a la par, «Hoy» (`CITAS_HOY`) y «Esperan tu llamada»
    (`LLAMADAS`). Sin datos, ninguna tarjeta se quita: `Vacia` dice qué saldrá ahí.
    Sin llamadas, `NadieEspera`: al marcar la última, `Confeti` (`ui.tsx`) cae una vez por
    detrás, sin mover la tarjeta; con «reducir movimiento», no hay. De cada reserva, solo quién y cuándo. El foco pasa al título.
    **El Inicio del alta** (PC-30) lleva una línea de tiempo (`LineaDeTiempo`:
    completar, revisión, publicar), que sigue después de enviarlo, y ofrece el Asistente o Configuración; guardar
    a mano vuelve a pedir el estado del alta (`pedir` en `App.tsx`), porque
    puede completar un paso (PC-32: lo decide el servidor, no la pantalla).
    «Completar» abre el Asistente en ese paso (`#/nuevo/:paso`), que pregunta
    las casillas de esa sección (PC-36, guion en `src/alta/prompt.ts`).
    Los chats cuelgan de «Asistente» en el menú (PC-25): la flecha y «Nuevo chat» son
    `ConChats` (`Marco.tsx`) y la lista, `portal/Chats.tsx`. Es la misma en el móvil; quien
    cambia de pantalla es `navegar`, que allí también cierra el menú. «Asistente» lleva al
    último chat (`destinoDe`); uno en blanco (`#/asistente`), solo con el icono. Lo vacío
    ofrece «Pídeselo al Asistente», que abre `#/nuevo/:pedido`; en las secciones
    compartidas sale solo si el contexto trae `pedirAlAgente` (el panel no lo
    pone). El resumen para confirmar lo dibuja `portal/Chat.tsx` con los datos
    que manda el agente: **el formato no lo inventa el modelo**. Sus botones
    mandan un mensaje normal con `resumenId`; si está guardado o no lo decide la
    API. Las direcciones antiguas siguen llevando a su sitio.
13. **Adjuntos (PC-21)**: el «+» de la caja (`Chat.tsx`) abre «Añadir fotos y
    documentos» con el aviso de no subir datos de clientas; también se arrastra o
    se pega. Las fotos se achican en el navegador antes de subir (`adjuntar.ts`:
    2000 px, JPEG) porque Vercel no acepta peticiones de más de 4,5 MB. Las
    miniaturas se piden con la sesión en la cabecera (`urlDeAdjunto`), nunca con
    una `<img src>` a la API.
12. **Selectores de test estables**: las respuestas del chat llevan
    `data-rol="asistente"` (y las del cliente `data-rol="cliente"`); la caja
    es «Escribe tu mensaje». Usá eso, no clases de Tailwind.
13. **La manita en todo lo que se pincha** (Mariana, 20/11/2026): Tailwind 4
    deja los botones con la flecha normal, así que `estilos.css` devuelve
    `cursor: pointer` a botones, desplegables, casillas y fechas (y
    `not-allowed` a lo desactivado), en el panel y en el portal a la vez. Un
    botón nuevo no necesita `cursor-pointer`; lo que se pincha y no es un
    `button` ni un enlace (un `div` con `onClick`), sí. El e2e del portal lo
    comprueba.
14. **Documentos (Fase 5)**: una sección más de la ficha compartida
    (`Documentos`, en `ficha/sabe.tsx`), igual en el panel y en el portal. Subir un
    PDF o una foto viaja en **binario** con su nombre en `x-nombre`
    (`src/cuerpo.ts`: `pedir()` acepta un `File`), un texto en JSON. La lista
    llega ya comparada con la configuración: por cada dato que no coincide,
    un recuadro «¿Cuál es el correcto?» con los botones **«Es 60 € (lo de mi
    configuración)»** y **«Es 55 € (lo del documento): cámbialo»** (este
    pide confirmación y recarga la ficha; un horario con citas afectadas
    saca el cartel de PI-21); si el documento quedó viejo, «Corregirlo» o
    «Reemplazar» (PB-01, PB-04). Se vuelve a pedir cada vez que cambia la
    ficha, porque un cambio de precio puede dejar un documento viejo.
15. **Los dos topes son de Mariana** (PC-09, PC-22): en «El chat en su web»
    del panel, el de las clientas y el del chat del portal; el portal no ve
    ninguno. En Consumo, el chat del portal va en su columna, con su % y el
    aviso del 80 % (ámbar, rojo al llegar), y lo que costó leer documentos,
    en otra (PB-07).
16. **Recordatorios (Fase 6)**: una sección más de la ficha compartida
    (`Recordatorios`, en `ficha/web.tsx`): encendidos o no, cuántas horas antes
    (1–168) y el email del negocio (al que llegan las respuestas, PN-09). El
    **dominio propio** del remitente solo se ve y se cambia en el panel: la
    API no lo manda al portal ni lo acepta de él. En la agenda, el email de
    la clienta es **obligatorio** al cargar una cita a mano (PN-07). En
    Consumo, una columna «Emails» con los del mes y los recordatorios, fuera
    del tope (PN-10).
17. **Google Calendar (Fase 7)**: la última sección de la ficha compartida
    (`paginas/Google.tsx`), con las rutas `google/…`.
    Conectar **solo en el portal** (PG-04: la cuenta es del negocio); al
    volver de Google la dirección trae `?google=conectado|cancelado|caducado|error`, se
    dice qué pasó y se quita. El aviso de PG-11 está siempre a la vista. El
    panel ve además el último error, la cola y la última lectura. La
    pregunta de los borrados en masa (PG-06) sale con «Sí, cancelarlas» y «No,
    devolverlas a Google». En la **agenda**: lo ocupado en Google, rayado
    («Ocupado en Google», sin títulos, clase `ocupado-google`) cuando PG-05
    está encendido; la cita cancelada desde Google lo dice; y «Mover la
    cita» (día y hora, misma profesional y servicio) llama a
    `citas/:id/mover`, el mismo camino que usa Google al mover una entrada.

18. **Privacidad (RGPD)**: `paginas/Privacidad.tsx`, la misma en el panel
    (pestaña) y en el portal (`#/privacidad`). Lo que se busca va en el cuerpo
    de la petición, nunca en la dirección. Borrar pide confirmación enseñando
    sus citas por venir (PL-10). La fecha del contrato (PL-01) está en
    «Publicar» y solo se edita con `ver: panel`. El texto para su web (PL-07)
    sale de la API, no del código. «Derivaciones» enseña solo el motivo (PL-12).
19. **La guía de la primera vez (PC-23)**: `src/portal/guia.ts` (los carteles,
    cuándo salen y dónde se colocan; puro, con `tests/guia.test.ts`) y
    `src/portal/CartelGuia.tsx` (el cartel). Señala por `data-guia` (el marco
    del portal) o por el `id` de una tarjeta de Configuración: si cambiás uno
    de esos, cambialo también en `guia.ts`. Son 5 y 6; los dos
    empiezan en Inicio y pasan por las cuatro opciones del menú, en su orden (la primera vez, `App.tsx` abre Inicio). Lo visto se guarda en la cuenta
    (`POST /api/portal/guia`), nunca en el navegador.
20. **En el portal solo se mueve `main`**; la página entera, nunca: así la barra
    de arriba no desaparece. Por eso `main` es `relative`: sin eso, un campo
    oculto (`sr-only`) de la ficha estira la página.

## Tests

`npm run test:e2e` incluye `tests/e2e/panel.e2e.ts` y
`tests/e2e/portal.e2e.ts` (Chrome, cuentas falsas, modelo simulado): el
segundo hace el camino entero, de la invitación a la cita, y deja capturas de
cada pantalla en ordenador y en móvil (`PORTAL_CAPTURAS`).
`tests/e2e/aceptacion.e2e.ts` guarda **cada ajuste** de Configuración y lo mira
en la base: un ajuste nuevo se añade ahí. La API que hay
debajo la cubren `tests/admin-api.test.ts`, `tests/portal-api.test.ts` y
`tests/alta-chat.test.ts`; Documentos, `tests/documentos.test.ts` y el paso
12 del e2e del portal. `npm run typecheck` comprueba también `admin/`
(`tsc -p admin`), las dos apps.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../AGENTS.md#8-mantener-esta-documentación).

- Una ruta nueva de la API → `src/api/admin/rutas.ts`, su fila en
  [`src/api/README.md`](../src/api/README.md) y su test.
- Una sección nueva → la tabla de [`README.md`](README.md).
- Si cambia cómo se comporta el producto, el manual de Research Desk
  (skill `sync-research-desk`).

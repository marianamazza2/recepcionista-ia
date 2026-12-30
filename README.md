# Recepcionista IA

Agente conversacional multi-cliente que atiende y agenda citas. Un motor, muchas
configuraciones. Spec completo en [`_specs/`](_specs/).

> **Reglas de negocio:** [`_specs/decisiones-producto.md`](_specs/decisiones-producto.md)
> — cómo se calculan los huecos, márgenes, antelación, quién atiende, qué pasa al
> cancelar o mover una cita. Las de las fases 0 a 2, decididas el 16/10/2026;
> las del widget (PW-01 a PW-17) y las del panel (PI-01 a PI-14), decididas el
> 28/10/2026; las que aparecieron al construirlo y probarlo (PI-15 a PI-19), el 29 y el 30/10/2026,
> y PI-20 el 13/11/2026. Las del portal (PC-), los documentos (PB-) y los
> recordatorios (PN-), en sus fases. **El producto se llama Tiqsi** (PD-07,
> 15/12/2026).
>
> **Decisiones técnicas:** `docs/DECISIONES.md` (local, no se sube): por qué el
> esquema está como está y las trampas conocidas (zonas horarias, buffers,
> `service_role` y RLS).

**Estado: Fase 7 (Google Calendar) cerrada el 23/12/2026** (PR #17, publicada
el 22/12): probada con un Google inventado, con una cuenta de pruebas de Google de
verdad, contra la base de la nube y en la web publicada (58 de 58 pruebas OK, con
los emails repetidos el 23/12). Ver [Google Calendar](#google-calendar-fase-7).
**En curso: el RGPD** (PL-01 a PL-14), construido y probado en local el
23/12/2026; falta la nube. Ver [Protección de datos](#protección-de-datos-rgpd).
**Fase 6 (recordatorios) cerrada el 10/12/2026.** Antes, **Fase 9**
(portal del cliente y alta por chat) cerrada el 20/11/2026, en local y en la nube, con el portal publicado en
https://recepcionista-ia-api.vercel.app/portal/ (solo con el enlace de
invitación o con cuenta). Probada con los 76 casos del plan de aceptación,
los 3 de la nube incluidos («Informe de pruebas · Fase 9», Research Desk).
El proveedor de email de verdad (PC-15) quedó conectado en la Fase 6
(Resend). **Fase 9b** (el
chat del portal como los chats de IA conocidos: historial de chats, alta por
temas, portal siempre visible; PC-17 a PC-20) publicada el 21/11/2026 (PR #10
y su migración en la nube). **Fase 5** (lo que sabe el negocio: sus
documentos, PB-01 a PB-09, y el tope del chat del portal, PC-22) publicada
el 24/11/2026 (PR #12) y cerrada el 9/12/2026: plan de pruebas 59/59 OK, la
web publicada incluida. **Fase 6** (recordatorios por email, PN-01 a PN-10;
email obligatorio para reservar, PN-07; Resend como proveedor real, PN-09)
publicada y cerrada el 10/12/2026 (PR #14): plan de pruebas 61/61 OK, la web
publicada incluida. La tarea que los manda corre en la nube cada 15 minutos
(pg_cron): ver [Recordatorios (Fase 6)](#recordatorios-fase-6). Un negocio nuevo se da de alta **hablando con un
chat**: Mariana le genera su enlace de invitación desde su panel (PC-02), él
crea su cuenta con el código que le llega al email (PC-11), el chat le
pregunta una cosa cada vez siguiendo el guion que dictó ella y, al terminar,
aparece **su portal**, con su configuración, su **agenda visual** (PC-16) y
el mismo chat para pedir cambios. Ver [El portal del cliente
(Fase 9)](#el-portal-del-cliente-fase-9).

Antes, la **Fase 4 (panel interno) cerrada el 12/11/2026**, en local y en la
nube, con el panel publicado en
https://recepcionista-ia-api.vercel.app/panel/ (solo con cuenta, PI-01).
Y, en la rama `email-y-codigo` (13/11/2026): la clienta se identifica por
su **email** (PA-17), la confirmación de la cita le llega **por email** con un
archivo para el calendario (PW-18) y, para ver, cancelar o mover sus citas
desde el chat, tiene que escribir el **código** que le llega a ese email
(PA-16). El SMS queda apagado. Ver [Email y código](#email-y-código-antes-de-la-fase-9).
Hay un **panel** (`admin/`, `npm run dev` → http://localhost:4312/panel/) donde se da de alta un negocio entero sin SQL
(datos, servicios, profesionales, horarios, festivos, reglas, preguntas
frecuentes y el chat en su web), se activa o se pausa, se copia el código del
widget, se prueba el chat, se ven las conversaciones (con las herramientas que
usó el agente), las derivaciones, la agenda (con citas a mano fuera de la
rejilla, PR-04) y el consumo. Ver [Panel interno (Fase 4)](#panel-interno-fase-4).

Fase 3 (canal widget web): el agente de la Fase 2 ya
atiende **desde una web**: una burbuja de chat que el negocio pega con una
línea, un endpoint que resuelve el negocio por la clave pública del widget, el
registro de lo que consume cada negocio (con tope mensual) y la confirmación
(SMS hasta el 13/11/2026; ahora email, PW-18) con la página de la cita (con un proveedor de prueba: no se envía
nada de verdad). Se prueba con la demo de Clínica Olea, una clínica de
medicina estética inventada de Barcelona (`npm run dev`).

Debajo siguen el núcleo del agente (Fase 2: entiende lo que pide la clienta,
usa el motor con herramientas y responde en el tono del negocio) y el motor de
reservas (Fase 1).

> **Para trabajar en el repo** (personas o agentes): empezá por
> [`AGENTS.md`](AGENTS.md) — la forma de trabajo, las reglas que no se rompen y
> qué documentación hay que actualizar con cada cambio. Cada carpeta
> importante tiene además su propio `AGENTS.md` (y `README.md` donde hace
> falta).

---

## Qué hay en la base

```
supabase/
├── migrations/          32 migraciones, versionadas y en orden de dependencias
├── seed.sql             "Estética Aurora" (tests) y "Clínica Olea" (demo)
└── tests/               tests SQL de aserción (22 archivos)
scripts/
├── run-sql-tests.sh     runner de los tests SQL
└── con-supabase.sh      ejecutar un comando contra la nube
src/
├── api/                 las rutas HTTP: widget, chat, página de la cita (Fase 3) y el panel en admin/ (Fase 4)
├── adapters/
│   ├── booking/         BookingAdapter (maestro §7), SupabaseAdapter y errores tipados
│   ├── channels/        web-widget.ts: sesión, idempotencia, límites, tope, consumo, emails
│   ├── calendario/      CalendarioEspejo (Fase 7): Google Calendar de verdad (REST) y el falso
│   ├── email/           EmailProvider, el de prueba (PW-18) y Resend (Fase 6, PN-09)
│   └── sms/             SmsProvider y el proveedor de prueba (apagado desde PW-18)
├── calendario/          el espejo de Google Calendar (Fase 7): conectar, la cola, lo que vuelve de Google, lo ocupado
├── citas/               emails de confirmación, cancelación, código y recordatorio (Fase 6), página del enlace, agenda y citas a mano (PI-14)
├── config/business.ts   lo que el agente sabe de un negocio, leído de la base
├── core/                EL NÚCLEO (Fase 2). No se toca por cliente
│   ├── agent.ts         el loop: tool use, historial, límites, derivar
│   ├── prompt.ts        system prompt desde la configuración
│   ├── tools/           las 8 herramientas (definición strict + ejecución)
│   ├── guardrails.ts    límites del loop y respuestas fijas
│   ├── time.ts          hora local del negocio ↔ UTC (cambio de hora incluido)
│   ├── phone.ts         teléfonos a formato +34…
│   └── costes.ts        coste aproximado de las llamadas
├── db/                  cliente, tenant, clientas, conversaciones, consumo, widget, negocios, visor, personas del panel
├── dev/                 npm run dev: la demo y el panel en local
└── cli/
    ├── chat.ts          npm run chat: conversar por la Terminal
    ├── eval.ts          npm run agent:eval: los 25 escenarios con el modelo real y el juez de tono
    ├── consumo.ts       npm run consumo: el informe de consumo de un negocio
    ├── borrado.ts       npm run borrado: retención, datos de una clienta, borrarla y la tarea de cada noche (PD-13, PL-06)
    ├── conversacion.ts  npm run conversacion: leer el chat de una clínica, apuntado y sin sus datos (PL-09, PL-14)
    ├── texto-privacidad.ts  npm run texto:privacidad: cargar el texto para la web de la clínica (PL-07)
    ├── panel-cuenta.ts  npm run panel:cuenta: crear una cuenta del panel
    └── build-widget.ts  npm run build:widget: genera widget/dist/widget.js
widget/                  el chat embebible (TypeScript sin dependencias)
admin/                   el panel interno (React + Vite + Tailwind, Fase 4)
demo/                    la web inventada de Clínica Olea, con el widget pegado, y prueba.html (cualquier negocio)
tests/                   tests TypeScript (motor, herramientas, prompt, loop, widget…)
```

| Migración | Qué trae |
|---|---|
| `…120000_extensions_y_contexto` | `btree_gist`, `vector` y el esquema `app` (resolución de tenant) |
| `…120100_tenant_y_configuracion` | `businesses`, `services`, `staff`, `staff_services`, `business_hours`, `time_off` |
| `…120200_operacion` | `customers`, `appointments` y **la restricción `no_overlap`** |
| `…120300_conversacion` | `conversations`, `messages`, `escalations` |
| `…120400_conocimiento` | `knowledge_docs`, `knowledge_chunks` (vacías hasta la Fase 5) |
| `20261123120000_conocimiento_tipo_imagen` | Fase 5: `knowledge_doc_tipo` admite `imagen` (PB-02), en su propia migración (T-04). Aplicada en local y en la nube (24/11/2026) |
| `20261123120100_base_de_conocimiento` | Fase 5: documentos (resumen, origen, borrador, páginas, ilegibles), trozos con búsqueda de texto en español sin tildes (PB-09 la A, `app.buscar_conocimiento`), `knowledge_valores` (PB-04/PB-01), límites de PB-06 (`RA011`), `usage_events.concepto` (PB-07), `businesses.tope_portal_usd` (PC-22) y el adjunto que sale del chat al guardarse (PB-06). Aplicada en local y en la nube (24/11/2026) |
| `…120500_integraciones_y_consumo` | `integrations`, `usage_events` |
| `…120600_rls` | RLS y políticas de aislamiento en las 15 tablas |
| `…120700_book_appointment` | esqueleto del RPC de reserva atómica (Fase 0) |
| `20261016120000_ajustes_por_negocio` | antelación, intervalo de huecos, margen al cierre y modo de asignación por negocio |
| `20261016120100_motor_disponibilidad` | `app.slot_es_valido` (la única fuente de verdad) y `available_slots` |
| `20261016120200_book_appointment_completo` | `book_appointment` completo, asignación automática, advisory lock y `ultima_profesional` |
| `20261016120300_ultima_profesional_pasada` | PR-06: `ultima_profesional` solo cuenta citas ya pasadas y atendidas |
| `20261016120400_cancelacion_por_negocio` | PR-07: modo de cancelación (solo informar / bloquear) y plazo en horas, por negocio |
| `20261016120500_cliente_sin_solape` | PR-08: una clienta no puede tener dos citas que se pisen (`no_overlap_cliente`, `RA006`) |
| `20261016120600_lock_por_clienta` | PR-08: lock por clienta en `book_appointment`, para dos reservas simultáneas de la misma clienta |
| `20261016130000_widget_web` | Fase 3: clave, dominios, color, privacidad y tope del widget en `businesses`; token de sesión (hash) e IP (hash) en `conversations`; `usage_events` en US$ y con su conversación; `appointment_links` y `sms_messages` |
| `20261028100000_widget_logo` | Fase 3: `businesses.widget_logo`, el logo del círculo de la cabecera del widget como data URL (PW-17) |
| `20261030120000_dias_libres` | Fase 4: `staff_dias_libres`, los días que una profesional no trabaja aunque el local abra (PI-19); `app.tramos_efectivos` no le da horario esos días |
| `20261028120000_panel_interno` | Fase 4: `panel.personas` (quién entra al panel, PI-01), preguntas frecuentes en `knowledge_docs` con su límite (PI-08, `RA007`), `conversations.prueba` (PI-13), `escalations.resuelta_at` (PI-07), `negocio_lo_que_falta()` y no activar sin lo mínimo (PI-03, `RA008`), y el modo manual de `slot_es_valido`/`book_appointment` (PR-04, PI-14) |
| `20261102120000_horarios_sin_solape` | Fase 4, aceptación 31: exclusiones por local/profesional y día; tramos contiguos permitidos (PD-01). Aplicada en local y en la nube (12/11/2026) |
| `20261113120000_email_y_codigo` | PA-16, PA-17, PW-18: `customers.email` en minúsculas, único por negocio (y el teléfono, único solo entre las fichas sin email); `conversations.verificada_at`; `codigos_verificacion` (solo el hash, 3 intentos) y `email_messages`, con RLS. Aplicada en local y en la nube (13/11/2026: SQL 13/13 y TypeScript 210/210 por los dos modos del pooler) |
| `20261113130000_borrado_y_avisos` | PD-13: `app.borrar_conversaciones_vencidas()` (el texto del chat caduca a los 6 meses; la conversación, la ficha, las citas y el consumo se quedan) y `app.borrar_clienta()` (derecho de supresión: su texto fuera, sus conversaciones desligadas, su ficha anónima y sus citas en pie). PI-20: `app.profesional_trabaja_algun_dia()` y `negocio_lo_que_falta()` ya no cuenta a quien no trabaja ningún día. Aplicada en local y en la nube (13/11/2026: SQL 14/14 y TypeScript 222/222 por los dos modos del pooler) |
| `20261122120000_adjuntos_del_portal` | Fase 9b: `portal.adjuntos` (fotos y PDF del chat del portal, PC-21) y el borrado de PD-13 que también se los lleva. Aplicada en local y en la nube (22/11/2026: SQL 17/17 y TypeScript 266/266 en la nube, en los dos modos del pooler) |
| `20261121120000_chats_del_portal` | Fase 9b: `conversations.titulo`, `oculta_at` y `continua_de` (varios chats en el portal, PC-17) y `portal.alta.secciones_hechas` (el alta por temas, PC-18). Aplicada en local y en la nube (21/11/2026: SQL 16/16 y TypeScript 261/261 en la nube; el portal publicado, probado con un negocio inventado) |
| `20261224130000_recuperar_password` | PC-34: un código de `portal.codigos` puede ser de una cuenta (`cuenta_id`), para cambiar la contraseña olvidada. Aplicada en local y en la nube (23/12/2026) |
| `20261224120000_inicio_del_portal` | PC-24: `appointments.prueba` y cuándo abre y cerró el local (`app.abierto_del_local`, `app.ultimo_cierre`) y qué reservó Tiqsi (`app.reservas_de_tiqsi`). Aplicada en local y en la nube (23/12/2026) |
| `20261223140000_guia_primera_vez` | PC-23: `portal.cuentas.guia_entrada_at` y `guia_portal_at`, qué recorridos de la guía terminó o saltó cada cuenta; las que ya existían quedan marcadas. Aplicada en local y en la nube (23/12/2026) |
| `20261223130000_motivos_de_acceso` | RGPD (PL-14): el motivo de leer un chat en la base, de una lista fija, y quién lo leyó, fijo. **Aplicada solo en local** (23/12/2026) |
| `20261223120000_proteccion_de_datos` | RGPD: `businesses.contrato_firmado_el` (PL-01) y `negocio_lo_que_falta` con contrato y privacidad (PL-07); `accesos_conversacion` y `borrados_clientas`, que no se editan (RA014); `panel.textos`; `borrada_at` y `contenido_borrado_at`; `app.borrar_clienta` entera (RA013 con citas por venir, PL-10) y `app.borrado_nocturno`. **Aplicada solo en local** (23/12/2026) |
| `20261221120000_google_calendar` | Fase 7: `google_conexiones` (el `state` del OAuth, solo su hash), `calendario_entradas` (una por cita, id fijo), `calendario_cola` (la escribe el trigger `app.encolar_calendario`, D-113), `calendario_ocupado` (PG-05) y `calendario_avisos`; estado de la conexión en `integrations`; `appointments.reprogramada_desde` y `cancelada_desde`; `businesses.google_bloquear_ocupado`; `p_duracion_min` en `slot_es_valido` y `book_appointment` (PG-10) y `RA012`. Aplicada en local (21/12/2026) y en la nube (22/12/2026: SQL 20/20 y las 326 pruebas TypeScript, repartidas entre los dos modos del pooler) |
| `20261119120000_portal_cliente` | Fase 9: esquema `portal` (invitaciones con hash y caducidad, códigos, cuentas, sesiones y estado del alta), `staff_turnos_sueltos` (PC-06) y `conversations.alta` (PC-14); `tramos_efectivos` y `slot_es_valido` aplican los turnos sueltos. Aplicada en local y en la nube (20/11/2026: SQL 15/15 y TypeScript 256/256 por los dos modos del pooler) |

### Las dos garantías que ya están puestas

**1. Es imposible solapar dos citas.** No es una comprobación del código ni una
promesa del LLM: es una restricción de exclusión en Postgres.

```sql
EXCLUDE USING gist (staff_id WITH =, tstzrange(start_at, end_at) WITH &&)
WHERE (estado <> 'cancelada')
```

Aunque dos reservas lleguen en el mismo milisegundo, la segunda se rechaza con
SQLSTATE `23P01`. Las canceladas no bloquean su hueco.

Y lo mismo **por clienta** (PR-08): una clienta no puede tener dos citas que
se pisen (`no_overlap_cliente`, y `RA006` desde `book_appointment`).

**2. Ningún negocio ve datos de otro.** Dos barreras independientes:

- **FK compuestas.** Cada tabla hija declara `UNIQUE (business_id, id)`, y las
  referencias van por `(business_id, …)`. Una cita del negocio A con un
  profesional del negocio B no se puede insertar ni a propósito.
- **RLS** activo en las 29 tablas, con política por `business_id`.

El tenant del contexto lo resuelve `app.current_business_id()`: primero el GUC
`app.business_id` (lo fija el backend con `app.set_business_id()` al abrir la
transacción), y si no, el claim `business_id` del JWT. Sin ninguno de los dos
devuelve `NULL` y no se ve nada — denegar por defecto.

> **Cómo encajan las capas:** el backend del MVP corre con `service_role`, que
> tiene `BYPASSRLS`, y filtra por `business_id` en cada consulta. Esa es la
> primera barrera. RLS es la segunda: cubre todo lo que no pase por el backend.

---

### El motor de reservas (Fase 1)

**Una sola regla de "hueco válido".** `app.slot_es_valido(negocio, servicio,
profesional, inicio)` decide si un inicio es reservable y, si no, por qué. La
usan las dos caras del motor, así que nunca se ofrece un hueco que después no
deja reservar:

- `available_slots(negocio, servicio, desde, hasta, [profesional])` → los huecos
  libres, uno por profesional y hora, ordenados. Máximo 31 días por consulta.
- `book_appointment(…)` → reserva. Con `p_staff_id` NULL asigna sola a la
  profesional con menos citas ese día (PD-03).
- `ultima_profesional(negocio, clienta)` → para *"la última vez te atendió
  Marta"*: la última cita ya pasada y atendida (PR-06).

Qué comprueba, en este orden: horario (el propio de la profesional reemplaza al
del local), rejilla del intervalo, que el servicio quepa antes del cierre,
festivos y ausencias, antelación mínima, solape con otra cita y margen.

**Dos reservas a la vez.** `book_appointment` serializa por profesional con un
advisory lock, porque `no_overlap` no protege el margen. Probado con
conexiones simultáneas en `tests/concurrency.test.ts`.

### Errores

Cada rechazo tiene su código, y el adaptador lo convierte en una clase para que
el agente no tenga que conocer Postgres:

| SQLSTATE | Error TypeScript | Significa | Qué hace el agente |
|---|---|---|---|
| `23P01` | `SlotTakenError` | Hueco ocupado | Ofrecer otro hueco |
| `RA001` | `OutsideHoursError` | Fuera del horario de esa profesional o del local | Decir que no abre y ofrecer los más cercanos (PD-04) |
| `RA002` | `TimeOffError` | Festivo o ausencia | Igual que RA001 |
| `RA003` | `TooSoonError` | No respeta la antelación mínima | Explicarla y ofrecer el primer hueco válido |
| `RA004` | `BufferConflictError` | Pisa el margen de otra cita | Ofrecer otro hueco |
| `RA005` | `NoStaffAvailableError` | Asignación automática sin nadie libre | Ofrecer otros huecos |
| `RA006` | `CustomerBusyError` | La clienta ya tiene una cita que se pisa (PR-08) | Decir qué cita tiene; si quiere, mover o anular la anterior |
| `RA007` | — (panel) | Más de 20 preguntas frecuentes o de 4.000 caracteres (PI-08) | El panel lo dice con palabras |
| `RA008` | — (panel) | Activar un negocio al que le falta lo mínimo (PI-03) | El panel dice qué falta |
| `RA012` | `SlotTakenError` | Ocupado en el Google Calendar del negocio (PG-05, solo si lo encendió y la reserva no es a mano) | Como un hueco ocupado: ofrecer otro |
| `RA013` | — (portal y panel) | Borrar a una clienta con citas por venir (PL-10) | El portal pregunta y las cancela antes |
| `RA014` | — | Editar o borrar un registro de accesos o de borrados (PL-05, PL-06) | Nada: nadie puede |
| `23514` | `StaffDoesNotProvideServiceError` | La profesional no hace ese servicio | Proponer otra profesional |
| `23503` | `InvalidReferenceError` | Algo no es de ese negocio o está inactivo | Error de programación: log y derivar |
| `22023` | `InvalidRangeError` | Rango de fechas inválido o de más de 31 días | Error de programación |

Además, sin código de Postgres: `BookingNotFoundError`,
`BookingNotCancellableError` y `TenantMismatchError`.

---

## El agente (Fase 2)

### Conversar por la Terminal

Hace falta `ANTHROPIC_API_KEY` en `.env` (nunca en el código ni en el chat).

```bash
npm run chat -- --negocio estetica-aurora                         # clienta nueva, sin identificar
npm run chat -- --negocio estetica-aurora --telefono +34600111222 # Ana Torres, ya identificada
npm run chat -- --negocio estetica-aurora --debug                 # ver herramientas y tokens
npm run chat -- --negocio estetica-aurora --telefono +34600111222 --nueva   # no retomar la anterior
```

Muestra la bienvenida del negocio y espera tus mensajes. `salir` o Ctrl+D para
terminar; al salir imprime los tokens y el coste aproximado. Con `--telefono`
de una clienta que existe, retoma su última conversación activa.

Para ver la cita en la base:

```bash
psql "$DATABASE_URL" -c "select c.nombre, s.nombre as profesional,
  a.start_at at time zone 'Europe/Madrid' as cuando, a.estado
  from appointments a join customers c on c.id = a.customer_id
  join staff s on s.id = a.staff_id order by a.created_at desc limit 5;"
```

### Los escenarios con el modelo real

```bash
npm run agent:eval                # los 25 escenarios y el juez de tono (≈ 1 US$; 1,6 repartidos en paralelo)
npm run agent:eval -- --solo 3    # solo uno
npm run alta:eval                 # el chat del alta y del portal con el modelo real (todos, ≈ 5 US$; con `-- --solo N`, solo uno)
npm run agent:eval -- --ver       # con la conversación entera
```

Cada uno imprime OK o FALLA y al final el coste total. Usan clientas de prueba
(`+34998…`, otro prefijo que el de los tests, para poder correrlos a la vez)
que se borran al empezar y al terminar.

### Cómo funciona por dentro

- **Solo actúa con herramientas** (`consultar_disponibilidad`, `crear_reserva`,
  `cancelar_reserva`, `reprogramar_reserva`, `buscar_reservas_cliente`,
  `identificar_cliente`, `derivar_a_humano`, `reservar_y_cambiar_cita_anterior`). Hablan en hora local del negocio;
  la conversión a UTC vive solo en `core/time.ts`.
- **Lo que no se puede saltar está en el código**, no en el prompt: solo sus
  citas (PA-08), cancelación bloqueada dentro del plazo (PR-07), nada de agenda
  tras derivar (PA-06), precios ocultos que nunca llegan al modelo, límites de
  vueltas y de tokens.
- **Cada conversación queda guardada** en `conversations` y `messages`
  (mensajes, llamadas a herramientas y tokens) y las derivaciones en
  `escalations`.
- **Modelo y esfuerzo por variable de entorno** (`AGENT_MODEL`, de serie
  `claude-opus-5`; `AGENT_EFFORT`, de serie `low`). Ver `.env.example`.
  El que lee los documentos al subirlos, `CONOCIMIENTO_MODEL` (vacío = el
  mismo).
- **Lo que sabe el negocio** (Fase 5): si tiene documentos, el agente tiene
  `buscar_en_conocimiento` y los busca cuando la respuesta no está en la
  configuración; lo de la configuración manda siempre (PB-01).

---

## El widget web (Fase 3)

### Probar la demo

Hace falta `ANTHROPIC_API_KEY` en `.env` y el Postgres local en marcha.

```bash
npm run dev
```

- Abrí **http://localhost:4310**: la web inventada de Clínica Olea con la
  burbuja abajo a la derecha. Escribí como una clienta; al reservar, el **email de
  prueba** sale en la consola de `npm run dev`, con su enlace (y el código, si
  pedís ver o cancelar una cita).
- El enlace (`http://localhost:4311/cita/…`) abre la página de la cita: la
  muestra y deja cancelarla (con PR-07, igual que el agente).
- Recargá la página: la conversación sigue (2 h desde el último mensaje, PW-03
  y PW-12; pasado ese tiempo, avisa y empieza otra). En otro navegador (o en
  una ventana privada) no se ve.
- `http://127.0.0.1:4310` es "otra web" para el widget (solo admite
  `localhost`): ahí no aparece (PW-06).

Son dos servidores a propósito, como en la realidad: la web del negocio
(`:4310`) y el nuestro, que sirve `widget.js` y la API (`:4311`). Si algún
puerto está ocupado: `API_PORT=5001 DEMO_PORT=5000 npm run dev`.

### La demo publicada (Vercel, PW-08)

Un proyecto de Vercel conectado al repo de GitHub: cada `git push` a `main`
publica. `vercel.json` le dice que corra `npm run build:vercel`, que arma
`.vercel/output` (la web de la demo, `widget.js` y una función para `/api/…` y
`/cita/…`, en Frankfurt). Detalle en D-73.

- **Dos dominios** en el proyecto: el de la demo (el que se enseña) y el del
  servidor del widget (`PUBLIC_API_URL`). El widget solo aparece en el de la
  demo, que tiene que estar en los `widget_dominios` de Clínica Olea en la nube.
- **Variables del proyecto** (Settings → Environment Variables):
  `DATABASE_URL` (Supabase, pooler en modo transacción, puerto 6543),
  `ANTHROPIC_API_KEY` y `PUBLIC_API_URL`.
- El email de prueba (confirmación y código) sale en los logs de la función (Vercel → Logs).
- Probar el build en local: `PUBLIC_API_URL=https://ejemplo.vercel.app npm run build:vercel`.

**La demo de ventas (Clínica Olea, A6).** Publicada el 04/11/2026 en
**https://recepcionista-ia-demo-bcn.vercel.app**: un dominio de producción
más del proyecto (Settings → Domains), así que sigue a producción y es
público. Un alias puesto a mano sobre un despliegue no sirve: la protección de
Vercel le pide iniciar sesión. `recepcionista-ia-jet.vercel.app` enseña lo
mismo. El widget sale de `recepcionista-ia-api.vercel.app`.

En la nube, Clínica Olea admite `recepcionista-ia-demo-bcn.vercel.app`,
`recepcionista-ia-jet.vercel.app`, `mazzmkt.com`, `www.mazzmkt.com` y
`localhost`, y su `privacidad_url` es la de demo-bcn. Si cambia una dirección,
hay que cambiar `widget_dominios` y `privacidad_url` por SQL. Nunca autorices un
dominio que no sea nuestro (`demo-clinica-olea.vercel.app` es de otra persona).

### Pegar el widget en una web

```html
<script src="https://<nuestro-servidor>/widget.js" data-key="wk_CLAVE_DEL_NEGOCIO" async></script>
```

Desde la Fase 4, todo esto se configura en el panel (bloque "El chat en su
web" y "Publicar", que da el código listo para copiar). En la base, por
negocio, en `businesses`: `widget_key` (la
genera la base), `widget_dominios` (los hosts exactos de su web: con y sin
`www.` son dos), `widget_color`, `widget_logo` (data URL de su logo, PW-17),
`privacidad_url` y `tope_mensual_usd` (de
serie 100). Detalle en [`widget/README.md`](widget/README.md) y el contrato de
las rutas en [`src/api/README.md`](src/api/README.md).

### Lo que protege un endpoint público

- **Dominio** (PW-06): solo responde, con CORS, a los dominios del negocio.
- **Sesión:** el navegador guarda un token; la base, solo su hash. Sin token
  válido no se lee ni se escribe ninguna conversación.
- **Idempotencia:** cada mensaje lleva un `clientMessageId`; si llega dos veces
  (red lenta, doble clic, reintento), se devuelve la misma respuesta y no se
  reserva dos veces. Los mensajes de una conversación van de uno en uno.
- **Límites** (PW-05): 1.000 caracteres, 20 mensajes por conversación y hora,
  10 conversaciones nuevas por hora desde la misma conexión. Al pasarse, texto
  fijo con el teléfono del local, sin llamar a la IA.
- **Tope mensual** (PW-04): al llegar al tope del negocio, texto fijo con el
  teléfono, sin llamar a la IA.
- **Errores:** nunca llega un error interno al navegador.

### Ver el consumo

```bash
npm run consumo -- --negocio estetica-aurora               # el mes en curso
npm run consumo -- --negocio estetica-aurora --mes 2026-10
```

Mensajes, conversaciones, citas, tokens y coste (US$) del mes, y el % del tope;
avisa desde el 80 %. Cuenta lo que pasa por el widget (no las pruebas por la
Terminal); las de "Probar el chat" del panel, aparte. Lo mismo, para todos los
negocios a la vez, en el panel → Consumo.

### Borrar datos (PD-13, PL-06)

Lo normal es que lo haga la clínica desde su portal ([Protección de
datos](#protección-de-datos-rgpd)). Desde la Terminal:

```bash
npm run borrado                                                   # qué se borraría (no borra)
npm run borrado -- --si                                           # la pasada de cada noche, ahora
npm run borrado -- --si --meses 12                                # con otra retención
npm run borrado -- --negocio clinica-olea --clienta maria@x.com   # ensayo para una clienta
npm run borrado -- --negocio clinica-olea --clienta maria@x.com --descargar datos.html
npm run borrado -- --negocio clinica-olea --clienta maria@x.com --si   # con citas por venir, además --cancelar-citas
npm run borrado -- --programar                                    # la tarea de cada noche (pg_cron): solo con visto bueno
```

Con `RESEND_API_KEY` en `.env`, `--cancelar-citas` manda el email **de verdad**.

Decidido el 13/11/2026 (PD-13): **el texto del chat caduca a los 6 meses**; la
ficha de la clienta, sus citas y el consumo se guardan siempre. Y si una
clienta ejerce su derecho de supresión, se borra **ella**: su texto entero, sus
conversaciones desligadas y su ficha anónima, con sus citas en pie para no
agujerear la agenda del negocio. **Sin `--si` no borra nada.** El borrado es
real; las copias de seguridad de Supabase lo conservan hasta que rotan.

Con el RGPD caducan también, a los 6 meses, el contenido de los emails y SMS y
el resumen de las derivaciones (queda el motivo). La fila del email se queda:
de ella dependen no repetir recordatorios y el recuento de envíos.

En la nube **todavía no corre solo**: `--programar` lo deja puesto cada noche a
las 03:15 UTC dentro de la base, y espera el visto bueno de Mariana.

---

## Panel interno (Fase 4)

La herramienta de Mariana (no la del cliente, que es la Fase 9). Spec:
[`_specs/fase-4-panel-interno.md`](_specs/fase-4-panel-interno.md); reglas
PI-01 a PI-20 en `decisiones-producto.md`; cómo está hecho en
[`admin/README.md`](admin/README.md).

### Crear tu cuenta (una vez)

Las cuentas son de **Supabase Auth** del proyecto en la nube (sin Docker no hay
Auth local) y, además, hay que estar en la lista `panel.personas` de la base
(PI-01). No hay registro público.

1. En `.env`: `SUPABASE_PROJECT_REF` y `SUPABASE_ANON_KEY` (ya estaban) y
   `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API; solo la usa
   este comando, nunca sale de tu máquina).
2. En Supabase → Authentication → Sign In / Providers, desactivá **"Allow new
   users to sign up"** (sin registro público).
3. Crear la cuenta y darte acceso en la base local; la contraseña la pide la
   Terminal sin mostrarla:

   ```bash
   npm run panel:cuenta -- --email tu@email
   ```

4. Para el panel publicado, lo mismo contra la nube (la cuenta ya existe: solo
   comprueba la contraseña y te añade a la lista de esa base):

   ```bash
   ./scripts/con-supabase.sh npm run panel:cuenta -- --email tu@email
   ```

### Usarlo en local

`npm run dev` y abrí **http://localhost:4312/panel/**. Además de la demo de
Aurora, `http://localhost:4310/prueba.html?key=wk_…` es una web de prueba que
carga el widget de **cualquier** negocio activo con `localhost` en sus
dominios. El widget solo aparece con el negocio **activo** (PI-16): antes de
activarlo, se prueba con "Probar el chat" del panel.

### Publicado (PI-02, 12/11/2026)

Va en el mismo proyecto de Vercel, bajo `/panel/`:
**https://recepcionista-ia-api.vercel.app/panel/**. Vercel tiene
`SUPABASE_PROJECT_REF` y `SUPABASE_ANON_KEY` (sin ellas el panel respondería
"no configurado"); sin cuenta, la API responde 401 `no_autorizado`. Las
cuentas de la nube se crean con
`./scripts/con-supabase.sh npm run panel:cuenta -- --email …` (la contraseña
la escribe Mariana en su Terminal). Si algún día se quiere una dirección
propia: un tercer dominio y `PANEL_HOST` con ese dominio (su raíz lleva al
panel).

---

## El portal del cliente (Fase 9)

La herramienta del **negocio** (la de Mariana es el panel). Spec:
[`_specs/fase-9-portal-cliente.md`](_specs/fase-9-portal-cliente.md); reglas
**PC-01 a PC-20** en `decisiones-producto.md` (el aspecto de chat, de la Fase
9b: [`_specs/fase-9b-chat-portal.md`](_specs/fase-9b-chat-portal.md)); el
guion del alta, en la nota «Guion del alta por chat» de Research Desk.

El camino entero:

1. **Mariana genera el enlace** desde su panel, en la pestaña «Su portal» de
   cada negocio: ligado a ese negocio y al email del contacto, de un solo uso,
   caduca a los 7 días y se puede anular o generar otro (PC-02). Se le manda
   por email y se enseña una vez para copiarlo (en la base queda solo su hash).
2. **El cliente abre el enlace**, recibe un código de seis dígitos en ese
   email, elige su contraseña y ya tiene cuenta. A partir de ahí entra con su
   email y su contraseña: no hay registro público (PC-11).
3. **Dentro le recibe el Asistente**, un chat con sugerencias y sus
   conversaciones anteriores (una por tema, PC-17). Hace el alta —su negocio,
   sus servicios, su equipo, sus horarios y sus reglas de reserva— **en el
   orden que quiera** (PC-18), una cosa cada vez y con un resumen para
   confirmar al final de cada sección, con botón o por escrito (PC-03).
4. **El menú es siempre el mismo** —Inicio, Agenda, Asistente y
   Configuración (PC-25)—: lo vacío dice «Pídeselo al Asistente» y
   abre un chat con ese pedido. También puede **rellenarlo a mano** en
   Configuración: cuenta igual, y al final pulsa «Enviar a revisión»
   (PC-30, PC-32). Al terminar las cinco secciones, a Mariana le
   llega el aviso en su panel para revisarlo y activarlo (PC-13).
5. **Después** entra por el **Inicio**: qué ha reservado Tiqsi desde que
   cerró, las citas de hoy (al pulsar una, se abre en la Agenda), a quién llamar y la semana (PC-24). Ve y
   cambia su configuración a mano, en cuatro grupos (PC-26; las mismas
   secciones y las mismas reglas que el panel), ve su **agenda** y pide cambios al chat
   («Núria no viene el jueves»). No ve el tope ni puede activar su negocio:
   eso es de Mariana (PC-09).

### La agenda visual (PC-16)

En el portal y en el panel, la misma: el **día** con una columna por
profesional y las horas hacia abajo, la **semana** con una columna por día, lo
cerrado sombreado, cada cita como un bloque. Se pincha un hueco para **cargar
una cita a mano** (PI-14: a cualquier hora, nunca fuera de horario, en festivo
ni encima de otra) y una cita para verla y **cancelarla** (con su email,
PW-10), en una ventana sobre el calendario. Se arrastra para moverla, y su
borde de abajo para cambiar lo que dura (PC-27). Cada persona tiene su color y, en el móvil
es el mismo calendario (PC-27).

### Turnos sueltos (PC-06)

Una profesional puede trabajar **un día concreto** fuera de su horario de
siempre. Ese día manda sobre su horario y sobre los días que no trabaja; si es
festivo del local, la agenda se abre **solo para ella y solo esas horas**. Se
carga desde el portal y desde el panel.

### Usarlo en local

`npm run dev` levanta también el portal en
**http://localhost:4312/portal/**. Para probarlo: en el panel, pestaña «Su
portal» de un negocio → «Generar el enlace» → copiar el enlace y abrirlo. El
código del email sale en la Terminal (proveedor de prueba, PW-18). Antes del
primer cliente real hay que conectar un proveedor de email de verdad (PC-15).

### Lo que cuesta

El chat del portal (el alta y los cambios de después) **no cuenta para el tope
mensual** del negocio: el tope es para atender clientas (PW-04). Se registra
aparte y se ve aparte en `npm run consumo` y en el panel (PC-14).

---

## Recordatorios (Fase 6)

Decididos por Mariana el 9/12/2026 (PN-01 a PN-10,
`_specs/decisiones-producto.md`):

- **Uno por cita, por email**, 24 h antes de serie (cada negocio lo cambia:
  de 1 a 168 h). Si así no le da tiempo a cancelar sin coste, sale antes
  (plazo de cancelación + 2 h); nunca de noche: lo que caería entre las 21:00
  y las 9:00 sale a las 20:00 de la víspera. La regla vive en la base
  (`app.recordatorio_envio`, `app.recordatorios_pendientes`).
- **Solo recuerda**: la cita ya está confirmada; no se pide «confirmo que
  voy». Lleva día, hora, con quién, dirección, teléfono, la política de
  cancelación y el enlace a la página de la cita para **cancelar** (PR-07).
  Para cambiarla, el chat o el teléfono. Sin el tratamiento (PD-11).
- **Sin email no se reserva** (PN-07), ni por el chat ni a mano. Las clientas
  de antes sin email no reciben recordatorio.
- **«No quiero recibir recordatorios»** desde la misma página del enlace: vale
  para ese negocio y se puede deshacer (PN-08).
- **Remitente** (PN-09): sale como «Nombre del negocio
  <citas@dominio-de-MAZZMKT>» y las respuestas van al email del negocio; un
  negocio con dominio propio verificado puede salir de él (lo pone Mariana en
  el panel). Proveedor: Resend.
- **Coste** (PN-10): lo paga MAZZMKT; los emails salen en Consumo, aparte del
  tope de la IA.

Dónde se cambia: la ficha del negocio (sección Recordatorios), el portal y su
chat («que salgan 48 horas antes»). El dominio propio solo desde el panel.

```bash
npm run recordatorios -- --ensayo      # qué saldría ahora, sin mandar nada
npm run recordatorios                  # una pasada (con el proveedor que diga .env)
npm run recordatorios -- --programar   # en la nube: pg_cron llama a la ruta cada 15 min (necesita PUBLIC_API_URL y TAREAS_SECRET)
npm run recordatorios -- --desprogramar
```

En producción la tarea la dispara la propia base de Supabase (pg_cron +
pg_net) cada 15 minutos contra `POST /api/tareas/recordatorios`, con
`TAREAS_SECRET`. Es idempotente: nunca salen dos recordatorios para la misma
cita y hora (lo impide un índice único). Un envío fallido se reintenta hasta 3
veces. Sin `RESEND_API_KEY` y `EMAIL_DOMINIO` no se envía nada de verdad (el
email de prueba lo escribe en la consola).

## Google Calendar (Fase 7)

Decidido por Mariana el 15/12/2026 (PG-01 a PG-11,
`_specs/decisiones-producto.md`). **La agenda es la de Tiqsi; Google la
refleja.**

- El negocio lo conecta **desde su portal** (Configuración → Google Calendar),
  con su cuenta de Google (PG-04). Tiqsi crea un calendario propio, «Citas ·
  Nombre del negocio», y copia ahí las citas futuras: «Tiqsi - Núria: Limpieza
  facial», sin datos de la clienta (PG-03).
- Cada cita nueva, movida o cancelada se copia sola, y si Google no responde se
  reintenta: la cita vale igual (PG-08).
- Desde Google solo vuelven tres cosas: **borrar** la entrada cancela la cita;
  **moverla** o **cambiar su duración** cambia la cita si cabe (PG-06, PG-10).
  En los tres casos se avisa a la clienta por email (PG-11). Lo que no cabe
  vuelve a su sitio y el portal dice por qué. Si se borran más de 5 en 10
  minutos, se paran y el portal pregunta.
- **Opcional (PG-05):** no ofrecer a las clientas lo que el negocio tiene
  ocupado en su Google (sin ver los títulos). En la agenda sale rayado.
- Desconectar deja lo de Google en Google (PG-09).

```bash
GOOGLE_FALSO=1 npm run dev   # con un Google inventado, sin cuenta ni claves
npm run dev                  # con el de verdad: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e INTEGRACIONES_CLAVE en .env
```

En local (http) Google no avisa de los cambios: los lee la tarea de cada 15
minutos o el botón «Sincronizar ahora». En Vercel (https) avisa al momento
(`/api/google/avisos`). Las direcciones de vuelta del OAuth que tiene el
proyecto de Google (`tiqsi-518410`, en modo de prueba) son
`http://localhost:4312/api/portal/google/vuelta` y
`https://recepcionista-ia-api.vercel.app/api/portal/google/vuelta`.

## Protección de datos (RGPD)

Reglas PL-01 a PL-14. Construido en local el 23/12/2026.

- **Activar** un negocio exige la fecha de firma del contrato (la pone Mariana en
  el panel) y el enlace a su política de privacidad. Lo impide la base.
- **Privacidad**, en el portal y en el panel: buscar a una clienta, descargar sus
  datos o borrarla. Si tiene citas por venir avisa, las cancela con su email y
  después la borra. Si el email no sale, no la borra todavía (PL-11).
- **Quién leyó qué:** abrir una conversación en el panel queda apuntado, y la
  clínica lo ve. Un año, sin poder cambiarlo. Si no se puede apuntar, no se abre.
  La lista de derivaciones enseña solo el motivo (PL-12).
- **Leer un chat en la base** de un negocio con contrato: `npm run conversacion
  -- --conv <id> --motivo "Fallo al reservar"`. Lo apunta en ese registro y tapa
  el nombre, el teléfono y el email. El motivo sale de una lista fija (PL-14).
- **El texto para la web de la clínica** no está en el repositorio (es público):
  se carga con `npm run texto:privacidad -- --archivo <texto.md>`. Hasta entonces
  la ficha dice que todavía no está listo.

---

## Ponerla en marcha

### Con Docker (la vía canónica)

```bash
supabase start
supabase db reset      # migraciones + seed.sql desde cero
./scripts/run-sql-tests.sh
```

### Sin Docker, contra un Postgres 17 local

`supabase db reset` necesita Docker. Si no lo tenés, el mismo resultado con el
runner de migraciones de la CLI apuntando a un Postgres cualquiera:

```bash
brew install postgresql@17 pgvector
brew services start postgresql@17
createdb recepcionista_dev

URL="postgresql://postgres@127.0.0.1:5432/recepcionista_dev"

supabase db push --db-url "$URL?sslmode=disable" --include-all
psql "$URL" -f supabase/seed.sql
DATABASE_URL="$URL" ./scripts/run-sql-tests.sh
```

En esta máquina el usuario de Postgres es el de macOS, no `postgres`:
`postgresql://marianamazzariello@127.0.0.1:5432/recepcionista_dev`.

Requiere las extensiones `btree_gist` (viene con Postgres) y `vector`
(`brew install pgvector`).

---

### En el proyecto Supabase (la nube)

Cada fase se cierra verificando ahí (PD-06). El proyecto es
`recepcionista-ia-dev`. En `.env` van `SUPABASE_PROJECT_REF`,
`SUPABASE_DB_PASSWORD` y `SUPABASE_ANON_KEY` (nunca en el código).

```bash
supabase login                                   # una vez, en una terminal normal
supabase link --project-ref eksixnahjjwrpdaqcosa # una vez
SUPABASE_DB_PASSWORD=… supabase db push          # o con la variable exportada
./scripts/con-supabase.sh psql -f supabase/seed.sql
./scripts/con-supabase.sh npm run test:sql
./scripts/con-supabase.sh npm test
SUPABASE_POOLER_MODO=transaccion ./scripts/con-supabase.sh npm test   # pooler en modo transacción (6543)
./scripts/con-supabase.sh npm run test:e2e
```

`con-supabase.sh` arma la cadena de conexión con los datos de `.env` y ejecuta
el comando contra la nube, sin escribir ni mostrar la contraseña.

---

## Los tests

Primera vez: `npm install` y copiar `.env.example` a `.env` con tu
`DATABASE_URL`. Los dos comandos la leen de ahí.

```bash
npm run test:sql                    # tests SQL (11 archivos)
./scripts/run-sql-tests.sh 07       # solo uno
npm test                            # tests TypeScript (181), el de concurrencia incluido
npm run test:e2e                    # la demo y el panel en Google Chrome, con el modelo simulado
npm run typecheck                   # comprobación de tipos (también la del widget y la del panel)

# Contra otra base, sin tocar .env:
DATABASE_URL="postgresql://…" npm test
```

### Tests SQL

Cada archivo de `supabase/tests/` corre en su propia transacción y termina en
`ROLLBACK`: monta sus fixtures, comprueba y no deja rastro. El único que mira
datos reales es `06_seeds.sql`. Usan fechas fijas de 2030 para no depender del
día en que se corren; la antelación se mide contra `now()`.

| Archivo | Cubre |
|---|---|
| `01_esquema.sql` | Extensiones, las 15 tablas de la Fase 0, tipos, índices, la restricción y el RPC |
| `02_anti_solapamiento.sql` | Solapes por delante, por detrás, contenidos, englobantes, exactos; citas pegadas; profesionales distintos; canceladas |
| `03_unicidad_cliente.sql` | `UNIQUE (business_id, telefono)` e integridad entre tenants |
| `04_rls_aislamiento.sql` | Cobertura de RLS tabla por tabla + aislamiento real con un rol sin privilegios |
| `05_book_appointment.sql` | El RPC: camino feliz, hueco ocupado y validaciones de pertenencia |
| `06_seeds.sql` | Que Estética Aurora esté cargada y sea coherente |
| `07_disponibilidad.sql` | `available_slots`: tramo partido, cierre (PR-02 en sus dos modos), intervalo, festivo, ausencia, filtro por servicio, horario propio, margen, canceladas, antelación, cambio de hora, rango máximo |
| `08_reserva_completa.sql` | `book_appointment`: cada motivo de rechazo con su código, asignación automática, `ultima_profesional`, que reserva y disponibilidad coincidan, y RLS |
| `09_widget.sql` | Fase 3: valores de serie y restricciones del widget, el token de sesión solo como hash, consumo enlazado a su conversación, enlaces y SMS (sin cruzar negocios) y su RLS; el formato y el tamaño del logo (PW-17) |
| `11_dias_libres.sql` | PI-19: la tabla de días libres (duplicados, día válido, otro negocio, RLS) y el motor: ese día no hay tramos ni huecos, no se reserva tampoco a mano, la asignación automática va a otra profesional, "no trabaja" gana a las horas propias, y `available_slots` y `slot_es_valido` coinciden minuto a minuto |
| `10_panel.sql` | Fase 4: `panel.personas` fuera de `public`, con RLS y sin política; preguntas frecuentes y su límite (RA007); conversación de prueba; derivación resuelta; lo que falta y no activar sin ello (RA008); citas a mano: sin rejilla ni antelación, pero nunca fuera de horario, en festivo, en una ausencia por horas, pisando otra cita o el margen |
| `12_horarios_sin_solape.sql` | Solapes de tramos del local y de una profesional, INSERT y UPDATE; tramos contiguos, medianoche y aislamiento entre horarios, días y negocios |
| `13_email_y_codigo.sql` | PA-17: email único por negocio, mismo móvil con dos emails, formato y minúsculas, sin email el teléfono sigue único; PA-16: el código solo como hash, 3 intentos, sin cruzar negocios; tipos de email; RLS |
| `24_recuperar_password.sql` | PC-34: un código es de una invitación o de una cuenta, nunca de las dos ni de nadie; se borra con la cuenta |
| `23_inicio_del_portal.sql` | PC-24: el último cierre (festivos, pausa del mediodía, sin horario), solo lo reservado por el agente y en pie, con el local cerrado o no, y una cita movida cuenta una vez |
| `22_guia_primera_vez.sql` | PC-23: una cuenta nueva no ha visto ninguna guía; marcar una no marca la otra ni la de otra cuenta |
| `21_proteccion_de_datos.sql` | RGPD: activar sin contrato o sin privacidad y fechas imposibles; los registros no se editan ni se borran antes de un año; el motivo, solo de la lista (PL-14); 6 meses y un día frente a un día menos; no se repiten recordatorios; borrar a una clienta y **buscarla en todas las tablas** sin encontrarla; RA013; aislamiento |
| `20_google_calendar.sql` | Fase 7: la cola (qué cambios encolan, pasadas sin entrada no, negocio sin conectar no), una sola entrada por cita y por id, la duración propia en el motor y RA012 (encendido o no, manual no), un aviso abierto por tipo y cita, y RLS en las cinco tablas |
| `19_recordatorios.sql` | Fase 6: valores de serie y restricciones; la hora del recordatorio (PN-01: 24 h de serie, a tiempo de cancelar, nunca de noche, cambio de hora, otra zona); qué citas tocan (confirmadas, con email, sin baja PN-08, negocio con recordatorios encendidos, sin cruzar negocios); nunca dos por cita y hora; cita movida; reintentos y máximo 3 |
| `14_borrado_y_avisos.sql` | PD-13: el texto vencido se borra y lo reciente no, la conversación y la ficha se quedan, el consumo no se toca, es idempotente; borrar a una clienta deja su ficha anónima y sus citas en pie, y una clienta de otro negocio se rechaza. PI-20: quien no trabaja ningún día no cuenta y el negocio no se activa; un tramo propio la devuelve a la cuenta |

La aserción de cobertura de `04` es la que importa a futuro: **falla si alguien
crea una tabla nueva y se olvida de activarle RLS o de darle política.**

### Tests TypeScript

| Archivo | Cubre |
|---|---|
| `tests/booking-adapter.test.ts` | Disponibilidad de Estética Aurora, reserva con y sin profesional, cancelación, reprogramación (y que si falla la original queda intacta), errores tipados, aislamiento entre negocios |
| `tests/concurrency.test.ts` | Seis conexiones al mismo hueco → entra una. Dos huecos que solo chocan por el margen → entra una. Una reserva sin confirmar hace esperar a la otra |
| `tests/time.test.ts` | Hora local ↔ UTC, con los dos cambios de hora (la hora que no existe y la que ocurre dos veces) |
| `tests/tools.test.ts` | Cada herramienta contra Aurora: consultar, identificar, crear, cancelar, mover, buscar, derivar; errores con alternativas; PA-08, PR-07 en sus dos modos, PR-05, PR-06, PD-04, PD-05; precio oculto |
| `tests/prompt.test.ts` | System prompt determinista, con los datos de Aurora, sin precios ocultos, sin fecha, que cambia con los modos PD-03 y PR-07, y sin datos de ningún negocio en el código |
| `tests/agent.test.ts` | El loop con un **modelo simulado** (sin coste): todas las herramientas y todos los resultados juntos, historial solo-añadir, mensajes y tokens guardados, derivar, límites, fallos y rechazos |
| `tests/widget-saludo.test.ts` | El saludo según la hora de la bienvenida del widget (PW-02) |
| `tests/widget-api.test.ts` | El endpoint del widget: solo lo público en la config, dominio no permitido, sesión y token de otro negocio, PW-03 (2 h), idempotencia (también simultánea, con una sola cita y un solo SMS), orden de dos mensajes a la vez, límites PW-05, tope PW-04, consumo y errores |
| `tests/cita-email.test.ts` | PW-18: el email de prueba al reservar (sin el tratamiento, enlace, `.ics`, sin token en la base), sin email no se manda nada, email fallido sin perder la cita; cancelar por el chat solo con el código (PA-16) y su aviso sin enlace (PW-10); la página del enlace (dos pasos, PR-07, token caducado) |
| `tests/codigo.test.ts` | PA-17: identificar por email (mayúsculas, mismo móvil con dos emails, ficha antigua sin email, sin email, email mal escrito, no cambiar de persona); PA-16: sin código no se ve, cancela ni mueve (ni se describe la cita que choca), con el código sí; hash, 3 intentos, 10 minutos, 3 por hora, no vale en otra conversación, sin email hay que llamar |
| `tests/consultas-sin-parametros.test.ts` | T-06: en `src/` ninguna consulta suelta va sin parámetros (colgaban el pooler de Vercel con muchas peticiones a la vez) |
| `tests/google-calendar.test.ts` | Fase 7, con el Google falso: conectar (PKCE, `state` de un solo uso y caducado (PG-19), tokens cifrados, calendario reutilizado), reservar/mover/cancelar → una entrada al día y sin la clienta, Google caído (PG-08), borrar en Google cancela con su email, borrados en masa (sí y no), mover y cambiar la duración (cabe y no cabe), título, eco y entradas nuevas, permiso retirado, calendario borrado, desconectar, PG-05 (huecos, agenda, todo el día, cita ya reservada), avisos de Google con y sin token, la tarea de 15 minutos y el aislamiento entre negocios |
| `tests/recordatorios.test.ts` | Fase 6: el texto del recordatorio (sin «confirmar» ni tratamiento); la pasada (sale una vez y a su hora, remitente y «responder a» del negocio, enlace tapado en la base, canceladas, sin email, negocio apagado, fallidos y reintentos, cita movida); los emails en el consumo, fuera del tope (PN-10); la baja y el alta desde el enlace (PN-08); la ruta programada (503, 401, 405, idempotente); Resend con un fetch simulado (A, B con vuelta a A, errores); y lo que añadió el plan de pruebas: completadas, «no vino» y negocio pausado, email sin política ni dirección y con emojis, cancelar desde la página sin otro email, y 200 citas en 5 negocios con el proveedor cayendo a mitad (cada una recibe uno, con su negocio) |
| `tests/consumo.test.ts` | Eventos de consumo por turno y modelo, mes natural del tope, informe y aviso del 80 % |
| `tests/privacidad.test.ts` | RGPD: la fecha del contrato, el registro de accesos (si falla, 503 y nada a la vista), derivaciones sin resumen (PL-12), buscar, descargar y borrar a una clienta (citas por venir, email que no sale, a la vez, negocio en pausa), aislamiento y sesiones, los chats leídos en la base (tapado, motivos, la skill consultar-base) |
| `tests/borrado.test.ts` | PD-13: el texto vencido se borra y el reciente no, la conversación y la ficha se quedan, es idempotente, RA009 con menos de un mes; borrar a una clienta (por email o teléfono) deja su ficha anónima y sus citas en pie, y RA010 si es de otro negocio. PI-20: la cuenta que pinta el ámbar del panel |
| `tests/vercel-build.test.ts` | La publicación de Vercel: la demo apunta a `PUBLIC_API_URL`, la función (Node 22, Frankfurt, 300 s) y sus rutas, y el archivo empaquetado respondiendo de verdad (dominio permitido y no permitido, 404) |
| `tests/admin-api.test.ts` | La API del panel con cuentas falsas: 401 en todas las rutas sin cuenta válida, entrar y renovar, alta completa y que el agente reserve, activar incompleto, desactivar un servicio con citas, preguntas frecuentes en el prompt y su límite, cambiar la clave, logo, festivos, horario (también solapes sin perder datos), normalización del teléfono del local, citas a mano (y que el agente al moverlas respeta la rejilla), probar el chat, visor, derivaciones, consumo separado, negocio pausado y aislamiento entre negocios |
| `tests/panel-horario.test.ts` | Las cuentas de horarios del panel: qué tramos propios caen fuera del horario del local (PI-18) y "Copiar a…" entre días |
| `tests/portal-inicio.test.ts` | PC-24: el Inicio por la API (lo reservado, hoy, la semana, Canarias), «Esperan tu llamada» sin el resumen y «Hecho», nunca de otro negocio |
| `tests/portal-colores.test.ts` | PC-27: el puesto de cada persona es el de alta y nadie cambia de color si alguien se va |
| `tests/configuracion.test.ts`, `tests/horario-editor.test.ts` | PC-26: lo que dice cada línea de la portada, y la semana normal: una pausa para todos los días sin pisar las distintas |
| `tests/aspecto.test.ts` | PC-28: ninguna pantalla de `admin/` escribe un color a mano |
| `tests/guia.test.ts` | PC-23: qué recorrido sale solo y cuándo no, cómo acaba cada uno y que el cartel nunca se sale de la pantalla |
| `tests/e2e/panel.e2e.ts` | `npm run test:e2e`: el panel en Chrome — entrar, alta mínima solo con el panel (horario copiado a los días laborables, el aviso de PI-18 al guardar un horario propio fuera del local, logo grande reducido solo), activar, reservar con su widget en la web de prueba, verlo en el visor, cita a mano en la agenda, consumo y el ámbar de PI-20 (una profesional sin ningún día) |
| `tests/e2e/privacidad.e2e.ts` | `npm run test:e2e`: Mariana ve las derivaciones sin el resumen y abre un chat, la clínica lo ve en su portal, descarga los datos de una clienta, la borra con una cita por venir, la agenda dice «Clienta borrada», y el móvil |
| `tests/e2e/aceptacion.e2e.ts` | `npm run test:e2e`: el portal nuevo a prueba — cada ajuste uno a uno contra la base, de 320 a 1920 px y con zoom, solo teclado, contraste, toques de 44 px, la API caída, el menú y el teclado del móvil, y dos clientes con marcas distintas |
| `tests/e2e/acceso.e2e.ts` | `npm run test:e2e`: entrar al portal y la primera vez con el enlace y la contraseña olvidada (PC-33 a PC-35), en todos los anchos, y Tiqsi subiendo y sonando al abrir |
| `tests/e2e/alta-a-mano.e2e.ts` | `npm run test:e2e`: el alta sin el Asistente (PC-30 a PC-32), «Completar» un paso con él (PC-36), la Agenda de una cuenta nueva (PC-27), de Configuración a «Enviar a revisión», y la ayuda del menú con ratón, teclado y táctil |
| `tests/e2e/agenda.e2e.ts` | `npm run test:e2e`: «Nueva cita» en una ventana sobre el calendario (PC-27) — a su lado y sin achicarlo, en cualquier columna y tamaño, guardar, no perder lo escrito, ver una cita y el móvil; arrastrarla para moverla (también de día, en la semana) o cambiar su duración, con ratón y con el dedo; editar su día y sus horas; lo mismo en la semana, sin salir de ella; y el filtro por profesional |
| `tests/e2e/inicio.e2e.ts` | `npm run test:e2e`: el Inicio del día a día (PC-24) — una sola fila de reservas en cualquier ancho, «Ver todas», la semana en franja, «Hoy» y «Esperan tu llamada» a la par, las tarjetas sin información, el móvil, abrir en la Agenda una cita de «Hoy» o del recuadro negro, el confeti de la última llamada y sonando al entrar (PC-29) |
| `tests/e2e/menu-chats.e2e.ts` | `npm run test:e2e`: los chats dentro del menú (PC-25) — la flecha, «Nuevo chat», muchos chats, buscar, renombrar, borrar, solo teclado, el móvil y una tableta |
| `tests/e2e/guia.e2e.ts` | `npm run test:e2e`: la guía de la primera vez (PC-23) — los dos recorridos, cerrar a mitad, saltar, otro navegador, repetirla, solo teclado, el móvil y la API caída |
| `tests/e2e/google.e2e.ts` | `npm run test:e2e`: Google Calendar con el Google falso — conectar desde el portal (ida y vuelta), la cita en Google, PG-05 rayado en la agenda, mover la cita y la sección en el panel |
| `tests/e2e/widget.e2e.ts` | `npm run test:e2e`: la demo en Chrome, de escribir a reservar, el email, recargar, otro navegador, cancelar por el enlace, un dominio no permitido y la conversación caducada (PW-12) |

Estos sí confirman en la base (la concurrencia no se puede probar de otra
forma). Limpian lo suyo al terminar: crean negocios de prueba que se borran, y
en Estética Aurora solo escriben con una clienta de prueba en fechas de 2030.

---

## El negocio de prueba

**Estética Aurora** (`Europe/Madrid`), con UUID fijos y legibles para poder
referirse a ellos desde los tests y las pruebas manuales:

| | |
|---|---|
| Servicios | Limpieza facial (60 min), láser (30), corporal (90), valoración (20) |
| Profesionales | Marta (facial, corporal, valoración) y Lucía (facial, láser, valoración) |
| Horario | L-M-X partido 9–14 / 16–20 · J 10–14 / 16–21 · V continuo 9–15 |
| Horario propio | Lucía los jueves solo 16–21 (PD-01) |
| Ajustes | Antelación 2 h · huecos cada 30 min · margen fuera del cierre · el agente pregunta con quién · cancelación: solo informa, plazo 24 h |
| Bloqueos | Festivo del miércoles 21/10, vacaciones de Lucía, formación de Marta |
| Bienvenida | *"Soy la asistente virtual IA de Estética Aurora…"* (PA-04; aviso de IA, PW-02) |
| Widget | Clave fija `wk_demo_estetica_aurora_0001`, solo en `localhost`, color `#8a5a63`, isotipo inventado (`demo/aurora-isotipo.svg`), tope 100 US$ |
| Preguntas frecuentes | Aparcamiento, formas de pago y bonos regalo (PI-08) |
| Citas | Dos el lunes 19/10 a las 10:00 (profesionales distintos) + una cancelada |

Marta no hace láser y Lucía no hace corporal a propósito: obliga al agente a
elegir profesional según el servicio en vez de al azar.

### El negocio de la demo

**Clínica Olea · Barcelona** (A6, 03/11/2026): la clínica de medicina estética
inventada que se enseña en las llamadas de venta y en mazzmkt.com. Sin
clientas ni citas, precios orientativos y textos sin promesas de resultados
(publicidad sanitaria). Solo la usa la prueba con el navegador; el resto de
tests siguen en Aurora.

| | |
|---|---|
| Servicios | Primera visita médica (30 min, 60 €), toxina botulínica (30, desde 300 €), ácido hialurónico (45, desde 350 €), peeling químico (45, desde 120 €), mesoterapia facial (45, desde 150 €), láser facial (45, desde 180 €) |
| Profesionales | Dra. Clara (todos) y Núria, enfermera (peeling y láser) |
| Horario | L–J 10–20 · V 10–15 |
| Ajustes | Los de Aurora: antelación 2 h, huecos cada 30 min, pregunta con quién, cancelación solo informa con plazo 24 h |
| Bienvenida | *"¡Hola! Soy la asistente virtual IA de Clínica Olea. ¿En qué puedo ayudarte?"* (texto de Mariana, 04/11/2026, con "IA" desde el 05/11/2026 por el aviso de IA, PW-02: la forma que se propone a cada negocio nuevo) |
| Widget | Clave `wk_demo_clinica_olea_0001`, color `#5c6b4f`, isotipo inventado (`demo/olea-isotipo.svg`), tope 20 US$. En local, solo `localhost`; en la nube, la demo publicada y mazzmkt.com |

---

## Qué NO está hecho (y en qué fase va)

| Pendiente | Fase |
|---|---|
| SMS (apagado desde PW-18; los recordatorios van por email, PN-02) | si un negocio lo pide (PW-07) |
| Encender el borrado de cada noche en la nube (PL-06; construido) | con el RGPD, con visto bueno |
| Avisar a la clínica por email cuando su recepcionista no puede terminar (PN-11) | su propio PR, después del RGPD |
| Guía para quien entra por primera vez (PC-23) | construida y probada en local y con la base de la nube, que ya está al día (23/12/2026); falta mergear. [`_specs/guia-primera-vez.md`](_specs/guia-primera-vez.md) |
| El portal nuevo (PC-23 a PC-36) | construido y probado en local y con la base de la nube, que ya está al día (23/12/2026); falta mergear el PR #19. El Asistente, probado con el modelo real (30/12/2026); el arreglo de los chats largos que salió de ahí, solo con el simulado. [`_specs/portal-rediseno.md`](_specs/portal-rediseno.md) |
| Documentos del negocio y búsqueda (base de conocimiento, PB-01 a PB-09) y tope del chat del portal (PC-22) | 5: publicada y cerrada (PR #12, 9/12/2026) |
| Recordatorios (y el proveedor de email real, PC-15) | 6: publicada y cerrada (PR #14 y #15, 10/12/2026). Resend conectado desde `avisos.mazzmkt.com`; la tarea corre en la nube cada 15 minutos |
| Las citas en el Google Calendar del negocio (PG-01 a PG-11; la agenda sigue en Tiqsi, no es un `GoogleCalendarAdapter`) | 7: publicada y cerrada (PR #17, 23/12/2026; 58 de 58 pruebas OK). Ver [Google Calendar (Fase 7)](#google-calendar-fase-7) |
| RGPD de los datos de salud: contrato de encargado, aviso de privacidad, registro de accesos (PD-11) | construido y probado en local (23/12/2026); faltan la nube y el abogado. Ver [Protección de datos](#protección-de-datos-rgpd) |
| WhatsApp (empresa dada de alta y verificación en Meta) | 8, después del RGPD |
| Supabase Pro (el gratuito se pausa tras unos días sin uso) | antes del primer cliente real |

### Email y código (antes de la Fase 9)

Decidido por Mariana el 13/11/2026 (PA-16, PA-17, PW-18), en la rama
`email-y-codigo`:

- **La clienta es su email.** El agente pide nombre y email, se lo repite para
  confirmarlo y pide un móvil "por si el centro necesita avisarte alguna
  eventualidad y/o cambio de tu cita". ~~Sin email reserva igual, pero para
  cambiar o cancelar tiene que llamar al local.~~ Desde PN-07 (Fase 6,
  9/12/2026), **sin email no se reserva**, ni por el chat ni a mano.
- **La confirmación llega por email**, con el enlace a la página de la cita,
  la política de cancelación del negocio y un `.ics` para el calendario. Sin
  el tratamiento (⚠️ por confirmar). Cancelar por el chat o desde el panel
  manda un aviso sin enlace. El SMS queda apagado.
- **Para ver, cancelar o mover una cita desde el chat, el código del email**:
  seis dígitos, 10 minutos, un solo uso, 3 intentos, como mucho 3 por hora y
  solo su hash en la base. Reservar no lo pide. Lo exigen las herramientas
  (`exigirCodigo`), no el prompt.
- **El panel**: la cita a mano pide también el email (obligatorio desde
  PN-07) y la agenda lo enseña.
- **Proveedor de email**: ~~de momento el de prueba, también en Vercel (sale en
  los logs)~~. Desde la Fase 6 (PN-09, 10/12/2026), **Resend**, desde
  `avisos.mazzmkt.com`. El de prueba sigue en local y en los tests.

### Cierre de la Fase 4 · 12/11/2026

- **Nube:** aplicada la migración que faltaba (`20261102120000_horarios_sin_solape`,
  aceptación 31) y actualizada la bienvenida de Olea y Aurora («asistente
  virtual IA», PW-02). Se borraron 12 negocios de prueba que dejó una pasada
  de tests cortada ese mismo día (slugs `*-test`).
- **Tests en la nube:** SQL 12/12, TypeScript 191/191 por el pooler en modo
  sesión y en modo transacción (el de Vercel).
- **Panel publicado:** responde en `/panel/` y la API rechaza sin cuenta (401).
- **Agente con el modelo real:** 15/15 escenarios y el juez de tono aprobó las
  23 respuestas (12/11, ≈ 0,70 US$).

### Verificación local de aceptación · 02/11/2026

Los casos 12 y 31 detectaron dos validaciones ausentes: teléfono del local con
letras y tramos de horario solapados. Se corrigen en la API (teléfono) y en
Postgres (horario), con regresiones TypeScript y SQL. El informe de aceptación
con los cinco escenarios de Mariana se mantiene en Research Desk. Esto no
cierra la Fase 4: la migración y la verificación en la nube están pendientes.

Aceptación local del logo (02/11/2026): también se decodifican las imágenes
pequeñas; un archivo renombrado se rechaza y conserva el logo anterior (caso 15).

### Plan de aceptación ejecutado en local · 05/11/2026

76 de los 79 casos del plan (el bloque P, en la nube, va después del merge),
más los cinco de Mariana. El informe con capturas está en Research Desk
(«Informe de pruebas · Fase 4»). Arreglos nuevos, cada uno con su test:

- **Caso 27:** un servicio que no hace ninguna profesional activa ya no llega
  al agente (antes lo ofrecía y acababa derivando); el panel lo marca en ámbar.
- **Caso 74:** si la sesión caduca mientras se edita, "Entrar" lo avisa y trae
  el email puesto.
- **Consumo:** el campo "Mes" enseña el mes de la tabla en vez de verse vacío.

**PA-13, PA-15 y PI-22 (11/11/2026):** el agente explica primero por qué no
puede dar un día (local cerrado, cerrado a esa hora, o no hay citas con esa
profesional, con quién sí hay) a partir del `dia_pedido` que calcula
`consultar_disponibilidad`; se expresa con las reglas y ejemplos aprobados
(PA-15) y escribe el teléfono como se dice; y en el panel, si dos personas
guardan la misma sección, gana la primera (PI-22). `agent:eval` suma los
escenarios 14 y 15 y un juez de tono, pasados con el modelo real el 12/11/2026
(15/15 y las 23 respuestas del tono aprobadas).

**PI-21 (05/11/2026):** un festivo, una ausencia o un horario nuevo que deja
fuera citas ya dadas no se guarda sin preguntar: el panel enseña las citas y
deja elegir entre dejarlas programadas o cancelarlas (cada clienta recibe su
SMS). Lo comprueba la API (`citas_afectadas`) dentro de la misma transacción.

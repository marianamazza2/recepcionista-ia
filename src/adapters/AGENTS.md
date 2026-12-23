# src/adapters/ — lo que hay detrás de una interfaz

El núcleo y los canales hablan contra **contratos**; las implementaciones se
cambian sin tocar a quien las usa (maestro §7).

```
adapters/
├── booking/   la agenda      types.ts (BookingAdapter) · supabase.ts · errors.ts
├── calendario/ Google Calendar types.ts (CalendarioEspejo, OAuthGoogle) · google.ts (REST v3, sin librería) · falso.ts (en memoria) — Fase 7
├── channels/  los canales    web-widget.ts (Fase 3) · whatsapp.ts (Fase 8, no existe aún)
├── email/     el envío email types.ts (EmailProvider) · prueba.ts (PW-18, 13/11/2026) · resend.ts e index.ts (Fase 6, PN-09)
└── sms/       el envío SMS   types.ts (SmsProvider) · prueba.ts (apagado desde PW-18; los recordatorios van por email, PN-02)
```

## booking/ — `BookingAdapter`

- **Un adaptador por negocio** (D-35). Se construye con su `businessId`; si un
  método recibe otro, lanza `TenantMismatchError`. Cada consulta filtra además
  por `business_id`.
- **Fechas como `Date` (UTC)** en la interfaz. Presentarlas en hora local es
  cosa del núcleo (`core/time.ts`).
- **La regla de "hueco válido" no se duplica aquí**: vive en la base
  (`app.slot_es_valido`, D-26). El adaptador llama a `available_slots` y
  `book_appointment`, no recalcula horarios.
- **Errores tipados**: cada SQLSTATE del motor se traduce a una clase de
  `errors.ts` (tabla en el `README.md` raíz). Nadie fuera de este archivo mira
  códigos de Postgres.
- **Operaciones de varios pasos en una transacción** (reprogramar = cancelar +
  crear, D-36): si la nueva falla, la original queda intacta.
- `CreateBookingParams.manual` (Fase 4, PR-04, PI-14): la cita a mano del
  panel, que pasa `p_manual` a `book_appointment` (sin rejilla ni antelación;
  horario, festivos, solapes y margen siguen). **El núcleo nunca lo pone**, y
  mover una cita (`rescheduleBooking`, `changeExistingAndBook`) no lo hereda:
  el agente que mueve una cita cargada a mano sigue en la rejilla.
- `rescheduleBooking(id, inicio, { manual?, durationMin? })` (Fase 7): mover
  desde el portal o desde Google es manual y puede cambiar la duración
  (PG-10). Reprogramar **conserva la duración de la cita** (no la del
  servicio) y apunta `reprogramada_desde` en la nueva, para que herede su
  entrada de Google (D-114). `CreateBookingParams.durationMin` pasa
  `p_duracion_min`; el núcleo no lo usa.
- Las **clientas no son del adaptador** (D-51): viven en `db/customers.ts`,
  porque son nuestras aunque la agenda esté en Google Calendar (Fase 7).

**Error nuevo del motor:** código `RA0NN` siguiente libre en la migración →
clase en `errors.ts` (con su `reason`) → traducción en `supabase.ts` → qué
dice el agente en `core/tools/common.ts → motivoYMensaje` → tabla de errores
del `README.md` raíz y de `docs/DECISIONES.md` (D-33).

**Adaptador nuevo**: implementa la misma interfaz y pasa los mismos tests que
`tests/booking-adapter.test.ts`. Si la interfaz se queda corta, se amplía
`types.ts` para todos, no se hace un caso especial. **Google Calendar no es
un adaptador de agenda** (D-112, PG-01): la agenda es la de Tiqsi y Google la
refleja. Va en `calendario/`.

## calendario/ — `CalendarioEspejo` (Fase 7)

- Lo que Tiqsi necesita de Google, nada más: crear su calendario, guardar y
  borrar entradas, leer cambios (`syncToken`), leer lo ocupado (freebusy) y
  vigilar (`events.watch`). Y `OAuthGoogle` para conectar (PKCE).
- `google.ts` habla con la API REST v3 con `fetch` (sin `googleapis`). Traduce
  a errores tipados: `PermisoRetirado` (`invalid_grant`, 401),
  `CalendarioNoExiste` (404 del calendario), `SyncTokenCaducado` (410).
  `guardarEntrada` es idempotente: id fijo; un 409 se responde con `PUT`.
- `falso.ts` (`GoogleFalso`) imita a Google en memoria, con ayudas para
  hacer «de negocio» (borrar, mover, cambiar el título, crear, borrar el
  calendario) y para fallar a propósito. Lo usan los tests, el e2e y
  `GOOGLE_FALSO=1 npm run dev`.
- Los tokens no viven aquí: los cifra y guarda `src/calendario/` (D-115).

## channels/ — cada canal

Un canal convierte "llegó un mensaje por X" en una llamada a `runAgentTurn` y
devuelve la respuesta. Es donde viven las reglas **del canal**: sesión,
idempotencia, límites anti-abuso, tope mensual, registro de consumo y efectos
posteriores (emails de la cita). También le da al núcleo cómo mandar el
código de PA-16 (`enviarCodigo`, de `citas/codigo.ts`). Ver la cabecera de `web-widget.ts` para el orden exacto.

- Nunca reimplementa el loop del agente: lo llama.
- **Idempotencia por id del mensaje en el canal** → `messages.external_id`
  (maestro §9). Un reenvío devuelve la respuesta ya dada, sin llamar al modelo.
- **Un mensaje a la vez por conversación** (lock), por el historial
  solo-añadir (D-45).
- Los límites y el tope responden con texto fijo **sin llamar al modelo**.
- Nunca lanza por un fallo del turno: texto fijo con el teléfono del local.
- Un canal nuevo (WhatsApp) va en su propio archivo con la misma forma y
  reutiliza `db/usage.ts` y `citas/`.

## email/ — `EmailProvider` (PW-18, PA-16)

- Desde el 13/11/2026 la confirmación de la cita, su cancelación y el código
  de verificación van **por email**. Dos proveedores, y `index.ts →
  emailDesdeEnv` elige: con `RESEND_API_KEY` y `EMAIL_DOMINIO`, **Resend**
  (`resend.ts`, Fase 6, PN-09: la API HTTP con `fetch`, sin dependencias);
  sin ellas, el de **prueba**, que imprime en la consola y marca el email
  como `prueba`. Los tests y `npm run dev` usan siempre el de prueba.
  **Las claves de Resend las pone Mariana; conectar el proveedor de verdad
  (Vercel) necesita su visto bueno.**
- PN-09: el email sale como «Nombre del negocio <citas@EMAIL_DOMINIO>» (el
  dominio de MAZZMKT) con «responder a» el email del negocio
  (`responderA`). Si el negocio tiene dominio propio verificado
  (`dominio`), sale de él; si Resend lo rechaza (403/422), se manda otra vez
  con el de serie. Nunca un Gmail o Hotmail como remitente.
- `enviar` lanza si falla; quien llama marca el email `fallido` y **la cita
  sigue valiendo** (el código, en cambio, falla y el agente da el teléfono).
- Tres emails, con sus textos en `src/citas/confirmacion.ts` y
  `src/citas/codigo.ts`: **confirmación** al reservar o mover (con enlace a la
  página de la cita, la política del negocio y un `.ics`), **cancelación** al
  cancelar por el chat o desde el panel (sin enlace), **código** (PA-16) y,
  desde la Fase 6, **recordatorio** (`src/citas/recordatorios.ts`). Solo si
  la clienta tiene email (desde PN-07 toda cita nueva lo tiene).
- Sin el tratamiento en el email (puede ser un dato de salud, ⚠️ por
  confirmar con Mariana). En la base, el enlace y el código van tapados.

### Antes de mandar un email de verdad

Resend pausó la cuenta el 22/12/2026, a los minutos de mandar «Tu código para
el portal de Prueba Google» (motivo no confirmado; ver el `AGENTS.md` raíz,
§6). Con la cuenta pausada no sale **ningún** email de **ningún** negocio.

- **Ningún negocio de prueba lleva el nombre de una marca ajena** (Google,
  WhatsApp, Instagram, un banco, una clínica real…): el nombre sale en el
  remitente y en el asunto. Usá nombres inventados y neutros («Clínica de
  Prueba»). El `slug` puede decir lo que se prueba; el nombre, no.
- **Solo a `hola@mazzmkt.com`**, nunca a direcciones inventadas: los rebotes
  también hacen que pausen una cuenta.
- **Los justos.** Primero, con el proveedor de prueba; de verdad, uno de cada
  tipo, sin tandas ni bucles.
- **Si Resend empieza a rechazar envíos, se para**: no se reintenta en bucle,
  ni se crea otra cuenta o clave para seguir. Se le avisa a Mariana, que es
  quien habla con Resend.

## sms/ — `SmsProvider` (apagado desde PW-18)

- **Nadie lo llama hoy**: los recordatorios van por email (PN-02); se queda
  para un negocio que lo pida (con el Registro de alias de la CNMC, PW-07).
- Solo existe el proveedor de **prueba**, que imprime en la consola y marca el
  SMS como `prueba` (PW-07). **No se conecta ni se contrata un proveedor real
  sin que Mariana lo decida**; cuando pase, es otra implementación de la
  interfaz.
- `enviar` lanza si falla; quien llama marca el SMS `fallido` y **la cita
  sigue valiendo**.
- El texto del SMS no lleva datos de salud (solo negocio, día, hora y
  profesional) y en la base el enlace se guarda tapado.
- Hay dos SMS: el de **confirmación** al reservar o mover (PW-07, PW-09, con
  enlace) y el de **cancelación** al cancelar por el chat (PW-10, sin enlace;
  desde la página del enlace no se manda). Los textos están en
  `src/citas/confirmacion.ts`.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../../AGENTS.md#8-mantener-esta-documentación).

- La interfaz `BookingAdapter`, `EmailProvider` o `SmsProvider` → todas sus implementaciones,
  sus tests y la cabecera de `types.ts`.
- Un canal nuevo → este archivo, el árbol de `src/AGENTS.md` y el spec de su
  fase.

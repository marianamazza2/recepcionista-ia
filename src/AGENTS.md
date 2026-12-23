# src/ — la aplicación

TypeScript sobre Node 22, ESM, sin framework. Las cuatro capas del maestro
(§3.1) se ven en las carpetas:

```
src/
├── api/              CANAL (HTTP)   handlers (Request) => Response: widget, chat, página de la cita, el panel (admin/) y el portal del cliente
├── adapters/
│   ├── channels/     CANAL          lo que pasa con un mensaje de cada canal (web-widget.ts)
│   ├── booking/      ADAPTADORES    la agenda detrás de BookingAdapter (SupabaseAdapter)
│   ├── calendario/   ADAPTADORES    Google Calendar detrás de CalendarioEspejo (Fase 7): el de verdad (REST) y el falso
│   ├── email/        ADAPTADORES    el envío de emails detrás de EmailProvider (PW-18): el de prueba y Resend (Fase 6, PN-09)
│   └── sms/          ADAPTADORES    el envío de SMS detrás de SmsProvider (apagado desde PW-18)
├── core/             NÚCLEO         el loop del agente de las clientas, prompt, herramientas, guardrails. Igual para todos
├── alta/             NÚCLEO         el OTRO agente: el chat del portal (el alta por chat y los cambios), con su prompt y sus herramientas (Fase 9)
├── conocimiento/     NÚCLEO         lo que sabe el negocio: subir, leer, partir, comparar y buscar sus documentos (Fase 5)
├── portal/           cuentas        contraseña (scrypt), sesión y emails del portal del cliente (PC-02, PC-11)
├── config/           CONFIGURACIÓN  lo que el agente sabe de UN negocio, leído de la base
├── db/               datos          cliente Postgres, tenant, clientas, conversaciones, consumo, widget, borrado (PD-13), portal (Fase 9)
├── calendario/       el espejo de Google Calendar (Fase 7): conectar, la cola hacia Google, lo que vuelve de Google, lo ocupado (PG-01 a PG-11)
├── citas/            emails de confirmación, cancelación, código y recordatorio (Fase 6), página del enlace, agenda y citas a mano (PW-18, PA-16, PW-10, PI-14, PN-01 a PN-08)
├── cli/              comandos de npm (chat, eval, consumo, build del widget, cuenta del panel)
├── dev/              servidor local de la demo y del panel, y la compilación del widget y del panel
└── vercel/           la publicación en Vercel: la función (handler.ts) y el build (build.ts)
```

## Dirección de las dependencias

```
api → adapters/channels → core → config, db, adapters/booking
                       ↘ citas → core (time, tools/common, tools/reservas → plazo de PR-07), adapters/email, db
api/admin → db (negocios, visor, personas, usage, portal, conocimiento), citas (manual, clienta: borrarla cancelando antes sus citas), adapters/channels (probar el chat), portal (emails), conocimiento (Documentos)
api/portal → api/admin/negocio (LAS MISMAS rutas de configuración, PC-05), db/portal, portal, alta
alta → db (negocios, portal, conversations, widget, usage, adjuntos, conocimiento), citas (manual), conocimiento (documentos), core (solo agent: tipos y BETA_FALLBACKS)
conocimiento → db (conocimiento, negocios, usage, adjuntos), config, core (phone, costes, el cliente del modelo)
core/tools → conocimiento/buscar (solo la búsqueda, detrás de BuscadorConocimiento, D-96)
citas/manual → adapters/booking (con manual: true), config, core (time, phone), db
calendario → adapters/calendario (CalendarioEspejo), citas (manual: cancelar y mover, LAS MISMAS funciones que el portal), db/calendario, core (time)
api/admin/negocio, api/tareas, api/app → calendario (rutas google/…, la tarea, la cola en segundo plano)
cli, dev, vercel → cualquiera
```

- **`core/` nunca importa** de `api/`, `adapters/channels/`, `adapters/email/`, `adapters/sms/`,
  `citas/`, `cli/`, `dev/` ni `alta/`. Un canal nuevo (WhatsApp, Fase 8) se
  enchufa encima sin tocar el núcleo.
- **`alta/` no es `core/`** (Fase 9): es el agente que habla con el NEGOCIO,
  no con la clienta. Tiene su prompt (el guion de Mariana), sus herramientas y
  su loop; de `core/` solo usa tipos y el reloj. Ver
  [`src/alta/AGENTS.md`](alta/AGENTS.md).
- **`conocimiento/`** (Fase 5) es el único camino de un documento: las rutas
  de Documentos y el chat del portal lo llaman; el núcleo solo usa su
  búsqueda. Ver [`src/conocimiento/AGENTS.md`](conocimiento/AGENTS.md).
- **`calendario/`** (Fase 7) no es una agenda: copia la de Tiqsi a Google y
  lo que vuelve de Google (borrar, mover, cambiar la duración) lo aplica por
  `citas/manual`, como el portal. `core/` no lo conoce: lo de PG-05 lo decide
  la base (RA012). Ver [`src/calendario/AGENTS.md`](calendario/AGENTS.md).
- `core/` habla con la agenda **solo** a través de la interfaz
  `BookingAdapter` (`adapters/booking/types.ts`), nunca con SQL de citas.
- `db/` no conoce el agente (la única excepción es `db/usage.ts`, que usa la
  tabla de precios de `core/costes.ts`).

## Convenciones de código

- **TypeScript estricto** (`tsconfig.json`): `strict`,
  `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `verbatimModuleSyntax`. No se relajan. Con `exactOptionalPropertyTypes`, un
  opcional se pasa con spread condicional (`...(x !== undefined ? { x } : {})`),
  no con `x: undefined`.
- **ESM con extensión `.js`** en los imports relativos (`'./time.js'`), e
  `import type` para lo que es solo tipo.
- **Dependencias mínimas.** Runtime: `@anthropic-ai/sdk` y `postgres`. Nada
  más sin una razón escrita en `docs/DECISIONES.md`. No se usa `supabase-js`
  (D-34).
- **Postgres directo** con la librería `postgres`, siempre a través de
  `db/client.ts → createSql()` (`prepare: false` por el pooler de Supabase).
- **Toda escritura o lectura de un negocio va en `inTenant(sql, businessId, …)`**
  (`db/tenant.ts`), que declara el tenant con scope de transacción (D-16), **y
  además** filtra por `business_id` en el SQL (T-03). Las únicas lecturas sin
  tenant son las que todavía no lo conocen (resolver un negocio por slug o por
  clave del widget).
- **Hora local ↔ UTC solo en `core/time.ts`** (D-54, T-01). Nada de sumar
  offsets a mano. Las fechas viajan como `Date` (UTC) entre capas y como
  `'YYYY-MM-DD'` / `'HH:MM'` locales hacia el modelo.
- **Inyectable para testear**: reloj (`now`), modelo (`ModelClient`),
  proveedor de email, cómo se manda el código (`enviarCodigo`), logger de errores (`onError`). Nada lee `new Date()` ni
  `process.env` en el medio de la lógica; los ajustes se leen una vez
  (`settingsFromEnv`) y se pasan.
- **Errores**: los de negocio son clases tipadas (`adapters/booking/errors.ts`)
  con un `reason` estable; se distinguen con `instanceof`, nunca por texto. Lo
  que llega al modelo o al navegador nunca es un error interno.
- **Nombres**: dominio en español (`crearReserva`, `costeDelMes`), contrato del
  maestro en inglés (`BookingAdapter`, `createBooking`).
- Cabecera `// ====` en cada archivo: qué es, fase/tarea, reglas que aplica.

## `cli/` y `dev/`

- Cada comando es un archivo en `cli/` que se ejecuta con `tsx` y tiene su
  script en `package.json`. Leen `.env` con `process.loadEnvFile` y nunca
  imprimen secretos. Los que gastan API (`chat`, `eval`) imprimen el coste al
  terminar.
- `dev/server.ts` levanta **dos orígenes** (API en :4311, web del negocio en
  :4310, cambiables con `API_PORT`/`DEMO_PORT`) para que CORS y PW-06 se
  comporten como en producción. Escucha en IPv4 e IPv6 locales: si otro
  programa ocupa el puerto en `::1`, el navegador iría a él sin avisar. No es
  código de producción: no metas lógica de negocio ahí. `dev/widget-build.ts`
  empaqueta el widget con esbuild (devDependency, igual que `playwright-core`
  para la prueba en el navegador). Desde la Fase 4 hay un tercer origen, el
  panel (:4312, `PANEL_PORT`): `dev/panel-build.ts` compila `admin/` con Vite
  (devDependency, también) y lo vuelve a compilar al cambiar un archivo.

## Un solo sitio para los datos (PC-05)

Las rutas que editan la configuración de un negocio viven en
`api/admin/negocio.ts` y las montan **los dos** routers: el panel bajo
`/api/admin/negocios/:id/…` (el negocio sale de la URL) y el portal bajo
`/api/portal/negocio/…` (sale de la **sesión**, PC-02). Lo único que cambia es
`ver`: con `'portal'` no se ve ni se cambia el tope (PC-09). El chat del alta
llama a las mismas funciones de `db/negocios.ts`. **Una regla nueva se escribe
una vez.**

## Validaciones del panel

- La API normaliza el teléfono opcional del local con `core/phone.ts` antes
  de guardar: letras o números incompletos se rechazan, vacío sigue valiendo.
- Los solapes de tramos se rechazan en Postgres (por negocio, día y
  profesional; el local tiene su propia exclusión). La API traduce el error
  sin cambiar lo guardado. No dupliques esta restricción en React.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../AGENTS.md#8-mantener-esta-documentación).

- Una carpeta nueva en `src/`: añadila al árbol de arriba y, si tiene reglas
  propias, creale su `AGENTS.md` y sumala a la tabla del `AGENTS.md` raíz.
- Un comando nuevo en `cli/`: script en `package.json` + §4 del `AGENTS.md`
  raíz + `README.md` raíz.
- Una variable de entorno nueva: `.env.example` (sin valor secreto) +
  `README.md`.

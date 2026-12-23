# src/api/ — reglas para los handlers HTTP

Es la parte del sistema **expuesta a internet**. El contrato de cada ruta está
en [`README.md`](README.md).

## Reglas

1. **Handlers estándar** `(Request) => Promise<Response>`, sin framework ni
   tipos de Node (`IncomingMessage`). La traducción desde Node vive en
   `node.ts` y la usan los dos: `src/dev/server.ts` y la función de Vercel
   (`src/vercel/handler.ts`). Una ruta nueva bajo `/api/` o `/cita/` ya llega
   a Vercel; otra raíz pide tocar las rutas de `src/vercel/build.ts`.
2. **Delgados.** Validan la forma de la petición y llaman a la lógica del
   canal (`adapters/channels/web-widget.ts`) o a `citas/`. La lógica de
   negocio no va aquí.
3. **Orden fijo** en las rutas del widget: clave → negocio (404) → origen
   (403, **sin** cabeceras CORS) → validación de la entrada → lo demás. Nada se
   procesa antes de comprobar el origen.
4. **CORS solo para el origen comprobado**, nunca `*`, sin credenciales,
   siempre con `vary: Origin`. Se compara el host exacto contra
   `widget_dominios` (PW-06).
5. **Nunca sale un error interno.** Una vez resuelto el negocio, cualquier
   fallo responde 200 con el texto fijo que da el teléfono del local; antes,
   `503 no_disponible`. El error real va a `deps.onError`.
6. **Validación estricta** con expresiones regulares para clave (`wk_…`),
   token de sesión, uuid del `clientMessageId`. Cuerpo con tope (16 KB).
7. **El id de una conversación o de una cita nunca viaja solo**: se llega a
   ellas por token, y en la base se busca por el hash del token.
8. **Respuestas que no distinguen**: un token inválido, caducado o de otro
   negocio da exactamente la misma respuesta (no se filtra si existe).
9. **HTML con `escaparHtml`** en todo lo que venga de la base, y las cabeceras
   de seguridad de `cita.ts` (CSP, `noindex`, `x-frame-options: DENY`).
   Textos para la clienta: español de España, de tú.
10. `cache-control: no-store` por defecto (lo pone `json`). Solo la config
    pública del widget se cachea.
11. **El aviso de IA lo pone el código** (`avisoPrivacidad` en `widget.ts`,
    PW-02 con el texto de PL-03, 23/12/2026): *«Chat atendido por inteligencia
    artificial. No cuentes aquí datos de salud. Más información en nuestra
    política de privacidad.»*, igual para todos los
    negocios y sin ajuste para quitarlo (Reglamento europeo de IA, art. 50).
    La bienvenida de cada negocio lo repite («asistente virtual IA», PA-04),
    pero esa sí la escribe el negocio: lo que garantiza el aviso es esta línea.
12. **Gana la primera que guarda (PI-22, 11/11/2026):** la ficha trae
    `versiones` (una huella por sección, en `admin/versiones.ts`) y todo
    `PUT` que edita una sección comprueba la `version` que manda el panel
    antes de guardar: si no coincide, 409 `cambiado_por_otra_persona` y no
    se guarda nada. Una ruta de edición nueva tiene que llamar a
    `comprobarVersion` y su huella tiene que estar en `versiones()`.

## Lo que comparten el panel y el portal (Fase 9, PC-05)

`admin/negocio.ts` tiene **las rutas que editan la configuración de un
negocio** (la ficha, datos, reglas, el chat en su web, servicios,
profesionales, horario, festivos, turnos sueltos, la agenda y las citas a
mano). No son del panel ni del portal: las montan los dos.

- El panel, bajo `negocios/:id/…`: el negocio sale de la **URL**.
- El portal, bajo `negocio/…`: el negocio sale de la **sesión** (PC-02), y
  **ninguna** ruta del portal acepta un `business_id`.
- `ver` ('panel' | 'portal') es lo único que cambia: con `'portal'` la ficha
  no trae el tope y, al guardar el chat de su web, se conserva el que puso
  Mariana (PC-09).

Fase 7: ahí viven también `citas/:id/mover` y `google/…` (estado, conectar
—solo el portal, PG-04—, desconectar, PG-05, borrados en masa, avisos,
sincronizar). Fuera de la sesión hay dos rutas más de Google: la **vuelta del
OAuth** (`GET /api/portal/google/vuelta`, sin sesión: el negocio sale del
`state` de un solo uso, D-115) y los **avisos de Google**
(`POST /api/google/avisos`, siempre 200; el token del canal se compara con
su hash, D-117). Tras cada petición que cambia algo, `app.ts` vacía en
segundo plano la cola hacia Google (`segundoPlano`, `waitUntil` en Vercel), y
`/api/tareas/recordatorios` hace también la pasada de Google.

**El Inicio del portal (PC-24)** sí es solo suyo, en `portal/rutas.ts`:
`GET inicio` (`src/db/inicio.ts`; todo contado en la base, nunca en el
navegador) y `POST esperan/:id/hecho`, que usa la misma `resolverDerivacion`
que el panel. Devuelve el motivo, nunca el resumen (PL-12).

**El alta a mano (PC-32)**, también en `portal/rutas.ts`: tras guardar bien en
`negocio/datos|servicios|profesionales|horario|reglas`, ese paso cuenta como
hecho si está lo mínimo (`seccionesSinLoMinimo`). `POST alta/terminar` la envía
a revisión; qué falta lo dice `loQueFaltaParaCerrar` (`db/portal.ts`), **la
misma** que usa `terminar_alta` en el chat. El panel no marca pasos.

Una ruta nueva de configuración va **ahí**, no en `admin/rutas.ts` ni en
`portal/rutas.ts`: así entra a la vez en los dos y el chat del alta sigue
llamando a las mismas funciones de `db/negocios.ts`.

## El portal del cliente (`portal/rutas.ts`, Fase 9)

16. **Sesión propia** (PC-11): un token del portal (`portal.sesiones`,
    guardado solo en hash) en `Authorization`. Ni la clave de un widget ni un
    token del panel valen aquí, y al revés tampoco. Sin sesión, 401 en todo
    salvo entrar, abrir la invitación, crear la cuenta y recuperar la
    contraseña (`recuperar` y `recuperar/cambiar`, PC-34).
17. **El negocio es el de la sesión, siempre.** No hay ninguna ruta con un id
    de negocio: cambiar la dirección no lleva a ningún sitio.
18. **Respuestas que no distinguen** (regla 8, aquí también): un enlace
    inventado, usado, caducado o anulado contestan lo mismo, y un email que
    no existe tarda lo mismo que uno que sí (se comprueba una contraseña
    falsa a propósito).
19. **El chat del portal** (`POST /chat`) llama a `src/alta/`; el resumen para
    confirmar (PC-03) viaja en la respuesta como datos, y lo dibuja el portal.

## El panel (`admin/`, Fase 4)

`/api/admin/…` tiene reglas propias, distintas de las del widget:

11. **Cuenta en cada petición** (PI-01): token de Supabase Auth verificado
    con `GET /auth/v1/user` (`admin/auth.ts`, detrás de la interfaz
    `AuthPanel` para poder testear sin red) **y** la persona activa en
    `panel.personas`. Si no, 401 — también con la clave de un widget. Solo
    `POST /sesion` y `/sesion/renovar` no la piden. Sin proveedor configurado,
    503 (el panel no se abre sin login).
12. **Mismo origen, sin CORS**: el panel se sirve junto a la API. El token va
    en `Authorization`, nunca en una cookie (sin CSRF).
13. **El negocio sale de la URL** y todo va con su `business_id` (T-03): pedir
    la conversación o la cita de otro negocio da 404.
14. **Errores en palabras** (`admin/errores.ts`): `{ error, mensaje }` con una
    frase para el panel; las validaciones de negocio siguen en la base y aquí
    solo se traducen (restricción → frase). Lo que no se reconoce va a
    `onError` y el panel recibe un 500 genérico.
15. Cuerpo hasta 512 KB (el logo viaja en el JSON), la forma se valida con
    `admin/entrada.ts`. El teléfono opcional del local reutiliza
    `core/phone.ts`: se normaliza al formato internacional o se rechaza antes
    de guardar cualquier campo. Los solapes de horario llegan como 409 desde
    las exclusiones de Postgres y conservan el horario anterior.

## Tests

`tests/admin-api.test.ts` cubre el panel con un `AuthPanel` falso;
`tests/portal-api.test.ts` cubre el portal (invitación, cuenta, aislamiento,
PC-09, la agenda y los turnos sueltos) y `tests/alta-chat.test.ts` el chat,
con el modelo simulado.
`tests/widget-api.test.ts` llama a `createApi` directamente con `Request`
construidos a mano y el modelo simulado: dominio, sesión, idempotencia (también
simultánea), orden, límites y tope. `tests/cita-email.test.ts` cubre los emails
(confirmación, código y cancelación) y la página de la cita. Una ruta nueva o un caso de error nuevo lleva su test.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../../AGENTS.md#8-mantener-esta-documentación).

- Ruta, campo, status o código de error → la tabla de [`README.md`](README.md)
  y, si el widget lo usa, `widget/src/widget.ts`.
- Un límite o un aviso nuevo del canal → `LIMITES_WIDGET` / `AvisoWidget` en
  `adapters/channels/web-widget.ts`, y la regla PW correspondiente en
  `_specs/decisiones-producto.md`.

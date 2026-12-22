# FASE 7 — LAS CITAS EN EL GOOGLE CALENDAR DEL NEGOCIO
### Spec de ejecución · Recepcionista IA (Tiqsi)
**Depende de:** `mazzmkt-recepcionista-ia-spec.md` (maestro: §5.5 `integrations`, §7 la interfaz de adaptadores, §9 requisitos no funcionales, §11 la Fase 7), `decisiones-producto.md` (sobre todo **PG-01 a PG-11**, las de esta fase, y las que se cruzan: **PC-05** un solo sitio para los datos, **PC-16** la agenda visual, **PD-01** horarios, **PD-11** RGPD, **PD-13** qué se borra, **PN-01** los recordatorios, **PR-05** mover una cita, **PW-09** el email de «cita movida»), `docs/DECISIONES.md` (**D-15**, la estrategia de agenda: primero agenda propia, después conectar la del negocio) y el código de las citas (`src/citas/`, `src/adapters/`). Leer todos antes de empezar.

> **Estado de las decisiones (15/12/2026):** ✅ **PG-01 a PG-11 decididas por Mariana**, con dos cambios sobre las propuestas: **borrar una cita en Google la cancela en Tiqsi** (PG-06) y **cambiar su duración en Google la cambia en Tiqsi** (PG-10). También la protección contra borrados en masa, y que **la clienta se entera siempre** (si solo cambia la duración, un email de «tu cita ha cambiado» con el calendario actualizado). Además hacen falta **cosas que solo puede hacer Mariana** (la cuenta de Google Cloud y la revisión de Google, abajo).

> **Se adelanta (Mariana, 15/12/2026).** El maestro la dejaba para «cuando un cliente que paga lo pida». Mariana la pone ahora, antes del RGPD y del trámite de Meta.

---

## OBJETIVO DE ESTA FASE

Que **las citas de Tiqsi aparezcan solas en el Google Calendar del negocio**, para que la dueña y su equipo las vean en el móvil como el resto de su vida, sin abrir el portal. El negocio lo conecta una vez desde su portal con un botón («Conectar Google Calendar») y su cuenta de Google. A partir de ahí, **cada cita que se reserva, se mueve o se cancela** —por el chat, por el portal o a mano desde tu panel— **se copia** en ese calendario en segundos.

**La agenda sigue siendo la de Tiqsi** (D-15, PC-05): sus reglas deciden qué hueco vale. Pero como el negocio **trabaja con su Google** (Mariana, 15/12/2026), dos cosas vuelven de Google a Tiqsi: **borrar una cita la cancela** (PG-06) y **moverla o cambiarle la duración la cambia** cuando cabe (PG-10). Crear una entrada en Google no crea una cita. Opcionalmente (PG-05), lo que el negocio tenga **ocupado** en su Google («médico de 10 a 12») deja de ofrecerse a las clientas.

### Criterio de "terminada" (Definition of Done)

1. **Conectar** desde el portal (Configuración → Google Calendar) con la cuenta de Google del negocio, pidiendo solo los permisos que hacen falta. Tú ves el estado de cada negocio en tu panel y puedes desconectarlo (PG-04).
2. **Un calendario para todo el local** (PG-03), creado por Tiqsi en la cuenta del negocio (PG-04), que el negocio puede compartir con su equipo desde Google.
3. **Cada cita, una entrada** con el título «Tiqsi - Núria: Limpieza facial» (PG-02): sin el nombre de la clienta. La descripción, según PG-09, y el aviso al negocio de que borrarla, moverla o cambiar su duración cambia la cita y avisa a la clienta (PG-11), también en el portal al conectar.
4. **Reservar, mover y cancelar** una cita (por el chat, el portal o el panel) crea, cambia o borra su entrada en Google, normalmente en segundos. **Nunca dos entradas para la misma cita**, aunque se reintente.
5. **Al conectar** se copian las citas futuras (PG-07). Al desconectar, se dejan de copiar; lo que ya está en Google se queda o se borra según PG-08.
6. **Borrar la entrada de una cita en Google la cancela en Tiqsi**, con el email de cancelación a la clienta y la marca «cancelada desde Google Calendar» (PG-06). **Moverla o cambiarle la duración** la cambia si cabe, con un email a la clienta («cita movida», o «tu cita ha cambiado» si solo cambió la duración, con el archivo del calendario actualizado), o la devuelve a como estaba y avisa (PG-10). Más de 5 borradas en pocos minutos se paran y se preguntan (PG-06). Borrar el calendario entero o desconectar **no** cancela nada. Normalmente en menos de un minuto.
7. **Si Google falla o se desconecta** (permiso retirado, contraseña cambiada), **las citas siguen funcionando igual** en Tiqsi; se reintenta, y el portal y tu panel avisan para volver a conectar (PG-08).
8. **Bloquear huecos con lo ocupado en Google** (PG-05), si el negocio lo enciende: esas horas dejan de ofrecerse a las clientas y salen sombreadas en la agenda visual.
9. **Aislamiento**: un negocio nunca escribe ni lee el calendario de otro; el `business_id` sale de la sesión, nunca de la URL ni del chat (PC-02). Los permisos de Google se guardan **cifrados** (`integrations.credenciales`).
10. **Nada se rompe sin Google**: con la integración apagada o sin credenciales, todo funciona como hoy (los tests de siempre siguen en verde).
11. **Prueba de verdad**: un negocio de prueba conecta un Google Calendar de prueba, una clienta reserva por el widget y la cita aparece en Google; se mueve desde el portal y se cancela desde el panel, y Google lo refleja; con PG-05 encendido, una entrada «ocupado» en Google quita esos huecos.
12. Todos los tests anteriores siguen pasando, en local y en Supabase, y `npm run agent:eval` en verde.

---

## DECISIONES DE PRODUCTO DE ESTA FASE

Todas en `decisiones-producto.md` (sección *Google Calendar (Fase 7)*), con el detalle y un ejemplo.

| # | Tema | Decisión o propuesta | Estado |
|---|---|---|---|
| PG-01 | En qué dirección va | **De Tiqsi a Google** todo; **de Google a Tiqsi, solo borrar (PG-06) y mover o cambiar la duración (PG-10)**. Crear en Google no crea citas. Con la opción de bloquear huecos con lo ocupado en Google (PG-05) | ✅ 15/12/2026 |
| PG-02 | Qué dice cada cita en Google | **«Tiqsi - Núria: Limpieza facial»**: la profesional y el servicio. **Sin el nombre de la clienta** | ✅ 15/12/2026 |
| PG-03 | Cuántos calendarios | **Uno para todo el local** | ✅ 15/12/2026 |
| PG-04 | Quién conecta y qué calendario | El negocio, desde su portal, con su cuenta de Google. Tiqsi **crea un calendario nuevo** («Citas · Estética Aurora») en esa cuenta, en vez de escribir en el suyo personal. Tú ves el estado y puedes desconectar | ✅ 15/12/2026 |
| PG-05 | Bloquear huecos con lo ocupado en Google | **Ajuste por negocio, de serie apagado.** Encendido, lo que esté «ocupado» en el calendario principal de la cuenta conectada bloquea esas horas **para todo el local**. Lo marcado «disponible» y lo de todo el día no bloquea | ✅ 15/12/2026 |
| PG-06 | Si alguien borra la cita en Google | **Se cancela en Tiqsi**, como si la cancelara el negocio: email de cancelación a la clienta. Borrar el calendario entero o desconectar no cancela nada. Más de 5 en pocos minutos se paran y el portal pregunta | ✅ 15/12/2026 |
| PG-07 | Qué se copia al conectar | Las citas **futuras** confirmadas. Las pasadas, no | ✅ 15/12/2026 |
| PG-08 | Si falla o se desconecta | Las citas siguen igual; se reintenta solo. Aviso en el portal y en tu panel para volver a conectar. Al desconectar a propósito, el calendario de Tiqsi **se queda** en su Google (con lo que tenía) y se deja de actualizar | ✅ 15/12/2026 |
| PG-09 | Qué va en la descripción | El título de PG-02; en la descripción, la duración, «Reservada con Tiqsi», qué pasa si se borra o se mueve y el enlace a la agenda del portal. **Ningún dato de la clienta** | ✅ 15/12/2026 |
| PG-10 | Si alguien mueve la cita o le cambia la duración en Google | **Cambia en Tiqsi** si cabe, y la clienta recibe un email («cita movida» o «tu cita ha cambiado»); si no, vuelve a como estaba en Google y el portal avisa por qué. El título no cambia la cita | ✅ 15/12/2026 |
| PG-11 | El negocio sabe que cambiar en Google avisa a la clienta | La descripción de cada entrada lo dice y el portal lo explica al conectar | ✅ 15/12/2026 |

## LO QUE SOLO PUEDE HACER MARIANA

Sin esto no se puede probar con Google de verdad.

> **Estado (21/12/2026): el modo de prueba está listo.** Proyecto `tiqsi` (ID `tiqsi-518410`) en Google Cloud, propiedad de mazzmkt360@gmail.com (y de la cuenta personal de Mariana, de reserva); API de Calendar activada; pantalla de permisos «Tiqsi», externa, **en prueba**, con la cuenta de Gmail de prueba como usuaria de prueba; cliente web «Tiqsi» con las dos direcciones de vuelta de abajo; y las tres claves en `.env` (comprobado: Google reconoce el cliente). Falta lo de producción (puntos 2 y 3).

1. **Un proyecto en Google Cloud** (gratis: Google no cobra por usar su calendario) con la API de Google Calendar activada y la **pantalla de permisos** de tipo externo, a nombre de Tiqsi / MAZZMKT. ✅ 21/12. Los permisos pedidos: `calendar.app.created` (crear el calendario de Tiqsi y escribir **solo** en él) y `calendar.freebusy` (solo libre / ocupado, para PG-05). **Google clasifica los dos como no sensibles.** Direcciones de vuelta: `http://localhost:4312/api/portal/google/vuelta` y `https://recepcionista-ia-api.vercel.app/api/portal/google/vuelta`.
2. **Una página de privacidad y una de inicio** de Tiqsi en un dominio de MAZZMKT verificado en Google (mazzmkt.com ya tiene su registro de verificación). Para producción, la dirección de vuelta también tiene que estar en ese dominio: ⚠️ **por decidir** cuál (propuesta: `app.mazzmkt.com` en este mismo proyecto de Vercel; cambiar de dominio después obliga a repetir la verificación).
3. **Publicar la app y la verificación de la marca.** Como los permisos son **no sensibles**, no hace falta la revisión larga (vídeo, semanas): basta verificar la marca (nombre, dominio, privacidad), normalmente en días. **Mientras la app esté «en prueba», la conexión de cada negocio caduca a los 7 días** y solo valen las cuentas apuntadas como usuarias de prueba (hasta 100). Para construir y probar basta con el modo de prueba; se publica al final, con la fase hecha. Antes, el correo de asistencia y de contacto ya es mazzmkt360@gmail.com.
4. **Las claves** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `INTEGRACIONES_CLAVE` (32 bytes en base64, cifra `integrations.credenciales`; se crea con `openssl rand -base64 32`). En `.env` ✅ 21/12; en Vercel, cuando la fase esté construida. Las escribe ella; nunca en el chat. Google solo enseña el secreto al crearlo: si se pierde, se añade otro en el cliente.
5. **Un Google Calendar de prueba**: `tiqsi.pruebas@gmail.com` («Estética Prueba»), una cuenta nueva que no es la de Mariana ni la de MAZZMKT. ✅ 21/12, ya usuaria de prueba. Su contraseña la tiene Mariana: el paso de iniciar sesión con Google lo hace ella (o su gestor de contraseñas), nunca se escribe en el chat.

## CONTEXTO TÉCNICO

- **No es un `BookingAdapter`.** El maestro (§7) pensaba en un `GoogleCalendarAdapter` donde Google fuera la agenda. **D-15 y PC-05 lo cambian**: la agenda sigue en nuestra base (huecos, reglas, solapes que impide Postgres) y Google es **un espejo**. ⚠️ **Decisión técnica a tomar al empezar (D-):** una interfaz propia, por ejemplo `CalendarioEspejo` (`crearEntrada`, `cambiarEntrada`, `borrarEntrada`, `ocupadoEntre`) en `src/adapters/calendario/`, con la implementación de Google y una falsa para los tests. El núcleo del agente (`src/core/`) **no cambia**: la copia ocurre al guardar la cita, pase por donde pase (chat, portal, panel).
- **Dónde se guarda**: la tabla `integrations` ya existe desde la Fase 0 (tipo `google_calendar`, una por negocio, `credenciales` **siempre cifradas** en la aplicación, `config` para el id del calendario). La clave de cifrado va en `.env` y en Vercel. Cada cita guarda el id de su entrada en Google (columna o tabla aparte), para no duplicarla nunca.
- **Leer lo que cambia en Google (PG-06, PG-10)**: Google avisa de los cambios del calendario «Citas · …» (notificaciones a una ruta pública) y Tiqsi pide solo lo cambiado desde la última vez (*sync token*); la tarea de cada 15 minutos hace lo mismo por si se pierde un aviso. Cada cambio que viene de Google pasa por **las mismas funciones** que cancelar o mover desde el portal (las reglas, el solape que impide Postgres, los emails a la clienta): nada de atajos. Lo que Tiqsi mismo escribió no vuelve como cambio (se reconoce por su versión). La protección de PG-06 contra borrados en masa (más de 5 en pocos minutos) está decidida. **La duración de una cita puede ser distinta de la de su servicio** (PG-10): comprobar al empezar cómo guarda hoy la cita su fin y que el motor y el solape de Postgres usen el de la cita.
- **Copiar sin perder nada**: el cambio de la cita apunta «pendiente de copiar» **en la misma transacción** que la cita (una cola en la base). Un proceso lo manda a Google en seguida y, si falla, lo reintenta la tarea programada que ya corre cada 15 minutos (la de los recordatorios, `pg_cron`), con un máximo de intentos. Idempotente: la misma cita, la misma entrada.
- **Bloquear huecos (PG-05)**: una tabla de «ocupado fuera de Tiqsi» por negocio, que se rellena preguntando a Google qué horas están ocupadas (*freebusy*) para las próximas semanas, en la tarea programada y al conectar. **El motor de huecos la tiene en cuenta** (`app.tramos_efectivos` / `app.slot_es_valido`): es la única parte que toca la regla de "hueco válido", con su migración y sus tests SQL. Una cita ya reservada no se anula si después aparece algo ocupado en Google: se avisa.
- **Conectar (OAuth)**: rutas del portal para empezar y para volver de Google, con un `state` de un solo uso (solo su hash en la base) y PKCE. Los **permisos mínimos**: crear y escribir en un calendario propio de la app y, si PG-05 está encendido, leer lo ocupado. Comprobar al empezar cuál es el permiso más pequeño que sirve (Google tiene uno solo para calendarios creados por la app).
- **El panel y el portal**: una sección más de la configuración compartida (`admin/src/paginas/Ficha.tsx`), con las rutas montadas por los dos (`src/api/admin/negocio.ts`, PC-05). El cliente ve conectar, desconectar y su estado; tú, además, el último error.
- **Errores**: el siguiente código libre es **RA012**.
- **Coste**: Google no cobra por la API de calendario. No cuenta para ningún tope.
- Publicar en Vercel y tocar la base de la nube, **solo con el visto bueno de Mariana**.

## TAREAS

### 7.1 — Base de datos
- Migración: lo que falta en `integrations` y en las citas (id de la entrada en Google), la cola de copias, el «ocupado fuera de Tiqsi» (PG-05) y el ajuste por negocio de PG-05. RLS en todo lo nuevo.
- El motor de huecos con lo ocupado de fuera (PG-05).
- Tests SQL: aislamiento, una entrada por cita, la cola en la misma transacción, el motor con bloqueos externos.

### 7.2 — Conectar y desconectar
- `CalendarioEspejo` y su implementación de Google; cifrado de credenciales.
- Rutas de conectar, volver de Google y desconectar; crear el calendario del local (PG-04); copiar las futuras (PG-07).

### 7.3 — Copiar cada cambio
- Crear, mover y cancelar → cola → Google, con reintentos (PG-08) e idempotencia.
- De Google a Tiqsi: avisos de Google + *sync token*; borrar → cancelar, con la protección de más de 5 (PG-06); mover o cambiar la duración → cambiar si cabe, con su email a la clienta, o devolver y avisar (PG-10), por las funciones de siempre. Un email nuevo, «tu cita ha cambiado», para cuando solo cambia la duración.
- La tarea programada procesa la cola y refresca lo ocupado (PG-05).

### 7.4 — Portal y panel
- Configuración → Google Calendar: estado, conectar, desconectar, el ajuste de PG-05 y los avisos (PG-08).
- La agenda visual sombrea lo ocupado fuera de Tiqsi.

### 7.5 — Tests
**Sin coste (`npm test`, `npm run test:sql`):** con un Google falso: crear, mover, cancelar (una entrada, sin duplicar), reintentos, desconexión, credenciales cifradas, aislamiento, motor con bloqueos; y de vuelta: borrar en Google cancela con su email, más de 5 borradas se paran, mover a una hora válida mueve y a una no válida devuelve, alargar o acortar cambia la duración si cabe, borrar el calendario no cancela, lo que escribió Tiqsi no vuelve como cambio.

**Con el navegador (`npm run test:e2e`):** conectar (con Google simulado), ver el estado, encender PG-05 y ver un hueco desaparecer y sombreado.

**Con Google de verdad** (el calendario de prueba de Mariana, en modo de prueba): la prueba de verdad del punto 11.

### 7.6 — Documentación
- `docs/DECISIONES.md`: sección Fase 7 (espejo en vez de adaptador, cola, cifrado, permisos).
- `AGENTS.md` de las carpetas tocadas (`src/adapters/`, `supabase/`, `admin/`), la tabla del raíz si hay carpeta nueva y el `README.md`.
- `decisiones-producto.md` y el manual «Cómo funciona el Recepcionista» en el mismo turno de cada decisión.

---

## FUERA DEL ALCANCE DE LA FASE 7

- **Crear citas desde Google**: una entrada nueva en Google no es una cita (PG-01). Tampoco cambiar el servicio o la profesional desde Google (PG-10).
- Un calendario por profesional (PG-03): más adelante, si alguien lo pide.
- Outlook, Apple Calendar u otros programas de agenda (Flowww, Koibox…): cuando un cliente los traiga.
- Usar Google como la agenda principal en vez de la de Tiqsi.
- Mandar invitaciones de Google a la clienta: ya recibe su email con el archivo para su calendario (PW-18).

---

## ORDEN DE TRABAJO SUGERIDO PARA CLAUDE CODE

1. Leer los documentos de "Depende de" y comprobar que **PG-01 a PG-11 están decididas** (lo están desde el 15/12/2026).
2. Comprobar que Mariana tiene el proyecto de Google Cloud en modo de prueba, las claves en `.env` y un calendario de prueba. Si no, construir con el Google falso y dejar la prueba de verdad para cuando lo tenga.
3. Anotar las decisiones técnicas (el espejo y su interfaz, la cola, el cifrado, los permisos mínimos) y contarlas en una línea cada una.
4. Base, motor y tests SQL (7.1). Verde.
5. Conectar y copiar con el Google falso (7.2, 7.3).
6. Portal y panel (7.4).
7. La prueba de verdad con el calendario de prueba.
8. `npm run agent:eval` y la verificación en Supabase (`./scripts/con-supabase.sh …`), con su visto bueno.
9. Ejecutar el plan de pruebas y publicar el informe.
10. Documentación (7.6). Publicar en Vercel **solo si Mariana lo confirma**.

Trabajar contra el Postgres local (`recepcionista_dev`). No apagar ni reiniciar Postgres sin avisar. **Un solo PR para toda la fase:** la rama `fase-7-spec`, con este spec; se hace push a esa rama y se actualiza ese PR (título y descripción en inglés), sin abrir otro. Mariana lo mergea.

---

## PROMPT DE ARRANQUE (para pegar en Claude Code, sesión fresca en el repo)

> Leé `_specs/mazzmkt-recepcionista-ia-spec.md` (maestro, sobre todo §5.5, §7 y la Fase 7), `_specs/decisiones-producto.md` (sobre todo PG-01 a PG-11 y las que cita el spec), `_specs/fase-7-google-calendar.md` (esta fase) y `docs/DECISIONES.md` (D-15). Comprobá primero que PG-01 a PG-11 están decididas; si alguna sigue por confirmar, pará y preguntame. Implementá la Fase 7 completa siguiendo el spec, en el orden sugerido: la agenda es la de Tiqsi; Google la refleja, y desde Google solo vuelven borrar (cancela) y mover o cambiar la duración (PG-06, PG-10), siempre por las mismas funciones y reglas que el portal. Antes de programar, anotá las decisiones técnicas que pide el spec y contámelas en una línea cada una. Reutilizá las rutas y la pantalla de configuración compartida del panel y del portal (`Ficha.tsx`): no las dupliques. Las claves están en `.env`: no me las pidas ni las muestres; si faltan las de Google, construí con el Google falso y avisame. Trabajá contra el Postgres local `recepcionista_dev` y no lo apagues. Trabajá en la rama `fase-7-spec`: hacé push a esa rama y actualizá su PR al final (título y descripción en inglés, como los commits). No mergees ni publiques en Vercel sin preguntarme, y no toques la base de la nube sin mi visto bueno. Si aparece una decisión de producto que no está en `decisiones-producto.md`, no la inventes: anotala como propuesta por confirmar y avisame. Actualizá el manual «Cómo funciona el Recepcionista» y el Mapa de avance de Research Desk en cada paso. Las pruebas las hacés vos: ejecutá el plan de pruebas de la fase y publicá el informe. Explicame al final, en lenguaje simple, qué hiciste.

---

## PLAN DE PRUEBAS DE ACEPTACIÓN

Las pruebas las hace Claude Code, no Mariana (§3b del `AGENTS.md` raíz). El plan está en la nota **«Plan de pruebas · Fase 7»** de Research Desk, con la regla de cada bloque explicada en palabras. Mariana lo revisa y añade sus casos en «Tus pruebas»; Claude Code lo ejecuta y publica el **«Informe de pruebas · Fase 7»**.

## CÓMO SABÉS QUE PODÉS PASAR A LA FASE SIGUIENTE

Lo comprueba Claude Code y lo resume en el informe:

1. `npm run test:sql`, `npm test` y `npm run test:e2e` → todo en verde, en local y en Supabase.
2. `npm run agent:eval` → todo OK (el agente no cambia, pero las citas ahora pasan por la cola).
3. El plan de pruebas, revisado por Mariana, ejecutado: todo en OK o con su arreglo y su test.
4. La prueba de verdad (punto 11 del criterio de terminada), con un Google Calendar de prueba.
5. Ningún negocio toca el calendario de otro.

Recién ahí, Mariana mergea el PR de la fase. Después: el RGPD (PD-11) y el trámite de Meta (Fase 8), en ese orden (Mariana, 15/12/2026).

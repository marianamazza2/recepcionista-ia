# FASE 6 — RECORDATORIOS Y MENOS AUSENCIAS
### Spec de ejecución · Recepcionista IA
**Depende de:** `mazzmkt-recepcionista-ia-spec.md` (maestro: §2.1 capacidad 7, §4 «Jobs / recordatorios», §11 la Fase 6), `decisiones-producto.md` (sobre todo **PN-01 a PN-10**, las propuestas de esta fase, y las que se cruzan: **PR-07** cancelar dentro del plazo, **PW-07** el SMS y la página de la cita (con el «¿Seguro?» de **PW-15**), **PW-18** confirmar por email, **PA-17** la clienta es su email, **PC-15** el proveedor de email, **PD-11** RGPD y **PD-13** qué se borra), `docs/DECISIONES.md` y el código de los emails de una cita (`src/citas/confirmacion.ts`, `src/citas/enlace.ts`). Leer todos antes de empezar.

> **Estado de las decisiones (09/12/2026):** ✅ **Decididas por Mariana, salvo ⚠️ PN-06 y PN-10.** Están en `decisiones-producto.md` (sección *Los recordatorios (Fase 6)*) con una propuesta cada una. **No se construye nada hasta que Mariana las decida**, y la PN-09 (el proveedor de email) es además lo que pide PC-15 antes del primer cliente real.

---

## OBJETIVO DE ESTA FASE

Que **menos clientas falten a su cita**. Una ausencia es un hueco que el negocio ya no puede vender. Hoy la clienta recibe un email al reservar (PW-18) y nada más: si reservó hace dos semanas, se le olvida.

Con esta fase, **antes de cada cita le llega un recordatorio** por email con el día, la hora, con quién y dónde, y con un enlace a su página de la cita (PW-07) donde, si no puede ir, la **cancela** con un toque (con las mismas reglas de siempre, PR-07) y el hueco vuelve a estar libre. **El recordatorio solo recuerda** (PN-04): la cita está confirmada desde que se reservó y no se le pide volver a confirmar.

Es la prueba del maestro: *una cita reservada para pasado mañana recibe su recordatorio a la hora que toca; otra clienta, desde el suyo, pulsa «Cancelar» y el hueco queda libre.*

Y, porque sin él no sale ningún email de verdad, **esta fase conecta el proveedor de email real** (PC-15, PN-09): desde ese momento también llegan de verdad las confirmaciones, las cancelaciones y los códigos que hoy solo se escriben en los registros.

### Criterio de "terminada" (Definition of Done)

1. **Un recordatorio por cita**, a la hora que dice PN-01, por email (PN-02), con lo que dice PN-03 y sin el tratamiento (puede ser un dato de salud). Nunca dos veces para la misma cita y la misma hora; nunca de una cita cancelada; si se mueve, el recordatorio es de la hora nueva.
2. **Desde el recordatorio, en la página de la cita** (PW-07): no hay nada que confirmar (PN-04); «Cancelar» cancela con PR-07 tal cual (en modo bloquear, dentro del plazo, da el teléfono); para cambiarla, remite al chat o al teléfono (PW-07).
3. **Si la clienta no hace nada, la cita sigue confirmada** (PN-05): ni marca «sin confirmar», ni cancelación automática, ni segundo aviso.
4. **Ajustes por negocio** en Configuración (PN-01, PN-02): recordatorios sí o no (de serie, **sí**) y cuántas horas antes; los mismos en el panel y en el portal; el chat del portal los puede cambiar con su resumen (PC-03).
5. **Toda cita nueva lleva email** (PN-07): el agente no cierra una reserva sin él (da el teléfono del local) y la cita a mano (PI-14) lo pide como obligatorio. Las fichas antiguas sin email no reciben recordatorio; se les pide en la próxima reserva.
6. **La clienta puede pedir no recibir más recordatorios** desde su página o el email (PN-08); se respeta en todas sus citas de ese negocio.
7. **Proveedor de email real** conectado (PN-09): remitente con el nombre del negocio desde nuestro dominio, con SPF, DKIM y DMARC, y «responder a» el email del negocio; un negocio con dominio propio verificado manda desde el suyo; las confirmaciones, cancelaciones y códigos que ya existen salen por él. La clave, solo en `.env` y en Vercel (la pone Mariana).
8. **La tarea que los manda** corre sola en la nube cada cierto tiempo (contexto técnico), sin depender de que alguien abra el panel. Si un envío falla, se reintenta y queda a la vista; si la tarea no corre un rato, al volver manda lo que quedó pendiente y no lo que ya no tiene sentido (una cita que ya pasó).
9. **Lo que cuesta** se apunta (PN-10): cada email enviado cuenta en el consumo del negocio, aparte de la IA, y lo paga MAZZMKT dentro del precio.
10. **Aislamiento**: un recordatorio, su enlace y su página solo enseñan la cita de esa clienta; la tarea trabaja negocio a negocio con `business_id` (T-03).
11. **Prueba de verdad**: con el proveedor real, un negocio inventado con dos citas a nombre de una dirección de correo de prueba (nunca la de Mariana ni la de una clienta real): los dos recordatorios llegan de verdad; desde uno se cancela y el hueco queda libre; el otro sigue en pie.
12. Todos los tests anteriores siguen pasando, en local y en Supabase; `npm run agent:eval` en verde, con un escenario nuevo: la clienta que no quiere dar su email (PN-07).

---

## DECISIONES DE PRODUCTO DE ESTA FASE

Todas en `decisiones-producto.md` (sección *Los recordatorios (Fase 6)*), con el detalle y un ejemplo de Estética Aurora. **✅ Decididas (Mariana, 09/12/2026), salvo ⚠️ PN-06 y PN-10.**

| # | Tema | Propuesta |
|---|---|---|
| PN-01 | ✅ Cuándo sale | **Uno** por cita. De serie, **24 h antes**, pero siempre **antes de que se cierre el plazo de cancelación** (PR-07): con plazo de 24 h, sale 26 h antes, para que se pueda cancelar desde él. **Nunca de noche**: entre las 21:00 y las 9:00 (hora del negocio) no sale; se adelanta a las 20:00. Si la cita se reservó cuando ya tocaba mandarlo, no sale (la confirmación acaba de llegar). Ajuste por negocio: las horas antes |
| PN-02 | ✅ Por dónde | **Email** (lo decidido en PW-18). El SMS sigue apagado: se enciende para un negocio que lo pida, con su proveedor y su registro de alias (PW-07), en otra fase. Ajuste por negocio: recordatorios sí o no (de serie, **sí**) |
| PN-03 | ✅ Qué dice | Asunto «Recordatorio: tu cita del martes 15 a las 10:00». Día, hora, con quién, la dirección, el teléfono del local, la política de cancelación tal como la escribió el negocio y el enlace a su página para **cancelar** si no puede ir. **Sin el tratamiento** (PD-11). Remitente: el nombre del negocio |
| PN-04 | ¿Hay que confirmar? | ✅ **No.** El recordatorio solo recuerda; la cita está confirmada desde que se reservó. Sin botón «Confirmo que voy» |
| PN-05 | Si no hace nada | ✅ **Sigue confirmada.** Sin marca «sin confirmar», sin cancelación automática, sin segundo aviso |
| PN-06 | Cancelar o cambiar desde el recordatorio | Cancelar, en la misma página y con **PR-07 tal cual**. Cambiar la cita, por el chat o llamando (como hoy, PW-07). Al cancelar no se manda otro email (ya lo está viendo, PW-10) |
| PN-07 | Siempre con email | ✅ **Sin email no se reserva** (chat y a mano). Cambia PA-17 punto 3 y PW-18 |
| PN-08 | No quiero recordatorios | ✅ En la página de la cita y al pie del email: «No quiero recibir recordatorios». Vale para **todas sus citas de ese negocio**; las confirmaciones de cita siguen llegando (son del servicio). Se puede deshacer desde la misma página |
| PN-09 | El proveedor y el remitente | ✅ **Resend**, desde el **Marketplace de Vercel** (3.000 emails gratis al mes, 100 al día; luego 20 US$/mes por 50.000). **De serie:** «Nombre del negocio <citas@…>» desde un dominio de MAZZMKT, con «responder a» el email del negocio. **Si el negocio lo pide y tiene dominio propio:** desde su dominio, verificado una vez (tres registros DNS). Cumple PC-15 |
| PN-10 | Quién paga y cómo se cuenta | Lo paga MAZZMKT dentro del precio (céntimos al mes por negocio). Cada email enviado se apunta en el consumo del negocio, aparte de la IA, para ver cuántos manda cada uno. No cuenta para el tope de la IA (PW-04) |

## CONTEXTO TÉCNICO

- **Lo que ya existe y se reutiliza:** el email de confirmación y su `.ics` (`src/citas/confirmacion.ts`), la página de la cita con su enlace de un solo token y PR-07 (`src/citas/enlace.ts`, PW-07; el «¿Seguro?» de PW-15), `email_messages` (cada email con su estado: `pendiente`, `prueba`, `enviado`, `fallido`) y la interfaz `EmailProvider` (`src/adapters/email/types.ts`), con un único proveedor hoy: el de prueba, que no envía nada.
- **El proveedor real** es otra implementación de `EmailProvider` (`src/adapters/email/resend.ts`), elegida por variable de entorno; sin clave, el de prueba, como ahora (los tests y el local no cambian). Se conecta desde el Marketplace de Vercel (`resend/resend-email`), que pone la clave en el proyecto. **Instalarlo, verificar el dominio y contratar es de Mariana**; Claude Code prepara la guía paso a paso.
- **La tarea que manda los recordatorios** (⚠️ decisión técnica D-, a confirmar al construir): el proyecto de Vercel está en el plan **Hobby**, donde las tareas programadas tienen límites (frecuencia y precisión). Propuesta: **`pg_cron` + `pg_net` de Supabase**, cada **15 minutos**, llama a una ruta interna (`POST /api/tareas/recordatorios`) con un secreto propio (`TAREAS_SECRET`, en `.env` y en Vercel). Alternativa: *Vercel Schedules* si el plan lo permite cada hora. La ruta es **idempotente**: si se llama dos veces, no manda dos veces.
- **Qué cita toca**: todas las `confirmada` de negocios activos con recordatorios encendidos, cuyo momento de envío (PN-01, calculado en la hora del negocio con `core/time.ts`, la única conversión) ya pasó y cuyo inicio todavía no; sin recordatorio para **esa hora de inicio**; con email y sin «no quiero recordatorios». Así, mover una cita genera el recordatorio de la hora nueva y cancelarla lo evita sin borrar nada.
- **Base**: `email_messages.tipo` admite `recordatorio` (y se guarda la hora de inicio a la que se refiere, con un índice único por cita y hora: el seguro contra los duplicados está en la base, no en el código). `customers` gana `sin_recordatorios_en` (por negocio). `businesses` gana los dos ajustes de PN-01/PN-02. Migración nueva, RLS, tests SQL.
- **Reintentos**: un email `fallido` se reintenta en la siguiente pasada, como mucho 3 veces y solo mientras falten más de 2 horas para la cita.
- **Los recordatorios no son del agente**: nada de ellos en `src/core/` (solo el email obligatorio, PN-07). Van en `src/citas/recordatorios.ts` (qué toca y armar el email) y la ruta en `src/api/`.
- **Agenda** (`admin/`): sin marcas nuevas (PN-04, PN-05). La cita a mano exige email (PN-07).
- **El agente** (`src/core/`, PN-07): `crear_cita` (o su validación en el código, no solo el prompt) rechaza una reserva sin email; el prompt explica que sin email no puede reservar y da el teléfono. Es un cambio de regla, no de un negocio: sigue sin datos de nadie en `src/core/`.
- Publicar en Vercel, tocar la base de la nube y conectar el proveedor, **solo con el visto bueno de Mariana**.

## TAREAS

### 6.1 — Base de datos
- Migración: los ajustes por negocio, el tipo `recordatorio` con su hora de inicio y el índice único, `sin_recordatorios_en`. RLS revisada.
- Función que devuelve las citas que toca recordar en este momento (PN-01, PN-07, PN-08), filtrando por negocio.
- Tests SQL: la ventana de envío (también con cambio de hora), el plazo de cancelación, la noche, el índice único, aislamiento.

### 6.2 — El email y la tarea
- `src/citas/recordatorios.ts`: armar el recordatorio (PN-03) y mandarlo con el mismo camino que la confirmación.
- `POST /api/tareas/recordatorios` con su secreto; reintentos; idempotencia.
- La programación (pg_cron o Vercel), con su migración o su configuración.

### 6.3 — La página de la cita
- «No quiero recibir recordatorios» (PN-08) en `/cita/:token`, junto al «Cancelar» que ya hay (PN-06). Sin «Confirmo que voy» (PN-04).

### 6.4 — Configuración y agenda
- Los dos ajustes en la ficha compartida (`Ficha.tsx`, rutas de `src/api/admin/negocio.ts`) y en el chat del portal (`src/alta/`).
- El email obligatorio en la cita a mano (PN-07).

### 6.4b — El agente (PN-07)
- Sin email no se reserva: en la herramienta (el código lo impide) y en el prompt. Escenario nuevo en `agent:eval`.

### 6.5 — El proveedor real (con Mariana)
- `src/adapters/email/resend.ts` y su elección por entorno.
- Guía para Mariana: instalar Resend desde el Marketplace de Vercel, verificar el dominio (tres registros DNS) y dónde va la clave en `.env`.
- «Responder a» el email del negocio en todos los emails (confirmación, cancelación, recordatorio).
- Dominio propio por negocio (PN-09 B): ajuste solo del panel; el remitente sale de ese dominio si está verificado en Resend, y si no, de serie. Guía para el negocio: los tres registros DNS.

### 6.6 — Tests
**Sin coste:** qué cita toca y cuándo (zona horaria, cambio de hora, noche, plazo), nunca dos veces, movida y cancelada, sin email, «no quiero recordatorios», la página (cancelar con PR-07, «no quiero recordatorios» y deshacerlo; que no haya botón de confirmar), los ajustes en panel, portal y chat, aislamiento, la tarea sin secreto (401), reintentos.
**Con el navegador:** la página de la cita (cancelar), la cita a mano sin email (no deja), los ajustes en Configuración.
**Con el proveedor real** (una vez, con su visto bueno): un recordatorio llega a una dirección de prueba nuestra, y desde él se cancela.

### 6.7 — Documentación
- `docs/DECISIONES.md` (sección Fase 6), `src/citas/` en los `AGENTS.md`, `admin/AGENTS.md`, `supabase/AGENTS.md`, el `README.md` raíz (variables nuevas en `.env.example` y §4).
- `decisiones-producto.md` y el manual «Cómo funciona el Recepcionista» en el mismo turno de cada decisión. El cuestionario de alta: la pregunta de los recordatorios.

---

## FUERA DEL ALCANCE DE LA FASE 6

- **SMS** (y WhatsApp): el canal queda preparado (`SmsProvider` ya existe), pero el envío real se enciende cuando un negocio lo pida (PW-07, Fase 8 para WhatsApp).
- Segundo recordatorio, recordatorio el mismo día o mensajes de «te echamos de menos».
- Pedir a la clienta que confirme (PN-04), cancelar sola una cita, o cobrar por no venir.
- Cambiar la hora desde el recordatorio sin pasar por el chat.
- Encuestas después de la cita.

---

## ORDEN DE TRABAJO SUGERIDO PARA CLAUDE CODE

1. Leer lo de "Depende de" y comprobar que PN-01 a PN-10 están decididas. Si alguna sigue ⚠️, **parar y preguntar**.
2. Anotar las decisiones técnicas (cómo se programa la tarea; el índice contra duplicados) y contarlas en una línea cada una.
3. Migración y tests SQL (6.1). Verde.
4. El email, la tarea y la página (6.2, 6.3), con el proveedor de prueba.
5. Configuración y agenda (6.4).
6. El proveedor real (6.5), cuando Mariana haya instalado Resend y verificado el dominio.
7. La prueba de verdad y la verificación en Supabase, con su visto bueno.
8. Ejecutar el plan de pruebas y publicar el informe; documentación (6.7).

Trabajar contra el Postgres local (`recepcionista_dev`). No apagarlo ni reiniciarlo sin avisar. **Un solo PR para toda la fase:** la rama `fase-6-spec`, con este spec; se hace push a esa rama y se actualiza ese PR (título y descripción en inglés), sin abrir otro. Mariana lo mergea.

---

## PROMPT DE ARRANQUE (para pegar en Claude Code, sesión fresca en el repo)

> Leé `_specs/mazzmkt-recepcionista-ia-spec.md` (maestro, sobre todo §2.1, §4 y la Fase 6), `_specs/decisiones-producto.md` (sobre todo PN-01 a PN-10 y las que cita el spec), `_specs/fase-6-recordatorios.md` (esta fase) y `docs/DECISIONES.md`. Comprobá primero que PN-01 a PN-10 están decididas; si alguna sigue por confirmar, pará y preguntame. Implementá la Fase 6 completa siguiendo el spec, en el orden sugerido. Antes de programar, anotá las decisiones técnicas que pide el spec y contámelas en una línea cada una. Reutilizá los emails de una cita, la página de la cita y la ficha compartida: no los dupliques. Las claves están en `.env`: no me las pidas ni las muestres. Trabajá contra el Postgres local `recepcionista_dev` y no lo apagues. Trabajá en la rama `fase-6-spec`: hacé push a esa rama y actualizá su PR al final (título y descripción en inglés, como los commits). No mergees ni publiques en Vercel sin preguntarme, no toques la base de la nube y no conectes el proveedor de email sin mi visto bueno. Si aparece una decisión de producto que no está en `decisiones-producto.md`, no la inventes: anotala como propuesta por confirmar y avisame. Actualizá el manual «Cómo funciona el Recepcionista» y el Mapa de avance de Research Desk en cada paso. Las pruebas las hacés vos: ejecutá el plan de pruebas de la fase y publicá el informe. Explicame al final, en lenguaje simple, qué hiciste.

---

## PLAN DE PRUEBAS DE ACEPTACIÓN

Las pruebas las hace Claude Code, no Mariana (§3b del `AGENTS.md` raíz). El plan está en la nota **«Plan de pruebas · Fase 6»** de Research Desk, con la regla de cada bloque explicada en palabras. Mariana lo revisa y añade sus casos en «Tus pruebas»; Claude Code lo ejecuta y publica el **«Informe de pruebas · Fase 6»**.

## CÓMO SABÉS QUE PODÉS PASAR A LA FASE SIGUIENTE

1. `npm run test:sql`, `npm test` y `npm run test:e2e` → todo en verde, en local y en Supabase.
2. El plan de pruebas, revisado por Mariana, ejecutado: todo OK o con su arreglo y su test.
3. La prueba de verdad (punto 11 del criterio de terminada), con el proveedor real.
4. Ningún recordatorio sale dos veces, ni de una cita cancelada, ni de otro negocio.

Recién ahí, Mariana mergea el PR de la fase.

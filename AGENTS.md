# AGENTS.md — cómo se trabaja en este repo

Guía para cualquier persona o agente (Claude Code incluido) que toque el
proyecto. Lo que está acá **no es sugerencia**: es la forma de trabajo
acordada.

> **Regla obligatoria:** si un cambio toca la **arquitectura**, una **regla de
> negocio** o la **forma de trabajo**, se actualizan los `AGENTS.md` afectados
> (este y los de cada carpeta implicada) **en el mismo cambio**. Un cambio así
> sin su `AGENTS.md` al día no está terminado. Ver
> [Mantener esta documentación](#8-mantener-esta-documentación).

Cada carpeta importante tiene su propio `AGENTS.md` con las reglas locales.
Leé el de la carpeta que vas a tocar **antes** de tocarla:

| Carpeta | Qué hay | Reglas |
|---|---|---|
| `_specs/` | Spec maestro, specs de fase y reglas de negocio | [`_specs/AGENTS.md`](_specs/AGENTS.md) |
| `src/` | La aplicación (TypeScript, Node 22) | [`src/AGENTS.md`](src/AGENTS.md) |
| `src/core/` | El núcleo del agente: igual para todos los negocios | [`src/core/AGENTS.md`](src/core/AGENTS.md) |
| `src/alta/` | El chat del portal: el alta por chat y los cambios de después. **Otro agente**, no el de las clientas | [`src/alta/AGENTS.md`](src/alta/AGENTS.md) |
| `src/conocimiento/` | Lo que sabe el negocio (Fase 5): subir, leer, partir, comparar con la configuración y buscar sus documentos. **Un solo camino** para el panel, el portal y el chat | [`src/conocimiento/AGENTS.md`](src/conocimiento/AGENTS.md) |
| `src/calendario/` | El espejo de Google Calendar (Fase 7): la agenda es la de Tiqsi y Google la refleja; desde Google solo vuelven borrar, mover y cambiar la duración, **por las mismas funciones que el portal** | [`src/calendario/AGENTS.md`](src/calendario/AGENTS.md) |
| `src/portal/` | Cuentas del portal (contraseña y sesión propias) y sus emails | [`src/portal/AGENTS.md`](src/portal/AGENTS.md) |
| `src/adapters/` | Agenda, canales, email y SMS detrás de interfaces | [`src/adapters/AGENTS.md`](src/adapters/AGENTS.md) |
| `src/db/` | Acceso a datos: tenant, clientas, conversaciones, consumo | [`src/db/AGENTS.md`](src/db/AGENTS.md) |
| `src/api/` | Handlers HTTP públicos (widget, página de la cita, panel y portal) | [`src/api/AGENTS.md`](src/api/AGENTS.md) · [`README`](src/api/README.md) |
| `supabase/` | Migraciones, seed y tests SQL | [`supabase/AGENTS.md`](supabase/AGENTS.md) |
| `tests/` | Tests TypeScript (Vitest) contra una base real | [`tests/AGENTS.md`](tests/AGENTS.md) |
| `widget/` | El chat embebible que va en la web del negocio | [`widget/AGENTS.md`](widget/AGENTS.md) · [`README`](widget/README.md) |
| `admin/` | **Dos** apps del mismo proyecto de React (Vite + Tailwind): el panel interno de Mariana (`/panel/`) y el portal del cliente (`/portal/`), que comparten pantallas | [`admin/AGENTS.md`](admin/AGENTS.md) · [`README`](admin/README.md) |
| `demo/` | La web inventada de Clínica Olea (medicina estética, Barcelona) con el widget pegado: la que se enseña en ventas; y `prueba.html?key=…` para cualquier negocio (las sirve `npm run dev`) | Sin reglas propias: negocio ficticio, sin marcas reales, sin promesas de resultados (publicidad sanitaria) |
| `scripts/` | Runner de tests SQL y acceso a la nube | [`scripts/README.md`](scripts/README.md) |
| `.claude/skills/` | Procedimientos de todos los días (verificar, migrar, consultar, Research Desk) | [§7b](#7b-skills-del-proyecto) |

El [`README.md`](README.md) raíz explica **qué hace** el sistema y cómo
ponerlo en marcha. Este archivo explica **cómo se trabaja**.

---

## 1. La regla de oro

> **Un motor. Muchas configuraciones.** Si para un negocio nuevo hay que tocar
> el código del núcleo, algo se diseñó mal.

Consecuencias que se aplican siempre:

- **Nada de datos de un negocio concreto en `src/core/`** (ni "Aurora", ni
  horarios, ni textos propios). Todo sale de la base vía
  `src/config/business.ts`. `tests/prompt.test.ts` lo comprueba.
- **Multi-tenant desde la primera línea.** Toda tabla lleva `business_id`
  (salvo `businesses`), toda consulta filtra por `business_id` aunque la
  conexión haga BYPASSRLS (T-03), y toda tabla nueva tiene RLS y política.
- **Lo que no se puede romper va en la base o en el código, nunca solo en el
  prompt.** El solape de citas lo impide Postgres (`no_overlap`,
  `no_overlap_cliente`); que una clienta solo toque sus citas (PA-08) y solo
  con el código de su email (PA-16) lo impiden las herramientas; que sin email no se reserve (PN-07), también; y que no salgan dos recordatorios por cita, un índice único de la base. El prompt explica; el código y la base garantizan.

El panel valida el formato del teléfono del local con la normalización común
(`src/core/phone.ts`). Los tramos de horario del mismo día y del mismo local o
profesional no se pueden solapar: lo impiden exclusiones de Postgres; el
horario propio sigue siendo independiente del local (PD-01).

**Un solo sitio para los datos (PC-05, Fase 9).** Hay tres formas de cambiar
la configuración de un negocio —el panel de Mariana, el portal del cliente y
su chat— y las tres pasan por las **mismas** funciones (`src/db/negocios.ts`)
y las **mismas** rutas (`src/api/admin/negocio.ts`, montadas por el panel y
por el portal). Una regla nueva entra una vez y vale en las tres. Lo único
que cambia es `ver` ('panel' | 'portal'): el cliente no ve el tope, ni
activar/pausar, ni la clave del widget (PC-09). **Nada de reimplementar una
regla en el portal o en una herramienta del chat.**

**Y el negocio sale de la sesión, nunca de la URL ni del chat (PC-02).** En
el portal, ninguna ruta acepta un `business_id` y ninguna herramienta del chat
lo recibe: salen de `portal.sesiones`.

## 2. Dónde vive cada decisión

| Tipo | Dónde | Se sube |
|---|---|---|
| Alcance, arquitectura y plan de fases | `_specs/mazzmkt-recepcionista-ia-spec.md` (maestro) | Sí |
| Qué hay que hacer en una fase | `_specs/fase-N-*.md` | Sí |
| **Reglas de negocio** (PD-, PR-, PA-, PW-, PI-, PC-, PB-, PN-, PG-, PL-) | `_specs/decisiones-producto.md` — **fuente de verdad** | Sí |
| Decisiones técnicas ya tomadas (D-NN) y trampas (T-NN) | `docs/DECISIONES.md` | **No** (`docs/` está en `.gitignore`) |
| Decisiones esperando a Mariana | `docs/DECISIONES-PENDIENTES.md` | No |
| Por qué una tabla o función es así | El comentario de cabecera de su migración | Sí |

Reglas:

- **No inventes reglas de negocio.** Si al implementar aparece una decisión de
  producto que no está en `decisiones-producto.md`, se anota ahí como
  **⚠️ por confirmar** con una propuesta, y se le avisa a Mariana. No se
  implementa como si estuviera decidida.
- **Toda decisión de producto que se le pida a Mariana se escribe primero como
  regla**, no solo en el chat (Mariana, 23/12/2026): en `decisiones-producto.md`
  (⚠️ por confirmar, con problema, ejemplo, propuesta y alternativa) y, en el
  mismo turno, en Research Desk (hoy Numi Cube): la nota «Decisiones de
  producto» y el manual. Cuando decide, se marca ✅ con la fecha en los tres.
- Si `docs/` no existe en tu copia (es local), no lo recrees a ciegas: las
  decisiones técnicas nuevas se anotan igual, pidiéndole el archivo a Mariana
  o dejándolas en el comentario de cabecera del código/migración.
- Citá los códigos (`PR-07`, `D-45`, `T-01`) en comentarios y tests cuando el
  código implementa una regla: es lo que permite rastrear el porqué.

## 3. Cómo se avanza: por fases

El proyecto se construye en fases cerradas (maestro §11). Cada fase:

1. Tiene su spec en `_specs/fase-N-*.md`, con objetivo, criterio de
   terminada, tareas, orden sugerido y un prompt de arranque.
2. Se ejecuta en **una sesión fresca** de Claude Code, leyendo primero lo que
   el spec pone en "Depende de".
3. Se cierra solo cuando se cumplen todos los puntos de su "Definition of
   Done", **en local y en el proyecto Supabase de la nube** (PD-06).
4. Termina con su sección en `docs/DECISIONES.md`, el `README.md` al día y
   sus commits (`Phase N: …`).
5. Va en **una sola rama y un solo PR por fase**: el spec y la implementación
   juntos. El spec se escribe en la rama de la fase y abre su PR; la sesión
   que construye la fase sigue en esa misma rama y actualiza ese PR (no abre
   otro). **Mariana revisa y mergea**; Claude Code nunca mergea ni hace push a
   `main`.
6. **Reparto con GitHub** (Mariana, 22/12/2026): Claude Code hace `git add`,
   `commit` y `push` a la rama de la fase, sin preguntar; **el PR lo abre y lo
   edita Mariana** en la web de GitHub. Claude Code le pasa en el chat el
   enlace, el **título** y la **descripción** (en inglés), cada uno en su
   bloque para copiar, al abrir el PR y cada vez que cambie lo que lleva. No
   se usa `gh` ni se le pide `gh auth login`.

**Cada tema, en su sesión** (Mariana, 23/12/2026): si un tema tiene su sesión de
Claude Code, todo su trabajo se hace ahí, también lo que quede en la nube. La
sesión general solo contesta consultas, lanza trabajo y le cuenta los resultados.

No se adelanta trabajo de fases futuras: lo que está "fuera del alcance" de la
fase en curso no se hace (por ejemplo, no se declara una herramienta que
todavía no hace nada).

### 3b. Mariana pone las reglas; Claude Code prueba todo

Decidido por Mariana el 01/11/2026: **ella no prueba a mano**. En cada fase:

1. Con el spec, Claude Code escribe un **plan de pruebas de aceptación**: todo
   lo que va a intentar para romper lo construido (permisos, datos raros,
   casos límite, clientas difíciles, la nube…). Va como nota en Research Desk
   ("Plan de pruebas · Fase N"), con un hueco "Tus pruebas" al final.
2. **Mariana lo revisa**: tacha lo que sobra y añade sus casos con sus
   palabras.
3. Claude Code lo **ejecuta**: tests automáticos, recorridos en el navegador
   con Playwright y capturas (con cuentas y negocios de prueba, nunca los de
   Mariana), conversaciones con el modelo real haciendo de clienta (avisando
   del coste) y comprobación en la base. Todo en local; en la nube, solo con
   su visto bueno.
4. Cada fallo se arregla **con un test automático** que lo cubra. Lo que no
   es un fallo sino una decisión de producto se le pregunta (⚠️ por confirmar,
   §2), con una propuesta.
5. Claude Code publica el **informe** ("Informe de pruebas · Fase N" en
   Research Desk): cada prueba en OK / FALLA, con capturas. **Mariana lo
   revisa** y mergea el PR.

Lo único que queda para Mariana, además de decidir y revisar: lo que solo
puede hacer ella. Contraseñas y claves secretas (las escribe ella, en su
Terminal, en `.env` o en la web del servicio), cuentas, contratos y pagos con
proveedores, abrir y editar los PR con el texto que le pasa Claude Code (§3),
mergear, y dar el visto bueno a lo que toca la nube, publica o cuesta dinero.
Si un paso de la Hoja de ruta le pide probar algo a mano, ese paso está mal:
se reescribe para que lo haga Claude Code.

## 4. Comandos

```bash
npm install
cp .env.example .env        # y completar DATABASE_URL (nunca subir .env)

npm run typecheck           # tsc --noEmit, modo estricto
npm test                    # tests TypeScript (Vitest), contra DATABASE_URL
npm run test:sql            # tests SQL de supabase/tests/
npm run test:e2e            # la demo y el panel en Google Chrome con el modelo simulado (necesita Chrome)
npm run chat -- --negocio estetica-aurora     # conversar por la Terminal (usa la API real)
npm run agent:eval          # escenarios con el modelo real (cuesta céntimos)
npm run alta:eval           # el chat del alta y del portal con el modelo real (≈ 1 US$ el escenario largo)
npm run dev                 # demo del widget (:4310 web, :4311 servidor), panel (:4312/panel/) y portal del cliente (:4312/portal/), con la API real
npm run consumo -- --negocio estetica-aurora  # consumo del mes y % del tope
npm run borrado             # qué caduca (PD-13, PL-06); con --si lo borra; --programar, la tarea de cada noche en la nube (con visto bueno)
npm run conversacion -- --conv <id> --motivo "Fallo al reservar"   # leer un chat de una clínica en la base: lo apunta y tapa sus datos (PL-09)
npm run texto:privacidad -- --archivo …        # cargar el texto de privacidad para la web de la clínica (PL-07)
npm run recordatorios -- --ensayo   # Fase 6: qué recordatorios saldrían ahora; sin --ensayo, una pasada; --programar, la tarea en la nube (con visto bueno)
npm run panel:cuenta -- --email …              # crear una cuenta del panel (pide la contraseña en la Terminal)
npm run build:widget        # genera widget/dist/widget.js
npm run build:panel         # compila el panel en admin/dist (lo hacen solos npm run dev y build:vercel)
npm run build:portal        # compila el portal del cliente en admin/dist-portal (ídem)
npm run build:vercel        # arma .vercel/output para publicar (necesita PUBLIC_API_URL; lo corre Vercel)
```

`npm run typecheck` comprueba también el widget (`tsc -p widget`) y el panel
(`tsc -p admin`).

Contra la nube: `./scripts/con-supabase.sh npm test` (ver
[`scripts/README.md`](scripts/README.md)); con
`SUPABASE_POOLER_MODO=transaccion` delante, por el pooler en modo transacción,
el que usa Vercel.

La demo está publicada en Vercel (PW-08): cada `git push` a `main` la
actualiza. Por eso **a `main` no se hace push nunca**: los cambios llegan por
el PR de la fase (§3), que mergea Mariana, y lo que se sube tiene que pasar
los tests antes.

**En esta máquina no hay Docker** (decisión de Mariana, D-24): no uses
`supabase start` ni `supabase db reset`. Las migraciones se aplican con
`supabase db push --db-url "$URL?sslmode=disable" --include-all` contra el
Postgres 17 local (`recepcionista_dev`). **No apagues ni reinicies ese
Postgres sin avisar.**

## 5. Antes de dar algo por terminado

- [ ] `npm run typecheck`, `npm test` y `npm run test:sql` en verde (y
      `npm run test:e2e` si tocaste el widget, la API o la demo).
- [ ] Si tocaste el chat del portal (`src/alta/`): `npm run alta:eval`. Con el
      modelo simulado no se ven los errores de la API.
- [ ] Si tocaste el agente (prompt, herramientas, loop): `npm run agent:eval`
      sigue todo OK. Cuesta dinero: avisá antes de correrlo varias veces.
- [ ] Si es el cierre de una fase: el plan de pruebas de aceptación revisado
      por Mariana está ejecutado y su informe publicado (§3b).
- [ ] Si tocaste la base: también contra Supabase en la nube
      (`./scripts/con-supabase.sh …`) antes de cerrar una fase.
- [ ] Tests nuevos para lo nuevo (SQL para la base, TypeScript para el resto).
- [ ] Si cambió la arquitectura, una regla de negocio o la forma de trabajo:
      los `AGENTS.md` afectados están al día (§8).
- [ ] El resto de la documentación actualizada (§8).

## 6. Seguridad y secretos

- Las claves (`ANTHROPIC_API_KEY`, contraseñas de base) **solo en `.env`**.
  Nunca en el código, en un commit, en un log ni en el chat. No las pidas ni
  las muestres; `.env.example` lleva los nombres sin valores.
- Al navegador no llega nada secreto. La clave del widget es pública por
  diseño; lo que protege es el dominio (PW-06), los límites (PW-05) y el token
  de sesión.
- Tokens que dan acceso (sesión del widget, enlace del email, código de
  verificación de PA-16): en la base **solo su hash** (SHA-256).
- El panel (Fase 4) ve todos los negocios: toda ruta `/api/admin/…` exige
  cuenta (token de Supabase Auth verificado + `panel.personas`, PI-01). La
  `SUPABASE_SERVICE_ROLE_KEY` solo la usa `npm run panel:cuenta` desde `.env`:
  nunca en Vercel, en el navegador ni en el chat.
- Nada de desplegar (Vercel), contratar servicios ni conectar proveedores
  reales (email, SMS) sin el visto bueno explícito de Mariana.
- **Emails de prueba: que no parezcan una suplantación** (incidente del
  22/12/2026: Resend pausó la cuenta de Mariana y ningún email salió hasta que
  la reactivó el 23/12). Resend no dijo el motivo; la sospecha es el asunto
  «Tu código para el portal de Prueba Google»: una marca ajena junto a un
  código de acceso. Desde entonces, reglas en
  [`src/adapters/AGENTS.md`](src/adapters/AGENTS.md#antes-de-mandar-un-email-de-verdad).
- **Leer el chat de una clínica (PL-09, PL-13):** solo ante una incidencia
  concreta que pida Mariana y con `npm run conversacion`, nunca con una consulta
  a mano. Es una clínica todo negocio con `contrato_firmado_el`. Lo que se
  encuentre se le cuenta a Mariana: a la clínica le contesta ella.
- Los borradores legales (`docs/rgpd/`) no se suben: el repositorio es público.
- Datos de salud (PL-03): no se piden ni se apuntan. No se añaden datos sensibles a
  emails, SMS, logs ni prompts más allá de lo que ya está decidido.

## 7. Estilo común

- **Idioma.** Documentación, comentarios, nombres de dominio y mensajes de
  error en **español**. La documentación para el equipo usa el registro de
  Mariana (voseo: "corré", "tenés"). Lo que lee la **clienta final** (prompt,
  respuestas fijas, widget, emails, SMS) va en **español de España, de tú**.
  Identificadores técnicos que vienen del maestro (`BookingAdapter`,
  `getAvailability`, `businessId`) se quedan en inglés.
- **Cabecera en cada archivo** de código y migración: un bloque
  `// ====` (o `-- ====`) que dice qué es, en qué fase/tarea nació y qué
  reglas implementa. Al cambiar el archivo, se actualiza la cabecera.
- **Comentarios que explican el porqué**, con su código de decisión, no el qué.
- **Commits y PR en inglés**, aunque el resto esté en español: commits cortos
  (`Phase 2: agent core`) con el detalle en el cuerpo, y el título y la
  descripción de cada PR también en inglés (los códigos como `PI-03` y los
  nombres de archivo se dejan tal cual).

## 7b. Skills del proyecto

Procedimientos de todos los días, en `.claude/skills/`. Claude Code los usa
**solo**, cuando la tarea encaja con su descripción: no hace falta escribir
`/nombre` (aunque también funciona). Cualquier otro agente o persona puede
leer el `SKILL.md` y seguir los mismos pasos.

| Skill | Cuándo se usa |
|---|---|
| `verificar` | Antes de dar por terminado cualquier cambio: tipos, tests TypeScript y SQL (local y, si se pide, nube) y documentación al día |
| `migracion-nueva` | Cualquier cambio en el esquema o en las funciones de la base: nombre, cabecera, RLS, test SQL, aplicar sin Docker |
| `consultar-base` | Ver qué pasó, solo leyendo: conversaciones, herramientas, citas, derivaciones, consumo, emails y SMS |
| `sync-research-desk` | Cada vez que cambia cómo se comporta el producto: actualizar el manual y los demás documentos de Research Desk |

Se encadenan: `migracion-nueva` termina con `verificar`, y `verificar`
recuerda `sync-research-desk` si cambió el producto.

## 8. Mantener esta documentación

Los `AGENTS.md` y `README.md` son parte del código. **Si un cambio hace que
alguno diga algo falso, ese mismo cambio lo corrige.** Y siempre que cambie
alguna de estas tres cosas, **hay que actualizar los `AGENTS.md`**, sin
excepción:

1. **Arquitectura:** capas, carpetas, dependencias entre módulos, interfaces
   (`BookingAdapter`, `EmailProvider`, `SmsProvider`, `runAgentTurn`), stack, cómo se guarda o
   se protege un dato.
2. **Reglas de negocio:** una regla PD/PR/PA/PW/PI/PC/PB/PN/PG/PL nueva o cambiada, sobre todo
   si cambia dónde se aplica (código, base o prompt) o qué hay que testear.
3. **Forma de trabajo:** comandos, flujo de fases, cómo se testea o se
   verifica, convenciones de código, qué se puede hacer sin preguntar.

Al terminar cualquier cambio, revisá: *¿algún `AGENTS.md` dice ahora algo
falso o le falta algo de esto?* Si sí, se corrige en el mismo cambio.

| Si cambiás… | Actualizá… |
|---|---|
| Una convención, un comando, el flujo de trabajo | Este archivo y el `AGENTS.md` de las carpetas afectadas |
| La arquitectura (capas, dependencias, interfaces) | Este archivo, `src/AGENTS.md` y el `AGENTS.md` de cada carpeta implicada |
| La estructura de una carpeta o sus reglas | El `AGENTS.md` (y `README.md`) de esa carpeta, y la tabla de arriba |
| Una carpeta nueva con reglas propias | Creale su `AGENTS.md` y sumala a la tabla de arriba |
| Un procedimiento que cubre una skill (comandos, pasos, ids de Research Desk) | El `SKILL.md` de esa skill; una skill nueva, a la tabla de §7b |
| Scripts de `package.json`, variables de `.env.example` | §4 de este archivo y el `README.md` raíz |
| Una regla de negocio | `_specs/decisiones-producto.md` (fuente de verdad; avisar a Mariana) **y** el `AGENTS.md` de la carpeta donde se aplica (p. ej. `src/core/AGENTS.md` si es un guardrail, `supabase/AGENTS.md` si es una restricción) |
| Una decisión técnica | `docs/DECISIONES.md` y, si cambia cómo se trabaja, el `AGENTS.md` afectado |
| El estado de una fase, migraciones, tests | `README.md` raíz |

Además, Mariana mantiene un manual de producto ("Cómo funciona el
Recepcionista") en su espacio de Research Desk: si un cambio altera **cómo se
comporta el producto** (una regla, un ajuste por negocio), también hay que
reflejarlo ahí. Lo indica cada spec de fase en su tarea de documentación.

> **Regla obligatoria (Mariana, 05/11/2026): toda regla del recepcionista
> va al manual "Cómo funciona el Recepcionista", en el mismo turno.** Cada
> vez que se crea, cambia, aplaza o descarta una regla de cómo se comporta
> el recepcionista (lo que dice o hace el agente, el widget, el panel o el
> portal: cualquier PD/PR/PA/PW/PI/PC), se actualiza el manual en Research
> Desk **en el mismo turno**, sin que Mariana lo pida. Vale también:
>
> - cuando la regla **solo queda decidida** y todavía no está construida (se
>   marca así en el manual);
> - cuando sale de una **consulta a Mariana** (una pregunta del informe de
>   pruebas, una propuesta ⚠️ que confirma o cambia);
> - para las propuestas ⚠️ por confirmar, que se ven como tales.
>
> Un cambio de regla sin el manual al día no está terminado. Cómo se hace:
> skill `sync-research-desk`.

`CLAUDE.md` solo importa este archivo: no le agregues contenido propio.

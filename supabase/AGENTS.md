# supabase/ — la base de datos

Postgres 17 (el de Supabase), con `btree_gist` y `vector`. Aquí viven las dos
garantías que no dependen del código: **no se solapan citas** y **ningún
negocio ve datos de otro**. El detalle de cada migración y test está en el
`README.md` raíz.

```
supabase/
├── config.toml     config de la CLI (el seed se carga en db reset)
├── migrations/     YYYYMMDDHHMMSS_nombre_en_español.sql, en orden de dependencias
├── seed.sql        Estética Aurora (el de los tests) y Clínica Olea (el de la demo)
└── tests/          NN_nombre.sql + _helpers.sql (SQL de aserción, no pgTAP)
```

## Migraciones

1. **Nunca se edita una migración ya aplicada.** Todo cambio es una migración
   nueva (aunque sea `create or replace function` de algo que ya existe).
2. **Nombre:** `YYYYMMDDHHMMSS_descripcion_en_snake_case.sql`, con timestamp
   posterior al último. Las de una misma fase comparten prefijo y avanzan de
   100 en 100 (`…120000`, `…120100`).
3. **Cabecera obligatoria** `-- ====`: fase y tarea, qué trae, qué regla
   implementa (PR-08, PW-07…) y por qué. Es la documentación del esquema.
4. **`set search_path = public;`** al empezar. Si usa una extensión
   (`gist_uuid_ops`, `vector`), `set search_path = public, extensions;` solo
   para esa parte (D-01, T-05).
5. **Multi-tenant siempre:**
   - toda tabla nueva lleva `business_id uuid not null references
     businesses(id) on delete cascade` y, si otra tabla la va a referenciar,
     `UNIQUE (business_id, id)`;
   - las FK van compuestas por `(business_id, …)` (D-02), así es imposible
     cruzar datos de dos negocios aunque sea a propósito;
   - **RLS + política `tenant_isolation`** en la misma migración, con el bucle
     de `…130000_widget_web.sql`. `tests/04` falla si una tabla queda sin RLS
     o sin política.
   - La única tabla que no es de un negocio, `panel.personas` (Fase 4, PI-01),
     vive en su propio esquema `panel` (no expuesto por PostgREST), con RLS y
     **sin** política. Lo que no sea de un negocio va ahí, nunca en `public`.
6. **`comment on`** en tablas, columnas no obvias, restricciones y funciones.
7. **Enums:** valores nuevos en su propia migración (T-04).
8. **Ajustes por negocio** = columnas en `businesses` con su valor de serie
   (el de `decisiones-producto.md`), nunca constantes en el código.
9. **Funciones del motor** (`book_appointment`, `available_slots`…):
   `SECURITY INVOKER`, no declaran el tenant (lo hace quien llama, D-17).
   Todo lo que decide si un hueco es válido pasa por `app.slot_es_valido`
   (D-26): nunca se duplica esa lógica. Qué horas trabaja una profesional
   un día sale de `app.tramos_efectivos`: horario propio (PD-01), el del
   local, o ninguno si ese día no trabaja (`staff_dias_libres`, PI-19). Desde la Fase 4 tiene un quinto
   argumento, `p_manual` (PR-04, PI-14: sin rejilla ni antelación), igual que
   `book_appointment`. Desde la Fase 7, un sexto, `p_duracion_min` (mover o
   cambiar la duración desde Google, PG-10; también en `book_appointment`), y
   mira lo ocupado en Google (`calendario_ocupado`, RA012) solo si el negocio
   lo encendió (PG-05) y la reserva no es manual. Al añadir un argumento con valor de serie a una
   función, se **borra** la firma anterior en la misma migración: si no, las
   dos casan con las llamadas de siempre y Postgres no sabe cuál usar.
   Quién cuenta como profesional para activar un negocio sale de
   `app.profesional_trabaja_algun_dia` (PI-20, 13/11/2026): quien no trabaja
   ningún día no tiene huecos, así que `negocio_lo_que_falta` no la cuenta. El
   borrado de datos (PD-13) también vive en la base
   (`app.borrar_conversaciones_vencidas`, `app.borrar_clienta`): así vale igual
   desde la Terminal, desde el panel o desde una tarea programada, y es un
   **delete** de verdad, no una marca.
10. **Errores propios con SQLSTATE `RA0NN`** (el siguiente libre: hoy
    **RA015**; RA012 es «ocupado en Google», PG-05; RA013, borrar a una clienta con
    citas por venir, PL-10; RA014, tocar un registro que no se cambia, PL-05), con `hint`/mensaje legible. Cada código nuevo se traduce:
    los del motor de reservas en `src/adapters/booking/errors.ts` (ver
    [`src/adapters/AGENTS.md`](../src/adapters/AGENTS.md)); los del panel
    (RA007 preguntas frecuentes, RA008 activar incompleto, RA011 más de 20
    documentos o 100 páginas, PB-06) en `src/api/admin/errores.ts` (RA011
    también en `src/conocimiento/documentos.ts` y en `guardar_documento`). Los del borrado (RA009 retención menor que un
    mes, RA010 clienta de otro negocio, PD-13) no pasan por el panel: solo los
    ve `npm run borrado`, que ya dice qué hacer.
11. **Búsqueda de texto (Fase 5, PB-09 la A):** `knowledge_chunks.busqueda`
    es un `tsvector` generado en español y **sin tildes** (`app.sin_tildes`,
    `unaccent` envuelto como IMMUTABLE) y `app.buscar_conocimiento` filtra por
    `p_business_id` y solo documentos activos; si no hay coincidencias,
    prueba por parecido de letras (`pg_trgm`). La columna `embedding` se queda
    para la opción B (D-95). Los valores que un documento da de la
    configuración van en `knowledge_valores`; **compararlos no es de la
    base**, es del código (`src/conocimiento/comparar.ts`, D-98).
12. **Horas:** `timestamptz` en UTC para instantes; horarios en hora local
    del negocio (D-09) y se cruzan con `AT TIME ZONE b.timezone`, nunca con
    offsets a mano (T-01).

## Tramos de horario (PD-01)

`business_hours_local_sin_solape` y `business_hours_staff_sin_solape` impiden
solapes por negocio y día, separando el local (`staff_id IS NULL`) de cada
profesional. Usan rangos `[)` de segundos locales: dos tramos pegados y el
cierre `24:00` valen. El horario propio puede coincidir con el del local o
salirse de él (PD-01/PI-18); la restricción solo compara tramos del mismo
horario. El test SQL 12 cubre INSERT y UPDATE, y el test de API verifica que
un rechazo deshace toda la sustitución del horario.

## Seed

- **Estética Aurora**, el negocio de los tests, con UUID fijos y legibles
  (`a0…` negocio, `b0…` servicios, `c0…` profesionales, `d0…` clientas,
  `e0…` citas; D-25).
- **Clínica Olea** (A6), el de la demo de ventas (`a1…`, `b1…`, `c1…`):
  medicina estética en Barcelona, sin clientas ni citas, precios orientativos
  y textos sin promesas de resultados. Solo la usa la prueba con el navegador.
  En la nube, sus `widget_dominios` y `privacidad_url` son los de la demo
  publicada y mazzmkt.com (se ajustan por SQL tras cargar el seed).
- Re-ejecutable: empieza con un `DELETE` del negocio que arrastra todo.
- Asimétrico a propósito (Marta no hace láser, Lucía no hace corporal…): no
  lo "simplifiques".
- Si cambia, `tests/06_seeds.sql` se actualiza en el mismo cambio, y hay que
  recargarlo en local y en la nube (`psql -f supabase/seed.sql`).

## Tests SQL (`tests/`)

- Archivos `NN_nombre.sql` (no `*.test.sql`: ese sufijo lo agarra
  `supabase test db`, que espera pgTAP; D-21). El siguiente número libre es
  el posterior al último.
- Cada archivo: cabecera, `\set ON_ERROR_STOP on`, `begin;`,
  `\ir _helpers.sql`, sus fixtures, aserciones, `select test.resumen();` y
  **`rollback;`**. No deja rastro.
- Aserciones: `test.ok(cond, 'etiqueta')`,
  `test.throws($$sql$$, 'SQLSTATE', 'etiqueta')`,
  `test.succeeds($$sql$$, 'etiqueta')`.
- Fixtures propios con UUID con patrón propio del archivo (`88888888-…` en el
  08) y **fechas fijas de 2030**. La antelación mínima se mide contra `now()`.
- **Todo conteo filtra por el `business_id` del fixture**: la base tiene el
  seed cargado (D-22).
- Para probar RLS hay que bajar a un rol sin privilegios (`SET LOCAL ROLE`):
  como `postgres`/`service_role` todo pasa (D-23).
- Lo que necesita dos conexiones (concurrencia) va en `tests/*.test.ts`, no
  aquí.

## Tareas programadas (Fase 6)

Los recordatorios los dispara la nube con **pg_cron + pg_net** (llaman a
`POST /api/tareas/recordatorios` cada 15 minutos). Eso **no va en una
migración**: en el Postgres local no existen esas extensiones, y la URL y el
secreto son de cada entorno. Lo instala `npm run recordatorios --
--programar` (guarda el secreto en Vault) y lo quita `--desprogramar`;
contra la nube, solo con el visto bueno de Mariana. Lo que sí está en la
base, y se prueba en `19_recordatorios.sql`, es **qué** toca mandar
(`app.recordatorios_pendientes`) y que nunca salgan dos para la misma cita y
hora (el índice único `email_messages_un_recordatorio_por_hora`).

Desde la Fase 7 la misma tarea hace también lo de **Google Calendar**
(`src/calendario/tarea.ts`): lee lo que cambió en Google, vacía la cola hacia
Google, renueva lo ocupado y la vigilancia. Lo que sí está en la base: la
**cola** la escribe un trigger (`app.encolar_calendario`, D-113) en la misma
transacción que cambia la cita, así que ninguna escritura se olvida de
Google; una sola entrada por cita (índices únicos de `calendario_entradas`) y
un solo aviso abierto por tipo y cita (`calendario_avisos`). Se prueba en
`20_google_calendar.sql`.

**RGPD (test 21).** `accesos_conversacion` y `borrados_clientas` son registros:
ni se editan ni se borran (RA014), salvo los accesos de más de un año o al irse
su negocio. De un email o SMS se borra el **contenido**, nunca la fila
(`contenido_borrado_at`): el índice único de los recordatorios depende de ella.
`app.borrado_nocturno()` es lo que correrá cada noche en la nube (pg_cron,
`npm run borrado -- --programar`), solo con el visto bueno de Mariana.

**El Inicio del portal (PC-24, test 23).** `app.ultimo_cierre`,
`app.abierto_del_local` y `app.reservas_de_tiqsi` deciden qué cuenta: solo lo
que reservó el agente y sigue en pie, nunca lo de prueba (`appointments.prueba`).
La pausa del mediodía no es un cierre, y una cita movida cuenta una vez.

## Cómo se aplica (sin Docker)

```bash
URL="postgresql://<usuario>@127.0.0.1:5432/recepcionista_dev"
supabase db push --db-url "$URL?sslmode=disable" --include-all
psql "$URL" -f supabase/seed.sql
npm run test:sql
```

En la nube: `supabase db push` (con el proyecto enlazado) y
`./scripts/con-supabase.sh npm run test:sql`. Los avisos de "failed to connect
to the docker API" de `db push` se pueden ignorar.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../AGENTS.md#8-mantener-esta-documentación).

- Migración nueva → su fila en la tabla de migraciones del `README.md` raíz.
- Test SQL nuevo → su fila en la tabla de tests SQL del `README.md` raíz.
- Código de error nuevo → la tabla de errores del `README.md` raíz y el
  "siguiente libre" de este archivo.
- Tabla nueva → que exista se comprueba en el test SQL de su migración (como
  `09_widget.sql`); `01_esquema.sql` solo comprueba las 15 de la Fase 0.
  Actualizá la cuenta de tablas del `README.md` raíz.

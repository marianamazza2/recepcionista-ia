# tests/ — tests TypeScript (Vitest)

Tests de integración **contra una base de verdad** (la de `DATABASE_URL`: el
Postgres local o, con `scripts/con-supabase.sh`, la nube). No hay mocks de la
base. El modelo de IA, en cambio, **siempre es simulado** aquí: `npm test` no
gasta un céntimo.

```
tests/
├── helpers/
│   ├── fixtures.ts         AURORA y OLEA (ids del seed), clientas de test, negocio de prueba 24 h
│   ├── modelo-simulado.ts  ModelClient con respuestas guionizadas: texto(), herramientas()…
│   └── auth-falsa.ts       AuthPanel falso (Fase 4): usuarios y tokens sin Supabase Auth
├── e2e/widget.e2e.ts       la demo en Google Chrome (npm run test:e2e, vitest.e2e.config.ts)
├── e2e/panel.e2e.ts        el panel en Google Chrome: alta, activar, reservar, visor, agenda
├── e2e/portal.e2e.ts       el portal del cliente: invitación, alta por chat, agenda, documentos
├── e2e/privacidad.e2e.ts   RGPD: accesos, derivaciones sin resumen, descargar y borrar a una clienta, en el panel y el portal
├── e2e/menu-chats.e2e.ts   los chats dentro del menú del portal (PC-25)
├── e2e/guia.e2e.ts         la guía de la primera vez (PC-23); los demás e2e del portal la saltan o entran con ella vista
├── e2e/aceptacion.e2e.ts   el portal nuevo a prueba: cada ajuste contra la base, todos los anchos, teclado, contraste, API caída
├── e2e/acceso.e2e.ts       entrar al portal, crear la cuenta con el enlace y la contraseña olvidada (PC-33 a PC-35)
├── e2e/alta-a-mano.e2e.ts  el Inicio del alta sin el Asistente (PC-30 a PC-32) y la ayuda del menú
├── e2e/google.e2e.ts       Google Calendar con el Google FALSO (Fase 7): conectar, PG-05 rayado en la agenda, mover
└── *.test.ts               uno por módulo o por regla (tabla en el README.md raíz)
```

## La prueba en el navegador (`npm run test:e2e`)

Compila el panel y el portal en modo **producción** (`NODE_ENV` en
`vitest.e2e.config.ts`), como se publican: en modo desarrollo React monta todo
dos veces y pide dos códigos de invitación.

Aparte de `npm test` porque necesita **Google Chrome** instalado
(`playwright-core` con `channel: 'chrome'`: no descarga navegadores). Levanta
los servidores de `src/dev/server.ts` en puertos al azar, con el modelo
simulado, y escribe en Clínica Olea (la demo) con una clienta `+34999…`. Al terminar borra sus
conversaciones **y su consumo** (también las que no llegaron a guardar el
token). Las esperas llevan margen (30 s): contra la nube cada mensaje tarda
más. Correla si tocás el widget, la API, la demo o el panel. La del panel
compila `admin/` antes de empezar y guarda capturas en
`$PANEL_CAPTURAS` (de serie, una carpeta temporal) para mirar el aspecto.

**Google Calendar (Fase 7)** se prueba siempre con el Google falso
(`src/adapters/calendario/falso.ts`), nunca con la cuenta de verdad: en
`tests/google-calendar.test.ts` (la API entera, con `segundoPlano` recogido
para esperar lo que va después de responder) y en `e2e/google.e2e.ts`
(capturas en `$GOOGLE_CAPTURAS`). Lo ocupado (PG-05) se lee con el reloj de
verdad (8 semanas desde hoy), así que esas pruebas usan fechas de dentro de
una o dos semanas, no las de 2030. La prueba con Google de verdad la hace
Claude Code con `npm run dev`, después de que Mariana entre en la cuenta de
pruebas en el navegador.

## Las cuentas del panel (Fase 4)

Sin Supabase Auth: `helpers/auth-falsa.ts` hace de proveedor de cuentas
(`createApi({ auth })`). La persona del panel se añade a `panel.personas` con
`guardarPersonaPanel` y se borra al terminar, igual que los negocios que se
dan de alta por la API. `tests/admin-api.test.ts` cubre también los casos 12 y 31 del plan de
aceptación: normalización/rechazo del teléfono del local y solapes de horario
sin perder datos. Requiere la migración `20261102120000_horarios_sin_solape`.
`tests/admin-api.test.ts` sube el tiempo por test a
120 s: cada uno da de alta un negocio entero, y contra la nube tarda.

**Contra la nube** (≈ 270 ms por consulta desde esta máquina) los límites se
quedan cortos y las pruebas se cortan sin que haya un fallo. Dales margen con
`TEST_TIMEOUT_MS`, que respetan los archivos con límite propio:
`TEST_TIMEOUT_MS=1800000 ./scripts/con-supabase.sh npx vitest run --testTimeout 1800000 --hookTimeout 600000`.
La tanda entera tarda casi una hora. Se puede partir en procesos, uno por
archivo y con `SUPABASE_POOLER_MODO=transaccion`, **solo** con los que crean su
propio negocio: los que usan las clientas de test de Estética Aurora (`agent`,
`booking-adapter`, `esquemas-herramientas`, `prompt`, `tools`) van en serie
entre ellos, en un mismo proceso.
`google-calendar` tampoco se parte: `empujarCola` vacía la cola de **todos**
los negocios, y cada proceso tiene su propio Google simulado, así que dos a la
vez se quitan las citas (fallos falsos, 22/12/2026).

## Reglas

1. **Confirman de verdad y limpian a mano** (D-37). No hay `ROLLBACK` como en
   los SQL, porque concurrencia e idempotencia solo se prueban con
   transacciones confirmadas. Por eso:
   - los negocios de prueba se crean en `beforeAll` y se borran en
     `afterAll` (el borrado arrastra todo en cascada);
   - contra **Estética Aurora** solo se escribe con clientas de test
     (teléfono **`+34999…`**, `telefonoDeTest()` / `createTestCustomer()`),
     y `deleteTestCustomers()` las borra al empezar y al terminar (también
     restos de ejecuciones anteriores). `npm run agent:eval` usa otro
     prefijo (`+34998…`) para que un `npm test` a la vez no le borre nada;
   - **fechas fijas de 2030** y reloj inyectado (`now: () => AHORA`), nunca
     el día de hoy. Lo que se mide con el `now()` de Postgres (la antelación mínima)
     no se puede fijar: el negocio de prueba se pone en `zonaAMediodia()`, para que
     «dentro de un rato» no cruce la medianoche según la hora a la que se corra;
   - lo que escribe consumo (`usage_events`) se borra **antes** que su
     conversación: si no, queda suelto y cuenta en el informe del negocio
     (`deleteTestCustomers` ya lo hace);
   - cada conversación nueva del widget desde una IP distinta: el límite de
     10 por IP y hora (PW-05) salta entre tests si no.
2. **En serie** (`fileParallelism: false` en `vitest.config.ts`): todos los
   archivos escriben en la misma base. No lo cambies.
3. **Una conexión por archivo** con `createSql()`, cerrada con `sql.end()` en
   `afterAll`.
4. **El modelo simulado** (`helpers/modelo-simulado.ts`) recibe un guion de
   respuestas y guarda las peticiones: así se comprueba qué se le mandó al
   modelo (historial, herramientas, system prompt) sin red.
5. **Lo que se comprueba es la regla, con su código** en el nombre del test
   (`'PR-07 bloquear: no cancela dentro del plazo'`). Cada regla de negocio
   implementada en código tiene al menos un test.
6. Nada de `skip` ni `only` en lo que se sube.
7. Los textos de los tests van en español, como el resto.

## Los escenarios con el modelo real no están aquí

`npm run agent:eval` (`src/cli/eval.ts`) conversa con la API de verdad, cuesta
dinero y comprueba lo grave, no el estilo (D-56). Se corre al tocar el prompt,
las herramientas o el loop, no en cada cambio.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../AGENTS.md#8-mantener-esta-documentación).

- Archivo de test nuevo → su fila en la tabla "Tests TypeScript" del
  `README.md` raíz.
- Un fixture que crea filas en una tabla nueva → que `deleteTestCustomers` (o
  el borrado del negocio de prueba) también las limpie.

El E2E del panel también comprueba que un archivo pequeño renombrado como PNG
se rechaza sin sustituir el logo existente (aceptación 15, PI-10).

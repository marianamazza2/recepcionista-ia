# src/calendario/ — el espejo de Google Calendar (Fase 7)

**La agenda es la de Tiqsi; Google la refleja** (PG-01). Aquí vive todo lo
que hace falta para eso: conectar la cuenta del negocio, copiar las citas a
Google, aplicar lo poco que vuelve de Google y leer lo ocupado (PG-05).
Reglas: PG-01 a PG-11 en `_specs/decisiones-producto.md`; decisiones técnicas
D-112 a D-118 en `docs/DECISIONES.md`.

```
calendario/
├── deps.ts      GoogleDeps / CalendarioDeps; googleDesdeEnv (claves de .env o GOOGLE_FALSO=1) y googleFalso (tests)
├── cifrado.ts   AES-256-GCM de los tokens con INTEGRACIONES_CLAVE y el business_id como AAD (D-115)
├── espejo.ts    abrir el CalendarioEspejo de un negocio con sus credenciales; qué hacer si Google falla
├── conexion.ts  conectar (OAuth con PKCE), desconectar, vigilar, lo ocupado (PG-05), los borrados en masa, el estado para la ficha
├── copiar.ts    la cola hacia Google: procesar, copiar una cita por su estado actual (D-113, D-114)
├── vuelta.ts    lo que vuelve de Google: borrar → cancelar, mover o cambiar la duración → mover (PG-06, PG-10)
├── tarea.ts     la pasada de cada 15 minutos y los avisos de Google (events.watch)
└── textos.ts    id de la entrada, título («Tiqsi - Núria: Limpieza facial»), descripción y el aviso de PG-11
```

## Reglas de esta carpeta

1. **Lo que vuelve de Google pasa por las mismas funciones que el portal.**
   Cancelar: `cancelarCitaManual(…, { desde: 'google_calendar' })`. Mover o
   cambiar la duración: `moverCitaManual`. Nunca SQL propio sobre
   `appointments`: así el email a la clienta (PG-11), los solapes y el
   horario son los de siempre. El email de una cita que mueve el negocio dice
   «ha cambiado: ahora es el … a las …» (`'movida'`), nunca «está confirmada».
2. **Desde Google solo vuelven tres cosas**: borrar (cancela), mover y
   cambiar la duración (cambian la cita si cabe). Un título cambiado se
   reescribe; una entrada nueva no crea una cita; lo que no cabe vuelve a su
   sitio y el portal recibe un aviso con el motivo.
3. **Nunca se pierde una cita por culpa de Google** (PG-08): la cola la
   escribe la base en la misma transacción (`app.encolar_calendario`), y si
   Google falla se reintenta. Si se retira el permiso o se borra el
   calendario, el negocio queda desconectado y **no** se cancela ninguna cita.
4. **Borrados en masa**: más de `BORRADOS_EN_MASA.maximo` (5) en
   `BORRADOS_EN_MASA.minutos` (10) se paran y el portal pregunta (PG-06).
5. **Sin datos de la clienta en Google** (PG-03): el título es profesional y
   servicio, la descripción la duración y el enlace al portal.
6. **Multi-tenant**: todo va por `src/db/calendario.ts`, con `inTenant` y el
   `business_id` en cada consulta. El único sitio que busca un negocio sin
   sesión es la vuelta del OAuth (por el hash del `state`) y el aviso de
   Google (por el id del canal, con el token comparado en tiempo constante).
7. **Los tokens, cifrados** (D-115). `INTEGRACIONES_CLAVE`,
   `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` solo en `.env` y en Vercel.
   Nunca en un log ni en el chat.
8. **`core/` no sabe nada de esto.** PG-05 lo decide la base (RA012 →
   `SlotTakenError`).

## Cómo se prueba

- `tests/google-calendar.test.ts` y `tests/e2e/google.e2e.ts`, con el Google
  falso (`src/adapters/calendario/falso.ts`). `supabase/tests/20_google_calendar.sql`
  para la cola, las entradas, RA012 y RLS.
- Con Google de verdad: `npm run dev` con las claves en `.env`. Para conectar
  hay que entrar con la cuenta de pruebas del negocio: **lo hace Mariana en
  el navegador**, nunca se pide la contraseña por chat. En local (http) Google
  no manda avisos: «Sincronizar ahora» o la tarea leen igual.
- Sin las claves: `GOOGLE_FALSO=1 npm run dev`.

# DECISIONES DE PRODUCTO
### Cómo funciona el Recepcionista IA · reglas fijas y ajustes por negocio

Este documento es la **fuente de verdad de las reglas de negocio** del producto,
escritas en lenguaje de producto (no de base de datos). Se sube a GitHub a
propósito: es de lo más valioso del proyecto.

- **Reglas del motor:** iguales para todos los negocios. Cambiarlas es cambiar el producto.
- **Ajustes por negocio:** cada cliente los define al darse de alta. Tienen un
  valor de serie para no empezar de cero.

La versión técnica (por qué el esquema está como está) vive en
`docs/DECISIONES.md`, que es local.

Documentos visuales que salen de este: *Cómo funciona el Recepcionista* (para
Mariana) y el *Cuestionario de alta* (para usar con cada cliente).

---

## Resumen

| # | Tema | Regla del motor (fija) | Ajuste por negocio (de serie) | Decidido |
|---|---|---|---|---|
| PD-01 | Horarios | El horario propio de una profesional **reemplaza** al del local ese día. Sin horario propio, hereda el del local. Un día marcado "no trabaja" no tiene huecos (PI-19) | Horario del local y de cada profesional, y sus días libres | 16/10/2026 (ampliada 30/10/2026) |
| PD-02 | Margen entre citas | El margen **se respeta siempre** | Minutos de margen por servicio (0 = sin margen) | 16/10/2026 |
| PD-03 | Elección de profesional | Si la clienta no tiene preferencia: primer hueco libre o la que menos citas tenga | Cómo se elige (de serie: **el agente pregunta**) | 16/10/2026 |
| PD-04 | Fuera de horario | Dice que no abre y **ofrece los huecos más cercanos**. Si insiste, ofrece pasar con una persona | — | 16/10/2026 |
| PD-05 | Antelación mínima | No se reserva con menos antelación que la configurada | Horas mínimas (de serie: **2**) | 16/10/2026 |
| PD-06 | Entorno | Cada fase se cierra verificando en un proyecto Supabase en la nube (gratuito) | — | 16/10/2026 |
| PR-01 | Cada cuánto se ofrecen horarios | Los huecos empiezan cada X minutos desde la apertura | Intervalo (de serie: **30 min**) | 16/10/2026 |
| PR-02 | Margen al final del día | El servicio siempre tiene que terminar antes del cierre | Si el margen de la última cita cuenta dentro del horario (de serie: **no cuenta**) | 16/10/2026 |
| PR-03 | Margen antes de un festivo o ausencia | Se trata igual que el cierre del día | El mismo ajuste de PR-02 (de serie: **no cuenta**) | 16/10/2026 |
| PR-04 | Horas fuera de la rejilla | El agente solo reserva en la rejilla; si piden otra hora, ofrece las más cercanas. Recepción podrá saltársela (Fase 4) | — | 16/10/2026 |
| PR-05 | Reprogramar | Mantiene la misma profesional y el mismo servicio; si la clienta pide otra, se cancela y se crea una nueva | — | 16/10/2026 |
| PR-06 | "La última vez te atendió…" | Solo cuenta la última cita **ya pasada** y atendida | — | 16/10/2026 |
| PR-07 | Cancelar o reprogramar dentro del plazo | Lo decide cada negocio | Modo (de serie: **solo informar**) y plazo en horas (de serie: **24**) | 16/10/2026 |
| PR-08 | Dos citas a la vez | Una clienta **no puede tener dos citas que se pisen**. Si pide una a la hora de otra suya, el agente dice que no puede; si ella quiere, se queda la nueva y la anterior se mueve o se anula, todo junto | — | 16/10/2026 |
| PD-07 | Nombre del producto | El producto se llama **Tiqsi** (quechua: «origen, fundamento»). Es la marca de MAZZMKT para la recepcionista; el widget sigue mostrando solo la marca del negocio (PW-01) | — | ✅ decidida 15/12/2026 (falta consultar las marcas registradas) |
| PD-13 | Qué se guarda y qué se borra | **La ficha de la clienta (nombre, teléfono, email) se guarda siempre**: es la base de clientas del negocio y lo que permite reconocerla cuando vuelve. **El texto del chat se borra a los 6 meses.** Las citas no se borran: son la agenda | — | ✅ decidida y construida 13/11/2026 (todavía se lanza a mano) |

Las propuestas del widget (PW-01 a PW-08, Fase 3) y las que aparecieron al construirlo (PW-09 a PW-15) están al final: todas ✅ decididas (PW-08 y PW-10 el 20/10/2026; el resto, y PW-16, que apareció al confirmarlas, el 28/10/2026).

Las propuestas del panel interno (PI-01 a PI-14, Fase 4) están al final: todas ✅ decididas el 28/10/2026. Las que aparecieron al construirlo (PI-15 a PI-17) y al probarlo (PI-18), ✅ decididas el 29/10/2026; PI-19, el 30/10/2026; PI-20, el 13/11/2026.

Las propuestas de la base de conocimiento (PB-01 a PB-09, Fase 5) están al final: todas ✅ decididas el 23/11/2026. Y **PC-22** (el tope del chat del portal), ✅ decidida el 23/11/2026.

Las propuestas de los recordatorios (PN-01 a PN-10, Fase 6) están al final: ✅ **todas decididas** el 09/12/2026. **PN-11** (avisar a la clínica por email), ✅ decidida el 23/12/2026, sin construir.

Las de Google Calendar (PG-01 a PG-11, Fase 7) están al final: ✅ **todas decididas** el 15/12/2026.

Las de protección de datos (PL-01 a PL-14, RGPD, PD-11) están al final: ✅ **todas decididas** el 23/12/2026.

---

## PD-01 · Horarios del local y de cada profesional

**Regla del motor.** Si una profesional tiene horario propio un día, ese día
manda el suyo y no el del local. Los días en que no tiene horario propio,
trabaja en el horario del local.

**Cómo se calculan los huecos** (en este orden):

1. La clienta elige el **servicio**.
2. Elige el **día** (o pide "lo antes posible").
3. Solo cuentan las **profesionales que hacen ese servicio**.
4. A cada una se le aplica su horario de ese día y se le restan festivos,
   ausencias y las citas que ya tiene (con sus márgenes).
5. Se ofrecen solo los horarios donde cabe el **servicio completo más su margen**.

**Ejemplo.** El local abre de 9 a 18. Lucía trabaja de 13 a 17 y solo hace
manicura. Una clienta pide limpieza facial a las 14:00: Lucía no cuenta, aunque
esté trabajando, porque no hace ese servicio.

**Ajuste por negocio:** el horario del local y, si los hay, los horarios propios
de cada profesional.

**Ampliada el 30/10/2026 (PI-19):** cada día, cada profesional trabaja **como
el local** (lo de arriba, de serie), **no trabaja** (ese día no tiene ningún
hueco aunque el local abra) o con **horas propias** (mandan las suyas). Antes
no había forma de decir que una profesional no trabaja un día que el local
abre.

## PD-02 · Margen entre citas

**Regla del motor.** El margen después de cada cita se respeta siempre. El
agente nunca ofrece ni acepta un horario que se lo coma.

**Ajuste por negocio:** cada servicio tiene dos números que pone el local:

- **Duración:** lo que dura el servicio (es lo que ve la clienta).
- **Margen después:** el tiempo para limpiar, preparar o tomar notas.

Ejemplo: limpieza facial de 45 min + 15 de margen. La agenda bloquea 60 min; la
clienta ve una cita de 45. Un negocio que no quiera margen pone 0.

## PD-03 · Quién atiende si la clienta no pide a nadie

**Ajuste por negocio**, con dos modos:

- **Preguntar** (de serie):
  - Clienta habitual (se la reconoce por el teléfono): *"La última vez te atendió
    Marta. ¿Quieres repetir con ella?"*
  - Clienta nueva: *"Para el martes a las 16:00 tengo a Marta o a Lucía. ¿Tienes
    preferencia?"*
- **Asignar automáticamente:** el agente no pregunta y aplica la regla de abajo.

**Regla del motor cuando la clienta dice "me da igual"** (o en modo automático):

- **No eligió hora:** se ofrece el **primer hueco libre** de cualquier
  profesional que haga el servicio.
- **Ya eligió hora, o hay empate:** se asigna a la profesional **con menos citas
  ese día**. Si siguen empatadas, siempre en el mismo orden (estable).
- En todos los casos el agente **dice el nombre**: *"te la dejo con Lucía"*,
  para que la clienta pueda pedir cambio.

## PD-04 · Piden una hora en la que el local no abre

**Regla del motor.** El agente dice que ese día u hora no abre y **ofrece los
huecos libres más cercanos**. Si la clienta insiste (busca una excepción), le
ofrece pasar con una persona.

*Por qué:* ofrecer una alternativa concreta cierra más reservas y alarga menos
la conversación.

## PD-05 · Antelación mínima para reservar

**Regla del motor.** No se puede reservar un hueco que empiece antes de
*ahora + antelación mínima*.

**Ajuste por negocio:** las horas mínimas. De serie, **2 horas**.

No confundir con la política de **cancelación** (por ejemplo, 24 h), que es
otra cosa y también la define cada negocio.

## PD-06 · Dónde se verifica cada fase

Se trabaja en Postgres local para ir rápido y **cada fase se cierra verificando
en un proyecto Supabase en la nube** (plan gratuito). Así se prueban también las
piezas propias de Supabase que en local no existen.

---

## PR-01 · Cada cuánto se ofrecen horarios

Aparecieron al escribir el spec de la Fase 1 y se confirmaron el 16/10/2026.

**Ajuste por negocio:** los horarios que se ofrecen empiezan cada X minutos
desde la apertura. De serie, **cada 30 minutos** (10:00, 10:30, 11:00…): en
punto y a las medias, que es lo que prefieren muchos locales. Un negocio puede
poner 15, 60 u otro valor.

## PR-02 · El margen al final del día

**Regla del motor:** el servicio siempre tiene que **terminar antes del cierre**.

**Ajuste por negocio:** si el margen de la **última cita del día** tiene que caber
también dentro del horario. De serie, **no cuenta**: después de la última cita no
hay otra que esperar.

Ejemplo: cierre a las 20:00, horarios cada 30 min y limpieza de 60 + 10 de margen.
- De serie (no cuenta): la última limpieza empieza a las **19:00**. Termina a las
  20:00 y su margen queda después del cierre.
- Si el negocio quiere que cuente (por ejemplo, para recoger antes de cerrar):
  a las 19:00 el margen llegaría a las 20:10, así que la última es a las **18:30**.

---

## PR-03 · El margen antes de un festivo o una ausencia

Decidido el 16/10/2026.

**Caso:** Marta tiene una formación de 16:00 a 20:00. Una limpieza de 60 + 10
de margen a las 15:00 termina a las 16:00, y sus 10 minutos de limpieza caerían
de 16:00 a 16:10, ya dentro de la formación.

**Regla del motor:** un festivo o una ausencia se tratan **igual que el cierre
del día** (PR-02).

**Ajuste por negocio:** el mismo de PR-02, sin pregunta nueva. De serie **no
cuenta**: la limpieza de las 15:00 se ofrece, porque después no viene otra
clienta. Si el negocio quiere que el margen caiga dentro del horario, vale para
el cierre y también antes de un festivo o una ausencia (la última sería a las
14:30).

## PR-04 · Horas fuera de la rejilla

Decidido el 16/10/2026.

**Regla del motor:** el agente solo reserva en los horarios de la rejilla (PR-01:
cada 30 minutos desde la apertura, de serie). Si una clienta pide las 10:15, le
dice que esa hora no está disponible y le ofrece las más cercanas (10:00 o
10:30).

*Por qué:* la agenda queda ordenada y no se pierden huecos sueltos de 15
minutos.

**Recepción (cuando exista el panel, Fase 4):** podrá saltarse la rejilla y la
antelación mínima al cargar una cita a mano. Es una persona del negocio
decidiendo, no el agente: por ejemplo, una clienta que está en el local y quiere
entrar en 20 minutos.

## PR-05 · Reprogramar

Decidido el 16/10/2026.

**Regla del motor:** mover una cita mantiene la **misma profesional** y el mismo
servicio. Si esa profesional no tiene el hueco nuevo, la cita no se mueve y queda
como estaba, y el agente ofrece otros horarios con ella.

Si la clienta **prefiere otra profesional**, es decisión suya: el agente cancela
la cita y crea una nueva con quien ella elija.

## PR-06 · "La última vez te atendió…"

Decidido el 16/10/2026.

**Regla del motor:** cuenta solo la **última cita que ya pasó**. Una cita futura
ya reservada no cuenta: *"la última vez te atendió"* habla de algo que ocurrió.
Tampoco cuentan las canceladas ni las marcadas como "no se presentó", porque esa
vez nadie la atendió.

## PR-07 · Cancelar o reprogramar dentro del plazo

Decidido el 16/10/2026.

**Caso:** la política de Estética Aurora dice *"sin coste hasta 24 h antes"*. Una
clienta quiere cancelar por el chat con 3 horas de antelación.

**Ajuste por negocio**, con dos modos:

- **Solo informar** (de serie): el agente cancela y le recuerda la política (por
  ejemplo, que se cobra el 50 %).
- **Bloquear dentro del plazo:** con menos horas que las del plazo, el agente no
  cancela y la pasa con una persona.

Y el **plazo en horas** (de serie: **24**).

*Por qué "solo informar" de serie:* el agente no cobra la penalización (la aplica
el local), y una clienta que no va a venir no viene aunque se le bloquee: el
bloqueo solo suma una llamada a recepción. El negocio que quiera ser estricto lo
elige al darse de alta.

**Reprogramar** sigue la misma regla que cancelar: mover una cita a último
momento libera el hueco igual que cancelarla.

**Siempre:** el texto de la política es el que escribe cada negocio, y el agente
lo explica tal cual. Las citas ya completadas o "no presentadas" no se pueden
cancelar. Recepción puede cancelar siempre.

Lo que hace el agente en cada modo se programa en la Fase 2. Esta fase deja el
ajuste guardado en la configuración del negocio.

## PR-08 · Una clienta no puede tener dos citas a la vez

Decidido el 16/10/2026, al probar el agente: Mariana reservó dos veces el lunes
19 a las 17:00, una con Lucía y otra con Marta. El motor impedía que una
*profesional* tuviera dos citas a la vez, pero no que una *clienta* las tuviera.

**Regla del motor:** una clienta no puede tener dos citas que se pisen. Lo
impide la base de datos (igual que el solape de una profesional), no el agente.
El margen no cuenta: una cita puede empezar justo cuando termina la otra.

**Qué hace el agente:**

> — Quiero una consulta de valoración el lunes 19 a las 18:30.
> — No puedo reservarla porque ya tienes una cita a esa hora: limpieza facial
>   profunda el lunes 19 de 18:30 a 19:30 con Lucía.
> — Ah, me había olvidado. Agéndame esta nueva y mueve la anterior a otro horario.
> — Para mover tu cita con Lucía, el primer día que tengo es el lunes 19 en estos
>   horarios: - 12:00 - 12:30 - 13:00
> — La primera.
> — ¡Perfecto! Te agendo la nueva el lunes 19 a las 18:30 y muevo tu cita con
>   Lucía al lunes 19 a las 12:00, ¿me confirmas si es correcto?
> — Sí.
> — ¡Hecho! Consulta de valoración de 18:30 a 18:50 con Marta, y tu limpieza con
>   Lucía pasa a las 12:00.

- Primero dice que no puede y qué cita choca, **sin ofrecer opciones**: espera
  a que la clienta diga qué quiere.
- Si quiere la nueva, la anterior se **mueve** (con su misma profesional,
  PR-05) o se **anula**, como ella diga.
- **Una sola confirmación** para las dos cosas (PA-01).
- **Todo junto:** se hacen las dos cosas o ninguna. Si algo falla, todo queda
  como estaba y ofrece otras horas.
- La política de cancelación se aplica a la cita anterior (PR-07).
- Nunca le ofrece horarios en los que ya tiene otra cita.

---

## Cómo conversa el agente (Fase 2) · ✅ confirmadas

Aparecieron al escribir el spec de la Fase 2 (16/10/2026). Mariana las
confirmó el 16/10/2026 con el valor de serie propuesto.

| # | Tema | Decisión | Estado |
|---|---|---|---|
| PA-01 | Confirmar antes de reservar | Confirma **una sola vez** al elegir el horario ("¿me confirmas si es correcto?") y espera un sí antes de reservar, cancelar o mover | ✅ confirmada (ajustada el 16/10) |
| PA-02 | Datos para reservar | Nombre y **email** (el email identifica a la clienta); el teléfono se guarda para que el local pueda llamarla | ✅ confirmada · **cambiada el 13/11/2026 por PA-17** (antes identificaba el teléfono) |
| PA-03 | Horarios que ofrece de una vez | Hasta 3, los más cercanos a lo que pidió, con el día una vez y las horas debajo | ✅ confirmada (formato, 16/10) |
| PA-04 | Se presenta como asistente virtual | Sí, en el primer mensaje | ✅ confirmada |
| PA-05 | Cuándo deriva a una persona | Si lo pide, si insiste tras PD-04, salud, quejas, cancelación bloqueada, si no entiende tras dos intentos o si algo falla | ✅ confirmada |
| PA-06 | Qué pasa al derivar | Avisa al equipo, da el teléfono del local y deja de agendar en esa conversación | ✅ confirmada |
| PA-07 | Preguntas que no sabe | Dice que no tiene ese dato y **siempre** pasa la consulta al equipo. Nunca inventa | ✅ confirmada (ajustada el 16/10, con PA-10) |
| PA-08 | Ver y tocar citas | Cada clienta solo ve y cambia sus propias citas (las de su teléfono) | ✅ confirmada |

### PA-01 · Confirmar antes de reservar

Antes de reservar, cancelar o mover, el agente confirma lo que va a hacer y
espera un sí. *Por qué:* un malentendido en una cita es caro para el local y
para la clienta; una pregunta más es barata.

*Ajustada el 16/10/2026 por Mariana, al probar el agente:* al reservar se
confirma **una sola vez**, cuando la clienta elige el horario, y en ese mismo
mensaje se piden los datos si faltan:

> — ¡Perfecto! Te agendo el lunes 19 de octubre a las 17:00, ¿me confirmas si
>   es correcto? Para reservarla, dime también tu nombre y tu teléfono.
> — Claro, Mariana Mazzariello, 603 624 645.
> — ¡Hecho, Mariana! Tienes cita para la limpieza facial profunda el lunes 19
>   de octubre de 17:00 a 18:00. Te la dejo con Lucía.

Con el sí (o los datos sin cambiar nada) reserva directamente: no vuelve a
resumir ni a preguntar "¿te la reservo?". Al reservar dice **siempre** quién la
atiende, sin ofrecer cambiarla (si la clienta lo pide, lo gestiona). Si la
clienta cambia algo, vuelve a confirmar.

### PA-02 · Datos para reservar

Pide **nombre y teléfono**. El teléfono es lo que identifica a la clienta (así
se la reconoce como habitual en PD-03) y lo que usará el local para avisarla.
No pide email: es un dato más que tratar (RGPD) sin uso en el MVP.

### PA-03 · Cuántos horarios ofrece

Hasta **3** de una vez, los más cercanos a lo que pidió. Una lista larga en un
chat abruma; si ninguno le va, ofrece otros.

*Formato (16/10/2026):* el día una sola vez y las horas debajo:

> Para la limpieza facial profunda (60 min, 55 €) el primer día que tengo es el
> lunes 19 de octubre en estos horarios:
> - 16:00
> - 16:30
> - 17:00

### PA-04 · Se presenta como asistente virtual

En el primer mensaje dice que es la **asistente virtual** del negocio. La
normativa europea de IA pide avisar a la persona de que está hablando con una
IA, y además genera confianza: nadie se siente engañado.

**La bienvenida es de cada negocio** (`mensaje_bienvenida`, pregunta del
cuestionario de alta): no hay un texto único en el código. La forma que
prefiere Mariana (04/11/2026), y la que se propone a cada negocio nuevo, es
**corta y sin lista de lo que sabe hacer**:

> ¡Hola! Soy la asistente virtual IA de {negocio}. ¿En qué puedo ayudarte?

El widget le añade el saludo de la hora (PW-02): *"¡Hola, buenas tardes! …"*.
Desde el 05/11/2026 dice **«asistente virtual IA»** (ver *Aviso de IA*, en
PW-02).

### PA-05 · Cuándo deriva a una persona

- La clienta pide hablar con alguien.
- Insiste en una hora que no existe, después de ofrecerle alternativas (PD-04).
- Preguntas de salud o médicas, o sobre si un tratamiento le conviene.
- Quejas o reclamaciones.
- Cancelación o cambio dentro del plazo con el modo "bloquear" (PR-07).
- No entiende lo que le piden tras dos intentos, o algo falla.

### PA-06 · Qué pasa al derivar

En la Fase 2 (sin panel): se registra la derivación para el equipo, la
conversación queda marcada como "pasada a una persona", el agente le da el
teléfono del local y ya no agenda en esa conversación. Cuando exista el panel
(Fase 4), el equipo verá ahí las derivaciones pendientes.

*Ajustada el 16/10/2026 con PA-12:* esto vale cuando se pasa **la
conversación** (pide una persona, queja, cancelación bloqueada, insiste, no
entiende, algo falla). Cuando solo se pasa **una pregunta** que no sabe
responder, la conversación sigue (ver PA-12).

### PA-07 · Preguntas que no sabe

Si le preguntan algo que no está en la configuración del negocio, dice que no
tiene ese dato y **pasa la consulta al equipo** (deriva). **Nunca inventa.** A
partir de la Fase 5 podrá buscar en los documentos del negocio.

*Ajustada el 16/10/2026 con PA-10:* al principio decía "ofrece pasar con una
persona"; Mariana decidió que lo que no sabe, **siempre lo deriva**.

### PA-08 · Ver y tocar citas

Cada clienta solo puede ver, cancelar o mover **sus propias citas**, las
asociadas a su teléfono. Nunca las de otra persona, aunque dé un nombre o un
número de cita.

---

## Decisiones al implementar la Fase 2

Aparecieron al construir el agente (16/10/2026). Mariana las decidió el mismo
día. No queda ninguna abierta.

| # | Tema | Decisión / qué hace ahora | Estado |
|---|---|---|---|
| PA-09 | Quién es quien escribe | Al reservar, la confirmación llega **por email** con un enlace para cancelar o cambiar (PW-18). Para ver, cancelar o mover **desde el chat** hace falta el **código** que llega a ese email (PA-16) | ✅ decidida 16/10/2026 · **cambiada el 13/11/2026 por PA-16 y PW-18** |
| PA-10 | Preguntas de salud | Responde **solo con la información que dio el negocio** (el cliente del producto); si no la hay, deriva. Lo que no sabe, siempre lo deriva | ✅ decidida 16/10/2026 |
| PA-11 | Para quién es la cita | La cita es del **email** que se pide; el nombre es el de la persona que viene | ✅ decidida 16/10/2026 · **cambiada el 13/11/2026 por PA-17** |
| PA-12 | Lo que no sabe, sin cortar la conversación | Dice que no tiene el dato y que lo pasa al equipo, pregunta "¿puedo ayudarte en algo más?" y **sigue atendiendo** (también dando citas) | ✅ decidida 16/10/2026 |

### PA-09 · Quién es quien escribe · ✅ decidida el 16/10/2026

**El caso:** en un chat cualquiera puede escribir un teléfono que no es suyo y
ver, cancelar o mover las citas de esa persona, o reservar a su nombre.

**Decisión:** **no se verifica la titularidad** del teléfono (no hay código por
SMS ni comprobación del nombre); Mariana acepta ese riesgo. En su lugar, al
reservar se envía un **SMS de confirmación** al teléfono de la cita, con un
**enlace para cancelar o cambiar** la cita. Así la dueña del teléfono siempre se
entera de lo que se hace con sus citas.

**Y el chat sigue pudiendo cancelar y mover citas** (opción B2, elegida por
Mariana frente a B1, "el chat solo reserva"): es lo más cómodo para la clienta,
y con el SMS la dueña del teléfono se entera.

**Qué hace ahora:** así, todavía sin SMS. El SMS necesita un proveedor y cuesta unos
céntimos por mensaje; se construye en la Fase 3 (confirmación) y lo reutilizan
los recordatorios de la Fase 6.

### PA-10 · Preguntas de salud · ✅ decidida el 16/10/2026

**Regla:** a una pregunta de salud ("¿me va bien con rosácea?", "¿puedo
hacérmelo embarazada?") el agente responde **solo si el negocio dio esa
información** (hoy, las descripciones de sus servicios; desde la Fase 5, sus
documentos), y la da tal cual, sin valorar el caso de la clienta. **Si el
negocio no la dio, deriva.** Y en general: **lo que no sabe, siempre lo deriva**
(ajusta PA-07).

*Consecuencia que conviene tener presente:* el agente derivará más a menudo
(por ejemplo, ante "¿tenéis parking?" si el negocio no lo puso). Por eso
importa PA-12.

### PA-11 · Para quién es la cita · ✅ decidida el 16/10/2026

**Regla:** la reserva es para el **teléfono que se pide**, y el nombre es el de
**la persona que viene a la cita, que tiene que ser la titular de esa línea**.
Si una madre quiere reservar para su hija, se piden el nombre y el teléfono **de
la hija**; nunca se reserva para alguien con el teléfono de otra persona.

Como cada conversación es de un solo teléfono (PA-08), si la madre ya se
identificó con el suyo, el agente le explica que la hija tiene que escribir
desde su propio chat o llamar al local.

El agente no puede comprobar quién es titular de una línea: lo pide y **se
fía**; se entiende que el teléfono es el de la persona que asistirá (confirmado
por Mariana el 16/10/2026). Verificarlo es otra decisión: PA-09.

### PA-12 · Lo que no sabe, sin cortar la conversación · ✅ decidida el 16/10/2026

**El problema:** con PA-10 el agente deriva todo lo que no sabe. Si derivar
cerrara la conversación (PA-06 tal cual), una pregunta sin importancia
("¿tenéis parking?") dejaría a la clienta sin poder reservar después.

**Regla:** cuando no sabe algo (un dato del negocio, o una pregunta de salud
que la información del negocio no responde), el agente dice que esa
información no la tiene y que se la pasa al equipo, y pregunta **"¿Puedo
ayudarte en algo más?"**. La conversación **sigue**: puede dar, cambiar y
cancelar citas. Al despedirse recuerda el teléfono del local.

> — ¿Tenéis parking cerca?
> — No sé si hay parking cerca. Le he pasado tu pregunta al equipo. ¿Puedo
>   ayudarte en algo más?
> — Sí, dame cita el martes a las 16:00…  *(y la reserva)*

**Cómo se implementó:** la pregunta se registra para el equipo **en el
momento** (no al final), para no perderla si la clienta se va sin contestar.

La conversación solo pasa entera al equipo (y el agente deja de agendar,
PA-06) cuando la clienta pide una persona, hay una queja, la política bloquea
su cancelación, insiste en una hora que no existe, no se entiende tras dos
intentos o algo falla.

---

## Después de la Fase 4 · noviembre de 2026

| # | Tema | Decisión / qué hace ahora | Estado |
|---|---|---|---|
| PA-13 | Lo que no puede dar, explicado | Si no puede dar lo que piden (el local cierra, la profesional no trabaja ese día…), **dice por qué** y ofrece alternativas; **nunca cambia de tratamiento ni de hora sin avisar**. Lo garantiza el código. Lo de "un servicio que necesita otro antes" **se aplaza** hasta que un negocio real lo pida | ✅ decidida 05/11/2026, construida 11/11/2026 (falta comprobarla con el modelo real) |
| PA-14 | «Para Rodrigo» | Si la clienta pide cita «para» un nombre que es de alguien del equipo, entiende que quiere que la atienda esa persona («con Rodrigo»). Solo pregunta si el nombre no es de nadie del equipo | ✅ decidida 05/11/2026 |
| PA-15 | Cómo se expresa | Frases completas y con conectores, como una persona de recepción; primero el porqué y después la alternativa; nada de respuestas de una línea. Con ejemplos aprobados por situación | ✅ decidida 05/11/2026, construida 11/11/2026 (comprobada con el modelo real el 12/11/2026) |
| PA-16 | Ver, cancelar o mover desde el chat | Hace falta un **código de verificación** que el agente manda al email de la clienta. Sin código, el agente no enseña ni toca ninguna cita. Desde el enlace del email no hace falta: el enlace ya es la prueba | — | ✅ decidida 13/11/2026, construida 13/11/2026 (rama `email-y-codigo`) |
| PA-17 | Cómo se identifica a la clienta | **Por su email**, no por su teléfono. El teléfono se sigue guardando para que el local pueda llamarla (si no se presenta, si hay que avisar de algo) | — | ✅ decidida 13/11/2026, construida 13/11/2026 (rama `email-y-codigo`) |

### PA-13 · Lo que no puede dar, explicado · ✅ decidida el 05/11/2026

**El problema:** en la demo de Clínica Olea, cuando la clienta pedía algo que
no se podía dar (un día que el local cierra, o la toxina sin haber hecho antes
la primera visita), el agente a veces **cambiaba de tratamiento o de hora sin
decirlo**. La clienta cree que reservó una cosa y tiene otra.

**Regla:** si el agente no puede dar lo que le piden, **explica el motivo** en
palabras de la clienta y ofrece lo más cercano que sí se puede. Nunca cambia
el tratamiento, la profesional ni la hora sin decirlo y sin que ella diga que
sí (PA-01).

> — Quiero toxina el sábado.
> — Los sábados la clínica no abre. ¿Te va bien el viernes por la tarde o el
>   lunes por la mañana?

**Lo garantiza el código, no solo el prompt** (regla de oro): el motor y las
herramientas devuelven el **motivo** cuando algo no se puede (local cerrado,
profesional que no trabaja ese día, festivo o ausencia), y la
herramienta de reservar **no reserva un servicio distinto del que se
confirmó**.

**Aplazado (Mariana, 05/11/2026): un servicio que necesita otro antes.**
No se construye ahora: es lógica muy de cada local y salió de un ejemplo de
la demo, no de un negocio real. Se hará cuando un cliente lo necesite. Para
entonces queda apuntado cómo lo quiere Mariana en su caso (Clínica Olea: la
toxina, o cualquier tratamiento que necesita antes una revisión médica):

1. La clienta pide toxina. El agente le pregunta: *"¿Ya has tenido una
   revisión médica con nosotros?"*
2. **Si dice que no:** le explica por qué hace falta y le ofrece cita para la
   revisión médica.
3. **Si dice que sí:** lo que cuenta es que tenga una **cita de revisión
   médica** en el sistema. Ser clienta (tener ficha) no basta: puede haber
   venido a otro tratamiento que no la pedía.

Mientras tanto, PA-13 vale tal cual para todo lo demás: si no se puede dar lo
que piden, el agente dice por qué.

**Cómo tiene que responder (Mariana, 05/11/2026, tras el informe de pruebas):**

- **El local no abre ese día o a esa hora** (un domingo, un festivo, las 3 de
  la madrugada, el descanso del mediodía): dice que **ese día o a esa hora
  está cerrado** y ofrece lo más cercano.

  > — Quiero una limpieza el domingo 8.
  > — Los domingos estamos cerrados. El lunes 9 tengo a las 10:00, 10:30 u
  >   11:00. ¿Te va alguna?

- **Pide a una profesional que ese día no tiene citas** (no trabaja, está
  ausente o lo tiene lleno): dice que **no hay citas disponibles con ella ese
  día** (sin contar el motivo), mira si **otra profesional** tiene huecos ese
  día y, si los hay, **pregunta** qué prefiere.

  > — Quiero una limpieza con Lucía el miércoles 11.
  > — El miércoles 11 no hay citas disponibles con Lucía. Ese día sí tengo
  >   hueco con Marta. ¿Te lo busco con Marta o prefieres que sea con Lucía
  >   otro día?

  Si nadie tiene huecos ese día, ofrece a esa profesional en otros días.

**Construida el 11/11/2026, en el PR de la Fase 4** (Mariana dijo que sí el
11/11). Cómo lo garantiza el código: `consultar_disponibilidad` recibe el
**día que nombró la clienta** (`dia_pedido`) y siempre explica ese día, aunque
el modelo busque en otro rango (en las pruebas del 05/11 el modelo se saltaba
el domingo o el miércoles de Lucía y por eso no decía nada). Devuelve si se
puede, el motivo (local cerrado ese día de la semana, festivo del local,
cerrado a esa hora con el horario de ese día, o no hay citas con esa
profesional ese día, sin decir por qué), los huecos de otras profesionales
ese día y la frase con la que tiene que empezar la respuesta.

Lo de que **reservar no cambie el servicio confirmado** no lleva código
nuevo: `crear_reserva` reserva exactamente el servicio, el día, la hora y la
profesional que se le pasan, y solo después del sí de la clienta (PA-01). No
hay un registro de «lo confirmado» con el que comparar; si hiciera falta, se
añade.

*Pendiente:* comprobarlo con el modelo real (`agent:eval`, escenarios 14 y
15). El 11/11 no se pudo: la cuenta de Anthropic se quedó sin crédito.

### PA-14 · «Para Rodrigo» · ✅ decidida el 05/11/2026

Salió de la prueba 82 de Mariana: «Querer agendar una cita para Rodrigo el
miércoles 11». Rodrigo es un profesional del negocio.

**Regla:** si la clienta dice «para» un nombre que es de alguien del equipo,
el agente entiende que quiere que la atienda esa persona (como «con
Rodrigo»), sin preguntarlo. **Solo pregunta** si el nombre no es de nadie del
equipo («¿La cita es para otra persona?»), y entonces aplica PA-11: la cita es
del teléfono que se da.

Es lo que el agente ya hacía en la prueba del 03/11; queda como regla.

### PA-15 · Cómo se expresa · ✅ decidida el 05/11/2026

Salió de la pregunta 2 del informe de pruebas: al pasar algo al equipo, a
veces respondía solo «Queda anotado para el equipo». Mariana quiere que suene
**cercano, como una persona y no como un robot hablando cortado**. Lo revisó
en la hoja «Así habla tu recepcionista» (05/11/2026): aprobó las propuestas y
cambió dos.

**Reglas de estilo** (regla del motor, igual para todos los negocios; el
«tono de voz» de cada negocio sigue siendo su ajuste):

1. Frases completas y naturales, con conectores, como una persona de
   recepción que escribe por chat. Nada de respuestas de una línea. Sustituye
   la instrucción de hoy, «frases cortas, como en un chat».
2. Primero el porqué y después la alternativa (PA-13).
3. Cuando no sabe algo, lo dice con naturalidad, dice qué hará y sigue
   ofreciendo ayuda (PA-12).
4. Suele terminar con una pregunta concreta («¿te busco cita?»).
5. El teléfono, escrito como se dice: 910 000 789.
6. Como mucho un emoji, en el saludo.
7. De tú, español de España.

**Ejemplos aprobados** (van al agente como modelo, no como texto fijo):

> **No sabe un dato.** Pues eso no lo sé, la verdad: no tengo información
> sobre descuentos ni promociones. Se lo paso al equipo para que te lo
> confirmen ellos. Mientras tanto, ¿te busco cita para algún tratamiento?

> **Consejo de salud.** Eso no te lo puedo aconsejar yo: para la rosácea es
> mejor que lo valore alguien del equipo, que conoce tu caso. Les paso tu
> pregunta y te responden ellas. Si quieres, también te busco una cita para
> que te lo miren en persona.

> **Precio que no se enseña y tratamiento que no existe.** El precio del
> peeling te lo confirman en el local, porque depende de cada caso. Y el
> tratamiento facial de oro de 24k no lo tenemos entre nuestros servicios; de
> todas formas, le paso tu pregunta al equipo por si acaso. ¿Te cuento qué
> tratamientos faciales sí hacemos?

> **Cerrado ese día.** Los domingos estamos cerrados, así que ese día no puedo
> darte cita. Lo más cercano que tengo para una limpieza facial (60 min,
> 45 €) es el lunes 9: 10:00 · 10:30 · 11:00. ¿Te va bien alguna? Si prefieres
> otro día, dímelo y lo miro.

> **La profesional no está ese día** (PA-13). El miércoles 11 no hay citas
> disponibles con Lucía. Ese día sí tengo hueco con Marta a las 11:00. ¿Te lo
> reservo con Marta, o prefieres que sea con Lucía otro día?

> **Una hora que no está en la lista** (versión de Mariana). A las 10:15 no
> tenemos disponibilidad. Ese lunes 16 tengo para el tratamiento de peeling:
> 10:00 · 10:30 · 11:00.

> **Ofrecer horarios** (la lista sigue, PA-03). ¡Claro! Mañana viernes 6 por
> la tarde tengo hueco para una limpieza facial (60 min, 45 €): 16:30 · 17:00
> · 17:30. Te pueden atender Lucía o Marta. ¿Tienes preferencia por alguna?

> **No puede cancelar por el plazo.** Vaya, lo siento: como tu cita es mañana
> a las 10:00, ya no puedo cancelarla desde aquí (se puede hasta 24 horas
> antes). Le he pasado tu mensaje al equipo para que lo vean contigo. Si te
> corre prisa, llámanos al 910 000 789 y lo solucionamos.

> **Una queja** (versión de Mariana). Siento mucho que no te haya ayudado
> como esperabas. Le paso tu mensaje al equipo para que lo revisen, y si
> prefieres puedes llamarnos al 910 000 789.

> **El saludo** (con el aviso de IA del 05/11). ¡Hola, buenas tardes! Soy
> la asistente virtual IA de Clínica Olea. ¿En qué puedo ayudarte?

**Cómo se comprueba:** una comprobación automática revisará el tono en cada
pasada de los escenarios del agente (`agent:eval`), con estas reglas y
ejemplos. A Mariana le llega una línea («tono: 10 de 11 bien») y, si algo
falla, la respuesta concreta.

**El aviso de IA** quedó decidido el 05/11/2026 (ver PW-02): lo dicen la
línea fija del chat y el saludo («asistente virtual IA»), así que el agente
ya no añade «(sí, soy una IA)» en cada primera respuesta.

**Construida el 11/11/2026**, junto con PA-13:

- El agente tiene las 7 reglas y estos ejemplos en su instrucción, igual
  para todos los negocios (los ejemplos van con huecos, sin datos de ningún
  negocio). Ya no dice «frases cortas, como en un chat».
- **El teléfono, como se dice:** lo garantiza el código. El agente, los
  mensajes fijos del chat, el SMS de cancelación y la página de la cita lo
  escriben «910 000 789» (el enlace para llamar sigue con el +34).
- **Comprobación automática del tono:** `agent:eval` termina con una línea
  («Tono (PA-15): 14 de 15 respuestas bien») y las que fallan, revisadas por
  un modelo barato (Haiku) con estas reglas. Es un aviso para leer, no
  cambia el resultado de los escenarios.

*Pendiente:* comprobarlo con el modelo real; el 11/11 la cuenta de Anthropic
se quedó sin crédito.

---

## El widget web (Fase 3) · ✅ DECIDIDAS

Aparecieron al escribir el spec de la Fase 3 (`fase-3-widget-web.md`), el
16/10/2026. Son **propuestas**: Mariana tiene que confirmarlas o cambiarlas
antes de lanzar la fase.

| # | Tema | Propuesta de serie | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PW-01 | Marca del widget | Solo la del negocio (nombre y color). El nombre del producto no aparece hasta que exista (PD-07) | Color | ✅ decidida 28/10/2026 |
| PW-02 | Aviso de privacidad e IA | Línea fija antes del primer mensaje: "Chat atendido por inteligencia artificial. No cuentes aquí datos de salud. Más información en nuestra política de privacidad", con enlace (PL-03). La bienvenida saluda según la hora y dice "asistente virtual IA" | URL de su política de privacidad | ✅ decidida 28/10/2026; texto con la IA, 05/11/2026; texto de hoy, 23/12/2026 |
| PW-03 | Cuánto dura la conversación en el navegador | Si vuelve antes de **2 h**, la retoma; después, conversación nueva | — | ✅ decidida 28/10/2026 |
| PW-04 | Tope mensual por negocio | **100 US$/mes** de coste del agente. Al 100 %, mensaje fijo con el teléfono del local; al 80 %, aviso en el informe de consumo | Tope (de serie 100 US$) | ✅ decidida 28/10/2026 |
| PW-05 | Límites anti-abuso | Mensajes de hasta **1.000 caracteres**; **20 mensajes por conversación y hora**; **10 conversaciones nuevas por hora** desde la misma IP | — | ✅ decidida 28/10/2026 |
| PW-06 | Dónde puede ir el widget | Solo en los **dominios que indique el negocio** | Lista de dominios | ✅ decidida 28/10/2026 |
| PW-07 | SMS de confirmación (PA-09) | En la Fase 3 se construye todo **menos el envío real** (proveedor de prueba). La página del enlace muestra la cita y permite **cancelarla**; para cambiarla, remite al chat o al teléfono | — | ✅ decidida 28/10/2026 |
| PW-08 | La demo pública | Se publica en **Vercel** contra el Supabase de la nube, con dos dominios (la web de la demo y el servidor del widget) | — | ✅ decidida 20/10/2026 |

### PW-01 · Marca del widget · ✅ decidida el 28/10/2026

La burbuja y la cabecera del chat llevan **el nombre y el color del negocio**:
para la clienta, está hablando con "Estética Aurora", no con un producto. Como
el nombre del producto (PD-07) todavía no existía, no aparece. Desde el
15/12/2026 se llama **Tiqsi**; la propuesta sigue siendo, como mucho, un
"Funciona con Tiqsi" pequeño al pie, que también es publicidad gratuita.

**Decisión (Mariana, 28/10/2026):** solo la marca del negocio. El "Funciona
con …" se decide cuando exista el nombre del producto (ya existe: Tiqsi,
PD-07; sigue sin decidir).

### PW-02 · Aviso de privacidad e IA · ✅ decidida el 28/10/2026 (texto nuevo el 05/11/2026)

Antes de que la clienta escriba, una línea fija: *"Asistente virtual. Al
escribir aceptas la política de privacidad de {negocio}"*, con enlace a la
política del negocio si la tiene. Cumple dos cosas: avisar de que es una IA
(como PA-04, pero antes de escribir) e informar del tratamiento de datos.
**No sustituye a PD-11** (contrato de encargado, base legal para datos de
salud): eso sigue pendiente antes del primer cliente sanitario.

**Decisión (Mariana, 28/10/2026):** el aviso es obligatorio, pero en el tono
más humano posible: *"Soy la asistente virtual de {negocio}, al escribir
aceptas nuestra política de privacidad."* (texto ajustado por Mariana el mismo
día; "la asistente", como en la bienvenida). "política de privacidad" es un enlace a la del negocio, que abre en una
pestaña nueva. Y la bienvenida **saluda según la
hora** de quien escribe: si el mensaje de bienvenida del negocio empieza por
"¡Hola!", el widget lo convierte en "¡Hola, buenos días!" (de 6 a 14),
"¡Hola, buenas tardes!" (de 14 a 21) o "¡Hola, buenas noches!".

**Probado y descartado (A6, 03→04/11/2026):** por el informe legal A8 se
probó añadirle *"una IA"* al aviso (*"Soy la asistente virtual de {negocio},
una IA. Al escribir…"*). **Mariana lo quitó el 04/11/2026:** no le gusta cómo
suena. El aviso vuelve al texto del 28/10/2026. Hoy, lo de que es una IA no se
dice de forma explícita en el widget: el agente lo dice si se lo preguntan
(está en su prompt) y la política de privacidad del negocio lo explica.

**Aviso de IA · ✅ decidido el 05/11/2026 (Mariana), construido.** El
Reglamento europeo de IA (art. 50, en vigor desde el 2 de agosto de 2026)
pide que la persona sepa que habla con una IA, de forma clara y como muy
tarde en el primer contacto. Para evitar problemas legales, Mariana lo pone
en los dos sitios:

- **Línea fija** antes de escribir (sustituye al texto del 28/10):
  *«Chat atendido por inteligencia artificial. Al escribir aceptas nuestra
  política de privacidad.»* La pone el código, igual para todos los negocios:
  ningún negocio la puede quitar.
- **Saludo**, según la hora: *«¡Hola, buenas tardes! Soy la asistente virtual
  IA de Clínica Olea. ¿En qué puedo ayudarte?»* Es la bienvenida que se
  propone a cada negocio (PA-04).
- **El agente** no repite «(sí, soy una IA)» en cada primera respuesta. Si la
  bienvenida no lo presenta como asistente virtual IA, lo hace él en su
  primera respuesta. Y si le preguntan si es una persona, contesta la verdad,
  sin rodeos.

**Cambió con PL-03 (✅ decidido y construido el 23/12/2026):** la línea fija
de hoy es *«Chat atendido por inteligencia artificial. No cuentes aquí datos
de salud. Más información en nuestra política de privacidad.»*

### PW-03 · Cuánto dura la conversación en el navegador · ✅ decidida el 28/10/2026

Si la clienta cierra la web y vuelve **antes de 2 horas**, ve sus mensajes y
sigue donde estaba. Después, empieza una conversación nueva (el agente la
reconoce igual cuando da su teléfono). Una conversación solo la ve **el
navegador que la empezó**.

**Decisión (Mariana, 28/10/2026):** 2 horas como máximo (la propuesta era
24 h). Pedir una cita lleva minutos, y en un dispositivo compartido (la tablet
de casa, el ordenador de una recepción) la siguiente persona no debe ver el
nombre ni el teléfono de la anterior al día siguiente. Pesa más con clínicas,
por los datos de salud (PD-11).

### PW-04 · Tope mensual por negocio · ✅ decidida el 28/10/2026

Para que un negocio con un uso raro (o un ataque) no se coma el margen. De
serie **100 US$ al mes** de coste del agente. Al llegar al tope, el widget
responde con un mensaje fijo con el teléfono del local, sin llamar a la IA. Al
80 %, aviso en el informe de consumo para que Mariana hable con el negocio (o
suba el tope).

**Lo que cuesta de verdad (pruebas del 20 y el 28/10/2026, Opus 5):** el primer
mensaje tras ~5 min sin nadie escribiendo cuesta ~0,06 US$ (la IA vuelve a leer
las reglas del negocio); los siguientes, 0,007–0,025 US$. Una reserva completa
salió en **0,10–0,16 US$**; con la IA "caliente" (escenarios seguidos), ~0,03.
Un negocio pequeño, con conversaciones sueltas, estará en **0,10–0,15 US$ por
conversación**: 10 al día ≈ 30–45 US$/mes, y 100 US$ ≈ 700–1.000
conversaciones al mes. La estimación inicial (≈ 0,05, unas 2.000) era
optimista para negocios pequeños.

**Decisión (Mariana, 28/10/2026):** de serie 100 US$ como freno de seguridad,
y **el tope de cada negocio se habla con el cliente** al contratar, según su
plan y lo que se espera que use. Está también en "Costes y cosas a vigilar".

### PW-05 · Límites anti-abuso · ✅ decidida el 28/10/2026

El widget está en una web pública: cualquiera puede escribirle. Límites de
serie: mensajes de hasta 1.000 caracteres, 20 mensajes por conversación y hora,
y 10 conversaciones nuevas por hora desde la misma conexión. Una clienta normal
no llega nunca. Al pasarse, un mensaje fijo amable con el teléfono del local.

**Decisión (Mariana, 28/10/2026):** sí, con estos números. Comprobar además
que quien escribe no es un bot queda como propuesta aparte (PW-16).

### PW-06 · Dónde puede ir el widget · ✅ decidida el 28/10/2026

Cada negocio dice en qué web(s) lo pega (por ejemplo `esteticaaurora.es`). El
widget solo funciona ahí: si alguien copia el código en otra web, no carga. Es
una pregunta más del cuestionario de alta.

**Decisión (Mariana, 28/10/2026):** sí. Es una regla **solo del widget web**
(en qué webs aparece la burbuja); los demás canales, como WhatsApp (Fase 8),
tendrán las suyas.

### PW-07 · SMS de confirmación (PA-09) · ✅ decidida el 28/10/2026

PA-09 decidió que al reservar llega un SMS con un enlace para cancelar o
cambiar la cita. Enviar SMS de verdad pide **contratar un proveedor** (Twilio u
otro, unos céntimos por mensaje), y el maestro quiere la Fase 3 **sin trámites
externos**. Propuesta:

- En la Fase 3 se construye todo: el texto, el enlace y la página. Un
  **proveedor de prueba** muestra el SMS en la consola en vez de mandarlo.
- El proveedor real se elige y se conecta cuando Mariana lo decida (antes del
  primer cliente real). Es cambiar una pieza, no rehacer nada.
- **La página del enlace** muestra la cita y deja **cancelarla** (con la misma
  regla PR-07 que el agente). Para **cambiarla**, remite al chat de la web o al
  teléfono del local: hacer una agenda completa en esa página es mucho más
  trabajo y el chat ya lo hace.
- Si el SMS falla, la reserva sigue valiendo.
- Texto: *"{negocio}: cita confirmada el {día} a las {hora} con {profesional}.
  Para verla o cancelarla: {enlace}"*. Sin datos de salud.

**Pendiente (⚠️ por confirmar, 13/11/2026): qué proveedor y qué remitente.**
Investigado el 13/11/2026 (detalle en "Costes y cosas a vigilar", Research
Desk). Dos cosas que se deciden juntas:

1. **El proveedor.** Proveedores españoles alrededor de 0,04 €/SMS
   (LabsMobile, Esendex) frente a Twilio, unos 0,081 € (0,0875 US$). Con un
   SMS por cita, un negocio mediano son 5-10 €/mes. *Propuesta:* LabsMobile
   (español, API sencilla, sin cuota de alta), pidiendo precio también a
   Esendex. Un proveedor europeo simplifica el anexo de RGPD: es
   **subencargado** del tratamiento y los datos no salen de la UE.
2. **El remitente, por el Registro de alias de la CNMC.** Desde el
   **15/09/2026** las operadoras **bloquean** los SMS cuyo remitente
   alfanumérico ("Clínica Olea") no esté inscrito en ese registro (Circular
   1/2026 y 2/2026, Orden TDF/149/2025). El alias se inscribe a nombre de su
   titular, con papeles de la empresa; lo puede tramitar el proveedor por él
   y tarda semanas. *Propuesta:* empezar con **remitente numérico** (no es un
   alias, no necesita registro y funciona el primer día; el texto ya empieza
   con el nombre del negocio) y, para quien lo quiera, tramitar después su
   alias. Lo que no se hará es mandar los SMS de un negocio con el alias de
   otro.

### PW-08 · La demo pública · ✅ decidida el 20/10/2026

La demo se probó primero en el ordenador de Mariana. **Decisión (Mariana,
20/10/2026): se publica en Vercel** contra el Supabase de la nube, para
enseñarla con un enlace. La cuenta y el proyecto de Vercel los crea Mariana;
las claves van en las variables del proyecto, nunca en el repo.

- **Dos dominios**, como en la realidad: uno para la web inventada de Estética
  Aurora (el que se enseña) y otro para el servidor del widget. El widget solo
  aparece en el de la demo (PW-06).
- Quien tenga el enlace gasta del saldo de la API: lo frenan los límites
  (PW-05) y el tope mensual de Aurora (PW-04, 100 US$; se puede bajar).
- El SMS sigue siendo de prueba (PW-07): sale en los logs de Vercel, no le
  llega a nadie.
- **El plan de Vercel:** de momento, el que ya tiene Mariana (20/10/2026). El
  gratuito (Hobby) es para uso personal y no comercial: si la demo se usa para
  vender, se revisa (el Pro).

---

## Al construir el widget (Fase 3) · ✅ DECIDIDAS

Aparecieron al implementar la Fase 3. **Ya funcionan así** con la propuesta de
serie (para poder probar la demo), pero son decisiones de Mariana: si alguna
cambia, se ajusta el código.

| # | Tema | Propuesta de serie (lo que hace ahora) | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PW-09 | Aviso al mover una cita | **Sí**: llega la misma confirmación con la hora nueva y un enlace nuevo, ahora **por email** (PW-18) | — | ✅ decidida 28/10/2026 (por email desde el 13/11/2026) |
| PW-10 | Aviso al cancelar por el chat | **Sí**: un email corto de "cita cancelada", sin enlace. Desde la página del enlace, no | — | ✅ decidida 20/10/2026 (por email desde el 13/11/2026) |
| PW-11 | Color del widget si el negocio no elige | Un gris azulado neutro (`#4f6d7a`) | Sí (el color, PW-01) | ✅ decidida 28/10/2026 |
| PW-12 | Desde cuándo cuentan las 2 h (PW-03) | Desde el **último mensaje** de la conversación; al caducar, el widget lo avisa | — | ✅ decidida 28/10/2026 |
| PW-13 | Las 10 conversaciones por conexión (PW-05) | Se cuentan **por negocio** | — | ✅ decidida 28/10/2026 |
| PW-14 | Textos fijos del widget | Los de abajo, con el teléfono del local | — | ✅ decidida 28/10/2026 |
| PW-15 | Cancelar desde la página del SMS | Pide un **"¿Seguro?"** antes de cancelar | — | ✅ decidida 28/10/2026 |
| PW-17 | Logo del negocio en el widget | Un **círculo antes del nombre** en la cabecera del chat, con su logo o isotipo. Sin logo: la **inicial** del nombre | Sí (el logo) | ✅ decidida 28/10/2026, la inicial confirmada 13/11/2026 |
| PW-16 | Comprobar que no es un bot | Todavía no: si se ven abusos, comprobación invisible (Cloudflare Turnstile) | — | ✅ decidida 28/10/2026 |
| PW-18 | Confirmar la cita por **email**, no por SMS | Al cerrar la cita el agente pide el email y manda ahí la confirmación, con el enlace, la política de cancelación del negocio y un archivo para el calendario. ~~Sin email, la cita vale igual.~~ **Cambiado el 09/12/2026 por PN-07: sin email no se reserva.** El SMS se guarda para los recordatorios (Fase 6) | Sí (email, SMS o los dos) | ✅ decidida 13/11/2026, construida 13/11/2026 (rama `email-y-codigo`) |

### PW-09 · SMS al mover una cita · ✅ decidida el 28/10/2026

Al mover una cita, en la base la cita "nueva hora" es otra fila, así que el
enlace del SMS anterior pasa a mostrar la cita vieja como cancelada. Para que
la clienta tenga un enlace que sirva, **se manda otro SMS de confirmación** con
la hora nueva: *"{negocio}: cita confirmada el {día} a las {hora} con
{profesional}. Para verla o cancelarla: {enlace}"*. También cuando el agente
mueve la cita anterior por PR-08.

*Alternativa:* un texto distinto ("tu cita ha cambiado al…"). Mismo coste.

### PW-10 · SMS al cancelar por el chat · ✅ decidida el 20/10/2026

PA-09 dice que la dueña del teléfono "siempre se entera de lo que se hace con
sus citas". Se entera al **reservar**, al **mover** (PW-09) y, con esta regla,
también al **cancelar** por el chat.

**Decisión (Mariana, 20/10/2026):** sí, un SMS corto, sin enlace: *"{negocio}:
tu cita del {día} a las {hora} se ha cancelado. Si no fuiste tú, llama al
{teléfono}."* Si el negocio no tiene teléfono, dice "llama al local". Cuesta un
SMS más por cancelación. Al cancelar desde la propia página del SMS no se manda
(ya lo está viendo), y si la cita ya estaba cancelada tampoco.

### PW-11 · Color del widget si el negocio no elige · ✅ decidida el 28/10/2026

Un gris azulado neutro (`#4f6d7a`), que no parece la marca de nadie. El texto
encima (blanco o casi negro) lo elige el widget solo, según el color, para que
se lea bien. Para Estética Aurora la demo usa un rosa empolvado (`#8a5a63`).

### PW-12 · Desde cuándo cuentan las 2 h (PW-03) · ✅ decidida el 28/10/2026

Desde el **último mensaje**, no desde que empezó: con 2 h (PW-03), una clienta
que escribió a las 10:00 y otra vez a las 11:30 la retoma hasta las 13:30.
Mirar el historial no cuenta como mensaje.

**Decisión (Mariana, 28/10/2026):** sí, y cuando caduca el widget lo dice: *"Tu
conversación anterior ha terminado. Empezamos una nueva."* (al volver a abrir
el chat, o si caduca con el chat abierto y escribe otra vez).

### PW-13 · Las 10 conversaciones por conexión (PW-05) · ✅ decidida el 28/10/2026

Se cuentan **por negocio**: si desde la misma conexión (por ejemplo, la wifi de
un centro comercial) se abren conversaciones en dos webs distintas, cada una
lleva su cuenta. La IP no se guarda: solo un resumen cifrado que no permite
recuperarla.

### PW-14 · Textos fijos del widget · ✅ decidida el 28/10/2026

Cuando responde el código y no la IA. *{tel}* es el teléfono del local:

| Cuándo | Texto |
|---|---|
| Mensaje de más de 1.000 caracteres | "Tu mensaje es demasiado largo. ¿Puedes escribirlo en menos de 1.000 caracteres?" |
| 20 mensajes en una hora | "Has enviado muchos mensajes seguidos y necesito una pausa. Vuelve a escribirme dentro de un rato o llama al {tel}." |
| 10 conversaciones nuevas en una hora | "Ahora mismo no puedo abrir más conversaciones desde esta conexión. Inténtalo más tarde o llama al {tel}." |
| Tope mensual (PW-04) | "Ahora mismo no puedo atenderte por aquí. Si quieres pedir o cambiar una cita, llama al {tel} y te ayudamos." |
| Dos mensajes a la vez | "Sigo con tu mensaje anterior. Espera un momento y vuelve a enviarlo." |
| Falla algo | "Perdona, ha habido un problema y no he podido responderte. Inténtalo de nuevo en un momento o llama al {tel}." |
| Tarda más de 60 s (en el widget) | "Está tardando más de lo normal o se ha cortado la conexión." + botón **Reintentar** |
| La conversación caducó (PW-12, en el widget) | "Tu conversación anterior ha terminado. Empezamos una nueva." |

El del tope no dice que hay un tope: para la clienta, simplemente hoy se pide
por teléfono.

### PW-15 · Cancelar desde la página del SMS · ✅ decidida el 28/10/2026

Como PA-01 en el chat (confirmar antes de cancelar): la página muestra la cita
y un botón **"Cancelar la cita"**; al pulsarlo pregunta *"¿Seguro que quieres
cancelar tu cita?"*, con la política de cancelación del negocio, y solo con
**"Sí, cancelar la cita"** se cancela. Además evita que una app que abre el
enlace para previsualizarlo cancele sin querer.

### PW-18 · Confirmar la cita por email, no por SMS · ✅ decidida el 13/11/2026

**Decisión (Mariana, 13/11/2026):** *"vamos a ir por email, hoy en día el SMS
no lo lee nadie"*. La confirmación va por correo y hay que pedirle el email a
la clienta. Salió al ver lo que cuesta el SMS y el papeleo del Registro de
alias (PW-07).

**A favor, y es mucho:**

- **Cuesta prácticamente nada.** Unos 0,0004 € por email (Resend: 3.000 gratis
  al mes y 20 US$ por 50.000; Amazon SES: 0,10 US$ por mil) contra 0,04 € por
  SMS. Cien veces más barato.
- **Sin el papeleo de la CNMC.** El Registro de alias es solo para SMS. El
  remitente del email se configura **una vez** para todos los negocios
  ("Clínica Olea" desde nuestro dominio, con SPF, DKIM y DMARC), no uno por
  cliente ni semanas de espera.
- **Cabe más.** El email puede llevar la dirección del local, la política de
  cancelación y, sobre todo, un **archivo para añadir la cita al calendario**
  del móvil. Eso ataca de verdad las ausencias, que es lo que busca la Fase 6.

**En contra:**

- **Puede caer en spam** o tardar horas en leerse. Un SMS se lee en minutos.
  Para la confirmación da igual; para un recordatorio de "mañana a las 10" el
  SMS sigue siendo mejor.
- **Un email dictado se escribe mal más a menudo** que un teléfono, y hay
  clientela que no lo usa.
- **Es una pregunta más** en cada reserva, y cada pregunta es una clienta que
  se cae.

**Propuesta:**

1. **El email se pide después de confirmar la cita**, no antes: "¡Listo, cita
   confirmada! ¿Te mando la confirmación por email? Dime tu correo". Si no lo
   quiere dar, la cita **vale igual** y se lo decimos.
2. **El teléfono se sigue pidiendo como ahora** (PA-11): el local necesita
   poder llamar, y la cita sigue colgada del teléfono.
3. **El email es el canal de serie para confirmar**, y el SMS queda apagado
   hasta los recordatorios (Fase 6). Eso saca del camino al primer cliente el
   contrato del SMS, su coste y el registro de alias.
4. Por negocio se podrá elegir email, SMS o los dos, cuando haga falta.
5. **Sin datos de salud**, igual que el SMS: ni el asunto ni el cuerpo dicen
   qué tratamiento es. El proveedor de email es **subencargado** del
   tratamiento y va nombrado en el anexo de RGPD.

**Qué dice el chat y qué dice el email** (Mariana, 13/11/2026). El chat se
queda corto, como manda PA-15; la letra pequeña va en el correo:

> ¡Listo! Cita el jueves 14 a las 10:00 con Núria. Te la mando por email con el
> enlace para verla, cambiarla o cancelarla: dime tu correo.

**Afirmación, no pregunta** (Mariana, 13/11/2026): el agente **no** pregunta si
le manda la confirmación ("¿te la mando?"), lo da por hecho y solo pide el
correo. Si la clienta no quiere darlo, la cita **vale igual** y se lo dice sin
insistir.

El **email** lleva: el día, la hora, el servicio, la profesional, la dirección
del local, el **enlace a la página de la cita** (que ya permite cancelarla,
PW-15), la **política de cancelación tal como la escribió el negocio** (con su
plazo, PR-07) y el **archivo para añadir la cita al calendario**.

Cancelar o cambiar, las tres puertas que ya existen, sin inventar ninguna: por
el chat de la web, desde el enlace del email, o llamando al teléfono del local
(que ya sale en todos los mensajes fijos). El plazo —24 h o lo que ponga cada
negocio— no se escribe en el código: es el ajuste de PR-07.

**Construida el 13/11/2026** (rama `email-y-codigo`, junto con PA-16 y
PA-17): un `EmailProvider` con proveedor de prueba (en local sale en la
Terminal; en Vercel, en los logs), el email con el enlace, la política del
negocio y el archivo `.ics`, el aviso de cancelación y sus tests. Falta
**elegir y conectar el proveedor real** (Resend, Amazon SES…) y el remitente
del dominio: es tuyo, como el SMS.

⚠️ *Por confirmar (13/11/2026), dos detalles que salieron al construirla:*

1. **¿El email dice el tratamiento?** Arriba pone que lleva "el servicio",
   pero el punto 5 dice "sin datos de salud: ni el asunto ni el cuerpo dicen
   qué tratamiento es" (en medicina estética, "toxina botulínica" es un dato
   de salud). *Mientras se decide, va sin el tratamiento:* día, hora,
   profesional, dirección, enlace, política y `.ics`. Quien quiera verlo lo
   tiene en la página de la cita (el enlace).
2. **¿Cuándo pide el email?** Aquí dice "después de confirmar la cita"
   ("¡Listo! … dime tu correo"); PA-17, escrita después, dice "nombre y email
   para reservar, y el teléfono a continuación". Como el email es lo que
   identifica a la clienta, *se construyó como PA-17:* lo pide con el nombre
   al elegir el horario, lo repite, pide el móvil, reserva y al final dice
   "te llega la confirmación a tu correo, con el enlace…" (sin preguntar si
   se la manda).

### PW-16 · Comprobar que no es un bot · ✅ decidida el 28/10/2026

Apareció al confirmar PW-05 (28/10/2026): ¿hay otra forma de frenar a los bots
además de los límites? Sí, y se puede sumar sin molestar a la clienta:

- **Comprobación invisible** (por ejemplo, Cloudflare Turnstile, gratis): el
  navegador resuelve una prueba en segundo plano antes del primer mensaje; una
  persona no ve nada y un bot simple no pasa. Hay que dar de alta una cuenta
  de Cloudflare y es un servicio externo más (sin datos de la clienta).
- **Campo trampa**: un campo oculto que solo rellenan los bots. Muy simple,
  pero solo para bots torpes.

*Propuesta:* no hacerlo todavía. Los límites (PW-05) y el tope (PW-04) ya
acotan el gasto; si en la demo publicada o con el primer cliente se ven abusos
en el informe de consumo, se añade la comprobación invisible. Sería trabajo de
una fase posterior y necesita el visto bueno de Mariana (servicio externo).

**Decisión (Mariana, 28/10/2026):** sí, como se propone: todavía no; se
añade si se ven abusos.

### PW-17 · Logo del negocio en el widget · ✅ decidida el 28/10/2026

**Decisión (Mariana, 28/10/2026):** en la cabecera del chat, antes del nombre
del negocio, un **círculo con su logo o isotipo**, para que se vea aún más
suyo (PW-01). Es un ajuste por negocio más: el cuestionario de alta pide el
logo (mejor cuadrado, PNG, SVG o JPG, hasta ~150 KB).

- El logo se guarda **en la base**, no como enlace a la web del negocio: así
  el chat no carga nada de otra web (más rápido, y sin que esa web sepa quién
  abre el chat).
- El círculo va en blanco, para que cualquier logo se vea bien sobre el color
  del negocio.
- **Confirmado (Mariana, 13/11/2026):** sin logo, el círculo muestra la
  **inicial** del nombre ("E" de Estética Aurora) en el color del negocio. Es
  lo que ya hace el widget.
- Para Estética Aurora la demo usa un isotipo inventado (un sol que asoma).

**Dominios (detalle de PW-06):** se compara el dominio exacto. `esteticaaurora.es`
y `www.esteticaaurora.es` son dos entradas: el cuestionario de alta pide los
dos.


---

## El panel interno (Fase 4) · ✅ DECIDIDAS

Aparecieron al escribir el spec de la Fase 4 (`fase-4-panel-interno.md`), el
28/10/2026. **Mariana las confirmó todas ese mismo día**, tal como se
proponían. El panel es **su** herramienta (dar de alta negocios y
ver qué pasa), no la del cliente: eso es la Fase 9.

| # | Tema | Propuesta de serie | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PI-01 | Quién entra | Solo quien tenga cuenta (hoy, Mariana). Email y contraseña, **sin registro público**: las cuentas se crean a mano | — | ✅ decidida 28/10/2026 |
| PI-02 | Dónde vive | En el mismo proyecto de Vercel, con su propia dirección, y en local con `npm run dev` | — | ✅ decidida 28/10/2026 |
| PI-03 | Un negocio nuevo | Empieza **en prueba** y **sin dominios** (el widget no aparece). Lista de "lo que falta"; solo se activa con lo mínimo completo | — | ✅ decidida 28/10/2026 |
| PI-04 | Borrar o desactivar | Servicios y profesionales **se desactivan**; un negocio **se pausa**. Festivos, horarios y preguntas sí se borran | — | ✅ decidida 28/10/2026 |
| PI-05 | Cuándo se aplican los cambios | Al guardar: el agente, en el siguiente mensaje; el widget, en unos minutos | — | ✅ decidida 28/10/2026 |
| PI-06 | Qué se ve de una conversación | Todo: mensajes, herramientas y lo que devolvieron, coste y derivación | — | ✅ decidida 28/10/2026 |
| PI-07 | Derivaciones | Lista de pendientes; se marcan como resueltas a mano. Sin avisos por email todavía | — | ✅ decidida 28/10/2026 |
| PI-08 | Preguntas frecuentes | Pregunta y respuesta cortas, en el prompt hasta la Fase 5. Hasta ~20 o ~4.000 caracteres por negocio | Sí (sus preguntas) | ✅ decidida 28/10/2026 |
| PI-09 | La clave del widget | La genera la base; el panel da el `<script>` para copiar. "Cambiar la clave", con confirmación | — | ✅ decidida 28/10/2026 |
| PI-10 | Subir el logo | PNG, JPG, SVG o WebP; si pesa más de 150 KB, el panel lo reduce solo | — | ✅ decidida 28/10/2026 |
| PI-11 | Consumo | Tabla del mes por negocio con % del tope y aviso del 80 % | — | ✅ decidida 28/10/2026 |
| PI-12 | Festivos y ausencias | Del local o de una profesional, día entero o por horas, con motivo | Sí (sus festivos) | ✅ decidida 28/10/2026 |
| PI-13 | Probar el chat | Desde el panel, aunque el negocio no esté activo. Cuesta lo mismo; se marca como prueba y el consumo la separa | — | ✅ decidida 28/10/2026 |
| PI-14 | Citas a mano (PR-04) | Desde la agenda del panel, a cualquier hora y sin antelación mínima; nunca fuera de horario, en festivo ni pisando otra cita | — | ✅ decidida 28/10/2026 |

### PI-01 · Quién entra · ✅ decidida el 28/10/2026

El panel ve **todos los negocios y sus conversaciones**, con nombres, teléfonos
y a veces datos de salud: tiene que estar cerrado. Propuesta: cuenta con email y
contraseña, **sin registro público** (nadie puede crearse una cuenta desde la
web). La cuenta de Mariana se crea con un comando; si algún día entra alguien
más, se crea igual. Una sola clase de permiso (todo o nada) hasta que haya
equipo.

*Alternativa:* enlace mágico por email (sin contraseña). Depende de que llegue
el email; con una sola persona, la contraseña es más simple.

### PI-02 · Dónde vive · ✅ decidida el 28/10/2026

En el mismo proyecto de Vercel que la demo, con una **tercera dirección** solo
para el panel (por ejemplo `recepcionista-ia-panel.vercel.app`). Así no hay
otro proyecto que mantener y cada `git push` a `main` lo actualiza junto con el
resto. En local, `npm run dev` lo abre en otro puerto. Publicarlo se hace solo
con el visto bueno de Mariana.

### PI-03 · Un negocio nuevo · ✅ decidida el 28/10/2026

Al crear un negocio, empieza **en prueba** y **sin dominios**: el widget no
aparece en ninguna web aunque alguien tenga el código (y, por PI-16, aunque
ya tenga dominios: solo aparece al activarlo). El panel muestra "lo que
falta" para poder atender: al menos un servicio, una profesional que lo haga,
horario, teléfono del local y un dominio. **Activar** solo se puede con eso
completo. Ejemplo: "Falta: horario del local · un dominio para el chat".

### PI-04 · Borrar o desactivar · ✅ decidida el 28/10/2026

Un servicio o una profesional con citas (pasadas o futuras) no se puede borrar
sin perder historia: se **desactiva**. El agente deja de ofrecerlo y las citas
siguen ahí. Si tiene citas futuras, el panel lo avisa antes ("Lucía tiene 3
citas la semana que viene"). Un negocio no se borra: se **pausa** (el widget
deja de responder y el agente no atiende). Festivos, horarios y preguntas
frecuentes sí se borran, porque no tienen historia.

### PI-05 · Cuándo se aplican los cambios · ✅ decidida el 28/10/2026

Al pulsar **Guardar**. El agente lee el negocio en cada mensaje, así que usa lo
nuevo **en el siguiente mensaje**. El widget guarda su aspecto (color, logo,
bienvenida) unos minutos en el navegador: un cambio de color puede tardar hasta
5 minutos en verse. El primer mensaje tras un cambio cuesta unos céntimos más
(el agente "relee" las reglas).

### PI-06 · Qué se ve de una conversación · ✅ decidida el 28/10/2026

Todo lo que hace falta para responder "¿qué le dijo el agente a…?": los
mensajes como en el chat, cada herramienta que usó (por ejemplo, "buscar
huecos el martes por la tarde") con lo que le devolvió, el coste y si se derivó.
Lo mismo que hoy da la skill `consultar-base`, pero en pantalla. Solo lo ve
quien entra al panel (PI-01). Registrar quién miró qué queda para PD-11.

### PI-07 · Derivaciones · ✅ decidida el 28/10/2026

Cuando el agente pasa una conversación a una persona, el panel la muestra en una
lista de **pendientes** del negocio, con el motivo y el enlace a la
conversación. Se marca **resuelta** a mano. Avisar al negocio por email o SMS
queda para más adelante.

### PI-08 · Preguntas frecuentes · ✅ decidida el 28/10/2026

Hasta que llegue la base de conocimiento (Fase 5), el negocio puede tener
**preguntas frecuentes cortas** (pregunta y respuesta) que van **dentro del
prompt** del agente: por ejemplo, "¿Hay aparcamiento? → Sí, el parking de la
Plaza Mayor a 2 minutos". El agente las usa tal cual; si la respuesta no está,
deriva (PA-10, PA-12). Como van en cada mensaje, se limitan a unas **20** o
**4.000 caracteres** por negocio. Lo largo (tratamientos, cuidados) va en la
Fase 5.

### PI-09 · La clave del widget · ✅ decidida el 28/10/2026

La base la genera sola al crear el negocio. El panel muestra el código listo
para copiar y mandárselo al negocio:

```html
<script src="https://…/widget.js" data-key="wk_…" async></script>
```

"Cambiar la clave" existe para cuando se filtre o se quiera cortar el acceso:
pide confirmación, y la anterior **deja de funcionar al momento** (el negocio
tiene que pegar el código nuevo).

### PI-10 · Subir el logo · ✅ decidida el 28/10/2026

Se sube un archivo PNG, JPG, SVG o WebP. Si pesa más de 150 KB, el panel lo
**reduce solo** a 256 × 256 antes de guardarlo (en el círculo se ve a 36
píxeles). Vista previa en el círculo del chat, con el color del negocio.

### PI-11 · Consumo · ✅ decidida el 28/10/2026

Una tabla con el mes de cada negocio: mensajes, conversaciones, citas, coste
de la IA y **% del tope** (PW-04), con el aviso del 80 % en ámbar. Es lo mismo
que `npm run consumo`, para todos los negocios a la vez y sin Terminal.

### PI-12 · Festivos y ausencias · ✅ decidida el 28/10/2026

Del **local** (cierra todo el mundo) o de **una profesional** (vacaciones,
formación), de un día entero o de unas horas, con un motivo opcional. Se ven
los próximos; los pasados se ocultan. Ejemplo de Aurora: "Festivo local · 21/10"
y "Marta · formación · 16/09 de 16:00 a 20:00".

### PI-13 · Probar el chat · ✅ decidida el 28/10/2026

Antes de activar un negocio, se conversa con su agente **desde el panel**, con
sus servicios y horarios, aunque todavía no tenga web. Usa la IA de verdad, así
que **cuesta lo mismo** que una conversación real. Se guarda marcada como
**prueba**: aparece en el visor con esa marca y el informe de consumo la separa
de las de clientas. Si reserva, la cita es real: se puede cancelar desde el
propio chat o desde el enlace.

### PI-14 · Citas a mano (PR-04) · ✅ decidida el 28/10/2026

PR-04 dejó dicho que "recepción podrá saltarse la rejilla y la antelación
mínima al cargar una cita a mano" cuando existiera el panel. Propuesta para la
Fase 4: el panel tiene una **agenda** por negocio y día, y desde ahí se carga
una cita eligiendo servicio, profesional, día y **cualquier hora** (por
ejemplo, 10:15), y la clienta por su teléfono (si no existe, se crea).

- **Se salta:** la rejilla (PR-01) y la antelación mínima (PD-05). Ejemplo: una
  clienta que está en el local y quiere entrar en 20 minutos.
- **No se salta:** el horario del local o de la profesional, los festivos y
  ausencias, y que dos citas se pisen (de la clienta o de la profesional). Eso
  lo sigue impidiendo la base.
- Llega el **mismo SMS de confirmación** que si reservara el agente (PA-09).
- En esta fase la usa Mariana desde su panel; la recepción de cada negocio, con
  el panel del cliente (Fase 9).

---

## Al construir el panel (Fase 4) · ✅ DECIDIDAS

Aparecieron al construir el panel, el 28/10/2026. **Mariana las decidió el
29/10/2026**: PI-15 y PI-17 tal como se proponían; PI-16 con la alternativa
(el widget solo funciona con el negocio activo).

| # | Tema | Propuesta | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PI-15 | ¿Las pruebas del panel cuentan para el tope? | Sí: es gasto real de la IA (descuenta del tope del negocio). El informe las enseña aparte | — | ✅ decidida 29/10/2026 |
| PI-16 | El widget de un negocio en prueba | **No aparece**: solo funciona con el negocio **activo**. "Activar" es el interruptor de publicar. Antes, se prueba con "Probar el chat" del panel | — | ✅ decidida 29/10/2026 |
| PI-17 | Un negocio pausado en el panel | No se puede probar su chat ni cargar o cancelar citas a mano: hay que reactivarlo antes | — | ✅ decidida 29/10/2026 |
| PI-19 | Días que una profesional no trabaja (amplía PD-01) | Cada día: **como el local** (de serie), **no trabaja** u **horas propias**. Lo aplica el motor: ese día no ofrece ni reserva, tampoco a mano | Sí (los días de cada profesional) | ✅ decidida 30/10/2026 |
| PI-20 | ¿Una profesional que no trabaja ningún día cuenta en "lo que falta"? | **No cuenta** como "una profesional que haga algún servicio", y el panel la marca en **ámbar** en cuanto se queda sin días | — | ✅ decidida y construida 13/11/2026 |
| PI-21 | Un festivo, una ausencia o un cambio de horario encima de citas | Cartel con las citas afectadas: ¿se dejan o se cancelan? Si se cancelan, SMS de cancelación a cada clienta | — | ✅ decidida 05/11/2026 · construida el 05/11/2026 |
| PI-22 | La misma sección editada en dos sitios a la vez | **Gana la primera que se guardó.** La segunda no se guarda: avisa de que alguien la cambió mientras tanto y hay que recargar | — | ✅ decidida 05/11/2026, construida 11/11/2026 (texto del aviso confirmado 13/11/2026) |
| PI-18 | Horario propio fuera del horario del local | Se permite (PD-01), pero el panel lo marca siempre en pantalla (tramo en ámbar, aviso fijo y "Para revisar" arriba, junto a lo que falta) y al guardar pide confirmación | — | ✅ decidida 29/10/2026 |

### PI-15 · ¿Las pruebas del panel cuentan para el tope? · ✅ decidida el 29/10/2026

PI-13 dice que "Probar el chat" cuesta lo mismo y que el informe separa las
pruebas. Falta decidir si ese coste cuenta para el tope mensual del negocio
(PW-04).

*Propuesta:* **sí cuentan**. El tope protege el gasto de la IA por negocio, y
el gasto de una prueba es tan real como el de una clienta. El informe enseña
aparte las de clientas y las pruebas, y el % del tope usa la suma de las
dos (lo mismo que mira el tope). Ejemplo: con un tope de 50 US$, si las
pruebas de Mariana ya gastaron 1 US$, al negocio le quedan 49 US$ para sus
clientas.

*Alternativa:* que no cuenten. Entonces una prueba no podría quedarse sin
respuesta por el tope, pero el gasto de las pruebas no tendría límite.

**Decisión (Mariana, 29/10/2026):** sí cuentan, como se propone: lo que se
gasta probando descuenta del tope del negocio.

### PI-16 · El widget de un negocio en prueba · ✅ decidida el 29/10/2026

PI-03 dice que un negocio nuevo empieza en prueba y sin dominios, "y el
widget no aparece hasta que lo actives". Lo que lo impide de verdad es que no
tiene dominios: en cuanto se le pone uno, el widget aparece en esa web
aunque el negocio siga en prueba (como ya pasaba en la Fase 3). Así se puede
probar en `localhost` o en la web del negocio antes de activarlo.

*Propuesta:* dejarlo así. Activar es "ya atiende de verdad" (y exige lo
mínimo: servicio, profesional, horario, teléfono y dominio); pausar sí apaga
el widget al momento.

*Alternativa:* que el widget solo funcione con el negocio activo. Entonces
para probarlo en la web de prueba habría que activarlo antes.

**Decisión (Mariana, 29/10/2026): la alternativa.** El widget **solo
aparece con el negocio activo**. Se puede cargar todo desde el principio,
su dominio incluido, y el negocio puede pegar el código cuando quiera: no
sale en su web hasta que se pulsa **Activar**, y desaparece al pausarlo.
Antes de activar se prueba con "Probar el chat" del panel (PI-13), que sí
funciona en prueba. Es lo que ya decía PI-03 ("el widget no aparece en
ninguna web hasta que lo actives").

### PI-17 · Un negocio pausado en el panel · ✅ decidida el 29/10/2026

Pausar (PI-04) hace que el widget no responda y el agente no atienda. En el
panel, un negocio pausado **no** deja probar el chat ni cargar o cancelar
citas a mano: el panel lo dice ("actívalo para…"). La ficha, las
conversaciones, la agenda y el consumo se siguen viendo y editando.

*Propuesta:* dejarlo así: pausado es "no atiende", también desde el panel.

*Alternativa:* permitir citas a mano en un negocio pausado (por ejemplo, si
se pausa solo el chat pero la recepción sigue dando citas). Pide separar
"pausar el chat" de "pausar el negocio".

**Decisión (Mariana, 29/10/2026):** como se propone. Si algún día hace
falta, se separan "pausar el chat" y "pausar el negocio".

### PI-18 · Horario propio fuera del horario del local · ✅ decidida el 29/10/2026

Apareció al probar el panel: Mariana cargó un horario propio de una
profesional el **sábado de 15:00 a 20:00**, con el local cerrando el sábado
a las 14:00, y el panel lo guardó sin decir nada.

**Decisión (Mariana, 29/10/2026):** **se permite.** Por PD-01, el horario
propio de una profesional manda ese día, así que el agente ofrece esas horas
(una profesional puede atender cuando el local está cerrado, por ejemplo una
tarde de sábado con cita). Pero **el panel avisa antes de guardar** cuando
algún tramo propio cae, total o parcialmente, fuera del horario del local ese
día (o en un día que el local cierra), y guarda solo si se confirma:

> "Rodrigo trabajaría fuera del horario del local: sábado 15:00–20:00.
> ¿Guardar igual?"

Además, el aviso **se ve siempre en la ficha**, no solo al guardar: el tramo
queda en ámbar y debajo del horario sale *"Fuera del horario del local: sábado
15:00–20:00…"*, también con lo ya guardado (Mariana no lo veía con el horario
de Rodrigo, que había guardado antes de que existiera el aviso).

Y **arriba de la ficha**, en "Publicar", junto a lo que falta para activar
(PI-03), sale como **"Para revisar (no impide activarlo)"**: *"Rodrigo Gómez
trabaja fuera del horario del local: sábado 15:00–20:00"*, con un enlace a
Horarios. Lo que falta para activar va en rojo y bloquea "Activar"; lo de
revisar va en ámbar y no lo bloquea.

Es un aviso del panel para no equivocarse al cargarlo, **no una restricción
de la base**.

### PI-19 · Días que una profesional no trabaja (amplía PD-01) · ✅ decidida el 30/10/2026

Apareció al probar el panel: en "Probar el chat" de una clínica inventada,
Mariana pidió una limpieza con Rodrigo y el agente le ofreció el **viernes**.
Rodrigo tiene horario propio solo el jueves (10–14) y el sábado (15–20); por
PD-01, un día sin horario propio hereda el del local, así que el viernes
"trabajaba" de 10 a 19. No había forma de decir que no trabaja.

**Decisión (Mariana, 30/10/2026):** cada día de cada profesional tiene **tres
estados**:

- **Como el local** (de serie, lo de siempre): trabaja en el horario del
  local ese día.
- **No trabaja**: ese día no tiene ningún hueco, aunque el local abra.
- **Horas propias**: si se cargan horas de entrada y salida ese día, es su
  horario propio y manda ese (PD-01).

**Lo aplica el motor**, no el prompt: un día "no trabaja" la profesional no
aparece en los huecos ni se le puede reservar, **tampoco con una cita a mano**
(PI-14: la cita a mano se salta la rejilla y la antelación, nunca el
horario). El agente lo sabe (lo ve junto a su horario propio) y, si piden a
esa profesional ese día, dice que no está ese día y ofrece alternativas.

En el panel, cada día del horario de una profesional tiene un selector
"Como el local / No trabaja / Horas propias"; añadir un tramo pasa el día a
"Horas propias", y "Copiar a…" copia también el estado del día. El aviso de
PI-18 sigue igual.

### PI-20 · ¿Una profesional que no trabaja ningún día cuenta en "lo que falta"? · ✅ decidida el 13/11/2026

Apareció al construir PI-19. Para activar un negocio hace falta "una
profesional activa que haga algún servicio" (PI-03). Con PI-19 se puede
marcar que una profesional **no trabaja ningún día**: técnicamente sigue
"activa" y hace servicios, pero nunca tendrá huecos.

**Decisión (Mariana, 13/11/2026):** **no cuenta**. Si todas las profesionales
que hacen servicios están marcadas "no trabaja" todos los días, el negocio no
se puede activar: no tendría ni un hueco que ofrecer. Lo normal para alguien
que no va a trabajar más es desactivarla (PI-04).

**Además, un aviso.** No hace falta esperar a pulsar "Activar": en cuanto una
profesional activa que hace servicios se queda sin ningún día de trabajo, el
panel la marca en **ámbar** en su ficha, como ya hace con un servicio que no
hace nadie (caso 27). El aviso dice qué pasa y qué hacer:

> Núria no trabaja ningún día, así que no tiene huecos. Si ya no trabaja aquí,
> desactívala; si vuelve, ponle sus días.

Cuenta como "sin ningún día" quien tiene **todos** los días que abre el local
marcados "no trabaja" (sus días propios fuera del horario del local no dan
huecos: PD-01).

**Construido el 13/11/2026.** `app.profesional_trabaja_algun_dia()` decide
quién cuenta y `negocio_lo_que_falta()` la usa: sin nadie con días, el negocio
no se activa (lo impide la base, RA008) y el panel dice que falta "una
profesional activa que haga algún servicio **y trabaje algún día**". En su
ficha sale el aviso en ámbar con el texto de arriba.

### PI-21 · Un festivo o una ausencia encima de citas ya dadas · ✅ decidida el 05/11/2026

Salió en el informe de pruebas (casos 37 y 42). Hoy, si se carga un festivo un
día que ya tiene citas, las citas siguen en pie y nadie avisa.

**Decisión (Mariana, 05/11/2026):** al cargar un festivo (o una ausencia) y
haber citas ese día, el panel enseña un **cartel de aviso** con la lista de
citas afectadas y pregunta:

> Hay 2 citas ese día: Ana · Peeling · 10:00 y Bea · Manicura · 12:00. De
> todos modos, ¿quieres que se dejen esas citas? ¿Las dejamos programadas o
> las cancelo?

- **Dejarlas:** se guarda el festivo y las citas siguen igual.
- **Cancelarlas:** se guarda el festivo y se cancelan esas citas.

Lo mismo cuando el cambio se pide por el chat del portal del cliente (PC-10).

**También decidido (Mariana, 05/11/2026):**

- Si se cancelan, a cada clienta le llega el **SMS de cancelación**, el mismo
  que al cancelar desde la agenda.
- El mismo aviso sale al **cambiar el horario** del local o de una
  profesional, si quedan citas fuera del horario nuevo.

**Construida el 05/11/2026** en la Fase 4, antes del merge del PR #2 (Mariana
lo pidió así). Lo comprueba la API en la misma transacción que el cambio: si
hay citas afectadas y no se ha dicho qué hacer, no guarda nada.

### PI-22 · La misma sección editada en dos sitios a la vez · ✅ decidida el 05/11/2026

Salió del informe de pruebas (caso 73). Hoy, si el mismo negocio está abierto
en dos pestañas y en las dos se cambia **la misma sección** (por ejemplo, los
datos del negocio), gana la última que se guarda y lo de la primera se pierde
sin avisar.

**Decisión (Mariana, 05/11/2026):** gana **la primera que se guardó**. Si
alguien intenta guardar encima de datos que han cambiado desde que abrió la
sección, **no se guarda** y el panel avisa. Secciones distintas se siguen
guardando las dos.

> Esto lo ha cambiado otra persona (u otra pestaña) mientras lo editabas. No
> se ha guardado: recarga para ver lo último.

Valdrá igual en el portal del cliente (Fase 9), donde editarán varias
personas.

**Construida el 11/11/2026, en el PR de la Fase 4**, con el texto de arriba.
Cada sección de la ficha tiene una huella (datos, reglas, chat, cada
servicio, cada profesional, cada pregunta y el horario del local y de cada
profesional). El panel la manda al guardar; si otra persona la cambió
mientras tanto, no se guarda y sale el aviso. Las citas nuevas no cuentan
como cambio. Límite conocido: dos guardados en el mismo milisegundo pueden
pasar los dos; para el portal (Fase 9) se pasaría a una versión en la base.

**Texto del aviso confirmado** (Mariana, 13/11/2026): se queda el de arriba, tal cual. Valdrá igual en el portal del cliente.


---

## El portal del cliente y el alta por chat (Fase 9) · decidido el 05/11/2026

Mariana lo decidió el 05/11/2026. **La Fase 9 se adelanta**: va justo después
de la Fase 4 (y de PA-13), antes de la 5. Conserva su número para no romper
las referencias. **El chat no se programa hasta que Mariana escriba su
guion** (nota "Guion del alta por chat" en Research Desk); con el guion se
escribe el spec de la fase, ella lo aprueba y entonces se construye.

| # | Tema | Decisión | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PC-01 | Dos altas distintas | La **administrativa y legal** (datos fiscales, contacto, contrato con anexo RGPD, plan) la hace Mariana en su panel de clientes MAZZMKT, otro proyecto. La **del agente** la hace el cliente, por chat | — | ✅ decidida 05/11/2026 |
| PC-02 | Enlace de invitación | Ligado a **un negocio y al email de su contacto**. Un solo uso, caduca a los **7 días**, Mariana lo anula o genera otro. Para entrar hay que **confirmar ese email**. Qué negocio es lo decide el código, no el chat. Mientras no exista el panel de clientes MAZZMKT, se genera desde el panel interno | — | ✅ decidida 05/11/2026 |
| PC-03 | El alta por chat | En vez de formularios, un chat que pregunta **una cosa cada vez**, por secciones (0 bienvenida … 9 cierre). Antes de guardar cada sección enseña un **resumen visual** para confirmar | — | ✅ decidida 05/11/2026 (el guion, pendiente de Mariana) |
| PC-04 | El portal que se va rellenando | Mientras chatea, el cliente ve su portal completarse. Después, el portal es suyo: lo ve todo y lo cambia **a mano o pidiéndoselo al chat** | — | ✅ decidida 05/11/2026 |
| PC-05 | La vista de Mariana | Desde el panel interno ve el portal de cada cliente **tal como lo ve él** y lo puede editar. Los datos están en un solo sitio; las tres formas de cambiarlos muestran lo mismo | — | ✅ decidida 05/11/2026 |
| PC-06 | Turnos sueltos | Una profesional puede trabajar **un día concreto** fuera de su horario. En un festivo del local, abre la agenda **solo para ella y solo esas horas**. Se carga desde el portal y desde el panel interno | Sí | ✅ decidida 05/11/2026 |
| PC-07 | Leer la web del negocio | El chat **no** lee la web de la clínica para proponer servicios. Más adelante | — | ✅ decidida 05/11/2026 |
| PC-08 | Zona horaria | Europe/Madrid de serie. **Desde PC-36 el Asistente la pregunta** al completar los datos del local; antes, solo la cambiaba Mariana | — | ✅ decidida 05/11/2026 (cambiada 23/12/2026) |
| PC-09 | El tope mensual de la IA | El cliente no lo ve ni lo pregunta el chat: lo pone Mariana según el plan | — | ✅ decidida 05/11/2026 |
| PC-10 | Un festivo encima de citas, por el chat del portal | El chat avisa de las citas de ese día y pregunta si se dejan o se cancelan, como el panel (PI-21) | — | ✅ decidida 05/11/2026 |
| PC-11 | Qué ve el cliente al entrar por primera vez | **Solo el chat.** El portal (las secciones que se ven y se editan a mano) **aparece al terminar el chat**, ya con los datos que cargó | — | ✅ decidida 13/11/2026 (cuándo aparece: al terminar, Mariana 18/11/2026) |
| PC-12 | Lo que el chat del alta no pregunta | Las **preguntas frecuentes**, **el chat en su web** (color, logo, dominios y privacidad), los **horarios de quien cambia cada semana** y los **festivos y ausencias** se cargan en el portal; el **tono** y la **bienvenida** del agente y **cada cuánto se ofrecen horarios** (30 min) van de serie. El cierre del chat recuerda lo que falta | — | ✅ decidida 18/11/2026 |
| PC-13 | Aviso cuando un cliente termina el alta | Le llega a Mariana **un aviso en su panel interno** | — | ✅ decidida 18/11/2026 |
| PC-14 | Quién paga la IA del chat del alta | **No cuenta para el tope** del negocio; se registra aparte, como coste de alta. El chat del portal de después va por el mismo camino, con su propio tope: **PC-22** | — | ✅ decidida 18/11/2026 (el matiz, 19/11/2026) |
| PC-22 | Tope del chat del portal | El chat del portal (el alta y los cambios de después) tiene **su propio tope al mes**, aparte del de las clientas. De serie, **5 US$** (unos 100 mensajes). Al 80 %, aviso a Mariana; al llegar, el chat se pausa hasta el mes siguiente y **Configuración a mano sigue funcionando** | Sí (lo cambia Mariana) | ✅ decidida 23/11/2026 |
| PC-15 | Proveedor de email antes del primer cliente | Se elige y se conecta **antes de mandar el primer enlace a un cliente real** (la cuenta se confirma con un código al email) | — | ✅ decidida 18/11/2026 |
| PC-16 | Dónde ve el negocio sus citas | Una **agenda visual en su portal**, en esta fase: el día con una columna por profesional y la semana; pinchar un hueco para cargar una cita y una cita para verla o cancelarla. La agenda del panel interno pasa a ser igual de visual. Su Google Calendar, en la Fase 7; su programa de gestión, cuando un cliente lo traiga | — | ✅ decidida 18/11/2026 |
| PC-23 | Guía para quien entra por primera vez | Carteles cortos en dos momentos: al entrar por primera vez (4) y al terminar el alta (5). Se pueden saltar y volver a ver desde el nombre del negocio. Con el diseño nuevo, 4 y 5, y las dos empiezan en Inicio | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-24 | El Inicio del portal | Con el alta terminada, el Inicio cuenta **qué ha hecho Tiqsi**: lo reservado desde el último cierre, las citas de hoy, quién espera una llamada y la semana en tres cifras. Durante el alta, los pasos que faltan | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-25 | Un solo menú | Desaparece «Agente \| Portal». Menú fijo: **Inicio, Agenda, Asistente y Configuración**. Durante el alta se entra por el Asistente; después, por el Inicio | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-26 | Configuración en cuatro grupos | Las 13 secciones seguidas pasan a **Tu negocio, Equipo y horarios, Lo que sabe Tiqsi, y Web y conexiones**, cada grupo en su pantalla. No se quita ningún ajuste | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-27 | Cómo se ve la Agenda | Un color por persona; el detalle de la cita y «Nueva cita» se abren en una **ventana sobre el calendario**, como en Google Calendar. La cita se **mueve arrastrándola** y se alarga o se acorta desde su borde de abajo; al pincharla se editan su día y sus horas. Un **botón de filtro** elige de quién se ven las citas: una persona o varias. Se apunta pinchando un hueco. En el móvil, igual | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-28 | El aspecto de Tiqsi | **«El negro es Tiqsi; el color es tu agenda.»** Blanco y negro de MAZZMKT; color solo para las personas del equipo y para avisar de algo. **Igual para todos los clientes:** solo personalizan el chat de su web | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear) |
| PC-29 | La mascota de Tiqsi | Un **timbre de recepción con pantalla de robot**, en blanco y negro. Sustituye al molinillo en el portal. Como personaje, como mucho una por pantalla. No sale en la web de las clínicas. **Logo con el nombre:** «Tiqsi» con la q hecha timbre y sin puntos en las íes | — | ✅ decidida 23/12/2026 (construida y probada; falta mergear). Logo con el nombre: ✅ 29/12/2026 (construido en local) |
| PC-30 | El Inicio del alta, más claro | El recuadro negro dice qué hay que hacer («Configura tu negocio en 5 pasos») y ofrece **dos caminos: con el asistente o a mano**. Debajo, una sola tarjeta: cada paso, qué hay que completar y su botón | Mariana, sobre el diseño A | ✅ 23/12/2026 |
| PC-31 | Ayuda del menú | Cada opción del menú dice para qué es: al pasar el ratón o con el teclado; en tableta y móvil, escrito debajo del nombre | Aprobado por Mariana | ✅ 23/12/2026 |
| PC-32 | El alta también se puede hacer a mano | Un paso rellenado en Configuración **cuenta igual** que con el asistente, y el alta se cierra con un botón en Inicio | Aprobado por Mariana | ✅ 23/12/2026 |
| PC-36 | «Completar» un paso con el Asistente | Pregunta **las mismas casillas que Configuración, una a una**, y al terminar propone seguir con el paso siguiente | Idea de Mariana | ✅ 23/12/2026 |
| PC-37 | Dictar al Asistente del portal | Un **micrófono en la caja** para dictar; el texto se revisa y se envía como siempre. La conversación hablada en directo queda aplazada | Mariana: «iremos con la opcion A · Dictar» | ✅ decidida 29/12/2026 (sin construir) |

### PC-01 · Dos altas distintas · ✅ decidida el 05/11/2026

- **Alta legal y administrativa:** la hace Mariana en su **panel de clientes
  MAZZMKT** (un proyecto aparte, todavía sin construir): datos fiscales,
  persona de contacto, contrato con el anexo de encargada del tratamiento
  (RGPD, PD-11), plan contratado y qué servicio le vende. No es parte de este
  proyecto.
- **Alta del agente:** la hace **el cliente**: tratamientos, equipo, horarios,
  festivos, reglas, preguntas frecuentes y el chat en su web. Es lo que cambia
  en la Recepcionista.

Fuera de este proyecto también: la facturación (propuesta en el guion: usar un
programa que cumpla Verifactu, no programar uno propio).

### PC-02 · Enlace de invitación · ✅ decidida el 05/11/2026

Cuando Mariana elige el servicio Recepcionista IA para un cliente, se genera
un enlace de invitación ligado a **ese negocio** y al **email de su contacto**:

- **Solo sirve para ese negocio.** Aunque alguien escriba en el chat "soy
  Estética Aurora", la cuenta de Clínica Olea no puede ver ni tocar otro
  negocio: lo decide el código (como el `business_id` de todo lo demás).
- **Se usa una sola vez y caduca.** Mariana puede anularlo o generar uno nuevo.
- **Hay que confirmar el email.** Un enlace reenviado no sirve sin acceso a
  ese correo.
- **Mientras no exista el panel de clientes MAZZMKT**, el enlace se genera
  desde el panel interno de la Recepcionista, para que el portal no espere a
  ese otro proyecto.

**Caduca a los 7 días** (Mariana, 05/11/2026).

### PC-03 · El alta por chat · ✅ decidida el 05/11/2026

> **Desde el 20/11/2026 (PC-18), el orden es libre:** el cliente empieza por
> la sección que quiera y en el chat que quiera. La bienvenida (sección 0) la
> hace la pantalla de inicio (PC-19). El resumen para confirmar sigue igual.

El cliente abre el enlace y le recibe un chat que pregunta **una cosa cada
vez**, como una conversación, siguiendo las secciones del panel:

0. Bienvenida · 1. El negocio · 2. Servicios · 3. Profesionales · 4. Horarios (con turnos sueltos, PC-06) ·
5. Festivos y ausencias · 6. Reservas y cancelación · 7. Preguntas frecuentes ·
8. El chat en su web · 9. Cierre.

Antes de guardar cada sección enseña un **resumen visual** ("así queda tu
semana, ¿está todo bien?"), porque un error en un horario cuesta citas.

**Lo que falta: el guion.** Para cada sección, Mariana decide qué pregunta el
chat y cómo lo dice (cálido, con conectores, como una persona), qué hace si la
respuesta no está clara ("abrimos por las mañanas") y qué enseña para
confirmar. Sin guion no se programa.

### PC-04 · El portal que se va rellenando · ✅ decidida el 05/11/2026

Mientras el cliente chatea, ve su portal a la vez y cómo se completa con cada
respuesta. Al terminar, el portal es suyo: ve toda la configuración de su
recepcionista y la cambia **a mano** o **pidiéndoselo al chat** ("Núria no
viene el jueves").

**Matiz (PC-11, 13/11/2026; concretado el 18/11/2026):** al principio el
portal **no está**. Mientras hace el alta solo ve el chat; el portal aparece
**al terminar**, ya con los datos.

### PC-05 · La vista de Mariana · ✅ decidida el 05/11/2026

Mariana ve el portal de cada cliente **tal como lo ve él**, desde su panel
interno, y lo puede editar. Si un cliente dice "lo cargué bien y no
funciona", abre su ficha y ve exactamente lo que ve su agente.

Los datos están en **un solo sitio**. Hay tres formas de cambiarlos (el portal
a mano, el chat del cliente y el panel de Mariana) y todas muestran lo mismo.
Las reglas que hoy aplica el panel (PI-03 lo que falta para activar, PI-18 el
aviso de horario, las de la base) valen igual en las tres.

### PC-06 · Turnos sueltos · ✅ decidida el 05/11/2026

Además del horario de cada día de la semana (PD-01, PI-19), una profesional
puede tener un **turno suelto**: trabaja un día concreto en el que
normalmente no trabajaría. Ejemplo: Núria trabaja el festivo del 8 de
diciembre de 10:00 a 14:00.

**Decidido (Mariana, 05/11/2026):**

- En un **festivo del local**, el turno suelto abre la agenda **solo para esa
  profesional y solo en esas horas**. El resto del equipo sigue cerrado.
- Se carga desde el portal y **también desde el panel interno**.
- Se explica en el manual ("Cómo funciona el Recepcionista"), junto con las
  demás excepciones del horario, para que se entienda qué manda sobre qué.

### PC-07 · Leer la web del negocio · ✅ decidida el 05/11/2026

El chat no lee la web de la clínica para proponer los servicios. Se deja para
más adelante.

### PC-08 · Zona horaria · ✅ decidida el 05/11/2026

> **Cambiada el 23/12/2026 (PC-36):** el Asistente la pregunta con los datos del local.

No se pregunta: todos los negocios, Europe/Madrid de serie. Si un negocio
está en otra zona (por ejemplo, Canarias), la cambia Mariana desde el panel
interno.

### PC-09 · El tope mensual de la IA · ✅ decidida el 05/11/2026

El cliente no ve ni cambia su tope (PW-04): lo pone Mariana en el panel
interno según el plan contratado.

### PC-10 · Un festivo encima de citas, por el chat del portal · ✅ decidida el 05/11/2026

Si el cliente pide por el chat de su portal un festivo o una ausencia («el
lunes 16 cerramos») y ese día hay citas, el chat se lo dice y pregunta, como
el panel (PI-21):

> El lunes 16 hay 2 citas: Ana a las 10:00 y Bea a las 12:00. De todos modos,
> ¿quieres que se dejen esas citas? ¿Las dejamos programadas o las cancelo?

### PC-11 · Qué ve el cliente al entrar por primera vez · ✅ decidida el 13/11/2026

> **Cambiada el 20/11/2026 (PC-19):** el portal ya no se esconde hasta
> terminar el alta: se ve siempre, y lo vacío se pide al agente. Y el chat ya
> no saluda solo con la bienvenida del guion: saluda la pantalla de inicio.
> Lo de abajo queda como historia.

Mariana, 13/11/2026. El camino de un cliente nuevo, de principio a fin:

1. Mariana le vende el servicio y **genera su enlace** (PC-02). El enlace es la
   **única** puerta: no hay registro abierto en el portal, nadie se da de alta
   por su cuenta.
2. Con ese enlace **crea su cuenta** (su email, ya confirmado por el propio
   enlace, y su contraseña). A partir de ahí entra con esas credenciales.
3. **Dentro ve solo el chat.** Las secciones del portal —lo que se mira y se
   edita a mano— **no están** hasta que haya datos: con el negocio vacío no
   habría más que huecos y botones que no llevan a nada, y el cliente se
   perdería antes de empezar.
4. **Al terminar el chat aparece el portal**, ya con lo que contestó (18/11/2026),
   y es suyo: lo ve todo y lo cambia a mano o pidiéndoselo al chat.

**Decidido (Mariana, 18/11/2026, al dictar el guion):** el portal **aparece
al terminar el chat**: «¡Excelente!…» y se ve el portal con los datos. Mientras
contesta, solo el chat; nada que la distraiga.

*Lo que se pensó el 13/11/2026, antes del guion:* **cuándo aparece el
portal se decide con el diseño de la pantalla, no antes.** Mariana no quiere
que el portal distraiga al cliente mientras contesta el chat del alta.
Primero escribe el guion; después se piensa la página entera (qué se ve
mientras chatea, cuánto ocupa cada cosa, cuándo aparece el portal y cómo) y de
ahí sale esta regla. La propuesta de "en cuanto se guarda la primera sección"
queda como una opción más, no como lo decidido.

Lo que sí está decidido: si un cliente vuelve a entrar con el alta a medias,
le recibe el chat por donde lo dejó.

**Confirmado (Mariana, 13/11/2026):** a partir de la segunda vez entra con
**su email y su contraseña**, como el panel interno (PI-01). Y lo primero que
ve es el chat saludando con su negocio por delante: "¡Hola, buenos días!
Bienvenida al portal de Clínica Olea". Qué negocio es lo sabe el código por el
enlace (PC-02), no porque el cliente lo escriba.

### PC-12 · Lo que el chat del alta no pregunta · ✅ decidida el 18/11/2026

Mariana, al dictar el guion del alta (nota «Guion del alta por chat»): el
chat se queda en lo imprescindible para que la recepcionista funcione
(negocio, servicios, profesionales, horarios y reservas). Tres cosas van
**al portal**, a mano:

- **Las preguntas frecuentes.**
- **El chat en su web:** el color de su marca y su logo.
- **Los horarios de las profesionales que cambian cada semana.** El chat
  pregunta si cada una tiene horario fijo; si no lo tiene, le explica que esos
  horarios se cambian en el portal, en la ficha de cada profesional.

Y, aceptado por Mariana el mismo 18/11/2026 (eran propuestas mías para lo que
no dictó):

- **Los festivos y ausencias** tampoco se preguntan: al darse de alta casi
  nadie los tiene a mano. El cierre le recuerda cargarlos.
- **Los dominios de su web y el enlace a su política de privacidad** van en la
  misma sección del portal que el color y el logo; Mariana también los puede
  poner o corregir desde su panel (PC-05). Sin dominio, el chat no aparece en
  su web (PW-06).
- **El tono y el mensaje de bienvenida del agente** van de serie (la
  bienvenida de PW-02) y se cambian en el portal.
- **Cada cuánto se ofrecen horarios**: 30 minutos de serie; Mariana lo cambia
  en su panel si hace falta. Desde PC-36 sale en el resumen y se puede cambiar ahí.

Lo que el chat **sí** pregunta, además de lo que dictó Mariana: qué servicios
hace cada profesional (sin eso el negocio no se puede activar, PI-03), si
todas trabajan en el horario del local, si la clienta elige con quién ir, qué
pasa si cancela dentro del plazo (informar o bloquear, PR-07) y el texto de su
política de cancelación. Cada sección termina con un resumen para confirmar
(PC-03). El guion completo está en la nota «Guion del alta por chat».

El cierre del chat se lo recuerda: *«Recuerda que, si quieres cargar preguntas
frecuentes, puedes hacerlo en ese apartado dentro de tu portal. También, en la
sección "El chat en tu web", recuerda seleccionar el color de tu marca y
añadir una imagen para que se muestre en la parte superior izquierda del
chat.»*

Cambia la idea del 5/11 de que **todo** el alta se hace por el chat (PC-03):
lo imprescindible, por el chat; lo demás, en el portal.

### PC-13 · Aviso cuando un cliente termina el alta · ✅ decidida el 18/11/2026

Propuesta aceptada por Mariana el 18/11/2026: cuando un cliente termina el
chat del alta, a Mariana le llega **un aviso en su panel interno** (no por
email). Así sabe que tiene que revisar su configuración y activarlo.

### PC-14 · Quién paga la IA del chat del alta · ✅ decidida el 18/11/2026

Apareció al escribir el spec de la Fase 9 (18/11/2026). El chat del alta usa
la IA igual que el de las clientas: cada alta cuesta unos céntimos. El tope
mensual de cada negocio (PW-04) está pensado para atender clientas.

**Decidido (Mariana, 18/11/2026), tal como se proponía:** el chat del alta **no cuenta para el tope** del negocio. Se
registra aparte, como coste de alta, y Mariana lo ve en el consumo. Así un
cliente que tarda en darse de alta no se queda sin recepcionista el primer
mes.

**⚠️ Por confirmar (apareció al construir la fase, 19/11/2026): el chat del
portal DESPUÉS del alta.** PC-14 habla del chat del alta. Pero el mismo chat
se queda en el portal para pedir cambios («Núria no viene el jueves»), y eso
también cuesta céntimos. *Propuesta, y así está construido:* va por el mismo
camino que el alta — se registra aparte, se ve aparte en el consumo y **no
cuenta para el tope**, porque el tope es para atender clientas (PW-04) y
quien escribe aquí es el negocio, no una clienta. Si Mariana prefiere que sí
cuente, se cambia una línea (`conversations.alta`) y se dice aquí.

**Sigue en PC-22** (23/11/2026): no cuenta para el tope de las clientas, pero
tiene **su propio tope**, para que el gasto de MAZZMKT no se dispare.

### PC-15 · Proveedor de email antes del primer cliente real · ✅ decidida el 18/11/2026

Apareció al escribir el spec de la Fase 9 (18/11/2026). Para crear la cuenta
del portal hay que confirmar el email con un código (PC-02), y hoy los emails
son de prueba: salen en la Terminal o en los registros de Vercel (PW-18). En
local y en los tests vale; con un cliente real, el código no le llegaría.

**Decidido (Mariana, 18/11/2026), tal como se proponía:** elegir y conectar el
proveedor de email (Resend o Amazon SES, con el remitente de nuestro dominio)
**antes de mandar el primer enlace a un cliente real**. No bloquea construir
la fase.

### PC-16 · Dónde ve el negocio sus citas · ✅ decidida el 18/11/2026

Apareció al escribir el spec de la Fase 9 (18/11/2026). Hoy las citas que da
la recepcionista solo las ve Mariana, en su panel (PI-14), y la clienta en su
email. **El negocio no las ve en ningún sitio**: sin eso no puede trabajar.

Primera propuesta (18/11): no en esta fase. **Mariana no estuvo de acuerdo**:
«las citas tendrían que ir en su calendario integrado: donde se agenden las
citas, tiene que tener un calendario».

**Decidido (Mariana, 18/11/2026):** *«tenemos que desarrollarlo entonces… si
tenemos que hacerla más visual, implementar un calendario»*. La clienta que
llama al local para cancelar o para reservar, **la recepción la cancela o la
carga desde su portal**; si no, la recepcionista IA podría dar ese hueco a
otra.

- **Agenda visual en el portal**, en esta fase, como la de los programas de
  reservas del sector: el **día con una columna por profesional** y las horas
  hacia abajo, con cada cita como un bloque (hora, servicio, clienta); y la
  **semana**.
- **Pinchar un hueco → cargar una cita a mano** (la que llama o entra al
  local), con las mismas reglas que tu panel (PI-14: a cualquier hora, pero
  nunca fuera de horario, en festivo ni pisando otra cita).
- **Pinchar una cita → verla y cancelarla.** La clienta recibe su aviso por
  email (PW-10).
- **La agenda de tu panel interno** pasa a ser igual de visual (hoy es una
  lista).
- Las citas siguen en un solo sitio, nuestra base (PD-02): la recepcionista,
  el portal y tu panel ven siempre lo mismo.
- **Fuera de esta fase:** mover una cita arrastrándola (se cancela y se carga
  otra), las citas **en su propio Google Calendar** (Fase 7) y conectar **su
  programa de gestión** (Flowww, Koibox…) cuando un cliente lo traiga: es el
  «si ya tienes una, la conectamos» de la frase de venta.

### PC-17 · El chat del portal, con historial de chats · ✅ decidida el 20/11/2026

Mariana, 20/11/2026: el chat del portal tiene que verse **como los chats de
IA que todos conocemos** (ChatGPT), porque es lo más familiar para cualquiera.

- **A la izquierda, el historial**: arriba del todo el **nombre del negocio**
  en negrita, como «ChatGPT» en ChatGPT, y a su derecha **la lupa**, que
  busca en el historial por el título del chat, sin mirar mayúsculas ni
  tildes (Mariana, 20/11/2026). En el ordenador abre **una ventana en el
  centro, como ChatGPT**: «Buscar…» y la ✕ arriba, «Chats recientes» y,
  al escribir, los que coinciden; pinchar uno lo abre, e Intro abre el
  primero. En el móvil, **a pantalla completa, como ChatGPT**: «Últimos
  abiertos» arriba, cada chat con su icono, su título y su último mensaje
  en gris, y abajo la caja «Buscar» con la ✕ al lado (vuelve al menú). Debajo, «Nuevo chat» y la lista de chats, el más
  reciente arriba. El cliente puede tener uno para cada tema: en uno empieza
  el alta con los datos del negocio, en otro carga los horarios, en otro da de
  alta a su equipo.
- **Lo que se guarda en un chat lo ven todos**: es el mismo negocio. El chat
  es solo la conversación.
- **El título lo pone la IA** con el primer mensaje («Horarios del negocio»),
  con un modelo pequeño: menos de un céntimo por chat. Si falla, el título es
  el propio mensaje recortado. El cliente lo puede **renombrar** y **borrar**.
- **Borrar un chat** lo saca del historial; lo que se guardó desde él no se
  borra, y su gasto sigue registrado (PC-14). El texto caduca como el resto
  de los chats (PD-13).
- **Arriba a la derecha, un círculo con las iniciales del negocio**
  («Clínica Aurora» → CA). Al pincharlo se despliega, ahí mismo, un menú
  con tres filas (Mariana, 20/11/2026):
  - **Cuenta**, con el icono de perfil, y debajo el nombre del negocio y el
    email con el que entra, los dos en gris, **como datos**: no se pinchan ni
    abren nada.
  - **Ajustes**, con el icono del engranaje: todavía no hay ninguno, así que
    no abre nada. Qué lleva se decide más adelante.
  - **Cerrar sesión**.

  Sin ventanas encima: de momento no hay más información que enseñar. El menú se cierra con
  Esc o pinchando fuera y se sigue donde se estaba. Sin segunda barra de
  iconos: con dos secciones, el selector «Agente | Portal» basta.
- **En el móvil, como ChatGPT** (Mariana, 20/11/2026):
  - Un chat vacío **no lleva saludo**: la caja para escribir va abajo del
    todo y las sugerencias justo encima.
  - Arriba: ☰ a la izquierda y **el círculo del perfil a la derecha**, el
    mismo desplegable que en el ordenador (Cuenta, Ajustes, Cerrar sesión).
    **Sin «Agente | Portal» arriba**: va dentro del menú.
  - El menú ☰ se abre desde la izquierda: arriba, **el nombre del negocio en
    negrita** y **su email** debajo, y a la derecha **la lupa**, que busca en
    el historial por el título del chat. Luego **Agente** y **Portal** (con
    Agenda y Configuración debajo si se está en el portal), una raya, **el
    historial** y, **abajo del todo, «Nuevo chat»**, con el mismo aspecto que
    en el ordenador (nada de botón azul).
  - En el ordenador no cambia nada.
- **En Agenda y en Configuración, arriba, «⌂ Inicio › Agenda»** (Mariana,
  20/11/2026): la vuelta al inicio del portal a la vista, con una casita, y
  no solo en la barra de la izquierda (que en el móvil está escondida).

**Construido el 20/11/2026** (Fase 9b).

### PC-18 · El alta por temas, en el orden que quiera · ✅ decidida el 20/11/2026

Cambia PC-03 en una cosa: el guion ya **no obliga a ir en orden**. El cliente
puede empezar por la sección que quiera («quiero cargar los horarios») y en el
chat que quiera.

- El alta son las mismas cinco secciones (negocio, servicios, profesionales,
  horarios, reservas). Si dice «quiero empezar el alta» o no dice cuál, el
  agente va por la primera que falte, en el orden del guion.
- **Qué secciones están hechas lo apunta el código al guardar**, no el
  modelo. Después de cada sección, el agente le dice lo que falta y le
  pregunta si siguen («Ya tenemos tus horarios. Te quedan los servicios y las
  reglas de reserva. ¿Seguimos con los servicios?»).
- El alta se cierra cuando están las cinco; antes, el código no deja.
- Si carga el equipo antes que los servicios, el agente guarda las personas y,
  al cargar los servicios, le pregunta quién hace cada uno.
- Durante el alta también puede pedir cosas que no son del alta (cargar un
  festivo).

**Construido el 20/11/2026** (Fase 9b).

### PC-19 · El portal se ve siempre; lo vacío se pide al agente · ✅ decidida el 20/11/2026

Cambia PC-11 en lo de esconder el portal hasta terminar el alta.

- **Arriba en el centro, «Agente | Portal».** El portal está **siempre**
  disponible, con o sin datos.
- **Lo que está vacío lo dice**: «Todavía no has cargado los horarios», con un
  botón **«Pídeselo al agente»**. Ese botón abre un **chat nuevo con el
  mensaje ya enviado** («Quiero empezar a dar de alta los horarios del
  negocio»), así el agente sabe de qué sección viene y arranca por ahí.
- El inicio del portal enseña las cinco secciones del alta: hechas con ✓ y
  las que faltan con su botón.
- **El recepcionista sigue sin atender clientas** hasta que el alta esté
  completa y Mariana lo active (PC-13, PI-03).
- **Al entrar**, el chat saluda con la hora y el nombre del negocio, **en dos
  líneas** (Mariana, 20/11/2026, por si el nombre es largo): «Buenos días,
  Clínica Aurora» y debajo «¿En qué te puedo ayudar?» (*Buenos días* hasta las 13,
  *Buenas tardes* hasta las 21, *Buenas noches* después; en español de España,
  como todo lo que lee el cliente). La caja para escribir está **en el
  centro**; en cuanto escribe, baja al pie. El agente ya no saluda solo ni da
  la bienvenida del guion: el portal ya lo hizo.
- **Debajo de la caja, sugerencias** que se tocan, según lo que tenga hecho:
  «Empezar el alta», «Cargar mis servicios», «Dar de alta a mi equipo»…; con el
  alta terminada, «Cargar un festivo», «Cambiar un horario», «Cambiar un
  servicio».

**Construido el 20/11/2026** (Fase 9b).

### PC-20 · Cuando no entiende el mensaje · ✅ decidida el 20/11/2026

Mariana, 20/11/2026: si el cliente escribe algo sin sentido («kjsbdgkljsbdg»),
el agente contesta **«Disculpa, no he comprendido tu mensaje.»** y a
continuación **lo que puede hacer**, con sentido: no le ofrece «dar de alta tu
negocio» si ya está dado de alta.

La lista de lo que puede ofrecer **la calcula el código** con lo que ya está
cargado (las secciones que faltan del alta, cambiar un servicio si hay
servicios, cargar un festivo, abrir un día suelto si hay equipo…), y el
agente la dice en una frase: «Puedo cargar los datos de tu negocio, dar de
alta tus servicios… o cargar un festivo. ¿Por dónde empezamos?».

**Y si saluda (Mariana, 20/11/2026):** responde a lo que se le dice. A un
«hola» contesta con el saludo de la hora y «¿cómo puedo ayudarte?»; **solo si
no hay nada cargado** añade «¿Comenzamos con el alta?»; y termina con dos o
tres cosas que puede hacer «y todo lo que necesites. ¿Por dónde quieres
empezar?». Con el negocio vacío, la respuesta real fue: *«Buenos días, ¿cómo
puedo ayudarte? ¿Comenzamos con el alta? Puedo cargar los datos de tu negocio
(sector, dirección y teléfono), dar de alta tus servicios o a tu equipo, y todo
lo que necesites. ¿Por dónde quieres empezar?»*

**Construido el 20/11/2026** (Fase 9b).

### PC-21 · Adjuntar imágenes y documentos en el chat del portal · ✅ decidida el 21/11/2026

Mariana, 21/11/2026: el chat del portal lleva el **«+»**, como ChatGPT, para
subir imágenes o documentos. *«Si un cliente ya tiene los horarios escritos,
tiene una foto, lo que sea, lo tira ahí.»* Aceptó las seis propuestas:

1. **Qué se puede subir:** fotos e imágenes (JPG, PNG, WebP; las del iPhone se
   convierten solas) y **PDF**. Word y Excel, más adelante si alguien los pide.
2. **Qué hace el agente** (en palabras de Mariana):
   - **Si lo sube sin decir nada**, le cuenta lo que reconoció y pregunta qué
     hacer: «He reconocido el horario del local y el de Núria y Olga. ¿Qué
     quieres que haga con esta información?».
   - **Si dice qué hacer** («acá te doy los horarios de todos mis empleados,
     cárgalos»), lo hace; **si algo no está claro, pregunta**.
   - Siempre con el resumen para confirmar: **nada se guarda sin que diga que
     sí** (PC-03).
3. **Límites:** hasta **5 archivos por mensaje**. Las fotos se achican solas
   antes de subir (se leen igual de bien). Los **PDF, hasta 4 MB**: es el
   máximo que acepta el servidor publicado (Vercel) en una petición; casi
   cualquier carta de precios o folleto cabe. Además del «+», se pueden
   arrastrar a la caja o pegar.
4. **Dónde se guardan:** en nuestra base, aparte para cada negocio y solo
   accesibles con su sesión. Se ven en el chat como miniatura. **Caducan a
   los 6 meses**, con el texto del chat (PD-13); los que se suben y no se
   llegan a mandar, al día siguiente.
5. **Lo que cuesta:** una foto, 1–2 céntimos; un PDF de 10 páginas, 10–20
   céntimos. **Lo paga MAZZMKT, no el cliente**: como todo el chat del portal,
   no cuenta para el tope mensual del negocio (PC-14).
6. **⚠️ Datos de salud (por confirmar con el RGPD, PD-11):** debajo del «+»
   dice «No subas datos de tus clientas: solo información de tu negocio». Si
   el agente ve datos de personas que no son del negocio (una lista de
   clientas, un historial), no los usa y lo avisa.

### PC-37 · Dictar al Asistente del portal · ✅ decidida el 29/12/2026 · sin construir

**Problema.** Escribir todo el alta (servicios, precios, horarios) es pesado, sobre todo en el móvil.
*Ejemplo:* Estética Aurora tiene 14 servicios. En el móvil, entre cita y cita, son 14 nombres, precios y duraciones a dedo.

**Decidido (Mariana, 29/12/2026: «iremos con la opcion A · Dictar»): dictado.** Un micrófono en la caja de escribir. Habla, el texto aparece en la caja, lo revisa y lo envía.
- El Asistente, sus reglas y el resumen antes de guardar (PC-03) no cambian: recibe texto, como ahora.
- **El audio no se guarda.** Lo que cuesta cuenta en el tope del chat del portal (PC-22).
- *Ejemplo:* Aurora dice «limpieza facial, sesenta euros, una hora», lee el texto en la caja, corrige y lo envía.

**Aplazado: la conversación hablada en directo,** como una llamada con el Asistente. Es más cara y más compleja. Se
valorará después, viendo cuánto se usa el dictado.

**Fuera:** el chat de las clientas y la voz telefónica (excluida en el maestro).

**Precios oficiales de OpenAI** (consultados el 29/12/2026 en developers.openai.com/api/docs/pricing):

| | Modelo | Precio | 10 minutos |
|---|---|---|---|
| Dictado | `gpt-transcribe` | 0,0045 US$ por minuto | ≈ 0,05 US$ |
| En directo | `gpt-live-1.2` | 0,05 US$ por minuto de audio activo y 0,02 en espera | ≈ 0,50 US$ si todo es audio activo |

En los dos casos se suma lo que ya cuesta el Asistente que piensa detrás. GPT-Live admite que detrás siga nuestro agente con
Claude (*client delegation*).

**Antes de publicarlo:**
- OpenAI sería un **subencargado nuevo**: hay que añadirlo al contrato y al texto de privacidad.
- **Procesar en Europa** existe para los dos, pero hay que solicitarlo a OpenAI. Suma un 10 % en los modelos publicados desde el
  5 de marzo de 2026.
- **Lo que guardan:** no entrenan con los datos de la API. Por defecto tienen registros de abuso de hasta 30 días. Su tabla
  dice que la transcripción no deja ninguno y que la voz en directo sí, 30 días.

### PC-36 · «Completar» un paso con el Asistente, dato a dato · ✅ decidida, construida y probada el 23/12/2026 (falta mergear)

**Problema.** Al pulsar «Completar», el Asistente se saltaba casillas que sí están en Configuración.
*Ejemplo:* Estética Aurora completaba «Tu negocio» y nadie le preguntaba el nombre ni la zona horaria.
**Regla (Mariana, 23/12/2026: «como si la persona iría a completar manualmente su configuración»):** el
Asistente empieza ese paso sin rodeos y pregunta **las mismas casillas que Configuración, una a una**:
- **Tu negocio:** da la bienvenida con el nombre (si es el primer paso) y pregunta nombre, dirección,
  teléfono, sector y zona horaria.
- **Servicios:** nombre, precio, duración, **margen después** (explicando qué es) y cómo lo explica Tiqsi:
  qué es y para quién va bien. Así con cada servicio.
- **Tu equipo:** nombre y qué servicios hace. **Horarios:** los días y horas, la pausa del mediodía y
  quién tiene otro horario. **Reservas y cancelación:** como hasta ahora.
- **Al terminar un paso,** lo guarda con su resumen (PC-03) y pregunta: «¿Quieres que continuemos con los
  servicios?». Si dice que no, puede seguir otro día desde el Inicio.

Cambia PC-08 (la zona horaria sí se pregunta) y lo del nombre en el guion del alta.

**Detalles de construcción** (23/12/2026):
- **Lo que ya está cargado se confirma,** no se pregunta de cero: «ahora mismo tengo «Estética Aurora»: ¿lo dejo así?».
- **Que Tiqsi pueda decir el precio** no es otra pregunta: se avisa al pedir el precio y puede decir que no.
  Cambiar después otra cosa del servicio ya no lo vuelve a enseñar.
- **La bienvenida, en un solo mensaje** (Mariana, 23/12/2026), tal cual: «Te damos la bienvenida, comenzaremos configurando los
  datos del local. Dime el nombre de tu empresa, ahora mismo tengo «Clínica Brisa»: ¿lo dejo así?». Al entrar con «Completar» o
  «Empezar el alta» la pone el código, sin IA. Si lo pide escribiendo, la dice la IA con el mismo guion.
- **Al abrir los demás pasos,** la entrada y la primera pregunta también van en un párrafo. Las listas y los resúmenes, no.
- **Dos ajustes de reservas** (cada cuánto se ofrecen horas y si el margen de la última cita cabe antes de
  cerrar) ya vienen puestos (PC-12): salen en el resumen, y se cambian si lo pide.

### PC-34 · Recuperar la contraseña del portal · ✅ decidida, construida y probada el 23/12/2026 (falta mergear)

**Problema.** El portal no tenía «He olvidado mi contraseña». *Ejemplo:* Estética Aurora la olvida
un lunes a las 9 y no podía ver su agenda hasta que MAZZMKT se lo arreglara a mano.
**Regla (Mariana, 23/12/2026: «tiene que haber una opción de olvidé mi contraseña, y que se reenvíe un
email»):** debajo de «Entrar», **«¿Has olvidado tu contraseña?»**. Escribe su email, le llega un código de
seis cifras, elige una contraseña nueva y entra.
- El código caduca a los 10 minutos, tiene tres intentos y vale una vez; como mucho, cinco por hora.
- **Nunca se dice si ese email tiene cuenta:** la pantalla y la respuesta son iguales.
- Al cambiarla **se cierran las sesiones abiertas** de esa cuenta en otros dispositivos.
**Descartado:** que Mariana mande el enlace desde su panel (depende de que esté disponible).

### PC-35 · El primer acceso, paso a paso · ✅ decidida, construida y probada el 23/12/2026 (falta mergear)

**Lo que dijo Mariana (23/12/2026):** la primera vez se entra siempre con un enlace personal. El email
ya lo ha puesto ella, sale **autocompletado**, y la persona elige su contraseña.
**Cómo queda** (concreta PC-02): Mariana escribe el email en su panel y se genera el enlace, que también
se manda por email → al abrirlo sale el email puesto y **no se puede cambiar**, y llega un código de seis
cifras a ese correo → escribe el código, elige su contraseña y entra. Después, siempre email y contraseña.
- El email se ve entero (antes salía medio tapado).
- **«Enviar otro código»** manda uno nuevo y anula el anterior; como mucho, cinco por hora.
- Si el enlace no se puede abrir por la conexión o por pedir demasiados códigos, se dice y se puede
  volver a intentar: no se confunde con un enlace que ya no sirve.

**El código se mantiene** (Mariana, 23/12/2026: «de acuerdo al flujo establecido»). *Ejemplo:* Mariana pasa el enlace por WhatsApp y Aurora lo
reenvía a un grupo: sin el código, cualquiera del grupo podría crear la cuenta y ver la agenda.

### PC-33 · El acceso al portal con la cara de Tiqsi · ✅ decidida, construida y probada el 23/12/2026 (falta mergear)

**Problema (Mariana, 23/12/2026).** La pantalla para entrar es una tarjeta sola en una página vacía:
no se ve que es Tiqsi. *Ejemplo:* Clínica Brisa abre el enlace por primera vez y no reconoce la marca.
**Regla (Mariana eligió «1 · La recepción», 23/12/2026):** a la izquierda, un panel negro con el logo (PC-29; hasta el 29/12, la mascota) y «Mientras tú atiendes,
Tiqsi da las citas»; a la derecha, el formulario. En el móvil y la tableta, lo negro va arriba. Vale igual para
crear la cuenta con el enlace, el error y la sesión caducada.
**Rediseñada (Mariana, 29/12/2026: «El timbre en grande me gusta […] como que se asoma de la derecha»; construida
en local).** El logo nuevo salió gigante y la derecha se veía «chata». Ahora:
- En lo negro, el logo pequeño arriba a la izquierda, «by mazzmkt» arriba a la derecha, la frase, y **el timbre en
  grande, asomado por abajo a la derecha, con la cara entera** («no quiero que se corte»). En el móvil, igual y más pequeño.
- El formulario, sobre blanco: **«Hola de nuevo»** y «Entra para ver tu agenda y lo que Tiqsi ha reservado»;
  las demás pantallas del acceso llevan el mismo marco, con su título.
- **Una sola escala de letras en el formulario** (Mariana, 29/12/2026: «no hay una armonía de tipografías»; OK a la
  propuesta el mismo día): el título como los del resto del portal, un tamaño para leer y escribir y otro menor para
  etiquetas, ayudas y enlaces. «¿Has olvidado tu contraseña?» va **debajo de «Entrar»**, centrado; ver la contraseña es
  un **ojo** dentro del campo, y «¿Es tu primera vez?» va aparte, bajo una línea.
- **La marca se escribe «mazzmkt», en minúsculas** (Mariana, 29/12/2026: «siempre en minúsculas»). Hecho en el acceso.
  ⚠️ **Por confirmar:** hacerlo también en el resto del portal, el panel y los emails (propuesta: sí), y dejar como
  esté el nombre legal en contratos y privacidad. Alternativa: solo en la firma y el acceso.
- **Tiqsi sube y suena al abrir** (Mariana, 30/12/2026: «que aparezca desde abajo, y una vez que se pone en la posición
  definitiva suene»; construido en local): aparece desde abajo, llega a su sitio y vibra **igual que en el Inicio** (PC-29),
  una vez y sin sonido de verdad; acaba quieta y recta. Dura unos dos segundos y el formulario se puede usar desde el
  primer momento. *Ejemplo:* Aurora abre el portal y, mientras escribe su email, Tiqsi se asoma y da dos toques. Quien
  tiene pedido «menos movimiento» la ve ya en su sitio. No se repite al escribir ni al equivocarse.
  ✅ **Al pasar a «¿Has olvidado tu contraseña?» y volver, tampoco se repite** (Mariana, 30/12/2026: «lo dejamos así»): solo
  sube al abrir o recargar la página, porque verla cada vez cansa. *Descartado:* que suba en cada pantalla del acceso.
- *Descartadas ese día (29/12):* el timbre pequeño encima de la frase con el formulario en una tarjeta, y una conversación de
  ejemplo en lo negro.

**Descartadas (23/12):** 2 · El mostrador (todo negro, con el timbre apoyado en la tarjeta) y 3 · En claro
(sin tarjeta, con la marca arriba).
**Además:** un botón (un ojo) para ver la contraseña. No cambia quién puede entrar ni cómo (PC-02).
**Diseño:** `https://claude.ai/artifact/2PpxE4suezSMki8ms9PXBK`, páginas «Acceso 1», «Acceso 2» y «Acceso 3».

### PC-32 · El alta también se puede hacer a mano · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** Mariana pide que el Inicio ofrezca hacer el alta «a mano» (PC-30). Hoy un paso solo
se marca como hecho si lo guarda el asistente, y el alta solo se cierra diciéndoselo a él.
*Ejemplo:* Clínica Brisa carga sus horarios en Configuración, vuelve a Inicio y sigue leyendo que
le faltan los horarios.
**Regla (Mariana, 23/12/2026):**
- **Un paso guardado en Configuración cuenta igual** que con el asistente, si está lo mínimo:
  dirección y teléfono, un servicio, una persona o el horario del local.
- **Reservas y cancelación** ya viene con valores puestos, así que cuenta al pulsar «Guardar» en
  esa sección, aunque no se cambie nada.
- **Con los cinco hechos,** el Inicio dice «Envía tu configuración a revisión» y enseña **«Enviar
  a revisión»**. Si a un paso le quitaron los datos después, no se envía y dice cuál falta. Hace lo mismo
  que decírselo al asistente: a MAZZMKT le llega el aviso (PC-13).

- **Lo que carga Mariana desde su panel no marca pasos:** el cliente los revisa y guarda.

**Alternativa descartada:** que a mano se rellene todo, pero el alta se cierre siempre con el asistente. Es
menos trabajo, pero obliga a pasar por el chat a quien eligió no usarlo.

### PC-31 · Ayuda del menú · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema (Mariana, 23/12/2026).** El menú dice «Agenda, Asistente, Configuración», pero no
para qué es cada una. *Ejemplo:* Clínica Brisa entra por primera vez y no sabe si el Asistente
es su chat o el que verán sus clientas.
**Regla (idea de Mariana: que se explique al pasar el ratón):** una frase fija por opción.
- **Inicio:** «Lo que te falta para empezar. Después, tu día de un vistazo.»
- **Agenda:** «Las citas de tu equipo, día a día: verlas, moverlas o apuntar una.»
- **Asistente:** «El chat donde preparas y cambias tu negocio hablando. Tus clientas no lo ven.»
- **Configuración:** «Lo que Tiqsi sabe de tu negocio, para revisarlo o cambiarlo a mano.»

**Dónde sale:**
- **Ordenador:** en un recuadro al lado, al pasar el ratón o al llegar con el teclado. Se puede
  pasar el ratón por encima sin que se cierre, y Esc lo cierra. El lector de pantalla la lee.
- **Tableta y móvil:** no hay ratón, así que la frase va escrita debajo del nombre.
- **Con la guía abierta (PC-23) no sale.** La guía cuenta una vez cómo empezar; la ayuda dice
  para qué es cada sitio y está siempre.

**El icono de Configuración es un engranaje** (Mariana, 23/12/2026).
**Alternativa descartada:** la frase siempre escrita, también en el ordenador. Se ve sin hacer nada, pero
el menú queda cargado para quien entra todos los días.
**Diseño:** página «La ayuda del menú» del documento de propuestas (ver PC-30). La pieza falta
en el design system «Tiqsi», igual que el engranaje: se añaden desde la cuenta de Claude que lo tiene.

### PC-30 · El Inicio del alta, más claro · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema (Mariana, 23/12/2026).** Con el alta a medias no se entiende el recorrido, los pasos
explican poco y las dos tarjetas tienen tamaños distintos, con un hueco debajo de «Y después».
*Ejemplo:* Clínica Brisa lee «Te faltan 5 pasos» y no sabe qué son ni por dónde empezar.
**Regla (Mariana, 23/12/2026: la A, con sus cambios).** Cambia solo el Inicio del alta de PC-24:
- **El recuadro negro explica qué hay que hacer.** Al empezar: «Configura tu negocio en 5 pasos.
  Tiqsi los necesita para atender a tus clientas. Puedes completarlos hablando con el asistente o
  rellenarlos a mano en Configuración». A medias: «Te quedan 2 de los 5 pasos». La barra de
  progreso sigue como estaba.
- **Dos botones juntos:** «Asistente» (blanco, el principal) y «Configuración» (con borde), para
  hacerlo a mano. En el móvil, uno debajo del otro.
- **Una sola tarjeta, a todo el ancho,** «Lo que necesitas completar en Tiqsi», con cada paso en una línea: el nombre, qué hay que
  completar y el botón. *Ejemplo:* Tu negocio · «El sector, la dirección completa y el teléfono
  del local» · Completar. Sin la frase de para qué sirve: cargaba demasiado.
- **El siguiente paso** lleva el botón negro. Se puede empezar por otro. **Un paso hecho** enseña
  lo que hay cargado y «Cambiar», como hasta ahora.
- **En el móvil,** los pasos se pliegan y sale abierto el siguiente. Se abre uno y se cierra el anterior.

**✅ La línea de tiempo (idea de Mariana, decidida y construida en local el 23/12/2026).** En el sitio de la barra de
progreso, una línea con tres puntos: **1 · Completas los 5 pasos** (el tramo se llena con cada paso),
**2 · Lo envías a revisión** y **3 · Publicamos el chat en tu web**. Lo hecho lleva un check y lo de
ahora va resaltado. En tableta y móvil, nombres cortos: «5 pasos», «Revisión», «En tu web».
*Ejemplo:* Estética Aurora lo envía, ve el 1 y el 2 con check y sabe que solo falta publicar. Por eso
sigue a la vista después de enviarlo, en «Por tu parte está todo listo», hasta que se publica.
Si antes de publicar ya hay citas reservadas por Tiqsi, el recuadro pasa a enseñarlas, como el día a día (PC-24).
*Alternativa descartada:* que desaparezca al enviarlo; ocupa menos, pero no se sabe en qué punto está.

**Con los cinco hechos, el texto lo pidió Mariana (23/12/2026; construido en local):** el título
es «Envía tu configuración a revisión» y debajo: «Ya has completado los 5 pasos. Ahora solo te
queda enviar la información a revisión: MAZZMKT repasa contigo la configuración y el contrato de
protección de datos y, por último, publica el chat en tu web».

**Descartado por Mariana (23/12/2026):** las tres etapas dentro del recuadro negro (tú, MAZZMKT,
Tiqsi), porque ocupaban mucho. «Y después» también desaparece: que MAZZMKT revisa y publica se
cuenta al cerrar el alta.
**Alternativas descartadas, que siguen en el documento:** **B · Dos tarjetas iguales** y **C · Un paso cada vez**.
**Diseño:** «Tiqsi · Portal · Propuestas del Inicio en el alta», en Design:
`https://claude.ai/artifact/2PpxE4suezSMki8ms9PXBK`. Las pantallas aprobadas no se han tocado.

### PC-29 · La mascota de Tiqsi · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** Tiqsi no tenía cara propia: lo acompañaba el molinillo, que es de MAZZMKT.
**Regla (Mariana, 23/12/2026):** la mascota de Tiqsi es un **timbre de recepción con
pantalla de robot**. El molinillo se elimina del portal y ella lo reemplaza:
- **Es parte del logo** (Mariana, 29/12/2026): va dentro de la q de «Tiqsi» (abajo, «El logo con el nombre»).
  Hasta entonces, el logo del menú era el timbre solo, con «Tiqsi by MAZZMKT» debajo.
- **Como personaje:** la banda del Inicio (también durante el alta; es la que señala el primer
  cartel de la guía, PC-23) y «Guardando».
- **No se reparte por las pantallas.** Como mucho una por pantalla, sin contar el logo del
  menú ni «Guardando». No va en el chat nuevo, la franja de Configuración, la Agenda, los
  botones ni junto a cada mensaje. Tampoco al marcar la última llamada: la celebración es solo confeti (PC-24).
- **Al entrar en el Inicio, suena** (Mariana, 23/12/2026; construida en local): con el alta terminada, el
  timbre del recuadro negro da dos toques, como quien avisa, y se queda **recta, idéntica al icono**. La sonrisa que se le
  dibujaba al final se quitó el mismo día (Mariana: «borrar la sonrisa del tiqsi […] así queda tal cual es el logo»). *Ejemplo:* Aurora abre el portal y Tiqsi
  «suena» para contarle que ha reservado 22 citas. Es una vez por entrada, sin sonido de verdad. Quien tiene
  pedido «menos movimiento» en su ordenador o móvil la ve quieta.
- En la web de MAZZMKT, el molinillo sigue igual.

**En la web de las clínicas no sale:** en su chat manda la marca de la clínica (Mariana,
«el resto todo ok», 23/12/2026).

**El logo con el nombre** (Mariana, 29/12/2026: «con el botón sin los 2 puntos de la i»; ✅ construido
en local): el timbre solo, con el nombre pequeño debajo, le resultaba «chato». El nombre
pasa a ser el logo: «Tiqsi», con la **q convertida en el timbre** (redonda, su hueco es la pantalla con los
ojos y lleva encima el botón, con la misma proporción que en el timbre) y **sin los puntos de las dos íes**,
para que arriba solo sobresalga el botón. *Ejemplo:* Aurora abre el portal y arriba del menú lee «Tiqsi», con
la carita en la q. El timbre no cambia: sigue como personaje y como icono donde el nombre no quepa.
- **Dónde va** (Mariana, 29/12/2026: «Sí, ponlo»): en el **menú**, en lugar del timbre y sin «by MAZZMKT»; en la
  **entrada**, **pequeño** («tiene que ser algo sutil»), con «by mazzmkt» en gris, que solo sale ahí (PC-33).
  *Descartado:* dejar la firma también en el menú, que le quita sitio al nombre.

**Pendiente antes de usar el timbre o el logo como marca oficial:** comprobar que no se parezcan a una marca
registrada.
**Diseño:** «Tiqsi · Portal», en Design, página «5 · Mascota»; y `Mascota` en el design system.

### PC-28 · El aspecto de Tiqsi · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** El portal no se parece a MAZZMKT y cada pantalla resuelve a su manera los
botones, los campos y los colores. *Ejemplo:* el violeta sale en el círculo de la cuenta
sin significar nada.
**Regla (Mariana, 23/12/2026):** Tiqsi se relaciona con la marca MAZZMKT (blanco y negro)
sin ser idéntica, y todas las pantallas del portal salen de **un solo design system**:
- **El negro es Tiqsi; el color es tu agenda.** El color solo aparece si significa algo:
  de quién es una cita, o que algo se cancela o está mal.
- El color nunca va solo: el nombre o el aviso está siempre escrito.
- Letras: Inter Tight (títulos), DM Sans (textos) e IBM Plex Mono (horas).
- La mascota sustituye al molinillo de MAZZMKT (PC-29).
- Hay seis colores de persona; desde la séptima se repiten.

**Un solo aspecto para todos (Mariana, 23/12/2026: «es mi producto… ellos pueden cambiar el
color y estética de su widget, no de mi producto»).** El portal se ve igual para todos los
clientes: no hay temas, ni colores ni logo del cliente dentro de Tiqsi. Lo único que
personalizan es el chat de su web (color y logo). *Ejemplo:* Aurora pone su verde en el chat
de su web; su Agenda y su menú siguen en blanco y negro.
- El **panel de Mariana** toma el mismo aspecto, después del portal: comparten pantallas.

**Diseño:** «Tiqsi», en Design (design system). Al construir una pantalla del portal se
parte de ahí; si falta una pieza, se añade allí primero.

### PC-27 · Cómo se ve la Agenda · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** Todas las citas son iguales, el detalle sale debajo de la rejilla y para
apuntar una cita hay que saber que se pincha un hueco. *Ejemplo:* llama una clienta y
Aurora no encuentra dónde darle hora.
**Regla (Mariana, 23/12/2026: «me parecen bien todas las propuestas»).** Cambia el aspecto
de PC-16, no lo que se puede hacer:
- **Un color por persona**, el mismo en el Inicio, la Agenda y Configuración.
- **Ventana sobre el calendario** (en el móvil, desde abajo): ver la cita, llamar o cancelarla. Ver abajo.
- **Para apuntar se pincha un hueco libre,** que trae puestas la persona y la hora (desde el 23/12/2026 no hay botón
  «Nueva cita» en la Agenda, ver abajo).
- Una línea marca la hora que es. Lo que está fuera de horario, en gris.
- La cita cancelada sigue tachada en su sitio y el hueco queda libre. Lo ocupado en
  Google sigue rayado (PG-05); no está en el dibujo porque el ejemplo no lo tiene conectado.

**La ventana, como en Google Calendar** (Mariana, 23/12/2026; construida en local ese día). Sustituye al
panel de la derecha, que achicaba el calendario:
- **«Nueva cita» flota al lado del hueco pinchado** y el calendario no se mueve. Desde el botón del
  Inicio, se abre junto al primer hueco libre del día.
- **La cita se ve en su sitio mientras se escribe,** con su hora, lo que dura y el nombre. *Ejemplo:* Aurora
  pincha las 12:30 de Lucía, escribe «Berta Soler», y ya la ve ahí.
- **Al guardar,** la ventana se cierra, la cita queda en el calendario y un aviso dice «Cita guardada. Ya
  tiene su email».
- **Pinchar fuera o Esc la cierra.** Si hay algo escrito, antes pregunta «¿Descartar esta cita?». Pinchar otro
  hueco la lleva allí sin perder lo escrito.
- **Ver una cita** usa la misma ventana (detalle de construcción, para que el calendario no se achique nunca).

**Mover y cambiar la duración, como en Google Calendar** (Mariana, 23/12/2026; construida en local ese día).
Sustituye al botón «Mover»; en la ventana de la cita quedan «Llamar» y «Cancelar cita»:
- **Arrastrar la cita la mueve**, de cuarto en cuarto de hora. En la semana, también a otro día.
- **Arrastrar su borde de abajo la alarga o la acorta** (mínimo, un cuarto de hora). Solo cambia esa cita, no
  la duración del servicio (igual que PG-10).
- **No cambia de persona** al arrastrarla (PR-05). Las canceladas, las completadas y las que ya han terminado
  no se arrastran.
- **Si no cabe**, dice por qué y la cita se queda como estaba.
- **La que se mueve no deja una «cancelada»** en su sitio de antes: ya no se enseña ahí.

✅ **Preguntar al soltarla** (Mariana, 23/12/2026: «Sí, que pregunte»). Cada cambio le manda un email a la clienta
(PW-09, PG-10) y soltar una cita sin querer es fácil. Al soltarla se ve ya en su sitio nuevo y una ventana pregunta
«¿Mover la cita?» (o «¿Cambiar la duración?»); hasta que se dice que sí, no cambia nada ni sale ningún email.
*Ejemplo:* Aurora roza la cita de Berta, pulsa «Dejarla como estaba» y Berta no recibe nada.

✅ **En el móvil, igual que en el ordenador** (Mariana, 23/12/2026: «Tiene que funcionar igual»; sustituye a «en el móvil
no se mueven citas», decidido unas horas antes). El día deja de ser una lista y es el mismo calendario con horas, con
una columna por persona o solo la que se elija. La cita se coge **manteniendo el dedo encima**, para no moverla al
desplazarse; así se mueve y, desde su borde de abajo, se alarga o se acorta.

✅ **Al pinchar una cita se edita** (Mariana, 23/12/2026), en el móvil y en el ordenador: el día, cuándo empieza y cuándo
termina. Cambiar cuándo empieza la mueve entera, con lo que dura. Se ve ya en su sitio mientras se cambia, y no se guarda
hasta «Guardar y avisar», que avisa de que a la clienta le llega un email. Si se cierra sin guardar, pregunta. La
profesional y el servicio no se cambian ahí (PR-05). *Ejemplo:* Berta pide pasar de las 10 a las 12 y Aurora, desde el
móvil, pincha su cita y pone las 12:00.

✅ **Un botón de filtro, y sin «Nueva cita»** (Mariana, 23/12/2026: «las personas se verían así, con un check delante para
filtrar» y «nueva cita se elimina, ya se entiende que se agrega haciendo click en el calendario»; construido en local ese
día). Sustituye a la fila de nombres con «Todas», de unas horas antes. En el día, en la semana y en el móvil.
- **El botón** está arriba a la derecha, donde estaba «Nueva cita». Abre las casillas del equipo: «Todo el equipo» y una por
  persona, con su color. Se marcan una, dos o las que se quieran.
- **Nada cambia hasta «Aplicar».** «Limpiar» vuelve a todo el equipo. Cerrar sin aplicar lo deja como estaba.
- **Con alguien elegido,** el botón se pone negro con el número de personas. *Ejemplo:* Aurora marca a Marta y a Lucía, pulsa
  «Aplicar» y desaparecen las citas de Inés; el botón dice «2» y arriba lee «14 de 22 citas».
- **Una cita se apunta pinchando un hueco libre,** en cualquier vista y también con el teclado. Con el ratón encima, el hueco
  se resalta con la hora que quedaría. El botón «Nueva cita» del Inicio sigue.
- *Detalles de construcción (Mariana los puede cambiar):* con una sola persona, o sin equipo, el botón de filtro no sale. En la
  semana, cada cita dice de quién es junto a la hora; en las muy cortas no cabe y sale al pasar el ratón o al abrirla.
- Lo elegido sigue al cambiar de día o de vista. Al volver a entrar en la Agenda, sale todo el equipo.
- En la semana, el gris de fuera de horario es el de quien se ve.
- Al apuntar pinchando la semana, la cita sale con alguien de lo elegido que esté libre a esa hora.
- Si se apunta una cita a alguien que no está elegido, se añade al filtro para que la cita nueva no quede escondida.

✅ **El aviso a la clienta, destacado** (Mariana, 23/12/2026: «que diga IMPORTANTE con rojo»). Al mover una cita, cambiar lo
que dura, editarla o cancelarla, antes de confirmar sale un recuadro en rojo suave: «IMPORTANTE. Paula recibirá un email
con el cambio». Si no tiene email: «tendrás que avisarle tú». El botón también lo dice: «Confirmar y avisar», «Guardar y
avisar» o «Cancelarla y avisar»; al lado, «No cambiar». Al mover o estirar una cita, el recuadro va lo primero, antes
del horario.

✅ **La vista la elige quien mira** (Mariana, 23/12/2026). En la semana también se apunta una cita pinchando el calendario, y
abrir, apuntar o cambiar una cita no pasa al día: solo se cambia de vista con «Día | Semana» o pinchando el nombre del
día. Al pinchar en la semana, la cita sale con alguien que esté libre a esa hora, y se puede cambiar. *Ejemplo:* Aurora
mira la semana, pincha el jueves a las 14:15, apunta a Berta con Inés y sigue viendo la semana.

✅ **La ficha de la cita, más limpia** (Mariana, 23/12/2026). A la vista, lo que se toca: el nombre, el servicio, el día y las
horas, «Llamar» y «Cancelar cita». El teléfono, el email y quién la reservó van plegados en «Ver más información». Las
notas y el estado (completada, no se presentó) siguen a la vista si los hay: plegados, nadie los leería a tiempo.

✅ **El calendario se ve desde el primer día** (Mariana, 23/12/2026: «el calendario tiene que estar cargado de todos modos, es
la vista de esta pantalla»; construido en local ese día), en el día, en la semana y en el móvil. Antes, sin equipo, había
solo una tarjeta y ponía «Cerrado».
- **Un solo aviso encima** (✅ aprobado por Mariana el 23/12/2026: «me gusta lo del calendario»), con todo lo que falta para apuntar citas (servicios, equipo y horarios) y un botón que abre el
  Asistente en lo siguiente que toca, en el orden del alta. *Ejemplo:* «Para apuntar citas faltan tus servicios, tu equipo y
  tus horarios. Empieza por tus servicios.» Si falta una cosa: «Todavía no has cargado los horarios.».
- **Pinchar el calendario, o «Nueva cita» en el Inicio,** mientras falte algo no abre el formulario: resalta el aviso.
- **Sin horario** se dibuja una franja neutra de 9 a 20. Es solo un dibujo: no se guarda ni es el horario del negocio. Si ya
  está el horario y falta el equipo, se dibuja el del local.
- **«Cerrado»** solo sale cuando el horario ya está y ese día no se abre, o es festivo.

✅ **En la vista Día, el día dentro del calendario** (Mariana, 23/12/2026: «que si está en día se vea arriba a la izquierda como
en Google Calendar»; construido en local ese día): «MIÉ» pequeño y debajo el número, en la esquina de arriba a la izquierda.
También en el móvil. El título grande se queda.
- *Detalle de construcción (Mariana lo puede cambiar):* el círculo negro sale solo si es hoy, como en la semana; en otro día,
  el mismo sitio y tamaño, sin círculo.

Las reglas de siempre no cambian: nada fuera de horario, en festivo ni encima de otra cita
(PI-14), y lo decide la base.

**Detalles confirmados** («el resto todo ok», 23/12/2026):
- **En la semana,** pinchar una cita llevaba a su día. Desde el 23/12/2026 se abre ahí mismo (ver arriba).
- **En el móvil**, el día era una lista por horas. Desde el 23/12/2026 es el mismo calendario (ver arriba).
- **Los días cerrados** no salen en la semana, salvo que alguien trabaje ese día.

**El color va por orden de alta**, contando también a quien ya no trabaja: si alguien se va,
nadie cambia de color.

**Diseño:** «Tiqsi · Portal», página «4 · Agenda», en Design.

### PC-26 · Configuración en cuatro grupos · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** Configuración son 13 secciones seguidas: más de ocho pantallas de móvil.
*Ejemplo:* para decir que Núria no viene el jueves, Aurora baja por servicios, equipo,
horarios y turnos hasta encontrar las ausencias.
**Regla (Mariana, 23/12/2026: «me parecen bien todas las propuestas»).** La portada enseña
cuatro grupos, y cada línea dice lo que hay puesto ahora. Cada grupo abre su pantalla:
- **Tu negocio:** datos del local, servicios, reservas y cancelación.
- **Equipo y horarios:** equipo y qué hace cada una, horario del local y de cada persona, y
  **días especiales**: festivos, ausencias y turnos sueltos en una sola lista.
- **Lo que sabe Tiqsi:** preguntas frecuentes, documentos y cómo habla (tono y bienvenida).
- **Web y conexiones:** el chat en tu web, recordatorios y Google Calendar.
- «Lo que falta» deja de ser una sección: está en el Inicio (PC-24).
- **La portada son solo los cuatro grupos y Privacidad** (Mariana, 23/12/2026: «lo negro no»). Se quita el recuadro
  negro «También puedes pedirlo», que llevaba al Asistente: para eso ya está en el menú.

**La zona horaria** se elige de una lista de ciudades, en vez de escribir «Europe/Madrid».
**Las listas largas** enseñan las primeras filas y «Ver los 12 servicios»; al tocar una, se
edita ahí mismo. (Aprobadas con sus pantallas, 23/12/2026.)

Es solo la forma de enseñarlo: ajustes, permisos (PC-09) y reglas son los mismos, y nada
cambia en el panel de Mariana.

**Detalles confirmados** («el resto todo ok», 23/12/2026):
- **La pausa del mediodía** se pone una vez y vale para todos los días con mañana y tarde.
  Una pausa distinta un día concreto se le pide al Asistente.
- **El color de cada persona** lo pone Tiqsi solo; el negocio no lo elige.

**Detalles de construcción** (23/12/2026):
- **Pausas distintas según el día:** se avisa y no se iguala ninguna. En el portal se cambian
  con el Asistente; en el panel de Mariana, día por día.
- **Lo que hace cada persona** se guarda al tocarlo, sin botón.
- Las preguntas de «¿seguro?» salen en la propia página, no en una ventana del navegador.

**En el móvil, las secciones se pliegan** (Mariana, 23/12/2026: «es todo muy largo… que se
colapsen»):
- **La portada** son los cuatro grupos y Privacidad, uno por fila: cabe en una pantalla.
- **Dentro de cada grupo**, cada sección va plegada y dice lo que hay puesto ahora («12
  servicios, de 25 a 120 €»). Se abre una y se cierra la anterior.
- **Si algo pide atención**, se ve sin abrir: «3 documentos. Hay un precio que revisar».
- **Plegar no borra lo escrito:** si falta guardar, la sección dice «Sin guardar».
- En el ordenador siguen abiertas: ahí hay sitio.

**Diseño:** «Tiqsi · Portal», página «3 · Configuración», en Design. Las cinco pantallas
están aprobadas por Mariana (23/12/2026: «sí, las tres», por las tres últimas).

### PC-25 · Un solo menú · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** «Agente | Portal» partía el producto en dos: en el día a día se entraba a
un chat vacío, y «Agente» se confundía con la recepcionista que atiende a las clientas.
*Ejemplo:* para ver la cita de las 12, Aurora pasaba por el chat, Portal y Agenda.
**Regla (Mariana, 23/12/2026: «me parecen bien todas las propuestas»).** Cambia el
selector de PC-19 y el sitio del historial de PC-17:
- **Menú fijo**, igual en todas las pantallas: Inicio, Agenda, Asistente y
  Configuración. En el ordenador, a la izquierda; en el móvil, detrás de una hamburguesa.
- El chat del portal se llama **«Asistente»**, nunca «Agente».
- **Al entrar:** durante el alta, el Asistente (la primera vez, el Inicio, donde empieza la guía: PC-23); con el alta
  terminada, el Inicio.
- **Los chats** (historial, búsqueda y «Nuevo chat») cuelgan de «Asistente» en el menú: ver abajo.
- **La cuenta** (email, ver la guía otra vez, cerrar sesión) se abre pinchando el nombre
  del negocio, abajo a la izquierda. Desaparecen el círculo y «Ajustes», que no abría
  nada.

**Detalles confirmados** («el resto todo ok», 23/12/2026):
- **El resumen lleva botones** «Sí, guardar» y «Cambiar algo». Escribir que sí sigue
  valiendo (PC-03 no cambia).
- **En el móvil, la cuenta** (email, guía, cerrar sesión) va abajo en el menú, como en el
  ordenador.
- **Privacidad** está dentro de Configuración.

**Los chats, dentro del menú negro · ✅ pedido por Mariana el 23/12/2026** («tenemos que aplicar lo mismo que hace
ChatGPT»; construido en local ese día). Cambia el sitio que tenían en PC-17:
- **Problema.** En el Asistente había dos columnas seguidas, el menú y la lista de chats. *Ejemplo:* con dos chats, Aurora
  tenía una columna casi vacía al lado de la conversación.
- **Regla.** La columna desaparece y el chat ocupa ese ancho. Junto a «Asistente», una flecha abre y cierra la lista, solo si
  ya hay chats; salen debajo, sin iconos. A la derecha de esa fila, el icono de chat nuevo, con la etiqueta «Nuevo chat».
- **Detalles de construcción** (Mariana los puede cambiar):
  - **Un chat nuevo se abre con el icono** (Mariana, 23/12/2026: «para abrir un nuevo chat se hace click en el icono»). Pulsar
    «Asistente» abre el último chat y despliega la lista; con un chat ya abierto, se queda en él; sin ninguno, la pantalla de
    empezar.
  - La flecha solo abre y cierra. En el Asistente la lista sale abierta y fuera, cerrada; si se cambia con la flecha, ese
    navegador lo recuerda hasta que se pulsa «Asistente».
  - El icono de chat nuevo se ve siempre, no solo al pasar el ratón.
  - El más reciente arriba, sin «Hoy» ni «Esta semana». Si no caben, la lista se desplaza sola.
  - Buscar por el título sale desde seis chats. Renombrar y borrar siguen en «…».
  - En el móvil, lo mismo dentro del menú. Se quita el reloj de arriba; el icono de chat nuevo se queda también ahí.

**En el móvil, hamburguesa y no barra abajo** (Mariana, 23/12/2026: «como es una web y no una
app, le quitará espacio al alto»):
- **Problema.** La barra de abajo ocupaba 80 px fijos, además de los del navegador.
  *Ejemplo:* con el teclado abierto, en el Asistente queda muy poco sitio para leer el chat.
- **Regla.** Una sola fila arriba: el título, sus botones y la hamburguesa a la derecha. Se
  esconde al bajar y vuelve al subir. El menú se abre a pantalla completa.

**El resumen antiguo:** si se pulsa el botón de un resumen que ya cambió o ya se contestó, no
se guarda nada y se dice.

La guía (PC-23) ya señala el menú nuevo.

**Diseño:** «Tiqsi · Portal», página «2 · Menú y Asistente», en Design.

### PC-24 · El Inicio del portal · ✅ decidida 23/12/2026 · construida y probada el 23/12/2026 (falta mergear)

**Problema.** Con el alta terminada, el Inicio seguía enseñando cinco checks verdes y
no contaba nada del día a día.
*Ejemplo:* Aurora abre el lunes y no sabe si alguien reservó el domingo.
**Regla (Mariana, 23/12/2026: «me parecen bien todas las propuestas»).** Cambia el
Inicio de PC-19. Con el alta terminada enseña, en este orden:
- **Lo que ha reservado Tiqsi** desde el último cierre del local: clienta, día y hora.
- **Las citas de hoy**, con la siguiente marcada y el color de cada profesional.
- **Quién espera una llamada:** nombre, teléfono y motivo de la lista fija, como en
  PN-11. **Nunca** lo que escribió ni el resumen (PL-12). Con «Hecho» sale de la lista.
- **Esta semana:** citas reservadas por Tiqsi, cuántas con el local cerrado y
  conversaciones atendidas.

Durante el alta enseña los pasos que faltan: ver PC-30.

**Detalles confirmados** («el resto todo ok», 23/12/2026):
- **Sin reservas desde el cierre**, el recuadro negro cuenta lo de la semana.
- **Quien no dejó teléfono** no sale en la lista: solo lo ve Mariana en su panel.
- **«Hecho» vale para los dos:** también queda resuelta en el panel de Mariana (PI-07).

**En el ordenador, una sola fila** (Mariana, 23/12/2026): del recuadro negro se ve solo la primera
fila de reservas (cuatro en una pantalla ancha, menos si es más estrecha) y el botón **«Ver todas»**, que
abre el resto; «Ver menos» lo recoge. *Ejemplo:* con 22 reservas, Aurora ve cuatro y llega a sus citas de
hoy sin bajar tanto. Antes salían seis, en dos filas, y el botón decía «Ver las 22».

**Las tres tarjetas del ordenador · ✅ decidida por Mariana (la B) y construida en local el 23/12/2026.**
- **Problema.** «Hoy» enseñaba todas las citas y se alargaba; a la derecha quedaba un hueco vacío. *Ejemplo:*
  con 12 citas, Aurora bajaba por 11 que ya habían pasado hasta llegar a la siguiente.
- **Regla:** las tres cifras de la semana van en una franja a todo el ancho, debajo del recuadro negro. Después,
  «Hoy» y «Esperan tu llamada», iguales de ancho y de alto (una debajo de otra si la pantalla es estrecha).
- **«Hoy» enseña cuatro citas** alrededor de la siguiente (una de antes y las que vienen; al acabar el día, las
  últimas) y «Ver las 12 en la agenda». **«Esperan tu llamada» enseña dos** y «Ver todas» si hay más; el
  número de arriba siempre es el total.
- **Pulsar una cita de «Hoy» la abre en la Agenda** (Mariana, 23/12/2026: «se tiene que poder hacer click en cada
  una de ellas»), con su ventana ya abierta (PC-27), también en el móvil. *Ejemplo:* Aurora ve a Berta a las 18:00,
  la pulsa y desde ahí la llama o le cambia la hora. Al cerrarla, se queda en la Agenda. Si ya no está en esta
  semana, la Agenda lo dice.
- **Sin información, ninguna tarjeta desaparece** (también en el móvil): cada una dice qué saldrá ahí. La
  semana, en vez de tres ceros, dice «Esta semana, sin actividad todavía».
- **Al marcar la última llamada, confeti** (idea de Mariana, 23/12/2026): cuando «Hecho» deja la lista vacía, cae
  confeti en negro y grises, una vez, y desaparece. *Ejemplo:* Aurora llama a Carmen, la última, pulsa «Hecho» y
  sale la fiesta; si marca una y aún queda otra, no. Quien tiene quitadas las animaciones no lo ve. Sin
  mascota: ver «El Inicio, más ligero».
- **Descartadas:** **A · Lo que toca ahora** (sin citas quedaba una tarjeta grande vacía) y **C · Tres
  tarjetas iguales** (nombres y botones apretados).

**El Inicio, más ligero · ✅ decidido por Mariana el 23/12/2026** («Sí, me gusta», al verlo) y construido en local.
- **Problema.** «Queda demasiado cargado»: Tiqsi salía dos veces y cada reserva del recuadro negro llevaba cuatro
  datos. *Ejemplo:* con cuatro reservas, Aurora tenía dieciséis datos antes de llegar a sus citas de hoy.
- **Regla.**
  - **Recuadro negro:** de cada reserva, solo el nombre y el día con la hora («Ana Torres · Hoy, 12:00»), con una sola
    línea para toda la fila. **Pulsarla la abre en la Agenda**, con su ventana ya abierta y en su día, aunque sea de
    otra semana (Mariana, 23/12/2026: «acá las citas también tienen que poder clickearse»); ahí se ve el servicio. **A qué hora se hizo la reserva deja de verse en el
    portal:** solo salía aquí.
  - **Tiqsi**, algo más pequeña en ese recuadro y centrada con el titular.
  - **«Nadie espera tu llamada»:** sin Tiqsi. El teléfono, el título y la frase de siempre, centrados. Al marcar la
    última cae el confeti por detrás y la tarjeta no cambia; se quita «¡Buen trabajo!».
- **Descartada:** enseñar el servicio, o la hora en que se reservó, solo al abrir «Ver todas».

**En el móvil, más corto** (23/12/2026, por el mismo motivo): las reservas de Tiqsi se
despliegan con «Ver cuáles», «Hoy» enseña las tres próximas citas con el enlace a la Agenda, y
la semana va en una fila. «Esperan tu llamada» no se pliega: es lo urgente.

**Cómo se cuenta** (detalle de construcción, 23/12/2026):
- **La pausa del mediodía no es un cierre.** *Ejemplo:* a las 17:00, «desde que cerraste»
  sigue siendo desde ayer por la noche.
- **Mover una cita no la cuenta otra vez.** Vale el momento en que se reservó.
- **Lo reservado desde «Probar el chat» no cuenta** (PI-13): no lo pidió una clienta.
- **Cada petición de llamada sale por separado**, aunque sean de la misma persona.

**Diseño:** «Tiqsi · Portal», página «1 · Inicio», en Design. El menú es el de PC-25.

### PC-23 · Guía para quien entra por primera vez · ✅ decidida el 23/12/2026

**Problema.** Quien entra por primera vez ve un chat vacío con sugerencias. Nadie le
explica qué es cada parte ni qué viene después.
*Ejemplo:* Aurora entra, carga sus servicios y cierra. No sabe que hay una agenda,
ni dónde se cargan los festivos.
**Regla (idea de Mariana: carteles que van apareciendo y guían, 1, 2, 3).** Dos
recorridos cortos, cada uno en el momento en que sirve:
- **Al entrar por primera vez (4 carteles):** el chat (aquí cargas tu negocio
  hablando) · los botones de sugerencias · «Agente | Portal» · la lista de lo que
  falta. Termina en «Empezar el alta».
- **Al terminar el alta (5 carteles):** Agenda · Festivos y ausencias · Documentos y
  preguntas frecuentes · El chat en tu web · Google Calendar.
- Con «Siguiente», «Atrás» y «Saltar». Sale una vez por cuenta (se guarda en la
  cuenta, no en el navegador) y se repite desde el círculo de arriba a la derecha.
- Texto fijo: no gasta IA. En el móvil también, con los carteles abajo.

**Cómo se comporta en los casos raros** (detalle de construcción, 23/12/2026):
- **Cuenta como vista** al terminarla o al saltarla. Si se cierra la pestaña a mitad,
  vuelve a salir desde el principio la próxima vez.
- **Dos personas con la misma cuenta:** es una sola guía. Cuando una la termina o la
  salta, a la otra ya no le sale; la puede abrir desde el círculo.
- **Cuentas que ya existían:** no les sale la de entrada. La del final les sale solo si
  terminan el alta después de este cambio.
- **La del final no tapa el chat:** espera a que salga de la conversación en la que
  terminó el alta, para que pueda leer el mensaje de cierre.
- **Nunca las dos seguidas** en la misma visita si el alta ya estaba terminada al entrar.
- **Si lo que señala no está en pantalla,** el cartel sale igual, en el centro.
- **Que Mariana mire el negocio en su panel** no la marca: el panel no usa la cuenta
  del cliente.

**La guía con el diseño nuevo · ✅ aprobada por Mariana el 23/12/2026** («si todo ok»;
construida en local ese día). Toma el aspecto de PC-28 y los carteles se adaptan al menú de PC-25:
- **Al entrar (4):** el chat, donde Tiqsi se presenta · las sugerencias · el menú (en lugar de
  «Agente | Portal») · lo que falta del alta.
- **Al terminar el alta (4 en vez de 5):** Agenda · Festivos y ausencias · Lo que sabe Tiqsi ·
  El chat en tu web y Google Calendar. *Ejemplo:* en la Configuración de PC-26 el chat y
  Google están en la misma tarjeta, y serían dos carteles señalando lo mismo.
- **Habla Tiqsi**, en primera persona. *Ejemplo:* «Hola, soy Tiqsi. Cuéntame aquí cómo es tu
  negocio».
- Se repite desde el nombre del negocio, abajo a la izquierda (en el móvil, desde el menú).
  En el móvil, el cartel del menú señala la hamburguesa (PC-25). Lo demás no cambia.
- **Diseño:** «Tiqsi · Portal», en Design, página «6 · Guía».

**La guía empieza en Inicio · ✅ pedido por Mariana el 23/12/2026** («he visto que la guía no sé por qué
comienza en el menú desde asistente en vez desde el inicio»; construido en local ese día). Cambia el orden de arriba:
- **Problema.** La primera vez se abría el Asistente y los tres primeros carteles estaban ahí. *Ejemplo:* Aurora
  entraba y lo primero encendido en el menú era la tercera opción.
- **Al entrar (4):** se abre Inicio, con Inicio marcado · los cinco pasos y «Completar» · el menú · el Asistente, donde
  termina con «Empezar el alta». Se quita el de las sugerencias: «Completar» ya hace eso.
- **Al terminar el alta (5):** se añade delante el de **Inicio**, que en ese momento cambia por completo; luego, Agenda y
  los tres de Configuración.
- **Dónde deja:** saltarla o terminarla deja en la pantalla que se estaba viendo; «Empezar el alta» abre la
  conversación. Recargar a mitad la vuelve a empezar, en Inicio.
- **Pasa por todo el menú** (Mariana, 23/12/2026: «no entiendo por qué de inicio pasa a asistente en vez de pasar por agenda
  y no pasa por la configuración»; construido en local). La de entrada son ahora **5**: Inicio · los cinco pasos · Agenda ·
  Asistente · Configuración, donde termina con «Empezar el alta». Cada cartel abre su pantalla, y se quita el que señalaba el
  menú.
- **El cartel del Asistente, con el alta sin terminar,** dice (texto de Mariana, 29/12/2026): «Cuéntame cómo es tu negocio, como
  en cualquier chat, y yo voy cargando la información en la sección de Configuración.» El resumen antes de guardar (PC-03) sigue.
- **La del final también pasa por el Asistente** (Mariana, 29/12/2026: «la guía no pasa por asistente y debería pasar por
  asistente»; construido en local ese día). Son **6**: Inicio · Agenda · Asistente · los tres de Configuración. Así, la
  primera vez, con el alta a medias y recién terminada se pasa por las cuatro opciones del menú. *Ejemplo:* Aurora termina el
  alta y el tercer cartel le señala la caja del Asistente: «Pídeme aquí cualquier cambio». El texto lo propuso Claude Code;
  Mariana lo puede cambiar. Pasar por ahí no crea un chat ni gasta IA. Cuándo sale cada guía no cambia.
- **Tiqsi** no va dibujada en el cartel: ya sale en el recuadro negro que señala (PC-29, una por pantalla).
- **Las demás veces no cambia PC-25:** durante el alta se entra por el Asistente.

### PC-22 · Tope del chat del portal · ✅ decidida el 23/11/2026

**Decidido (Mariana, 23/11/2026): «me parece perfecto»**, tal como se proponía. Se construye con la Fase 5 (tarea 5.5b).

*Mariana, 23/11/2026, al decidir PB-07: «como este no es el chat para el
cliente final, es el chat del portal, ¿cómo gestiono yo mi gasto, el gasto
de ellos? No quiero que se pongan a hablar con el chat porque se copan y que
yo lo esté pagando todo».*

**Cómo gasta hoy.** El chat del portal lo paga MAZZMKT y no tiene límite
(PC-14). Cada mensaje cuesta **unos 4–5 céntimos de dólar** (medido en las
pruebas del 20–21/11/2026): la IA relee el guion, lo cargado y la
conversación de ese chat. Un **alta completa**, alrededor de **1 US$**. Una
foto, 1–2 céntimos más; un PDF de 10 páginas, 10–20 (PC-21). Lo que ya lo
frena: el chat **solo habla del portal** (PC-20: a lo demás dice «Disculpa,
no he comprendido») y cada tema va en un chat nuevo (PC-17), que empieza
corto.

**Propuesta:**

1. **Un tope al mes solo para el chat del portal**, aparte del de las
   clientas (el de las clientas no se toca: es su recepcionista). De serie,
   **5 US$ al mes por negocio**, unos 100 mensajes: da para hacer el alta
   entera el primer mes y para muchos cambios después. **Es un ajuste por
   negocio**: lo cambias tú desde tu panel (más a quien paga más, por
   ejemplo).
2. **Al 80 %**, te llega un aviso en tu panel, como el del tope de las
   clientas.
3. **Al llegar al tope**, el chat del portal deja de contestar hasta el mes
   siguiente con un mensaje amable: «Este mes ya has usado todo el asistente
   incluido. Puedes seguir cambiando todo a mano en Configuración, o
   escribirnos y te lo ampliamos.» **Configuración a mano sigue funcionando
   siempre**, y su recepcionista sigue atendiendo a las clientas.
4. **El cliente no ve euros ni porcentajes** (como PC-09): solo el aviso
   cuando llega.
5. En tu **Consumo** ves lo que lleva cada negocio en el chat del portal,
   aparte de lo de las clientas.

*Ejemplo:* Estética Aurora hace el alta en noviembre (≈ 1 US$) y pide 20
cambios (≈ 1 US$): le quedan 3 US$ del mes. Una clínica que charla sin parar
llega a los 100 mensajes el día 12: el chat se pausa hasta el 1 de diciembre;
tú lo ves en el panel y decides si se lo amplías.

### PD-07 · Nombre del producto · ✅ decidida el 15/12/2026

**Decisión (Mariana, 15/12/2026): «el nombre es Tiqsi».** En quechua,
*tiqsi* es origen, fundamento, «echar los cimientos». Sustituye a Ayni, que
se había elegido el 25/11/2026 en la estrategia de MAZZMKT (D-30); la web de
MAZZMKT ya lo llama Tiqsi desde el 25/11.

- **Qué cambia en el producto:** nada todavía. La clienta sigue viendo solo
  la marca del negocio (PW-01). Si algún día se pone un «Funciona con Tiqsi»
  al pie del widget, se decide aparte.
- **Pendiente antes de usarlo en público a lo grande:** consultar las marcas
  registradas (OEPM y TMview, clases 9, 35 y 42).

### PD-13 · Qué se guarda y qué se borra · ✅ decidida el 13/11/2026

Sale de PD-11 (el RGPD). Mariana lo decidió el 13/11/2026 con una idea clara
suya: *"lo que tiene que guardarse siempre es la base de nombres, teléfono y
email, para que el chat pueda identificar si no es su primera visita"*. Eso
cambia lo que yo había propuesto, y es mejor.

**Se guarda siempre, sin caducidad:**

- **La ficha de la clienta** (nombre, teléfono y, con PW-18, email). Es la
  **base de clientas del negocio**, su activo. Y es lo que hace que el agente
  pueda decir "la última vez te atendió Lucía" (PR-06) en vez de tratarla como
  nueva cada vez.
- **Las citas.** Son la agenda del negocio; su historial es suyo.

**Se borra a los 6 meses** (Mariana lo volvió a confirmar el 13/11/2026, al
preguntar para qué se borra: el historial de la clienta no se toca, lo que
caduca es el texto del chat)**:**

- **El texto del chat** (`messages`: lo que escribió la clienta y lo que
  contestó el agente). Las quejas salen en días o semanas, no en seis meses, y
  son datos de salud: cuanto menos tiempo, menos riesgo.
- **La conversación en sí no se borra**, y **sigue ligada a su clienta**: así
  el panel puede decir "esta clienta ha escrito 4 veces" aunque el texto ya no
  esté. (Antes propuse desligarla; con la ficha guardada para siempre, eso no
  protegía nada y perdía información.)
- **El consumo no se toca:** vive en otra tabla, sin ningún dato personal y sin
  depender de las conversaciones. Borrar el chat no afecta a lo que se gasta ni
  a lo que se factura.

**Si una clienta pide que la borren** (derecho de supresión): se borra **su
ficha** (nombre, teléfono, email) y sus citas quedan como "clienta borrada",
para no agujerear la agenda del negocio.

**Lo que esto no resuelve, y hay que tener en cuenta:**

- **Las copias de seguridad.** Supabase guarda copias; una fila borrada sigue
  en la copia hasta que esa copia se rota. En el anexo de RGPD se dice que el
  borrado llega a las copias en unos días, no al instante.
- **La misma persona con otro teléfono es otra clienta.** La ficha se busca por
  teléfono (PA-02); el email es un campo, no una segunda forma de buscarla. Si
  vuelve con otro número, saldrá como nueva.

**Construido el 13/11/2026.** Dos funciones en Postgres
(`app.borrar_conversaciones_vencidas`, `app.borrar_clienta`) y un comando,
`npm run borrado`, que sin `--si` solo dice qué se borraría. El borrado es un
delete de verdad. **Lo que falta:** que corra **solo** (una tarea diaria);
mientras tanto lo lanza Mariana desde la Terminal, porque poner un cron de
Vercel toca lo publicado y necesita su visto bueno.

*Sigue abierto de PD-11:* si se filtran teléfonos y emails antes de mandar el
texto al modelo. Mi propuesta: **no filtrar** (el agente necesita el teléfono
para reservar y lo sensible va en texto libre, que no se puede filtrar) y a
cambio pedirle a Anthropic un acuerdo de **retención cero**.

### PA-16 · Ver, cancelar o mover desde el chat: con código al email · ✅ decidida el 13/11/2026

Lo encontré el 13/11/2026: hasta ahora bastaba **el teléfono y un nombre** para
que el agente enseñara las próximas citas de esa persona —con su tratamiento—
y las cancelara. Quien conociera el teléfono de otra, se enteraba.

**Decisión (Mariana, 13/11/2026):** *"en algún momento tiene que poner el
código de verificación recibido al email, sino no puede cancelar"*.

- **Reservar no cambia:** se pide nombre y email (PA-17), sin código. Pedir un
  código antes de dar la primera cita espantaría a la mitad.
- **Ver, cancelar o mover una cita que ya existe, desde el chat, sí:** el
  agente manda un **código al email de la ficha** y no enseña nada hasta que la
  clienta lo escribe. "Te he mandado un código a tu correo; dime los seis
  dígitos y te lo gestiono."
- **Desde el enlace del email no hace falta código:** ese enlace ya es la
  prueba de que tiene acceso al correo (es el mismo enlace de PW-15, con su
  token). Quien quiera cancelar en dos clics, lo hace desde ahí.
- **Reconocerla sí se puede sin código.** Si vuelve y da su email, el agente
  puede saludarla y proponerle la misma profesional (PR-06): eso no cuenta
  nada que un desconocido pueda aprovechar.

**Cómo tiene que ser el código,** para que no sea un adorno: seis dígitos,
válido **10 minutos**, **un solo uso**, **tres intentos** y en la base solo su
hash (SHA-256), como ya se guardan los tokens del widget y del enlace.

### PA-17 · La clienta se identifica por su email · ✅ decidida el 13/11/2026

**Decisión (Mariana, 13/11/2026):** *"quiero eliminar lo del SMS en lo posible,
que la ficha se busque por email; el teléfono tenemos que tenerlo para
llamarla en caso de que no se presente... la recepcionista del sitio tiene
dónde contactarse"*.

Cambia PA-02 y PA-11: hasta hoy la clienta **era** su teléfono.

- **La ficha se busca por email.** Es lo que la identifica y a donde van la
  confirmación (PW-18) y los códigos (PA-16).
- **El teléfono se sigue guardando**, pero para el negocio: llamar si no se
  presenta, avisar de un imprevisto del mismo día. No identifica.
- **El SMS queda apagado.** Solo se enciende si un negocio concreto lo pide, y
  entonces toca el papeleo del Registro de alias (PW-07).

**Los tres detalles, decididos por Mariana el 13/11/2026:**

1. **El agente repite el email para confirmarlo** antes de guardarlo, porque
   sin un correo bueno no llega ni la confirmación ni el código: *"te
   confirmo: maria.lopez@gmail.com, ¿es correcto?"*. Además se comprueba el
   formato. Si aun así está mal, **la cita vale**: para eso está el teléfono.
2. **El teléfono se pide justo después del email**, con el motivo delante y
   con las palabras de Mariana: *"y un móvil, por si el centro necesita
   avisarte alguna eventualidad y/o cambio de tu cita"*. Así no suena a
   formulario: nombre y email para reservar, y el teléfono a continuación.
3. **Una clienta sin email reserva igual**, con su teléfono y su nombre, y su
   ficha se queda sin correo. Esa clienta **no puede cancelar ni cambiar por
   el chat** —no hay a donde mandarle el código— y **tiene que llamar al
   local**; el agente se lo dice claro al reservar y cuando lo intente. En la
   base, la ficha se busca por email cuando lo hay y por teléfono cuando no.
   **Cambiado el 09/12/2026 por PN-07:** el email pasa a ser obligatorio;
   sin email no se reserva (se construye en la Fase 6).

*Sigue abierto, sin prisa:* la misma persona con dos emails son dos fichas,
como antes con dos teléfonos. Unir fichas desde el panel, más adelante.

**Qué arrastra este cambio** (revisado el 13/11/2026, para que no se quede
nada a medias):

- **PA-02, PA-09 y PA-11** quedan reescritas: la clienta es su email, no su
  teléfono, y la confirmación va por correo.
- **PW-09 y PW-10** (avisar al mover y al cancelar) pasan de SMS a email.
- **La cita a mano del panel** (PI-14) pide hoy teléfono y nombre y avisa de
  que "le llegará un SMS": tiene que pedir también el email y decir email.
- **La página de la cita** (PW-15) no cambia: su enlace ya es la prueba.
- **Los recordatorios** de la Fase 6 nacerán por email. Si algún negocio los
  quiere por SMS, se enciende para él con su papeleo (PW-07).

**Construida el 13/11/2026** (rama `email-y-codigo`, con PA-16 y PW-18):
migración `20261113120000_email_y_codigo`, aplicada también en la nube el 13/11/2026 (email único por negocio; el
teléfono, único solo entre las fichas sin email; los códigos con su hash),
`identificar_cliente` por email (una ficha antigua sin email que da su email
lo recibe), las herramientas `enviar_codigo` y `verificar_codigo`, que ver,
cancelar o mover lo exijan en el código, el prompt, la cita a mano del panel
con email y los tests. Detalle de implementación: sin el código, si pide una
hora en que ya tiene cita (PR-08), el agente le dice que ya tiene una cita a
esa hora pero **no cuál** (eso solo con el código).


---

## La base de conocimiento (Fase 5) · ✅ DECIDIDAS el 23/11/2026

Propuestas del 23/11/2026, al escribir el spec (`_specs/fase-5-conocimiento.md`).
**Mariana decidió el 23/11/2026 PB-02 a PB-09** (PB-09: la A, sin proveedor
nuevo; PB-04, con su propia regla: ante una contradicción, **se pregunta cuál
es el valor correcto**) y, después de reescribirla dos veces, **PB-01: un
solo valor siempre**, también cuando la configuración cambia después.
**Las nueve están decididas**: la fase se puede construir. Donde decía «la
ficha» (no se entendía), ahora dice **«la configuración»**: lo que el negocio
tiene en *Configuración*.

Al decidir PB-07, Mariana preguntó cómo controlar lo que gasta el **chat del
portal**, que paga MAZZMKT: de ahí sale **PC-22** (✅ decidida el 23/11/2026, en la
sección del portal).

| # | Tema | Propuesta | ¿Ajuste por negocio? | Decidido |
|---|---|---|---|---|
| PB-01 | Un solo valor, siempre | Al subir, PB-04 deja **un solo valor**: si gana el del documento, cambia la configuración; si gana el de la configuración, **se corrige también lo que el agente lee del documento**. Si **después** cambias un precio en Configuración y un documento dice el viejo, el agente dice el nuevo y en Documentos se avisa de que ese documento quedó viejo | No | ✅ decidida 23/11/2026 |
| PB-02 | Qué se puede subir | **PDF** (también escaneados), **fotos** (folletos, carteles) y **texto escrito** en el portal. Word y webs, más adelante | No | ✅ decidida 23/11/2026 |
| PB-03 | Dónde se sube | **Configuración → Documentos**, en el portal y en el panel interno (la misma pantalla, PC-05), y desde el **chat del portal** con el «+», con confirmación (PC-03, PC-21) | No | ✅ decidida 23/11/2026 |
| PB-04 | Al subir, si el documento contradice la configuración | **Se le dice al negocio y se le pregunta cuál es el valor correcto**: si es el del documento, se cambia la configuración (con su «sí»); si es el de la configuración, se queda. Además ve el título, una línea de qué trata y las páginas que no se pudieron leer | No | ✅ decidida 23/11/2026 |
| PB-05 | Cómo contesta el agente con un documento | Con lo que dice el documento, en sus palabras, **sin inventar ni completar**. **Sin consejo médico ni promesas de resultados**. Si no está, lo dice y ofrece pasar con una persona (PA-05) | No | ✅ decidida 23/11/2026 |
| PB-06 | Límites | Hasta **20 documentos** y unas **100 páginas** por negocio; cada PDF, hasta **4 MB** | No (de serie para todos) | ✅ decidida 23/11/2026 |
| PB-07 | Quién paga | **Preparar** un documento al subirlo: MAZZMKT, fuera del tope (como PC-14). **Buscar** cuando pregunta una clienta: dentro del tope del negocio | No | ✅ decidida 23/11/2026 (y abre PC-22) |
| PB-08 | Datos de personas | «No subas datos de tus clientas». Un documento con datos de personas **no se guarda** y se avisa | No | ✅ decidida 23/11/2026 (el RGPD sigue abierto, PD-11) |
| PB-09 | Cómo busca el agente | **La A:** sin proveedor nuevo, búsqueda de texto en español en nuestra base. Si en las pruebas no encuentra bien, se propone pasar a la B (*embeddings* con Voyage AI) | No | ✅ decidida 23/11/2026: la A |

### PB-01 · Un solo valor, siempre · ✅ decidida el 23/11/2026

**Decidido (Mariana, 23/11/2026): «PB-01 sí»**, tal como queda abajo.

*Mariana, 23/11/2026: «sigo sin entender el 01. Si le pasan un documento que
cambia el precio, se aplica el 04 […] entonces va a haber un valor siempre,
no hay dos».* Tiene razón: **al subir, PB-04 deja un solo valor**. La
explicación anterior lo complicaba. Lo que queda de PB-01 son dos cosas:

**1. Al subir, cuando gana el valor de la configuración.** Si el negocio dice
«el bueno es 60 €» (lo de su configuración), el PDF sigue diciendo 55 €. Como
no guardamos el archivo, solo su texto (PB-04), **se corrige también ese
texto**: donde el agente leería «55 €», lee «60 €». Así, en todo el sistema
hay un solo precio.

**2. Después, cuando cambias la configuración.** El único momento en que un
documento puede volver a decir otra cosa. *Ejemplo:* la carta se subió en
noviembre con la limpieza facial a 60 €. En marzo la subes a 65 € en
*Configuración → Servicios*. La carta sigue diciendo 60 €.
- **El agente dice 65 €**: lo que está en Configuración es siempre lo que
  vale.
- En **Documentos**, esa carta muestra un aviso: «Este documento tiene un
  precio que ya no es el de tu configuración (limpieza facial: 60 € → 65 €)»,
  con «Corregirlo» (se corrige su texto, como en el punto 1) o «Reemplazar»
  (subir la carta nueva).

En resumen: **siempre hay un solo valor, el de Configuración**; los
documentos sirven para todo lo que no está ahí (cómo es un tratamiento, los
cuidados, qué incluye un bono).

### PB-02 · Qué se puede subir · ✅ decidida el 23/11/2026

- **PDF**, también los escaneados (se leen como una foto).
- **Fotos**: un folleto, un cartel, la carta colgada en la recepción.
- **Texto escrito** directamente en el portal, para quien no tiene nada en
  papel («Después del láser: no tomar el sol en 15 días…»).

Word, Excel y páginas web, **más adelante**, si alguien los pide (leer la web
del negocio es PC-07). Casi todo el mundo puede guardar un Word como PDF.

### PB-03 · Dónde se sube · ✅ decidida el 23/11/2026

*Mariana, 23/11/2026: «se puede subir desde Configuración o desde el chat con el más».*

- En **Configuración → Documentos**, una sección más del portal. Tú la ves y
  la tocas igual desde tu panel (un solo sitio para los datos, PC-05). Vacía,
  ofrece «Pídeselo al agente» (PC-19).
- Desde el **chat del portal**, con el «+» (PC-21): «esta es mi carta de
  tratamientos, que el agente la sepa». El chat enseña el resumen y pregunta
  «¿está todo bien?»: **no se guarda sin que diga que sí** (PC-03).

Cada documento se puede **renombrar**, **reemplazar** (por la versión nueva) y
**borrar**. Borrar o reemplazar cambia lo que sabe el agente **al momento**.

### PB-04 · Al subir, si el documento contradice la configuración · ✅ decidida el 23/11/2026

*Mariana, 23/11/2026: «si el cliente le está pasando un documento que se
contradice con lo de la configuración, el recepcionista le tiene que decir
que hay una contradicción, cuál es el valor correcto».* Se lee como una
**pregunta al negocio**: es él quien sabe cuál es su precio de verdad.

- **Desde el chat del portal** (con el «+»), el chat lo dice y pregunta:
  *«Tu carta dice que la limpieza facial cuesta 55 €, pero en tu
  configuración está a 60 €. ¿Cuál es el correcto?»*
  - «55» → enseña el cambio y pregunta «¿está todo bien?»; con su «sí», cambia
    el precio en Servicios (PC-03).
  - «60» → se queda así, y se corrige lo que el agente lee del documento
    (PB-01): un solo precio.
- **Desde Configuración → Documentos** (a mano, sin chat), la misma pregunta
  sale en un recuadro con un botón por valor: **«Es 60 € (lo de mi
  configuración)»** o **«Es 55 € (lo del documento): cámbialo»**. Cambiar
  pide confirmación, como cualquier cambio de la configuración.
- Se pregunta por lo que el agente usa con las clientas: **precios,
  duraciones, horarios y datos del local** (dirección, teléfono). Un
  tratamiento que el documento explica pero que no está en Servicios **no es
  una contradicción**: el agente lo puede explicar pero no reservar, y se le
  sugiere al negocio darlo de alta.
- Hasta que contesta, el documento ya vale para todo lo demás, y en lo que
  choca el agente usa lo de Configuración (PB-01).
- ✅ **Decidida el 24/11/2026: un precio oculto sigue oculto.**
  Si en Configuración un servicio **no tiene precio** o tiene el precio
  **oculto** («se confirma en el local»), un documento no puede saltárselo: el
  agente no dice el precio del documento y se le pregunta al negocio como
  cualquier otra contradicción («Tu carta dice 55 €, y en tu configuración
  esa limpieza no tiene precio. ¿Cuál es el correcto?»). Si elige el del
  documento, el servicio pasa a tener ese precio, visible. *Por qué:* el
  precio oculto es una decisión del negocio (`precio_visible`, maestro §5) y un folleto viejo no
  debería deshacerla sin que lo sepa. Mariana la aceptó tal como se proponía
  («ok con todo lo que me toca», 24/11/2026); ya estaba construida así.

Además, en la lista de Documentos cada uno lleva:

- el **título** (lo propone la IA y se puede cambiar): «Carta de tratamientos
  2026»;
- **una línea de qué trata**: «Precios y descripción de 18 tratamientos
  faciales y corporales»;
- **cuándo se subió**;
- y, si hace falta, «No se pudo leer la página 4».

No se guarda el archivo original, solo su texto. Para cambiarlo, «Reemplazar»
con el archivo nuevo.

### PB-05 · Cómo contesta el agente con un documento · ✅ decidida el 23/11/2026

*Mariana, 23/11/2026: «contesta con la información que le demos del negocio».* Eso es la regla; lo de abajo son sus límites, que ya valían para todo el agente (PA-05).

- Contesta **con lo que dice el documento, en sus palabras**, corto, como
  recepcionista. No manda el PDF ni dice «según la página 3».
- **No inventa ni completa.** Si el documento dice que la recuperación es de
  «unos días», no dice «tres días».
- **Sin consejo médico** (sigue PA-05): explica lo que dice el documento sobre
  un tratamiento, pero si la clienta pregunta si **le conviene a ella** («tengo
  rosácea, ¿me puedo hacer el láser?»), le ofrece hablar con el equipo.
- **Sin promesas de resultados**, aunque el folleto las haga («resultados
  desde la primera sesión»): es publicidad sanitaria.
- **Si no está en ningún sitio**, lo dice y ofrece pasar con una persona.

Ejemplo: *«¿Qué cuidados hay después del peeling?»* → *«Después del peeling
conviene no tomar el sol ni usar maquillaje durante 48 horas, e hidratar bien
la piel. Si quieres, te busco cita.»*

### PB-06 · Límites · ✅ decidida el 23/11/2026

*Mariana preguntó si cuesta más subir 20 documentos juntos que en cuatro
tandas.* **No:** lo que cuesta es leer las páginas, y cada documento se lee
**una vez** al subirlo, vaya solo o con otros. Lo que sí cambia es **por
dónde**: desde **Configuración → Documentos** se lee una vez y listo; desde
el **chat del portal**, el archivo se queda en esa conversación y la IA lo
vuelve a ver en cada mensaje siguiente de ese chat (más barato, porque va en
caché, pero suma). Por eso, al guardarlo desde el chat, el archivo **sale de
la conversación** (queda solo «guardado: Carta 2026»), y para subir muchos se
recomienda Configuración.

Hasta **20 documentos** y unas **100 páginas** en total por negocio. Cada PDF,
hasta **4 MB** (el máximo que acepta el servidor publicado en una petición,
como en el «+», PC-21). Una clínica normal tiene 3–5 documentos y menos de 30
páginas; el límite está para que nadie suba el manual entero de una máquina.
Al pasarse, un mensaje claro: «Ya tienes 20 documentos: borra alguno o
júntalos».

### PB-07 · Quién paga · ✅ decidida el 23/11/2026

Y abre **PC-22**: cómo se controla lo que gasta el chat del portal, que paga MAZZMKT.

- **Preparar un documento al subirlo** (leerlo, sacar el título, la línea de
  qué trata, las palabras de búsqueda y los avisos): unos céntimos por
  documento. **Lo paga MAZZMKT**, fuera del tope mensual, como el chat del
  portal (PC-14): es parte de dejar el negocio listo.
- **Buscar cuando pregunta una clienta**: es parte de la conversación y
  **cuenta para el tope** del negocio, como todo lo que hace el agente. Sube
  un poco lo que cuesta ese mensaje (lee unos trozos más).

### PB-08 · Datos de personas · ✅ decidida el 23/11/2026 (el RGPD sigue abierto, PD-11)

Como en el «+» (PC-21): en Documentos dice **«No subas datos de tus clientas:
solo información de tu negocio»**. Si al leer un documento aparecen datos de
personas que no son del negocio —una lista de clientas, un historial, un
consentimiento firmado—, **no se guarda** y se avisa: «Este documento tiene
datos de clientas y no lo hemos guardado». Queda pendiente de cerrar con el
RGPD (PD-11).

### PB-09 · Cómo busca el agente · ✅ decidida el 23/11/2026: la A

*Mariana, 23/11/2026: «la A, recomendado».* Sin proveedor nuevo. Si en las pruebas con la IA de verdad no encuentra lo que debería, se le propone pasar a la B antes de cerrar la fase.

Es la decisión que más cambia la fase. Dos formas:

**A · Sin proveedor nuevo (recomendada).** La búsqueda de texto en español de
nuestra propia base (Supabase). Para que «lo del bótox» encuentre «toxina
botulínica», al subir cada documento la IA apunta **las palabras con que una
clienta lo pediría** (sinónimos, cómo se dice en la calle, faltas típicas), y
cuando busca, el agente usa también sus propias palabras.
- ✅ Nada nuevo que contratar ni que configurar: ni cuenta, ni clave.
- ✅ Las preguntas de las clientas no salen hacia otro proveedor más (hoy solo
  las ve Anthropic). Mejor para el RGPD (PD-11).
- ✅ Una clínica tiene pocas páginas: buscar en el texto alcanza.
- ⚠️ Si una clienta lo pregunta de una forma muy rara, puede no encontrarlo.
  Lo comprobamos en las pruebas con el modelo real; si falla, se pasa a B sin
  tocar el agente (queda preparado para eso).

**B · *Embeddings* con Voyage AI**, como decía el plan original. Un servicio
que convierte cada trozo en «significado» y busca por parecido, aunque no
coincidan las palabras. Es el que recomienda Anthropic (que no tiene uno
propio).
- ✅ Encuentra mejor lo que se pregunta con otras palabras.
- ⚠️ Un proveedor más (de MongoDB, en EE. UU.), con su cuenta y su clave (la
  pones tú en `.env` y en Vercel).
- ⚠️ Recibiría las preguntas de las clientas, que pueden traer datos de salud
  («tengo rosácea…»): otro encargado de tratamiento para el RGPD.
- 💶 Casi gratis: la cuenta trae 200 millones de *tokens* gratis (una clínica
  entera son unas decenas de miles) y después son céntimos por millón.

**Decidido: la A.** La B queda preparada como plan de reserva: la búsqueda
va detrás de una pieza que se cambia sin tocar el agente.

---

## Los recordatorios (Fase 6) · ✅ decididas el 09/12/2026

Antes de cada cita, un **recordatorio por email**: solo recuerda. La cita ya
está confirmada desde que se reservó; el enlace a la página de la cita sirve
para **cancelar** si no puede ir (PN-04, decidida). El objetivo
es que falten menos: una ausencia es un hueco que el negocio ya no puede
vender. Spec: `_specs/fase-6-recordatorios.md`. **Las diez las decidió Mariana el 09/12/2026**; la PN-09 (el proveedor de email) es además la decisión que pide
PC-15 antes del primer cliente real.

| # | Tema | Propuesta | ¿Ajuste por negocio? | Decidido |
|---|---|---|---|---|
| PN-01 | Cuándo sale | **Uno** por cita, de serie **24 h antes**, pero siempre **antes de que se cierre el plazo de cancelación** (PR-07): con plazo de 24 h sale **26 h antes**. **Nunca de noche** (de 21:00 a 9:00, hora del negocio): se adelanta a las 20:00. Si la cita se reservó cuando ya tocaba mandarlo, no sale | Sí: horas antes (de serie **24**) | ✅ decidida 09/12/2026 (Mariana) |
| PN-02 | Por dónde | **Email** (PW-18). El SMS sigue apagado: se enciende para un negocio que lo pida, con su papeleo (PW-07) | Sí: recordatorios sí o no (de serie **sí**) | ✅ decidida 09/12/2026 (Mariana) |
| PN-03 | Qué dice | Día, hora, con quién, dirección, teléfono, la política de cancelación del negocio y el enlace para **cancelar** si no puede ir. **Sin el tratamiento** (PD-11) | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-04 | ¿Hay que confirmar? | **No.** El recordatorio solo recuerda: la cita está confirmada desde que se reservó. Sin botón «Confirmo que voy»; el enlace es para cancelar | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-05 | Si no hace nada | **Sigue confirmada.** No hay marca «sin confirmar» en la agenda, ni cancelación automática, ni segundo aviso | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-06 | Cancelar o cambiar | Cancelar en la misma página, con **PR-07 tal cual**. Cambiar, por el chat o llamando (PW-07) | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-07 | Citas sin email | **No hay citas sin email**: el email pasa a ser obligatorio para reservar (por el chat y a mano). Cambia lo decidido el 13/11 (PA-17, PW-18) | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-08 | «No quiero recordatorios» | En la página de la cita y al pie del email; vale para todas sus citas de ese negocio; las confirmaciones siguen llegando. Se puede deshacer | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-09 | Proveedor de email y remitente | **Resend**, desde el Marketplace de Vercel. **De serie (A):** sale con el nombre del negocio desde un dominio de MAZZMKT y las respuestas van al email del negocio («responder a»). **Si el negocio lo pide y tiene dominio propio (B):** sale desde su dominio (citas@sunegocio.com), verificado una vez. Cumple PC-15 | Sí: dominio propio (solo si lo pide) | ✅ decidida 09/12/2026 (Mariana) |
| PN-10 | Quién paga | MAZZMKT, dentro del precio (céntimos al mes). Cada email cuenta en el consumo del negocio, aparte de la IA, y no toca su tope | No | ✅ decidida 09/12/2026 (Mariana) |
| PN-11 | Avisar a la clínica cuando su recepcionista no puede terminar | Email automático a la clínica y a Mariana, con el motivo de una lista fija y sin nada del chat | ✅ decidida 23/12/2026 (Mariana), sin construir |

### PN-01 · Cuándo sale el recordatorio · ✅ decidida 09/12/2026 (Mariana)

**Propuesta.** Un recordatorio por cita, **24 horas antes** de serie (lo
cambia cada negocio: 12, 24, 48…). Con dos cuidados:

- **Que se pueda cancelar desde él.** Si el negocio tiene plazo de
  cancelación (PR-07) y el recordatorio saliera ya dentro del plazo, la
  clienta lo leería cuando ya no puede cancelar por su cuenta. Por eso sale
  **2 horas antes de que se cierre el plazo** si eso es antes: con el plazo de
  serie (24 h) sale **26 h antes**.
- **Nunca de noche.** Si toca entre las 21:00 y las 9:00 (hora del negocio),
  sale a las **20:00** de la tarde anterior.

Si la clienta reservó cuando ya tocaba mandarlo (reserva hoy para mañana),
**no sale**: acaba de recibir la confirmación.

*Ejemplo:* Estética Aurora (plazo de cancelación de 24 h). Cita el martes a
las 10:00 → el recordatorio tocaría el lunes a las 8:00, que es de noche →
sale el **domingo a las 20:00**. Cita el martes a las 17:00 → sale el
**lunes a las 15:00**.

*Por qué uno y no dos:* uno ya recupera la mayoría de los olvidos y cuesta
nada; un segundo aviso «hoy a las 10» es lo siguiente si hace falta, cuando
haya SMS.

### PN-02 · Por dónde · ✅ decidida 09/12/2026 (Mariana)

**Propuesta.** Por **email**, como ya decidiste para la confirmación
(PW-18): cuesta casi nada, lleva el enlace y no tiene el papeleo del SMS. El
SMS (que se lee antes) se enciende para el negocio que lo pida, con su
proveedor y su registro de alias en la CNMC (PW-07); no entra en esta fase.
Cada negocio puede **apagar los recordatorios** (de serie, encendidos).

### PN-03 · Qué dice · ✅ decidida 09/12/2026 (Mariana)

**Propuesta.** Corto y útil:

> **Asunto:** Recordatorio: tu cita del martes 15 a las 10:00
>
> Hola, Lucía:
>
> Te recordamos tu cita en Estética Aurora el **martes 15 de diciembre a las
> 10:00**, con Núria.
>
> Calle Mayor 12, 28013 Madrid · 910 000 000
>
> ¿No puedes venir? Cancélala aquí: [enlace]
>
> Política de cancelación: *(la del negocio, tal cual)*
>
> ¿No quieres recibir recordatorios? Dínoslo aquí: [enlace]

**Sin el tratamiento**: «limpieza facial» o «toxina botulínica» puede ser un
dato de salud, y el email lo pueden ver otros (PD-11). El remitente es el
nombre del negocio.

### PN-04 · ¿Hay que confirmar? · ✅ decidida 09/12/2026 (Mariana)

**No.** El recordatorio **solo recuerda**: la cita está confirmada desde que
se reservó, y no se le pide a la clienta que vuelva a confirmar. No hay botón
«Confirmo que voy». El enlace del email lleva a la página de su cita (PW-07),
donde puede **cancelar** si no puede ir (PN-06).

*La propuesta era otra* (un botón «Confirmo que voy» con una ✓ en la
agenda). Mariana: «es un recordatorio, solo debería cliquear si quiere
cancelar o modificar su cita, no para confirmar».

### PN-05 · Si no hace nada · ✅ decidida 09/12/2026 (Mariana)

**Sigue confirmada**, como cualquier cita. No hay marca «sin confirmar» en la
agenda (no hay nada que confirmar, PN-04), ni se cancela sola, ni se manda un
segundo aviso. La agenda no cambia en esta fase.

### PN-06 · Cancelar o cambiar desde el recordatorio · ✅ decidida 09/12/2026 (Mariana)

**Propuesta.** **Cancelar**, en la misma página, con las reglas de siempre
(PR-07): en modo «solo informar» se cancela recordando la política; en modo
«bloquear», dentro del plazo no se cancela y se da el teléfono del local.
**Cambiar** la cita, por el chat de su web o llamando, como hoy (PW-07). Al
cancelar desde la página no se manda otro email (ya lo está viendo, PW-10).

### PN-07 · Siempre con email · ✅ decidida 09/12/2026 (Mariana)

**Toda cita lleva email.** Sin email no se reserva: ni por el chat (el agente
lo pide y, si la clienta no lo quiere dar, no cierra la cita y le da el
teléfono del local) ni a mano desde la agenda (el campo es obligatorio). Así
toda clienta recibe su confirmación y su recordatorio, y puede cancelar
desde el enlace.

**Cambia lo decidido el 13/11/2026** (PA-17, punto 3, y PW-18): hasta ahora
«una clienta sin email reserva igual». Las fichas que ya existen sin email se
quedan como están (sin recordatorio); el email se pide en su próxima
reserva. *La propuesta era otra:* aceptar citas sin email y marcarlas en la
agenda.

### PN-08 · «No quiero recibir recordatorios» · ✅ decidida 09/12/2026 (Mariana)

Al pie del recordatorio y en la página de la cita: «No quiero
recibir recordatorios». Vale para **todas sus citas de ese negocio** (no de
otros negocios). Las **confirmaciones** de cita siguen llegando: son parte
del servicio que pidió. Se puede deshacer desde la misma página.

### PN-09 · El proveedor de email y el remitente · ✅ decidida 09/12/2026 (Mariana) (es la decisión de PC-15)

**Propuesta: Resend**, instalado desde el **Marketplace de Vercel**
(`resend/resend-email`): la clave se pone sola en el proyecto de Vercel y
en `.env` la pones tú. Gratis hasta **3.000 emails al mes** (como mucho 100 al
día); después, 20 US$ al mes por 50.000. Los emails salen como **«Estética Aurora <citas@…>»** desde un
dominio de MAZZMKT que se verifica **una vez** para todos los negocios (tres
registros DNS: SPF, DKIM y DMARC), para que no caigan en spam.

**Pregunta de Mariana (09/12/2026):** ¿puede salir cada email **desde el
email de cada negocio** y no desde MAZZMKT? Opciones:

- **A · Desde nuestro dominio, con el nombre del negocio y «responder a» su
  email.** La clienta ve «Estética Aurora» y, si contesta, la respuesta le
  llega al negocio. El negocio no configura nada. Es lo que hacen casi todas
  las plataformas de reservas.
- **B · Desde el dominio propio del negocio** (citas@esteticaaurora.com). Se
  puede, si el negocio tiene dominio propio: alguien con acceso a su dominio
  añade tres registros DNS, una vez por negocio. Resend gratis admite **un**
  dominio; el plan Pro (20 US$/mes) admite 10, y más con planes mayores.
  No sirve con un Gmail o un Hotmail: esos no dejan mandar en su nombre.
- **C · Desde el buzón del negocio** (conectar su Gmail u Outlook). Posible,
  pero frágil: límites de envío, permisos que caducan y riesgo de que su
  cuenta quede marcada. No se recomienda.

**Decidido (Mariana, 09/12/2026): A de serie y B para el negocio que lo
pida** y tenga dominio propio. Así nadie depende de configurar nada para
empezar, y quien quiera su propio remitente lo tiene. Con varios negocios en
B hace falta el plan Pro de Resend (20 US$/mes, 10 dominios): se avisa a
Mariana antes de contratarlo.

La alternativa, **Amazon SES**, es aún más barata (0,10 US$ por mil) pero
pide más configuración y salir del entorno sandbox con una solicitud a
Amazon. Para nuestro volumen, Resend es más sencillo.

Con esto también **llegan de verdad** las confirmaciones, las cancelaciones
y los códigos del portal que hoy solo se escriben en los registros: se cumple
PC-15.

### PN-10 · Quién paga y cómo se cuenta · ✅ decidida 09/12/2026 (Mariana)

**Propuesta.** Lo paga **MAZZMKT** dentro del precio: con Resend gratis hasta
3.000 emails al mes, un negocio con 300 citas al mes manda unos 600 emails
(confirmación y recordatorio). Cada email enviado se apunta en el
**consumo** del negocio, aparte de la IA, para ver cuántos manda cada uno; no
cuenta para el tope de la IA (PW-04).

### PN-11 · Avisar a la clínica cuando su recepcionista no puede terminar · ✅ decidida 23/12/2026 (Mariana), sin construir

**Problema.** Cuando el agente no puede seguir, le dice a la clienta «he pasado tu
consulta al equipo» y le da el teléfono. Pero a la clínica **no le llega nada**: la
derivación solo se ve en el panel de Mariana (PI-07 dejó los emails para más
adelante) y el portal no la enseña.
*Ejemplo:* María quiere reservar, el sistema falla y llama a Aurora. Aurora no
sabe de qué le habla y escribe a Mariana, que tampoco lo sabía.
**Pedido por Mariana:** que el aviso les llegue solo, por email, a la clínica y a
ella; sin tareas manuales y sin compartir datos sensibles leídos de la base.
**Decidido.**
- **Cuándo:** cada vez que el agente pasa algo al equipo (falló el sistema, pide
  una persona, queja, cambio fuera de plazo, pregunta que no sabe o de salud). No
  cuando no hay hueco y se le ofrecen otras horas: eso es lo normal.
- **A la clínica:** el motivo, de una lista fija («No se pudo terminar la reserva
  por un fallo del sistema»), la hora, y el nombre y el teléfono de la clienta si
  los dio, para que la llamen.
- **A Mariana:** el mismo aviso sin nombre ni teléfono, con el enlace a su panel.
- **Nunca** lo que escribió la clienta, el resumen del agente ni el tratamiento.
**Alternativa descartada.** Avisar solo de los fallos del sistema: menos emails, pero la
clínica seguiría sin enterarse de quien pide hablar con ella.

---

## Google Calendar (Fase 7) · ✅ DECIDIDAS el 15/12/2026

Spec del 15/12/2026 (`_specs/fase-7-google-calendar.md`). Mariana adelanta la
fase (antes esperaba a que un cliente que paga la pidiera). El mismo día
decide PG-01 a PG-09, y cambia una: **si se borra una cita en Google, se
cancela en Tiqsi** (PG-06). De ahí sale PG-10 (mover una cita desde Google),
que también decide, con su cambio: **si cambian la duración en Google, cambia
la duración de la cita**. **Todas decididas: se puede construir.**

| # | Tema | Decisión o propuesta | ¿Ajuste por negocio? | Decidido |
|---|---|---|---|---|
| PG-01 | En qué dirección va | **De Tiqsi a Google**: todo lo que pasa en Tiqsi se copia en Google. **De Google a Tiqsi, solo borrar (PG-06) y mover o cambiar la duración (PG-10)**: crear una entrada en Google no crea una cita. Con la opción de bloquear huecos con lo ocupado en Google (PG-05) | No | ✅ decidida 15/12/2026 (ampliada el mismo día con PG-06) |
| PG-02 | Qué dice cada cita en Google | **«Tiqsi - Núria: Limpieza facial»**: la profesional y el servicio. **Sin el nombre de la clienta** | No | ✅ decidida 15/12/2026 |
| PG-03 | Cuántos calendarios | **Uno para todo el local** | No | ✅ decidida 15/12/2026 |
| PG-04 | Quién conecta y qué calendario | El negocio, desde su portal, con su cuenta de Google. Tiqsi **crea un calendario nuevo** («Citas · Estética Aurora») en esa cuenta. Tú ves el estado y puedes desconectar | No | ✅ decidida 15/12/2026 |
| PG-05 | Bloquear huecos con lo ocupado en Google | Encendido, lo «ocupado» del calendario principal de la cuenta conectada **deja de ofrecerse** a las clientas, para todo el local. Lo «disponible» y lo de todo el día no bloquea | Sí (de serie: **apagado**) | ✅ decidida 15/12/2026 |
| PG-06 | Si alguien borra la cita en Google | **Se cancela también en Tiqsi**, como si la cancelara el negocio desde su portal: la clienta recibe el email de cancelación y el hueco queda libre. Borrar el calendario entero o desconectar **no** cancela nada | No | ✅ decidida 15/12/2026 (Mariana cambió la propuesta) |
| PG-07 | Qué se copia al conectar | Las citas **futuras** confirmadas; las pasadas, no | No | ✅ decidida 15/12/2026 |
| PG-08 | Si falla o se desconecta | Las citas siguen igual y se reintenta solo; aviso en el portal y en tu panel. Al desconectar, el calendario de Tiqsi **se queda** en su Google y deja de actualizarse | No | ✅ decidida 15/12/2026 |
| PG-09 | Qué va en la descripción | El título es el de PG-02. En la descripción, la duración, «Reservada con Tiqsi», qué pasa si se borra o se mueve (PG-06, PG-10) y el enlace a la agenda del portal. **Ningún dato de la clienta** | No | ✅ decidida 15/12/2026 |
| PG-10 | Si alguien mueve la cita o le cambia la duración en Google | **Cambia también en Tiqsi** si la hora o la duración nuevas caben (horario, festivos, otras citas). La clienta **siempre** recibe un email de **«Tu cita ha cambiado»**: «ahora es el … a las …» si cambió la hora (texto del 22/12/2026), «ahora termina a las …» si solo cambió la duración. Si no cabe, la entrada **vuelve a como estaba** y el portal avisa por qué. Cambiar el título no cambia la cita | No | ✅ decidida 15/12/2026 |
| PG-11 | El negocio sabe que cambiar en Google avisa a la clienta | Cada entrada de Google lo dice en su descripción: **«Si la borras, la cita se cancela; si la mueves o cambias su duración, cambia si cabe. En los dos casos se avisa a la clienta.»** Y el portal lo explica al conectar | No | ✅ decidida 15/12/2026 |

### PG-01 · En qué dirección va · ✅ decidida el 15/12/2026 (ampliada el mismo día)

**Ampliada (Mariana, 15/12/2026, al decidir PG-06):** *«si borran en Google
debería borrarse también en Tiqsi; si me piden integración es porque ese
calendar es el que suelen utilizar».* Queda así: **todo lo que pasa en Tiqsi
se copia en Google**, y **de Google a Tiqsi vuelven dos cosas: borrar una
cita (PG-06) y moverla (PG-10)**. Crear una entrada a mano en Google no crea
ninguna cita: para eso está el portal (o el chat). Lo de abajo es la
decisión de primera hora, que esto amplía.


**Decisión (Mariana, 15/12/2026): «ok tu recomendación».** Las citas van **de
Tiqsi a Google**. La agenda de verdad sigue siendo la de Tiqsi (los huecos,
las reglas, que no se pisen dos citas); Google es un espejo para verlas en el
móvil. **Lo que se mueva o se borre en Google no cambia la cita**: las citas
se cambian en Tiqsi (chat, portal o panel). Queda la opción de que lo ocupado
en Google bloquee huecos (PG-05).

*Por qué:* si Google también pudiera cambiar citas, un toque sin querer en el
móvil movería la cita de una clienta sin avisarla. Con el espejo, todo cambio
pasa por las reglas y los emails de siempre.

### PG-02 · Qué dice cada cita en Google · ✅ decidida el 15/12/2026

**Decisión (Mariana, 15/12/2026):** el título es **«Tiqsi - [profesional]:
[servicio]»**, por ejemplo **«Tiqsi - Núria: Limpieza facial»**. **Sin el
nombre de la clienta.**

*Por el RGPD (PD-11):* sin la clienta, la entrada no dice quién va a hacerse
qué, así que en Google no quedan datos de salud de nadie. Quién es la clienta
se ve en el portal (la descripción lleva el enlace, PG-09).

### PG-03 · Cuántos calendarios · ✅ decidida el 15/12/2026

**Decisión (Mariana, 15/12/2026): uno para todo el local.** Todas las citas
de todas las profesionales en el mismo calendario; el título dice de quién es
cada una (PG-02). Un calendario por profesional, más adelante si alguien lo
pide.

### PG-04 · Quién conecta y qué calendario · ✅ decidida el 15/12/2026

**Decidido (Mariana, 15/12/2026): «el resto ok»**, tal como se proponía.

- **Conecta el negocio**, en *Configuración → Google Calendar* del portal, con
  su cuenta de Google y el botón «Conectar Google Calendar». Google le pide
  permiso; nosotros pedimos **solo lo necesario**.
- **Tiqsi crea un calendario nuevo** en esa cuenta, «Citas · Estética Aurora»,
  en vez de escribir en el calendario personal de la dueña. Así no se mezcla
  con lo suyo, se puede **compartir con el equipo** desde Google y, si un día
  deja Tiqsi, lo borra de un clic.
- **Tú**, en tu panel, ves si cada negocio está conectado, desde cuándo y el
  último error, y puedes desconectarlo.

### PG-05 · Bloquear huecos con lo ocupado en Google · ✅ decidida el 15/12/2026

**Decidido (Mariana, 15/12/2026)**, tal como se proponía.

Un ajuste de cada negocio, **de serie apagado**. Encendido:

- Lo que la cuenta conectada tenga **ocupado** en su calendario principal
  («Médico de 10 a 12») **deja de ofrecerse a las clientas**, para todo el
  local (es un calendario del local, PG-03).
- Lo marcado como **«disponible»** en Google y los eventos **de todo el día**
  («Cumpleaños de Olga») **no bloquean**.
- En la agenda visual del portal, esas horas salen **sombreadas** («ocupado
  en Google»), sin el título (puede ser algo personal).
- Una cita **ya reservada no se anula** si después aparece algo ocupado en
  Google encima: se avisa en el portal.

*Ejemplo:* Estética Aurora lo enciende. La dueña apunta en su Google «Médico
· 10:00–12:00» el jueves. Una clienta pide el jueves por la mañana: el agente
le ofrece a partir de las 12:00.

### PG-06 · Si alguien borra la cita en Google · ✅ decidida el 15/12/2026

*Mariana, 15/12/2026, al leer la propuesta («la cita no cambia»): «no sé cómo
gestionar esto… yo creo que si borran en Google debería borrarse también en
Tiqsi; si me piden integración es porque ese calendar es el que suelen
utilizar».* La propuesta queda descartada; manda lo que ella dice.

- **Borrar la entrada de una cita en Google la cancela en Tiqsi**, igual que
  si el negocio la cancelara desde su portal: **la clienta recibe el email de
  cancelación**, el hueco queda libre para otras y su recordatorio ya no
  sale. El plazo de cancelación de la clienta (PR-07) no se aplica: cancela
  el negocio.
- En la agenda del portal y en tu panel, la cita queda marcada **«cancelada
  desde Google Calendar»**, para saber de dónde vino.
- **Borrar el calendario entero** «Citas · …» o **desconectar** Google **no
  cancela nada**: es una desconexión (PG-08), no una cancelación en masa.
- La descripción de cada entrada lo avisa (PG-09): «Si borras esta entrada,
  la cita se cancela y se avisa a la clienta».
- **Protección contra borrados en masa** (✅ Mariana, 15/12/2026: «ok»): si
  se borran **más de 5 citas en pocos minutos** (por ejemplo, alguien vació
  el calendario a mano), no se cancelan solas: se paran y el portal pregunta
  «¿Cancelar estas 8 citas y avisar a las clientas?». Mientras no contesta,
  las citas siguen en pie.

*Ejemplo:* la dueña de Estética Aurora borra en su móvil «Tiqsi - Núria:
Limpieza facial» del jueves a las 10:00. En menos de un minuto la cita está
cancelada en Tiqsi, la clienta recibe el email y las 10:00 del jueves vuelven
a ofrecerse.

### PG-10 · Si alguien mueve la cita o le cambia la duración en Google · ✅ decidida el 15/12/2026

Apareció al decidir PG-06 (15/12/2026): si borrar en Google vale, mover
también. **Decidido (Mariana, 15/12/2026): «ok con PG-10», con un cambio:**
*«si cambian la duración, se tiene que cambiar la duración de la cita en
Tiqsi, obvio».*

- **Mover** (arrastrar a otra hora u otro día): **la cita se mueve en Tiqsi**
  siempre que la hora nueva sea **un hueco válido** para esa profesional (su
  horario, festivos, ausencias, margen, que no se pise con otra cita). La
  clienta recibe un email (PW-09): **«Tu cita ha cambiado: ahora es el … a las
  …»**. Hasta el 22/12/2026 decía «está confirmada» con la hora nueva.
- **Cambiar la duración** (estirar o acortar la entrada): **la cita pasa a
  durar eso en Tiqsi**, siempre que la duración nueva quepa (que no se pise
  con la siguiente cita de esa profesional ni pase del cierre). El servicio
  no cambia, ni su duración de serie: solo esa cita. La hora de la siguiente
  cita y los huecos libres se recalculan con la duración nueva.
- **La clienta se entera siempre** (Mariana, 15/12/2026: «se tiene que
  avisar»). Si solo cambia la duración, recibe un email de **«tu cita ha
  cambiado»** con la hora de fin nueva y el archivo del calendario
  actualizado: para ella sí cambia (sale más tarde o antes) y, sin él, su
  calendario seguiría con la hora de fin vieja. Si cambian la hora y la
  duración, sale «ahora es el … a las …», con la hora de fin.
- **Si no cabe** (Núria no trabaja esa tarde, ya tiene otra cita, se pasa
  del cierre), **la entrada vuelve a como estaba** en Google y el portal
  avisa por qué: «No se pudo alargar la cita de Núria del jueves 10:00 hasta
  las 11:30: a las 11:00 tiene otra cita».
- Cambiar en Google el **título** o la **descripción** no cambia la cita: se
  vuelve a escribir como estaba. Para cambiar de servicio o de profesional,
  se hace en Tiqsi (PR-05).

### PG-07 · Qué se copia al conectar · ✅ decidida el 15/12/2026

Al conectar se copian las **citas futuras confirmadas**. Las pasadas no
(solo llenarían el calendario). Las canceladas, nunca.

### PG-08 · Si falla o se desconecta · ✅ decidida el 15/12/2026

- Si Google no responde, **la cita se guarda igual** en Tiqsi y la copia se
  **reintenta sola** (la tarea programada de cada 15 minutos).
- Si el permiso deja de valer (lo retiró, cambió la contraseña de Google), se
  marca **desconectado** y se avisa en el portal («Vuelve a conectar Google
  Calendar») y en tu panel. Al reconectar se copian las futuras que faltan.
- Si el negocio **desconecta a propósito**, el calendario «Citas · …» **se
  queda** en su Google con lo que tenía y deja de actualizarse. Lo borra él
  si quiere.

### PG-09 · Qué va en la descripción de cada entrada · ✅ decidida el 15/12/2026

**Decidido (Mariana, 15/12/2026):** el título es el que ya había dicho
(PG-02, «Tiqsi - Núria: Limpieza facial») y la descripción, la propuesta,
ajustada a PG-06:

- la duración;
- «Reservada con Tiqsi»;
- «Si borras esta entrada, la cita se cancela y se avisa a la clienta» (PG-06)
  y «Si la mueves o cambias su duración, la cita cambia si cabe y se avisa a
  la clienta» (PG-10), para que el negocio sepa que no es solo su agenda;
- el **enlace a la agenda del portal**, para ver la cita completa (allí sí
  está la clienta, con su cuenta del portal);
- **ningún dato de la clienta**: ni nombre, ni email, ni teléfono (PG-02,
  PD-11).

### PG-11 · El negocio sabe que cambiar en Google avisa a la clienta · ✅ decidida el 15/12/2026

**Decisión (Mariana, 15/12/2026): «agrégalo como regla de negocio».** Como
borrar, mover o cambiar la duración en Google cambia la cita de verdad y le
llega un email a la clienta (PG-06, PG-10), **nadie del negocio puede tocar
una entrada pensando que es solo su agenda**:

- **En cada entrada de Google**, la descripción lo dice (PG-09): «Si la
  borras, la cita se cancela; si la mueves o cambias su duración, cambia si
  cabe. En los dos casos se avisa a la clienta.»
- **Al conectar**, el portal lo explica antes del botón de Google, y lo
  repite en *Configuración → Google Calendar* mientras está conectado.
- Así el negocio decide a conciencia: si quiere apuntar algo suyo, lo hace en
  su calendario personal, no en «Citas · …».

## Al construir Google Calendar (Fase 7) · DECIDIDAS

Aparecieron el 21/12/2026 al construir la fase. **Están construidas como se
proponen** (para poder probar la fase entera). **Mariana las decidió todas
el 21/12/2026, tal cual se proponían** (PG-12 y PG-13 primero, PG-14 a PG-18
después), así que no hubo que cambiar código.

| # | Tema | Propuesta | ¿Ajuste por negocio? | Estado |
|---|---|---|---|---|
| PG-12 | Mover una cita desde la agenda | **Arrastrándola** (PC-27, 23/12/2026; antes, con «Mover la cita») en la agenda del portal y del panel: otro día u otra hora, con la misma profesional y el mismo servicio. Igual que una cita a mano (sin rejilla ni antelación, pero nunca fuera de horario, en festivo ni pisando otra). La clienta recibe el email «Tu cita ha cambiado: ahora es el … a las …» | No | ✅ Decidida (21/12/2026) |
| PG-13 | Los borrados en masa, en detalle | «Pocos minutos» son **10 minutos**. Si el negocio contesta **«No»**, las entradas **vuelven a aparecer en Google** y las citas siguen en pie | Hoy no: igual para todos. Si un negocio lo pide, se vuelve ajuste por negocio | ✅ Decidida (21/12/2026) |
| PG-14 | Qué bloquea lo ocupado en Google (PG-05) | Solo lo que **reserva la clienta** (el chat). El negocio puede cargar o mover una cita a mano encima, desde la agenda o desde Google: es su agenda y sabe lo que hace | No | ✅ Decidida (21/12/2026) |
| PG-15 | Qué cuenta como «de todo el día» (PG-05) | Lo que en Google va de las 00:00 a las 00:00 (uno o varios días enteros) no bloquea. Si la dueña apunta «Vacaciones» de 00:00 a 23:59 a mano, sí bloquea | No | ✅ Decidida (21/12/2026) |
| PG-16 | Al reprogramar se conserva la duración de la cita | Si una cita se alargó en Google y luego la clienta la cambia de hora por el chat, **sigue durando lo que duraba**, no vuelve a la duración del servicio | No | ✅ Decidida (21/12/2026) |
| PG-17 | Duración mínima desde Google | Acortar una entrada en Google por debajo de **5 minutos** no cambia la cita: la entrada vuelve como estaba y el portal lo dice | No | ✅ Decidida (21/12/2026) |
| PG-18 | Qué permiso se pide al conectar | Los dos de una vez: **el calendario que crea Tiqsi** y **ver cuándo está ocupado** el principal (sin títulos), aunque PG-05 esté apagado. Así encenderlo luego no pide volver a conectar | No | ✅ Decidida (21/12/2026) |

### PG-12 · Mover una cita desde la agenda · ✅ decidida (21/12/2026)

Hasta la Fase 7, desde la agenda del portal solo se podía **cancelar** una
cita. Con Google, mover una entrada mueve la cita (PG-10), así que el negocio
podía mover desde Google pero no desde su propio portal. **Propuesta:** el
mismo «mover» en la agenda, por la misma función que usa Google. Mismas
reglas que una cita a mano (PI-14).

*Ejemplo:* la dueña pincha la cita de las 12:30 del martes, «Mover la cita»,
elige las 13:00 y «Moverla aquí». La clienta recibe «Tu cita ha cambiado» y la
entrada de Google se mueve sola.

**Desde el 23/12/2026 (PC-27)** se mueve arrastrándola en el calendario, y estirando su borde de abajo cambia
lo que dura. Las reglas y el email son los mismos. También se edita al pincharla.

### PG-13 a PG-18 · los detalles · ✅ decididas (21/12/2026)

- **PG-13 (✅ decidida, 21/12/2026).** Diez minutos dejan pasar a quien borra
  dos o tres citas seguidas a mano y paran a quien vacía el calendario. «No»
  devuelve las entradas a Google porque, si no, Google y Tiqsi quedarían
  distintos para siempre. Mariana: «dependerá del negocio, pero en principio
  ok así»: los mismos 10 minutos y 5 borrados para todos; si un negocio
  necesita otra cosa, se convierte en ajuste por negocio (no se construye
  hasta que alguien lo pida).
- **PG-14 (✅ decidida, 21/12/2026: «que la deje»).** PG-05 nació para que el agente no ofrezca horas en las que la
  dueña no está. Una cita a mano la pone el propio negocio. En la agenda lo
  ocupado sale rayado, así que lo ve antes de cargarla.
- **PG-15 (✅ decidida, 21/12/2026).** Google guarda «todo el día» de dos formas. Las dos se leen igual
  (de 00:00 a 00:00), así que es la única forma fiable de reconocerlo.
  Mariana: **lo que bloquea un día entero es lo que se carga en Tiqsi**
  (Festivos y ausencias), no lo que se apunta en Google como «Todo el día».
- **PG-16 (✅ decidida, 21/12/2026).** Antes de la Fase 7 una cita duraba siempre lo de su servicio;
  ahora puede durar otra cosa (PG-10). Si al moverla volviera a la duración
  del servicio, se desharía en silencio lo que cambió el negocio.
- **PG-17 (✅ decidida, 21/12/2026).** Una cita de 0 o 1 minutos es casi seguro un error al arrastrar.
- **PG-18 (✅ decidida, 21/12/2026).** Pedir el segundo permiso más tarde obligaría a pasar otra vez
  por la pantalla de Google, y el negocio podría no entender por qué.

### Dos textos que salieron al probar con Google de verdad · ✅ decididos (22/12/2026)

- **El negocio mueve una cita** (desde Google, su portal o el panel; PG-10 y
  PG-12): la clienta recibe **«Tu cita ha cambiado: ahora es el … a las …»**,
  también en el asunto. Con «está confirmada» podía no ver que la hora es
  otra. Si la mueve ella misma por el chat, sigue «está confirmada»: el cambio
  lo pidió ella.
- **PG-19 · El permiso de Google caduca** (más de 15 minutos en su pantalla):
  el portal dice **«Tardaste demasiado en Google; vuelve a pulsar Conectar.»**
  en vez de «No se ha podido conectar». No se conecta ni se guarda nada.

---

## Protección de datos (RGPD, PD-11) · ✅ DECIDIDAS el 23/12/2026

**Quién es quién.** La clínica es la **responsable** de los datos de sus
clientas. Nosotros los tratamos por encargo suyo: somos el **encargado**. Los
proveedores que usamos (Supabase, Vercel, Anthropic, Resend, Google) son
**subencargados**. De ese reparto sale todo lo demás.

**Decididas por Mariana el 23/12/2026** («todas ok»), tal como se propusieron.
**Construidas en local el 23/12/2026** (PL-01, 03, 05, 06, 07, 09, 10, 11, 12 y
14; las demás son contratos, papeles y forma de trabajar): spec en
`_specs/fase-rgpd-proteccion-de-datos.md`. En la nube, cuando Mariana dé el visto
bueno.
Son reglas de producto, no asesoría legal: antes de la primera clínica real las
revisa un abogado de protección de datos, y si él pide algo distinto, se cambian.

| # | Tema | Decisión | Estado |
|---|---|---|---|
| PL-01 | Contrato con cada clínica | Sin contrato de encargado firmado, el negocio no se activa | ✅ 23/12/2026 |
| PL-02 | Plan de Vercel | Pasar a **Pro** antes de la primera clínica real | ✅ 23/12/2026 |
| PL-03 | Datos de salud en el chat | No pedirlos y avisarlo en la línea fija del chat | ✅ 23/12/2026 |
| PL-04 | Proveedores fuera de Europa | Seguir con los actuales, con la lista en el contrato, y pedir a Anthropic retención cero | ✅ 23/12/2026 |
| PL-05 | Quién lee las conversaciones | Mariana puede, y queda registrado qué abrió y cuándo; la clínica puede verlo | ✅ 23/12/2026 |
| PL-06 | Borrar de verdad | Borrado diario automático, y que incluya los emails enviados | ✅ 23/12/2026 |
| PL-07 | Política de privacidad de la clínica | Le damos el texto para añadir a la suya; sin enlace, no se activa | ✅ 23/12/2026 |
| PL-08 | Evaluación de impacto | Preparamos una base común y cada clínica la adapta y la aprueba | ✅ 23/12/2026 |
| PL-09 | Mirar la base directamente | Con clínicas reales, solo ante una incidencia concreta, y queda en el mismo registro | ✅ 23/12/2026 |
| PL-10 | Borrar a una clienta con citas por venir | El portal avisa; si se confirma, se cancelan con su email y luego se borran sus datos | ✅ 23/12/2026 |
| PL-11 | Si no sale el email de cancelación al borrar | La cita se cancela, pero los datos no se borran hasta que la clínica la avise y vuelva a pulsar «Borrar» | ✅ 23/12/2026 |
| PL-12 | La lista «Derivaciones» del panel | Enseña solo el motivo; el resumen se lee al abrir la conversación, que queda apuntada | ✅ 23/12/2026 |
| PL-13 | Soporte a las clínicas | Escriben al email de soporte; se mira, y Mariana revisa y manda la respuesta. Nada automático | ✅ 23/12/2026 |
| PL-14 | El motivo que ve la clínica al leer un chat desde la base | Se elige de una lista fija, sin texto libre | ✅ 23/12/2026 |

### Qué se guarda y quién lo recibe hoy (comprobado el 22/12/2026)

| Proveedor | Qué recibe | Dónde | Contrato de datos |
|---|---|---|---|
| Supabase | Todo: fichas, citas, chats, emails enviados, documentos | Base en Frankfurt; soporte y registros pueden salir de la UE | Forma parte de sus condiciones |
| Vercel | Lo que pasa por el servidor (no se guarda ahí) | Se ejecuta en Frankfurt | **Solo en Pro y Enterprise; estamos en Hobby** |
| Anthropic | El texto del chat y lo que consultan las herramientas; las fotos y documentos del portal | Sin opción de procesar solo en la UE | Incluido en sus condiciones comerciales. No entrena con ello. Lo borra en 30 días como máximo, con excepciones |
| Resend | Nombre, email, día y hora, profesional y clínica. **Sin el tratamiento** | Estados Unidos | Incluido en toda cuenta |
| Google Calendar | Profesional y servicio, **sin la clienta**. Solo si el negocio lo conecta | La cuenta de Google del propio negocio | Por revisar con el abogado |

### PL-01 · Contrato con cada clínica · ✅ decidida el 23/12/2026

**Problema.** El art. 28 del RGPD obliga a un contrato entre la clínica y quien
trata sus datos. Hoy no existe.
*Ejemplo:* Estética Aurora activa el chat sin firmarlo y una clienta reclama.
Responden las dos: Aurora por no pedirlo y nosotros por no tenerlo.
**Decidido.** Un modelo único. Dice qué datos tratamos y para qué, la lista de
proveedores (y que avisamos antes de cambiar uno), las medidas de seguridad,
que avisamos de una fuga en **24 horas** desde que la conocemos (la clínica
tiene 72 para notificarla), y que al irse le entregamos sus datos y los
borramos a los **30 días**. En el panel, una casilla con la fecha de firma: sin
ella no se puede activar.
**Alternativa descartada.** Llevarlo a mano, sin que el panel lo bloquee: menos trabajo,
pero un olvido no lo frena nada.
**Falta saber:** quién firma por nuestra parte, porque la empresa todavía no
está dada de alta (maestro §12).

### PL-02 · Plan de Vercel · ✅ decidida el 23/12/2026

**Problema.** Las condiciones del plan gratuito (Hobby), el que tenemos, dicen
tres cosas: solo uso **personal o no comercial**; Vercel puede usar el
contenido para **entrenar IA** y compartirlo con terceros; y su contrato de
datos **solo cubre Pro y Enterprise**.
*Ejemplo:* Aurora pregunta «¿tenéis contrato con todos vuestros proveedores?» y
hoy la respuesta es no.
**Decidido.** Pasar a Pro antes de la primera clínica real, y revisar entonces
el ajuste de entrenamiento con IA. Cuesta del orden de 20–25 US$ al mes (se
confirma al contratar). Se suma a Supabase Pro.
**Alternativa descartada.** Mover el servidor a otro proveedor: más trabajo y sin ventaja
clara. Quedarse en Hobby con un cliente no es una opción.

### PL-03 · Datos de salud en el chat · ✅ decidida el 23/12/2026

**Problema.** Los datos de salud tienen protección especial (art. 9). El agente
no los pide, pero la clienta puede contarlos. Y «al escribir aceptas nuestra
política» difícilmente vale como consentimiento **explícito**.
*Ejemplo:* «Estoy embarazada, ¿puedo hacerme el láser?». El agente no aconseja,
pero la frase queda guardada 6 meses.
**Decidido.** Cambiar la línea fija (PW-02) por: *«Chat atendido por
inteligencia artificial. No cuentes aquí datos de salud. Más información en
nuestra política de privacidad.»* Y que el agente no pregunte nunca por salud.
**Alternativa descartada.** Una casilla obligatoria antes de escribir. Es más explícita,
pero frena a quien solo quiere una hora. Si el abogado la pide, se pone.
**Para el abogado:** con qué base legal trata la clínica esos datos.

### PL-04 · Proveedores fuera de Europa · ✅ decidida el 23/12/2026

**Problema.** Anthropic no ofrece procesar solo en Europa y Resend guarda en
Estados Unidos. Se puede hacer, con cláusulas tipo de la UE en sus contratos,
pero hay que decirlo.
*Ejemplo:* la clienta escribe en la web de Aurora, en Barcelona, y el texto
puede procesarse en Estados Unidos.
**Decidido.** Seguir con ellos, ponerlos en el contrato y en el aviso, y pedir
a Anthropic la **retención cero** (no guardar los chats; la conceden ellos,
caso por caso). No se filtran teléfonos ni emails: el agente los necesita para
reservar y lo sensible va en texto libre.
**Alternativa descartada.** Usar Claude a través de otra nube con centros en Europa. Hay
que estudiar precio, modelos y contrato; solo si una clínica o el abogado lo
exige.

### PL-05 · Quién lee las conversaciones · ✅ decidida el 23/12/2026

**Problema.** Mariana puede leer desde el panel los chats de todos los
negocios, y no queda rastro.
*Ejemplo:* una clienta de Aurora pregunta «¿quién ha leído lo que escribí?». Hoy
nadie puede contestar.
**Decidido.** Mantener el acceso, para dar soporte, y **apuntar cada
conversación abierta**: quién, cuál y cuándo. El registro se guarda un año, no
se puede editar desde el panel y la clínica lo ve en su portal.
**Alternativa descartada.** Que la clínica tenga que autorizar cada acceso, por ejemplo
durante 24 horas. Protege más, pero retrasa el soporte cuando algo falla.

### PL-06 · Borrar de verdad · ✅ decidida el 23/12/2026

**Problema.** Dos huecos. El borrado de los 6 meses (PD-13) **no corre solo**:
hay que lanzarlo a mano. Y al borrar a una clienta, su nombre y su email
**siguen en los emails enviados** que guardamos (comprobado en local el
22/12/2026); con los SMS, apagados, pasaría lo mismo con el teléfono.
Lo mismo pasa con el **resumen que se pasa al equipo** al derivar («salud: está
embarazada y pregunta por el láser»): tampoco caduca ni se borra (visto el
23/12/2026). Entra en esta misma regla.
*Ejemplo:* María pide que la borren, le decimos que sí, y «Hola, María» sigue
en la base.
**Decidido.** Borrado automático **cada noche**. El texto de los emails y SMS
caduca también a los **6 meses**, y borrar a una clienta los borra al momento.
Queda constancia de cuándo se hizo, sin datos de ella. Y dos botones en el
portal, para que la clínica no dependa de nosotros: **«Descargar sus datos»** y
**«Borrar a esta clienta»**.
**Alternativa descartada.** Hacer lo automático ahora y dejar los botones para cuando haya
varios clientes; mientras tanto, lo pide la clínica y se hace con el comando.

### PL-07 · Política de privacidad de la clínica · ✅ decidida el 23/12/2026

**Problema.** El chat enlaza a la política de la clínica, pero el enlace es
**opcional**, y seguramente esa política no habla del chat ni de la IA.
*Ejemplo:* la de Aurora es de 2021 y solo menciona el formulario de contacto.
**Decidido.** Darle un texto listo para pegar: qué recoge el chat, para qué,
cuánto se guarda, qué proveedores lo ven, que contesta una IA y cómo pedir el
borrado. Y sin enlace, el negocio **no se activa** (se suma a PI-03).
**Alternativa descartada.** Alojar nosotros una página de privacidad por negocio. Es más
cómodo para la clínica, pero el texto es responsabilidad suya y tendría que
aprobarlo igual.

### PL-08 · Evaluación de impacto · ✅ decidida el 23/12/2026

**Problema.** La AEPD pide evaluación de impacto en la mayoría de los casos que
cumplen **dos o más** criterios de su lista. Aquí parecen cumplirse al menos
dos: datos de salud y uso innovador de tecnología. Le toca a la clínica, que no
sabrá hacerla.
*Ejemplo:* el delegado de protección de datos de una clínica dental la pide
antes de firmar, y la venta se para.
**Decidido.** Una base común, ya rellenada con lo que hace Tiqsi, que revisa el
abogado una vez. Cada clínica la adapta y la aprueba.
**Alternativa descartada.** Hacerla solo cuando una clínica la pida: se ahorra trabajo
ahora, pero puede retrasar la primera venta.

### PL-10 · Borrar a una clienta que tiene citas por venir · ✅ decidida el 23/12/2026

**Problema.** Al borrarla se van su nombre, su email y su teléfono. Si tiene una
cita el jueves, la profesional vería «clienta borrada» y nadie podría avisarla.
*Ejemplo:* María pide el borrado el lunes y tiene una limpieza el jueves a las 11.
**Decidido.** El portal **avisa antes** con sus citas por venir («María tiene
una cita el jueves a las 11. Si la borras, se cancelará»), para que la clínica
pueda parar y preguntarle. Si confirma, **las cancela primero**: María recibe el email de cancelación, el hueco queda libre y
después se borran sus datos.
**Alternativa descartada.** No dejar borrarla hasta que pase la cita o la cancele la
clínica: evita cancelar algo que María quería mantener, pero retrasa el borrado.

**Cuándo se borra a alguien:** cuando ella lo pide, o si la clínica cargó una
ficha por error. Nunca por llevar tiempo sin venir, faltar o cancelar (PD-13).

### PL-11 · Si no sale el email de cancelación al borrar · ✅ decidida el 23/12/2026

**Problema.** PL-10 cancela las citas y avisa por email antes de borrar. Si ese
email falla y se borra igual, ya nadie puede avisar a la clienta.
*Ejemplo:* María tiene cita el jueves; el email no sale, se borra su teléfono y
el jueves está en la puerta.
**Decidido.** La cita queda cancelada, pero **sus datos no se borran todavía**.
El portal lo dice, la clínica la llama y vuelve a pulsar «Borrar».
**Alternativa descartada.** Borrarla igual y decirle a la clínica que el email no
salió: se borra antes, pero ya no tendría su teléfono.

### PL-12 · La lista «Derivaciones» del panel · ✅ decidida el 23/12/2026

**Problema.** Abrir una conversación queda apuntado (PL-05), pero la lista
«Derivaciones» del panel de Mariana enseña el resumen de cada consulta sin abrir
nada. Puede llevar datos de salud y no deja rastro.
*Ejemplo:* Mariana lee en la lista que María pregunta por su medicación, y en el
portal de Aurora no aparece nada.
**Decidido.** La lista enseña **solo el motivo** («Pregunta de salud») y de quién
es. El resumen se lee al abrir la conversación, que sí queda apuntada.
**Alternativa descartada.** Apuntar cada vez que se abre la lista: deja rastro, pero
llena el registro de la clínica de entradas que no dicen nada.

### PL-13 · Soporte a las clínicas · ✅ decidida el 23/12/2026

**Problema.** Cuando una clínica tiene una duda, a veces hay que mirar la base
para contestarle, y lo que se encuentra puede llevar datos de más o estar mal
explicado.
*Ejemplo:* Aurora escribe porque a María no le dejó reservar.
**Decidido.** La clínica escribe al **email de soporte de MAZZMKT**. Se mira qué
pasó, y **Mariana revisa y manda la respuesta**. Ni el sistema ni Claude Code
mandan a la clínica, por su cuenta, nada de lo que se vio en la base.

### PL-14 · El motivo que ve la clínica al leer un chat desde la base · ✅ decidida el 23/12/2026

**Problema.** Por PL-09, al leer un chat desde la base queda una línea en el
portal de la clínica: quién, cuándo y el motivo. Sale en cuanto se lee, y el
motivo es una frase escrita que Mariana no ha visto antes (PL-13).
*Ejemplo:* Aurora abre su portal y lee «fallo al reservar» antes de que Mariana
le haya contestado.
**Decidido (Mariana no quiere pasos manuales).** El motivo
se elige de una **lista fija** («Fallo al reservar», «Fallo al cambiar o cancelar»,
«Respuesta incorrecta», «Consulta de la clínica»). No se puede escribir texto
libre, así que no puede llevar datos de la clienta y nadie tiene que revisarlo.
**Alternativa descartada.** Mariana aprueba cada frase antes de que se lea el chat: más
control, pero es un paso a mano cada vez.

### PL-09 · Mirar la base directamente · ✅ decidida el 23/12/2026

**Problema.** El registro de PL-05 apunta lo que se abre desde el panel. Pero
las conversaciones también se pueden leer **directamente en la base de la
nube**: es lo que hace Claude Code cuando Mariana le pide «mira qué pasó con
esta clienta». Eso no dejaría rastro, y el texto pasa además por la cuenta de
Claude Code, que no es la del chat.
*Ejemplo:* Aurora ve en su portal que nadie abrió el chat de María, y no es
verdad: se leyó por el otro camino.
**Decidido.** Con clínicas reales, solo ante una incidencia concreta que pida
Mariana; la consulta se apunta en el mismo registro y tapa nombre, teléfono y
email. Los negocios de prueba siguen como hasta ahora.
**Alternativa descartada.** Prohibirlo del todo con clínicas reales y mirar solo por el
panel: más limpio, pero investigar un fallo sería más lento.

**Fuentes (consultadas el 22/12/2026):**
[condiciones de Vercel](https://vercel.com/legal/terms) ·
[contrato de datos de Vercel](https://vercel.com/legal/dpa) ·
[retención en la API de Anthropic](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) ·
[dónde procesa Anthropic](https://platform.claude.com/docs/en/manage-claude/data-residency) ·
[condiciones comerciales de Anthropic](https://www.anthropic.com/legal/commercial-terms) ·
[Resend y el RGPD](https://resend.com/security/gdpr) ·
[Supabase y el RGPD](https://supabase.com/docs/guides/security/gdpr-compliance) ·
[lista de la AEPD sobre evaluación de impacto](https://www.aepd.es/documento/listas-dpia-es-35-4.pdf) ·
[directrices europeas sobre responsable y encargado](https://www.edpb.europa.eu/system/files/documents/2023-10/edpb_guidelines_202007_controllerprocessor_final_es.pdf)

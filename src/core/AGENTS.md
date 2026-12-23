# src/core/ — el núcleo del agente

**El mismo código para todos los negocios.** Lo que cambia entre negocios
llega como datos (`BusinessConfig`, de `src/config/business.ts`). Si una tarea
te pide escribir aquí algo propio de un negocio, la tarea está mal planteada:
es configuración (una columna en `businesses`) o un párrafo del prompt que se
elige según un ajuste.

| Archivo | Qué hace |
|---|---|
| `agent.ts` | `runAgentTurn`: el loop de tool use, historial, límites, derivar. Punto de entrada único del núcleo |
| `prompt.ts` | `buildSystemPrompt` (determinista, cacheado) y `contextoDelTurno` (fecha, hora y clienta, en cada turno) |
| `tools/` | Las herramientas: definición (lo que ve el modelo) + ejecución (lo que hace el código) |
| `guardrails.ts` | Límites del loop, respuestas fijas, limpieza del texto para la clienta |
| `time.ts` | La **única** conversión hora local ↔ UTC |
| `phone.ts` | Teléfonos a `+34…` |
| `costes.ts` | Precios de la API (US$) y coste de una llamada |

## Reglas que no se rompen

1. **Tool use manual** (D-44), no el tool runner del SDK: el loop guarda cada
   vuelta, aplica límites y corta al derivar.
2. **Historial solo-añadir** (D-45): se reenvía el `content` de cada respuesta
   tal cual, con los bloques `thinking`. Nunca se reescribe ni se reordena un
   mensaje ya guardado. Las respuestas fijas se guardan con `mensajes: []`
   (en el log, fuera del historial de la API).
3. **System prompt determinista.** La misma configuración → el mismo texto,
   byte a byte (es el prefijo cacheado). Nada de fecha, hora ni datos de la
   clienta en él: eso va en `contextoDelTurno`, un mensaje `system` detrás del
   de la clienta (D-46). Las listas, siempre en el mismo orden.
4. **Lo que no se puede saltar, en el código** (D-50), no solo en el prompt:
   PA-08 (solo sus citas, `tools/common.ts → citaDeLaClienta`), PA-16 (ver,
   cancelar o mover solo con el código del email, `tools/common.ts →
   exigirCodigo`; el código, sus intentos y su caducidad en `db/codigos.ts`),
   PA-17 (la clienta es su email, `tools/clientes.ts`), PN-07 (sin email no
   se reserva: `identificar_cliente` lo exige y `crear_reserva` lo vuelve a
   mirar para una ficha antigua sin email, motivo `falta_email`), PR-07 bloquear, PA-06 (tras derivar no se escribe), PB-01 (la configuración manda sobre
   un documento: `buscar_en_conocimiento` recibe los trozos ya con sus precios, `src/conocimiento/buscar.ts`), precios ocultos (se descartan
   al cargar la configuración), límites de vueltas y tokens.
5. **El modelo nunca ve UTC ni ids de base que no necesita.** Las herramientas
   reciben y devuelven hora local (`fecha`, `hora`, `dia` legible).
6. **Errores del SDK por clase**, nunca por texto. `stop_reason` se mira antes
   de leer la respuesta.
7. **Modelo y esfuerzo no se cambian en el código**: son `AGENT_MODEL` y
   `AGENT_EFFORT` (decisión de coste de Mariana). Los límites, `AGENT_MAX_*`.
8. **El núcleo no conoce el canal.** Si un canal necesita algo (p. ej. el
   `externalId` del widget), entra como parámetro opcional de `runAgentTurn`,
   con el cambio mínimo.
9. **La respuesta del turno es todo el texto del turno** (D-103): lo que el
   modelo escribe junto a una llamada a herramienta también es para la
   clienta y se junta, en orden, con el texto final. No lo filtres.

## La base de conocimiento (Fase 5)

`buscar_en_conocimiento` (`tools/conocimiento.ts`) **solo se le da al modelo si
el negocio tiene documentos** (`toolsDe(config)`): un negocio sin documentos
tiene el mismo prefijo de siempre. El prompt (`documentosDelNegocio`) dice
qué documentos hay (título y de qué trata) y cuándo buscar: cuando la
respuesta no está en "Datos del negocio" ni en las preguntas frecuentes
(PB-01, PB-05). La búsqueda la pone `AgentDeps.buscador` (de serie, la de
texto, PB-09 la A; D-96). El núcleo no lee, ni parte, ni compara documentos:
eso es de [`src/conocimiento/`](../conocimiento/AGENTS.md).

## Añadir o cambiar una herramienta

Cada herramienta es un `AgentTool` (`tools/types.ts`):

```ts
export const miHerramienta: AgentTool = {
  name: 'mi_herramienta',          // snake_case, en español
  escribe: true,                   // true si cambia agenda o clienta → bloqueada tras derivar (PA-06)
  definition(config) { … },        // strict: true, additionalProperties: false, nombres con enum (D-49)
  async run(input, ctx) { … },     // devuelve ok({...}) o fallo({ motivo, mensaje, alternativas? })
};
```

1. Un archivo en `tools/` (o junto a sus parientes), registrada en
   `tools/index.ts → TOOLS` (se ordenan por nombre: no rompas el orden).
2. `definition` construida **solo** con la configuración: servicios y
   profesionales como `enum` de nombres, nunca ids.
3. `run` nunca confía en el modelo: valida la entrada, comprueba la regla y
   traduce los errores del motor con `errorDeReserva` / `motivoYMensaje`, con
   alternativas ya buscadas cuando aplica.
4. Un `motivo` nuevo es un string estable en snake_case; documentalo donde se
   explique al modelo (prompt o descripción).
5. Tests en `tests/tools.test.ts` (contra Aurora) y, si cambia el loop,
   `tests/agent.test.ts` con el modelo simulado.
6. Actualizá la lista de herramientas del `README.md` raíz y, si cambia lo que
   el agente puede hacer, `decisiones-producto.md` y el manual de Research Desk.
7. `npm run agent:eval` antes de dar por bueno el cambio.

No se declara una herramienta que todavía no hace nada (por eso
`buscar_en_conocimiento` no existe hasta la Fase 5).

## Cambiar el prompt

- Cada párrafo es una función en `prompt.ts`; los ajustes por negocio eligen
  entre párrafos ya escritos (PD-03, PR-07…).
- Texto para la clienta: español de España, de tú, sin datos inventados.
- **Días que una profesional no trabaja (PI-19):** van en "Horarios
  propios", junto a sus horas propias ("- Rodrigo, los viernes: no
  trabaja"). Lo garantiza el motor; el prompt solo lo cuenta.
  `consultar_disponibilidad` dice `la_profesional_no_esta_esos_dias` si se
  pide a esa profesional solo en días que no trabaja.
- **El día que pidió la clienta, explicado (PA-13, 11/11/2026):**
  `consultar_disponibilidad` recibe `dia_pedido` y devuelve qué pasa ese día
  (`se_puede`, `motivo`, huecos de ese día, huecos de otras profesionales) y
  la `indicacion` con la que empieza la respuesta. Lo calcula el código: el
  modelo se saltaba el día cerrado al buscar y nunca decía por qué. Nunca sale
  el motivo de una ausencia (puede ser interno). Si cambiás los motivos,
  actualizá los tests de `tests/tools.test.ts` (bloque PA-13) y los escenarios
  14 y 15 de `agent:eval`.
- **Cómo se expresa (PA-15, 11/11/2026):** la sección "Cómo te expresas" del
  prompt lleva las 7 reglas y los ejemplos aprobados por Mariana, con
  [huecos] y sin datos de ningún negocio (regla de oro). El teléfono, en
  todo texto para la clienta, pasa por `telefonoLegible` (`phone.ts`):
  "910 000 789". `agent:eval` termina con el juez de tono (Haiku), que es un
  aviso, no un test.
- **Preguntas frecuentes (Fase 4, PI-08):** van al final de "Datos del
  negocio", con la instrucción de responder con ellas tal cual y pasar al
  equipo lo que no esté. Es el único cambio del núcleo en la Fase 4; las
  carga `config/business.ts` en el orden del negocio y su límite lo pone la
  base (RA007), no el prompt.
- **Servicios que no hace nadie (aceptación Fase 4, caso 27):** un servicio
  activo que no hace ninguna profesional activa no llega al agente: lo
  filtra `config/business.ts`, no el prompt. El panel lo marca en ámbar.
- `tests/prompt.test.ts` comprueba determinismo, que no haya precios ocultos ni
  datos de un negocio concreto. Si añadís un modo, añadí su caso.
- Los escenarios del eval comprueban lo grave, no el estilo (D-56).

## Datos de salud (PL-03, RGPD)

El prompt (`cuandoDerivar`) le prohíbe preguntar por la salud, repetir lo que la
clienta cuente y apuntarlo en la cita. Los dos últimos escenarios de
`agent:eval` lo comprueban.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../../AGENTS.md#8-mantener-esta-documentación).

- Regla nueva en el código → la tabla de D-50 en `docs/DECISIONES.md` y la
  cabecera de `guardrails.ts`.
- Cambio en `runAgentTurn` o en `TurnResult` → revisá quién lo llama
  (`adapters/channels/`, `cli/`) y `src/api/README.md`.
- Precios nuevos → `costes.ts` y la nota de costes de Research Desk.

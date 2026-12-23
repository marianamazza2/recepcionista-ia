# _specs/ — specs y reglas de negocio

Lo que hay que construir y las reglas con las que se construye. El código se
adapta a estos documentos, no al revés.

| Archivo | Qué es |
|---|---|
| `mazzmkt-recepcionista-ia-spec.md` | **El maestro.** Alcance del MVP, arquitectura de 4 capas, modelo de datos, herramientas, interfaz de adaptadores, requisitos no funcionales y plan de fases. Las secciones se citan como "maestro §N" |
| `fase-N-*.md` | Spec de ejecución de cada fase: objetivo, Definition of Done, tareas numeradas (N.1, N.2…), fuera de alcance, orden de trabajo y prompt de arranque |
| `guia-primera-vez.md` | La guía de carteles del portal (PC-23), con su plan de pruebas |
| `portal-rediseno.md` | El portal nuevo (PC-23 a PC-29; construido en local): qué se construye, en qué orden y su plan de pruebas |
| `decisiones-producto.md` | **Fuente de verdad de las reglas de negocio**, en lenguaje de producto. Se sube a GitHub a propósito |

## Los códigos de decisión

| Prefijo | Qué son | Ejemplo |
|---|---|---|
| `PD-` | Decisiones de producto de las primeras fases | PD-03 quién atiende |
| `PR-` | Reglas del motor de reservas | PR-07 cancelar dentro del plazo |
| `PA-` | Cómo conversa el agente | PA-08 solo sus citas |
| `PW-` | El widget web (Fase 3) | PW-06 dominios permitidos |
| `PI-` | El panel interno (Fase 4) | PI-03 un negocio nuevo empieza en prueba |
| `PC-` | El portal del cliente y el alta por chat (Fase 9) | PC-02 el enlace de invitación |
| `PB-` | La base de conocimiento: los documentos del negocio (Fase 5) | PB-01 manda la ficha |
| `PN-` | Los recordatorios y avisos a la clienta (Fase 6) | PN-01 cuándo sale el recordatorio |
| `PG-` | Las citas en el Google Calendar del negocio (Fase 7) | PG-02 qué dice cada cita |
| `PL-` | La protección de datos: contrato, proveedores, accesos y borrado (RGPD, PD-11) | PL-05 quién lee las conversaciones |
| `D-` / `T-` / `DT-` | Decisiones técnicas, trampas y deuda técnica | viven en `docs/DECISIONES.md` (local) |

Cada regla distingue **regla del motor** (igual para todos) y **ajuste por
negocio** (con su valor de serie). Los ajustes por negocio son columnas en la
base, no constantes en el código.

## Reglas

- **No se inventan reglas.** Una decisión de producto que aparece al
  implementar se añade a `decisiones-producto.md` como **⚠️ POR CONFIRMAR**,
  con contexto, propuesta de serie y ejemplo, y se avisa a Mariana. Cuando la
  confirma, pasa a ✅ con la fecha.
- **Códigos estables.** Nunca se renumera ni se reutiliza un código. Uno nuevo
  toma el siguiente libre de su prefijo.
- **Al tocar una regla**, se actualiza también la tabla "Resumen" del
  principio de `decisiones-producto.md`.
- **Los specs de fase se escriben antes de la fase**, en la rama de esa fase
  (un solo PR por fase, spec e implementación juntos: ver §3 del `AGENTS.md`
  raíz), con el mismo formato que
  los existentes (copiá la estructura de `fase-3-widget-web.md`). Una vez
  cerrada la fase no se reescriben: lo que cambió se registra en
  `docs/DECISIONES.md`.
- **Cada spec de fase lleva su plan de pruebas de aceptación** (§3b del
  `AGENTS.md` raíz): lo que Claude Code va a intentar para romper la fase, que
  Mariana revisa antes de lanzarla o mientras se construye. Su "Cómo sabés que
  podés pasar a la fase siguiente" lo comprueba Claude Code y lo resume en el
  informe; **nunca le pide a Mariana probar a mano**.
- Si el código y un spec no coinciden, **no "arregles" el spec en silencio**:
  o el código está mal, o hay una decisión que registrar. Preguntá.
- Estos documentos están en el registro de Mariana (voseo) y en lenguaje de
  producto, no de base de datos.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../AGENTS.md#8-mantener-esta-documentación).

- `decisiones-producto.md` tiene copias fuera del repo (la nota "Decisiones de
  producto" y el manual "Cómo funciona el Recepcionista" en Research Desk):
  hay que actualizarlas también.
- Una fase nueva o un cambio en el plan: actualizá la tabla "Qué NO está
  hecho" del `README.md` raíz.

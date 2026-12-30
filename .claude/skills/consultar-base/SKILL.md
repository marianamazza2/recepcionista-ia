---
name: consultar-base
description: Mira qué pasó en la base del Recepcionista IA, solo leyendo — una conversación entera con las herramientas que usó el agente y lo que le devolvieron, las citas de una clienta, las últimas citas, las derivaciones al equipo, el consumo del mes y los emails (y SMS) de prueba. Usala cuando Mariana pregunte cosas como "¿qué le contestó el agente a…?", "el agente dijo algo raro", "¿se creó la cita?", "¿por qué no reservó?", "¿cuánto llevamos gastado?", "¿llegó el email?", "¿le llegó el código?", o para depurar cualquier prueba del chat o del widget.
---

# Consultar la base (solo lectura)

Las consultas están en `consultas.sql`, al lado de este archivo, y se
ejecutan con `consulta.sh`. Cada consulta va en una transacción de **solo lectura**: no puede
modificar nada aunque se intente. **Esta skill nunca escribe en la base**
(lo único que se escribe es el apunte de `npm run conversacion`, más abajo). Si
hace falta corregir datos, se le pregunta a Mariana y se hace aparte.

```bash
S=.claude/skills/consultar-base/consulta.sh
$S <consulta> [var=valor …]            # base local (DATABASE_URL de .env)
NUBE=1 $S <consulta> [var=valor …]     # Supabase en la nube
```

`negocio` vale `estetica-aurora` si no se indica (`negocio=<slug>` para otro).

| Consulta | Variables | Para qué |
|---|---|---|
| `conversaciones` | `negocio` | Las 15 últimas: estado, clienta, cuántos mensajes, tokens. **Empezá por acá** para encontrar el id |
| `conversacion` | `conv=<uuid>` | La conversación entera en orden: lo que escribió la clienta, qué herramientas pidió el agente, sus respuestas, respuestas fijas del código y tokens |
| `resultados` | `conv=<uuid>` | Qué le mandó el modelo a cada herramienta y qué le devolvió. Explica **por qué** dijo lo que dijo |
| `clienta` | `tel=+34…` | Las citas y conversaciones de una clienta |
| `citas` | `negocio` | Las 15 últimas citas creadas, en hora local |
| `derivaciones` | `negocio` | Lo que se pasó al equipo y sigue sin resolver |
| `consumo` | `negocio` | Mensajes, tokens, citas y coste en US$ del mes, frente al tope (PW-04) |
| `emails` | `negocio` | Los últimos emails: confirmación, cancelación y código (PW-18, PA-16) |
| `sms` | `negocio` | Los últimos SMS (apagados desde PW-18) |

## Clínicas de verdad (PL-09, obligatorio)

Es una clínica de verdad todo negocio con la fecha de firma del contrato
puesta. Con ellas:

- **`conversacion` y `resultados` se niegan** (código 3). El chat se lee solo
  con este comando, que lo apunta en el registro que ve la clínica y tapa el
  nombre, el teléfono y el email:

  ```bash
  npm run conversacion -- --conv <uuid> --motivo "Fallo al reservar"
  ./scripts/con-supabase.sh npm run conversacion -- --conv <uuid> --motivo "…"   # la nube
  ```

- **Solo ante una incidencia concreta que pida Mariana.** El motivo sale de una
  lista (PL-14): «Fallo al reservar», «Fallo al cambiar o cancelar»,
  «Respuesta incorrecta», «Consulta de la clínica».
- **Las demás consultas** salen con nombre, email, textos y resúmenes tapados.
- **No lo rodees** con `psql` ni con otra consulta: dejaría sin apuntar algo
  que la clínica tiene derecho a ver.
- **Lo que encuentres se lo contás a Mariana**, que revisa y contesta a la
  clínica (PL-13). Nunca le escribas vos.

Los negocios de prueba siguen como siempre.

## Cómo investigar "el agente dijo algo raro"

1. `conversaciones` → encontrá la conversación (por hora o por clienta).
2. `conversacion conv=…` → leé el diálogo. Fijate en `respuesta_fija`: si
   tiene valor, ese texto lo puso el código (límite, tope, error, derivada),
   no la IA.
3. `resultados conv=…` → mirá qué devolvió cada herramienta. Casi siempre la
   explicación está ahí: un hueco que no había, un error del motor (`motivo`),
   la clienta sin identificar…
4. Contale a Mariana, en lenguaje simple, **qué pasó y por qué**, y si es un
   fallo del prompt, de una herramienta o de los datos del negocio. Si hay que
   arreglar algo, proponelo; no lo cambies sin decirlo.

## Cuidado con los datos

- Son datos de personas (teléfonos, nombres, a veces temas de salud). Mostrá
  solo lo que haga falta para responder; no copies listados enteros de
  teléfonos en el chat.
- La nube es la base compartida: para leerla usá siempre `NUBE=1` (nunca
  muestres la contraseña ni la cadena de conexión).

## Añadir una consulta

Un bloque nuevo en `consultas.sql` que empiece con `-- @nombre  (variables:
…)` y un comentario de para qué sirve, filtrando por negocio y con horas
`at time zone b.timezone`. Si enseña algo de una clienta, tapalo con
clínicas de verdad como hacen las demás. Probalo con `consulta.sh` y añadí su
fila a la tabla de arriba.

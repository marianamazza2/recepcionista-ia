---
name: sync-research-desk
description: Mantiene al día los documentos de producto del Recepcionista IA en Research Desk (el manual "Cómo funciona el Recepcionista", el cuestionario de alta, la hoja de ruta, la nota de decisiones de producto y "Costes y cosas a vigilar"). Usala SIN que Mariana lo pida, en el mismo turno, cada vez que cambie cómo se comporta el producto — una regla de negocio, un ajuste por negocio, lo que hace el agente o el widget, el estado de una fase, decisiones-producto.md, costes, tiempos o riesgos — y también cuando ella diga "actualizá el manual" o "pasalo a Research Desk".
---

# Sincronizar Research Desk

Mariana pidió (16/10/2026) que todo avance o decisión del producto quede
apuntado en sus documentos de Research Desk **sin tener que pedirlo**: "confío
en que lo harás tú siempre". Es parte de terminar un cambio, no un extra.

**No toca el repo.** El repo (`_specs/`, `README.md`, `AGENTS.md`) se
actualiza aparte; esto es la versión para leer de Mariana.

## Qué documento según el cambio

Space: **"mm - agente recepcionista"** (`spc_20261015t1816fv77wyc`).

| Si cambia… | Documento | Artifact |
|---|---|---|
| **Cualquier regla del recepcionista** (siempre, en el mismo turno: también si solo queda decidida, si sale de una consulta a Mariana o si queda ⚠️ por confirmar; regla obligatoria del `AGENTS.md` raíz, §8) | Cómo funciona el Recepcionista — el manual, el principal | `art_20261016t05187b4pfjv` |
| Un ajuste por negocio (nuevo o cambiado) | Cuestionario de alta: la pregunta, el ejemplo de Aurora y la ficha exportada | `art_20261016t0518xh6vgg1` |
| El estado de las fases o la tabla de decisiones | Hoja de ruta Recepcionista IA | `art_20261016t0418n68yyee` |
| **Cada paso que se cierra o empieza** (siempre, aunque no cambie el producto) | Mapa de avance · Recepcionista IA: lo que Mariana mira de un vistazo. Solo se tocan los datos del bloque `DATOS` del script (`HERE`, `TODO`, estados de `CURRENT.steps` y `NEXT`, `UPDATED`). Las fases cerradas pasan a `CLOSED` sin pasos. **Cada tarea de Mariana en `TODO` lleva `x`: todo lo que necesita para resolverla ahí mismo** (enlaces, textos con botón «Copiar», las preguntas una por una, el resumen de lo que tiene que revisar), para que con un clic no tenga que buscar nada en otra nota ni en el chat. **Antes de publicarlo, abrirlo en Chrome y comprobar que no da errores de JavaScript** (el 20/11/2026 se publicó roto un momento). **Y que lleve el cambio nuevo:** el script que edita va en un archivo, cada vez con un nombre de salida nuevo, encadenado con `set -e`/`&&`, y se publica solo si el texto nuevo está en el resultado (el 21/11/2026 un script falló y se publicó una copia vieja del día anterior encima de la buena) | `art_20261101t1623jpfmw10` |
| `_specs/decisiones-producto.md` | Decisiones de producto: es una **copia** del .md; se reescribe entera | `art_20261016t09377swes0b` |
| Costes, tiempos o riesgos (tokens medidos, modelo o precios, cosas para hablar más adelante) | Costes y cosas a vigilar (documento vivo) | `art_20261016t0937svta3z4` |
| Se escribe el spec de una fase (§3b del `AGENTS.md` raíz) | Plan de pruebas · Fase N: nota nueva, con un hueco "Tus pruebas" para Mariana. Cada bloque empieza con **la regla en corto**, en palabras: ella no tiene que abrir otro documento para entender un código (PI-03…), que va solo como etiqueta entre paréntesis. Enlaza al Mapa de avance. Al ejecutarlo, leer antes lo que ella añadió | Fase 4: `art_20261101t1252add1xpx` · Fase 9: `art_20261118t12164zw7axz` (informe: `art_20261120t0745bcx2415`) · Fase 5: `art_20261123t1545tqaayfc` · Fase 7: `art_20261215t11555q5y8w8` (informe: `art_20261221t1210ak9cazy`) · Fase 5 (informe): `art_20261124t10094v5eq4m` · Fase 6: `art_20261209t1218m4jyd4t` |
| El alta por chat del portal (Fase 9, PC-01 a PC-09): sus secciones, sus campos o lo ya decidido | Guion del alta por chat: **lo escribe Mariana**; solo se tocan los campos de cada sección y "Decisiones ya tomadas", nunca sus textos de pregunta y tono | `art_20261105t0820m1nhg5d` |
| RGPD (PL-01 a PL-10): plan de pruebas y los tres borradores para el abogado (los originales, en `docs/rgpd/`, locales) | Plan de pruebas · RGPD y RGPD 1, 2 y 3 | plan `art_20261223t1006av14r9m` · contrato `art_20261223t1006xwf7v0t` · privacidad `art_20261223t1006aaaey97` · evaluación `art_20261223t1006ph7mxsx` |
| El portal nuevo (PC-23 a PC-29) | Plan e informe de pruebas · El portal nuevo | plan `art_20261223t1337yapey07` · informe `art_20261223t1449gnx47mf` |
| Se ejecuta el plan de pruebas | Informe de pruebas · Fase N: nota nueva, cada prueba en OK / FALLA con capturas | — (se crea al ejecutarlo) |

**No hace falta** para cambios internos que no cambian el comportamiento
(refactor, tests, documentación técnica, `AGENTS.md`). Ante la duda, el
manual se actualiza.

## Cómo

1. Cargá la skill **`research-desk`** y seguí sus pasos de conexión: `dq
   context`, `GET /readme` y `GET /api/commands/schema`. Usá los comandos que
   diga esa guía en vivo, no los de memoria.
2. **Leé el contenido actual** del documento antes de escribir: se edita
   sobre lo que hay, sin perder lo que Mariana haya cambiado a mano.
3. Escribí con **`artifact.write-body`** la página entera (HTML completo, o el
   Markdown entero en la nota de decisiones), con **`expectedRevision`**: la
   `revision` que devolvió el `artifact.read` del paso 2. Sin ella, Research
   Desk rechaza la escritura (`"status": "refused"`, `stale-revision`) y el
   documento no cambia. **Comprobá que la respuesta dice `"status":
   "written"`** (el 9/12/2026 se dio por publicado un mapa que no se había
   guardado) y pasá el archivo con ruta absoluta (`@/ruta/completa.json`).
   Nunca edites a mano los archivos de `~/Documents/research_desk/`.
4. Mantené el estilo del documento: lenguaje de producto (no de base de
   datos), en el registro de Mariana, con ejemplos de Estética Aurora y los
   códigos de las reglas (PR-07, PW-04…).
5. Si la regla está ⚠️ por confirmar, que se vea así también en el documento.

## Al terminar

Decilo en **una línea** en el resumen a Mariana, por ejemplo: *"Actualicé el
manual (nueva sección de límites del widget) y el cuestionario (pregunta de
dominios)."*

Si Research Desk no está abierto o no responde, **no lo des por hecho**: decí
qué documentos quedaron pendientes y qué hay que cambiar en cada uno, para
hacerlo cuando esté disponible.

## Si cambia algo de esto

Un documento nuevo en el space, o uno que deja de usarse → la tabla de arriba
(es la única lista de ids que hay en el repo).

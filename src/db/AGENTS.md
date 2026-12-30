# src/db/ — acceso a datos

Funciones pequeñas y explícitas sobre la librería `postgres`. Sin ORM, sin
`supabase-js` (D-34).

| Archivo | Qué tiene |
|---|---|
| `client.ts` | `createSql()`: la única forma de abrir la conexión (`prepare: false`) |
| `tenant.ts` | `inTenant(sql, businessId, fn)`: transacción con el tenant declarado |
| `customers.ts` | Clientas: buscar y crear por teléfono (D-51) |
| `conversations.ts` | Conversaciones, mensajes (historial solo-añadir) y derivaciones |
| `usage.ts` | `usage_events`, coste del mes, tope e informe de consumo (US$); desde la Fase 6 (PN-10) también los emails del mes, contados de `email_messages` y fuera del tope |
| `widget.ts` | Negocio por clave del widget (y por id para "Probar el chat", PI-13), sesiones por hash (las de prueba aparte), lock por conversación, límites |
| `negocios.ts` | Fase 4: alta y edición de un negocio por bloques (con los días que cada profesional no trabaja, PI-19), lo que falta (PI-03), activar/pausar, cambiar la clave (PI-09), citas afectadas por un festivo o un horario nuevo (PI-21) |
| `visor.ts` | Fase 4: lista y detalle de conversaciones con sus herramientas (PI-06), derivaciones pendientes y resolverlas (PI-07) |
| `personas.ts` | Fase 4: quién entra al panel (`panel.personas`, PI-01) |
| `portal.ts` | Fase 9: invitaciones (PC-02), el código que confirma el email, cuentas y sesiones del portal (PC-11), qué guía vio cada cuenta (PC-23) y el estado del alta (PC-03, PC-13). Todo en el esquema `portal`, no en `public`: ahí hay contraseñas y tokens |
| `inicio.ts` | PC-24: lo que enseña el Inicio del portal: lo reservado desde el último cierre, las citas de hoy, quién espera una llamada (motivo, nunca el resumen) y la semana |
| `accesos.ts` | RGPD (PL-05, PL-09, PL-14): quién leyó cada conversación. `apuntarAcceso` va en la MISMA transacción que la lectura: si falla, no se enseña (`AccesoNoApuntado`). Al leer la base, el motivo sale de `MOTIVOS_DE_ACCESO` (la misma lista que en la migración) |
| `tapar.ts` | RGPD (PL-09): tapa nombre, email y teléfono en un chat leído en la base (`npm run conversacion`) |
| `borrado.ts` | RGPD (PL-06): buscar clientas, todos sus datos (`datosDeClienta`) y la constancia de los borrados. Para borrar a alguien con citas por venir, `src/citas/clienta.ts`. PD-13 (13/11/2026): retención del texto del chat (6 meses de serie) y borrar a una clienta que lo pide. El borrado real lo hacen dos funciones de Postgres; acá solo se llaman. `buscarClienta` por email o teléfono, para el comando `npm run borrado` |

## Reglas

- **Toda función recibe `businessId`** y trabaja dentro de `inTenant`, que
  declara el tenant con scope de transacción (D-16). **Y además** cada
  consulta filtra `where business_id = …` (T-03): la conexión del backend hace
  BYPASSRLS, así que ese filtro es la barrera principal, no algo redundante.
- Las pocas lecturas sin tenant son las que lo resuelven (negocio por slug,
  por `widget_key` y, en la Fase 9, una invitación por su token, una cuenta
  por su email y una sesión por su token: lo primero que devuelven es a qué
  negocio pertenecen). Cualquier otra excepción se justifica en un comentario:
  en la Fase 4, la lista de negocios del panel y el consumo de todos
  (`listarNegocios`, `informeConsumoTodos`: el panel los ve todos, PI-01) y
  `panel.personas`, que no es de ningún negocio.
- **SQL con tagged templates** (`` tx`… ${valor}` ``), nunca concatenando
  strings. Esquema explícito (`public.messages`).
- **Fuera de una transacción, toda consulta lleva al menos un `${parámetro}`**
  (T-06), aunque el valor sea fijo. Sin ninguno, y con más peticiones a la vez
  que conexiones, el pooler de Vercel (modo transacción) deja la conexión
  colgada. En local no se ve: lo vigila `tests/consultas-sin-parametros.test.ts`
  en todo `src/` menos `src/cli/`.
- **Leer lo que escribió una clienta deja registro (PL-05).** Toda función
  nueva que se lo enseñe a MAZZMKT llama a `apuntarAcceso` en su transacción.
  Hoy: `leerConversacion` y `datosDeClienta`. Las listas no llevan texto suyo,
  tampoco el resumen de una derivación (PL-12).
- **Dato nuevo de una clienta = borrarlo también (PL-06).** Una columna o tabla
  que guarde su nombre, email, teléfono o lo que cuenta se suma a
  `app.borrar_clienta`, a `datosDeClienta` y, si caduca, a
  `app.borrar_conversaciones_vencidas`. El test SQL 21 la busca en todas.
- **Concurrencia en la base**, no en memoria: `on conflict do nothing` sobre
  las `UNIQUE`, advisory locks de transacción (`pg_advisory_xact_lock`).
  El servidor puede tener varias instancias (Vercel).
- **Tokens y IPs, solo hasheados** (`sha256`, `hashIp`). Los tokens se generan
  con `nuevoToken()` (aleatorio de `crypto`).
- **El reloj de la base** (`now()`, `clock_timestamp()`) para límites,
  sesiones y meses de consumo; el del agente se inyecta aparte.
- Filas de la base → tipos en camelCase dentro de este módulo; el resto del
  código no ve nombres de columna.

## Si cambiás algo de acá

**Obligatorio:** si tu cambio toca la arquitectura, una regla de negocio o la
forma de trabajo de esta carpeta, actualizá este `AGENTS.md` (y el raíz si
aplica) en el mismo cambio. Ver §8 del [`AGENTS.md` raíz](../../AGENTS.md#8-mantener-esta-documentación).

`db/` no conoce el agente; las excepciones son `usage.ts` (precios de
`core/costes.ts`) y `visor.ts` (`core/guardrails.textoParaLaClienta`, para
enseñar en el visor lo mismo que vio la clienta).

Una columna o tabla nueva va primero en una migración (ver
[`supabase/AGENTS.md`](../../supabase/AGENTS.md)); acá solo se lee y escribe.
Actualizá la tabla de arriba si sumás un archivo.

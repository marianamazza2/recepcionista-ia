# src/api/ — las rutas HTTP

Handlers estándar de la API Fetch: `(Request) => Promise<Response>`. Corren
igual en el servidor local (`src/dev/server.ts`) y en la función de Vercel (`src/vercel/handler.ts`).
`app.ts → createApi(deps)` las junta en un solo punto de entrada.

| Archivo | Qué tiene |
|---|---|
| `app.ts` | El router: ruta + método → handler. 404/405 para lo demás |
| `widget.ts` | `widgetConfig`, `chat`, `historial` |
| `cita.ts` | La página HTML del enlace del email (ver y cancelar; desde la Fase 6, también «No quiero recibir recordatorios» y deshacerlo, PN-08) |
| `tareas.ts` | Fase 6: `POST /api/tareas/recordatorios`, la pasada de recordatorios que dispara la nube cada 15 min. Exige `Authorization: Bearer TAREAS_SECRET` (sin secreto configurado, 503; equivocado, 401). Idempotente. Devuelve `{negocios, enviados, fallidos, saltados}` |
| `http.ts` | Piezas comunes: `json`, `leerJson` (con tope de tamaño), origen y CORS, preflight, IP, `escaparHtml` |
| `admin/rutas.ts` | El panel interno (Fase 4): `/api/admin/…` |
| `admin/auth.ts` | Cuentas del panel: `AuthPanel` y Supabase Auth (PI-01) |
| `admin/entrada.ts` | Validación de la forma del cuerpo, con mensajes en palabras |
| `admin/errores.ts` | Errores de la base y del motor → frase para el panel |

## Contrato

### `GET /api/widget/config?key=wk_…`

Lo público del negocio para pintar el widget (PW-01, PW-02, PW-17). Nada más:
ni ids, ni ajustes internos, ni tope. `logo` es la imagen entera como data URL
(hasta ~150 KB): el widget no la pide a ninguna otra web.

```json
{ "nombre": "…", "color": "#…", "logo": "data:image/…;base64,…|null", "bienvenida": "…|null",
  "aviso": { "texto": "Chat atendido por inteligencia artificial. No cuentes aquí datos de salud. Más información en nuestra política de privacidad.", "enlace": "https://…|null" },
  "maxCaracteres": 1000 }
```

### `POST /api/chat`

```json
// petición
{ "key": "wk_…", "sessionToken": "…|null", "clientMessageId": "<uuid>", "texto": "…" }
// respuesta (siempre 200 una vez resuelto el negocio y el origen)
{ "sessionToken": "…|null", "respuesta": "…", "escalada": false,
  "nuevaConversacion": false, "aviso": "mensaje_largo|limite_mensajes|limite_conversaciones|tope_mensual|ocupado|error" }
```

- `clientMessageId` es la clave de idempotencia: reenviar el mismo devuelve la
  misma respuesta sin volver a llamar al modelo.
- `aviso` solo aparece si la respuesta es un texto fijo del canal.
- `nuevaConversacion: true` → el navegador olvida los mensajes que tenía.

### `GET /api/chat/historial?key=wk_…`

Con `Authorization: Bearer <sessionToken>`. Devuelve
`{ mensajes: [{ rol: "clienta"|"asistente", texto }], escalada }` para retomar
la conversación al recargar (PW-03). Token inválido, caducado o de otro
negocio → `401 sesion_no_valida`, siempre igual.

### `GET|POST /cita/:token`

Página HTML (no JSON) con la cita y el botón de cancelar (aplica PR-07 igual
que el agente). Token inventado, caducado o de una cita borrada → la misma
página de "enlace no válido" (404).

## Códigos de error

| Status | `error` | Cuándo |
|---|---|---|
| 400 | `peticion_no_valida` | JSON roto o campos con forma incorrecta |
| 401 | `sesion_no_valida` | Historial sin token válido |
| 403 | `origen_no_permitido` | El `Origin` no está en los dominios del negocio (PW-06). Sin cabeceras CORS |
| 404 | `clave_desconocida` / `no_encontrado` | Clave del widget inexistente o de un negocio que no está activo (en prueba o pausado, PI-16) / ruta desconocida |
| 405 | `metodo_no_permitido` | Método equivocado |
| 413 | `demasiado_grande` | Cuerpo de más de 16 KB |
| 503 | `no_disponible` | Fallo antes de poder resolver el negocio |

## El panel: `/api/admin/…` (Fase 4)

Todas con `Authorization: Bearer <token de Supabase Auth>` de una persona de
`panel.personas` (PI-01); si no, `401 no_autorizado`. Sin cuentas
configuradas, `503 panel_no_configurado`. Sin CORS (mismo origen). Los
errores son `{ error, mensaje }` con `mensaje` para enseñar tal cual; al
activar incompleto, además `falta: [códigos]`; en una cita, `motivo`.

| Método y ruta | Qué hace | Devuelve |
|---|---|---|
| `POST sesion` `{email, password}` | Entrar (sin token) | `{accessToken, refreshToken, expiraEn, email}` |
| `POST sesion/renovar` `{refreshToken}` | Renovar (sin token) | lo mismo |
| `GET yo` | Quién soy | `{email}` |
| `GET negocios` | Todos, con estado, lo que falta y derivaciones pendientes | lista |
| `POST negocios` `{nombre, sector?, timezone?}` | Alta: en prueba y sin dominios (PI-03) | `201 {id, slug}` |
| `GET negocios/:id` | Todo el negocio (bloques, lo que falta, `widgetKey`, `widgetJs`) | el negocio |
| `PUT negocios/:id/datos` · `reglas` · `chat` | Guardar un bloque (el chat: dominios, color, logo, privacidad, tope de las clientas y, si se manda, `topePortalUsd`, el del chat del portal, PC-22; el portal no ve ni cambia ninguno de los dos) | el negocio |
| `POST negocios/:id/activar` · `pausar` | PI-03 (409 con `falta` si no se puede), PI-04 | el negocio |
| `POST negocios/:id/clave` | Clave nueva del widget; la anterior deja de valer (PI-09) | el negocio |
| `POST negocios/:id/servicios` · `PUT …/servicios/:sid` | Alta y edición (`activo: false` = desactivar, PI-04) | el negocio |
| `POST negocios/:id/profesionales` · `PUT …/profesionales/:pid` | Igual, con `servicioIds` | el negocio |
| `PUT negocios/:id/horario` `{staffId|null, tramos, diasLibres?, citas?}` | Sustituye el horario del local o el propio de una profesional | el negocio |
| `POST negocios/:id/festivos` · `DELETE …/festivos/:fid` | Días enteros (`fechaDesde`, `fechaHasta?`) o unas horas (`horaDesde`, `horaHasta`), del local o de una profesional (PI-12); `citas?` como en horario (PI-21) | el negocio |
| `POST negocios/:id/preguntas` · `PUT`/`DELETE …/preguntas/:qid` | Preguntas frecuentes (PI-08; 409 al pasar el límite) | el negocio |
| `GET negocios/:id/documentos` | Documentos (Fase 5), cada uno con `preguntas` (PB-04) y `viejos` (PB-01) ya comparados con la configuración de ahora; `usados` y `limites` (PB-06) | `{documentos, usados, limites}` |
| `POST negocios/:id/documentos` | Subir: un PDF o una foto **en binario** (nombre en `x-nombre`, hasta 4 MB) o `{texto, titulo?}` en JSON. La IA lo lee (≈ 10 s). 415 si no es PDF ni foto, 413 si pasa de 4 MB, 409 si se pasa de 20 documentos o 100 páginas (RA011), 422 si no se lee o trae datos de clientas (PB-08), 503 si la IA no responde. Nada se guarda si falla | `201` la lista, con `subido` |
| `PUT …/documentos/:did` `{titulo}` · `DELETE …/documentos/:did` | Cambiar el título · borrar (el agente deja de saberlo al momento) | la lista |
| `POST …/documentos/:did/reemplazar` | Como subir; se quedan el id y el título | la lista |
| `POST …/documentos/:did/valores/:vid` `{usar: configuracion|documento, citas?}` | PB-04/PB-01: «¿cuál es el correcto?». `configuracion` corrige el texto del documento; `documento` cambia la configuración con las validaciones de siempre (409 si el documento quedó viejo; un horario con citas, `citas_afectadas` como en PI-21) | la lista |
| `GET negocios/:id/conversaciones?filtro=todas|derivadas|pruebas` | Lista (PI-06) | lista |
| `GET negocios/:id/conversaciones/:cid` | Una conversación: líneas (clienta, asistente, herramienta con entrada y resultado), derivaciones, coste | detalle |
| `GET negocios/:id/derivaciones` · `POST …/derivaciones/:eid/resolver` | Pendientes, solo con el código del motivo (PL-12), y marcar resuelta (PI-07) | lista de pendientes |
| `GET negocios/:id/agenda?fecha=AAAA-MM-DD` | Las citas del día (de serie, hoy en la zona del negocio) | `{fecha, citas}` |
| `POST negocios/:id/citas` `{serviceId, staffId, fecha, hora, email, telefono, nombre, notas?}` | Cita a mano (PR-04, PI-14). El email es obligatorio (PN-07): sin él, 400 | `201 {id, email}` (`email`: estado del envío de la confirmación) |
| `POST negocios/:id/citas/:aid/cancelar` | Cancelar desde la agenda, con su email de aviso (PW-10) | `{cancelada}` |
| `POST negocios/:id/probar` `{sessionToken?, clientMessageId?, texto}` | Probar el chat (PI-13): como `POST /api/chat`, marcado como prueba | como `/api/chat` |
| `PUT negocios/:id/contrato` `{fecha|null, version}` | La fecha de firma (PL-01). Solo en el panel; futura o imposible, 409 | el negocio |
| `GET negocios/:id/privacidad` | Contrato, texto para su web (PL-07), quién leyó cada conversación (PL-05) y los borrados | `{totalAccesos, accesos, borrados, …}` |
| `POST negocios/:id/clientas/buscar` `{texto}` | Por un trozo del nombre, email o teléfono. En el cuerpo, nunca en la dirección | `{clientas}` |
| `GET negocios/:id/clientas/:cid/datos` | Todo lo suyo en un archivo (PL-06). Desde el panel queda apuntado | `{nombre, html}` |
| `POST negocios/:id/clientas/:cid/borrar` `{citas: preguntar|cancelar}` | Con citas por venir y `preguntar`, 409 con ellas (PL-10); 409 también si no sale el email de cancelación (PL-11) | `{citas, canceladas, yaBorrada}` |
| `GET consumo?mes=AAAA-MM` | El mes de todos los negocios, con las pruebas aparte (PI-11), el chat del portal con su tope y su aviso (`portal`, PC-22) y lo que costó leer documentos (`documentos`, PB-07) | lista de informes |

### Validaciones de la ficha (aceptación Fase 4)

`PUT negocios/:id/datos` normaliza `telefonoHumano` al formato internacional
(como los teléfonos de las clientas). Vacío o `null` lo deja sin teléfono;
letras o un número incompleto dan 400 y no se guarda ningún campo del bloque.
`PUT negocios/:id/horario` rechaza con 409 los tramos solapados del mismo día
y del mismo horario (local o profesional), y conserva todos los tramos
anteriores. Dos tramos contiguos sí valen. PD-01 no cambia: el horario propio
puede coincidir con el del local o salirse de él.

### Dos personas en la misma sección (PI-22)

`GET negocios/:id` trae `versiones`: `datos`, `reglas`, `chat`, y por id
`servicios`, `profesionales`, `preguntas` y `horario` (`local` o el id de la
profesional). Los `PUT` de esas secciones aceptan `version`: si no coincide
con la de ahora, **409** sin guardar nada:

```json
{ "error": "cambiado_por_otra_persona", "mensaje": "Esto lo ha cambiado otra persona (u otra pestaña) mientras lo editabas. No se ha guardado: recarga para ver lo último." }
```

Sin `version` no se comprueba (el panel siempre la manda).

### Citas afectadas (PI-21)

`PUT negocios/:id/horario` y `POST negocios/:id/festivos` aceptan `citas`:
`"preguntar"` (de serie), `"dejar"` o `"cancelar"`. Si el cambio deja fuera
citas confirmadas futuras (un festivo o una ausencia que las pisa, o un
horario nuevo en el que ya no caben; solo cuentan las que ESTE cambio deja
fuera) y no se dijo qué hacer, responde **409** sin guardar nada:

```json
{ "error": "citas_afectadas", "mensaje": "Hay 2 citas afectadas. De todos modos, ¿quieres que se dejen esas citas? ¿Las dejamos programadas o las cancelo?",
  "citas": [{ "id": "…", "fecha": "2030-10-15", "hora": "10:00", "clienta": "Ana", "servicio": "Corte", "profesional": "Nora" }] }
```

Con `"dejar"` se guarda y las citas siguen; con `"cancelar"` se guarda y se
cancelan una a una como desde la agenda, cada una con su email de cancelación (si la clienta tiene email).

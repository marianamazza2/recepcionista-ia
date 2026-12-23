# RGPD — PROTECCIÓN DE DATOS
### Spec de ejecución · Recepcionista IA (Tiqsi)
**Depende de:** `decisiones-producto.md` (**PL-01 a PL-10**, y las que toca: PD-13, PI-03, PI-06, PW-02), `src/db/AGENTS.md`, `src/api/AGENTS.md`, `supabase/AGENTS.md`, `admin/AGENTS.md`, `widget/AGENTS.md`.

> **Estado (23/12/2026):** PL-01 a PL-14 decididas y lo que era de programar, **construido y probado en local** (35 de 35 pruebas; PL-11, PL-12 y PL-14 salieron al construir). La base de la nube está al día y el borrado nocturno encendido (23/12/2026, con el visto bueno de Mariana); falta la prueba 38, después del merge. Va antes de la Fase 8. Rama `rgpd`, un solo PR.

---

## OBJETIVO

Poder atender a una **clínica real** cumpliendo lo que decidió Mariana: contrato, aviso, accesos registrados y borrado completo. El producto se comporta igual para la clienta, salvo la línea fija del chat.

### Criterio de "terminada" (Definition of Done)

1. **Activar** un negocio exige, además de lo de PI-03, la fecha de firma del contrato (PL-01) y el enlace a su política de privacidad (PL-07). Lo impide la base (`RA008`), no solo el panel. Los negocios ya activos no se paran.
2. **La fecha de firma** se pone y se ve en el panel. El portal la enseña, pero no la cambia.
3. **La línea fija** del chat es la de PL-03, igual para todos, y el agente no pregunta por salud.
4. **Abrir una conversación** desde el panel deja registro: persona, conversación, fecha y hora. Si no se puede registrar, no se enseña. Dura un año y no se puede editar ni borrar desde el panel (PL-05).
5. **La clínica ve ese registro** en su portal, solo el suyo.
6. **El borrado corre solo cada noche**: textos del chat y contenido de emails y SMS con más de 6 meses, y accesos con más de un año (PL-06).
7. **Borrar a una clienta** limpia también sus emails y SMS. No queda su nombre, email ni teléfono en ninguna tabla de clientas, citas, chats o envíos. Las citas se quedan sin nombre.
8. **En el portal**, por cada clienta: «Descargar sus datos» y «Borrar a esta clienta», con confirmación. Queda constancia del borrado sin datos de ella.
9. **Aislamiento:** un negocio no ve, descarga ni borra nada de otro. El negocio sale de la sesión (PC-02).
10. **Leer un chat directamente en la base** de la nube (skill `consultar-base`) con un negocio real se apunta en el mismo registro y tapa nombre, teléfono y email (PL-09).
11. El plan de pruebas está ejecutado, en local y en la nube, y los tests anteriores siguen en verde.

---

## TAREAS

- **R.1 · Migración.** `businesses.contrato_firmado_el` (fecha); los códigos `contrato` y `privacidad` en `negocio_lo_que_falta()`; la tabla `accesos_conversacion` (con `business_id`, RLS y política) y la constancia de borrados; `app.borrar_clienta()` y `app.borrar_conversaciones_vencidas()` ampliadas. Tests SQL.
- **R.2 · Emails y SMS.** Caduca el contenido (asunto, texto y destinatario), no la fila: el índice único de recordatorios y el recuento de envíos dependen de ella. Un email de una clienta borrada no se reintenta.
- **R.2b · El resumen que se pasa al equipo.** `escalations.motivo` guarda «salud: …» con un resumen de lo que contó la clienta, y hoy ni caduca ni se borra con ella (visto en el código el 23/12/2026). Caduca a los 6 meses y se limpia al borrar a la clienta; queda solo el motivo (`salud`).
- **R.3 · Registro de accesos.** En la ruta `GET conversaciones/:id` del panel, en la misma transacción que la lectura. Pantalla en el portal.
- **R.4 · Firma y privacidad.** El campo en el panel, los avisos de lo que falta en palabras, y el texto de privacidad con botón «Copiar» en la sección del chat del portal.
- **R.5 · Línea fija y prompt.** `avisoPrivacidad` y su marcado del enlace en el widget; la regla de no preguntar por salud en `src/core/prompt.ts`. Después, `npm run agent:eval` (avisar del coste).
- **R.6 · Datos de una clienta.** Una sola función para descargar y otra para borrar, usadas por el portal, el panel y `npm run borrado` (PC-05).
- **R.6b · Leer la base (PL-09).** Un comando que apunta el acceso y enseña la conversación con los datos tapados; la skill `consultar-base` pasa a usarlo contra la nube.
- **R.7 · Tarea de cada noche.** `pg_cron` llama a las funciones de la base, sin pasar por Vercel. Programarla en la nube, **solo con el visto bueno de Mariana**.
- **R.8 · Documentación.** `AGENTS.md` afectados, `README.md`, `docs/DECISIONES.md`, manual y cuestionario de alta (contrato y enlace de privacidad).

**Orden:** R.1 → R.2 → R.2b → R.6 → R.3 → R.6b → R.4 → R.5 → R.7 → R.8.

## DUDAS QUE HAY QUE RESPETAR AL CONSTRUIR

- **Una clienta con citas futuras:** al borrarla, el portal avisa de cuántas tiene. Si la clínica confirma, se cancelan con su email y después se borran los datos (PL-10).
- **Emails por mandar** en el momento del borrado: no salen.
- **Las copias de seguridad** conservan lo borrado hasta que se renuevan. Se dice en el contrato; no se promete un borrado instantáneo.

## FUERA DEL ALCANCE

- Los textos legales (contrato, privacidad y evaluación): son borradores locales en `docs/rgpd/`, para el abogado.
- Casilla de consentimiento en el chat: solo si la pide el abogado (PL-03).
- Usar Claude desde otra nube (PL-04). Segundo paso al entrar en el portal (sin decidir).

## LO QUE SOLO PUEDE HACER MARIANA

1. Buscar el abogado y pasarle los tres borradores.
2. Contratar **Vercel Pro** y **Supabase Pro** antes de la primera clínica real.
3. Pedir a Anthropic la **retención cero** (el texto se lo prepara Claude Code).
4. Decidir quién firma el contrato mientras la empresa no esté dada de alta.

## PROMPT DE ARRANQUE

> Leé `AGENTS.md`, `_specs/fase-rgpd-proteccion-de-datos.md` y las reglas PL-01 a PL-10 de `_specs/decisiones-producto.md`. Seguí en la rama `rgpd`. Construí las tareas R.1 a R.8 en el orden indicado, con sus tests. No toques la nube ni publiques sin el visto bueno de Mariana. Ejecutá el plan de pruebas «Plan de pruebas · RGPD» y publicá el informe.

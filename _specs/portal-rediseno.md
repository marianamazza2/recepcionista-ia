# EL PORTAL NUEVO (PC-23 a PC-32)
### Spec de ejecución · Recepcionista IA (Tiqsi)
**Depende de:** `decisiones-producto.md` (**PC-23 a PC-32**; toca PC-03, PC-09, PC-11, PC-16, PC-17, PC-19, PI-07, PI-14, PI-18, PI-20 a PI-22, PL-12), `guia-primera-vez.md`, `admin/AGENTS.md`, `src/api/AGENTS.md`, `src/alta/AGENTS.md`, `supabase/AGENTS.md`.

> **Estado (23/12/2026):** diseño y reglas aprobados por Mariana. **Construido y probado en local y con la base de la nube**, que ya está al día (N.1 a N.15); falta mergear el PR #19. El Asistente, probado con el modelo real (30/12/2026); el arreglo de los chats largos que salió de ahí, solo con el simulado. Rama `claude/portal-nuevo-81f668`, un solo PR. Sale de la rama de la guía (PC-23), que sale de `rgpd`: se mergea después de las dos.

**El diseño manda.** Está en Design, en dos documentos privados de Mariana (se leen con las herramientas de artifacts):
- «Tiqsi · Portal», las pantallas: `https://claude.ai/artifact/1eLsDnfcYCAgHwQRixYNXT`
- «Tiqsi», el design system: `https://claude.ai/artifact/EP6eHuvJqUosyPfKX5dU7S`

---

## OBJETIVO

Que el negocio entre y sepa en segundos qué ha hecho Tiqsi, qué tiene hoy y a quién llamar. Cambia cómo se ve y dónde está cada cosa; **no cambia ninguna regla de reservas, permisos ni validación**.

### Criterio de "terminada" (Definition of Done)

1. Las pantallas del portal se ven como en Design, en ordenador y en móvil: Inicio (día a día y alta), Agenda, Asistente, Configuración con sus cuatro grupos, y la guía.
2. Colores, letras y medidas salen de **un solo sitio** en `admin/`, con los nombres del design system. Ninguna pantalla escribe un color a mano.
3. **Igual para todos los clientes** (PC-28): ni el color ni el logo del negocio aparecen en el portal, salvo en la vista previa del chat de su web.
4. El **Inicio** enseña lo reservado desde el último cierre, las citas de hoy, quién espera una llamada y la semana (PC-24).
5. **No se pierde ningún ajuste** de los que hay hoy en la ficha, y cada uno guarda lo mismo que antes.
6. El resumen del Asistente se confirma con botón o por escrito, y **sin confirmar no se guarda nada** (PC-03).
7. La guía señala el menú nuevo, con 4 y 4 carteles.
8. El **panel de Mariana** sigue funcionando entero. Su aspecto nuevo es la última tarea.
9. Accesible: teclado, foco visible, contraste AA, zonas de toque de 44 px y `prefers-reduced-motion`.
10. Plan de pruebas ejecutado, en local y en la nube, y los tests anteriores en verde.

---

## TAREAS

- **N.1 · Base visual.** Tokens del design system en `admin/src/estilos.css` y las piezas comunes en `admin/src/ui.tsx`. Las letras se sirven desde nuestro servidor, no desde Google: el portal no manda la IP de nadie a un tercero.
- **N.2 · Menú y marco (PC-25).** Inicio, Agenda, Asistente y Configuración; la cuenta en el nombre del negocio. **En el móvil, hamburguesa:** una sola fila arriba (título, acciones y ☰ siempre la última), que se esconde al bajar y vuelve al subir, y el menú a pantalla completa con la cuenta abajo. Sin barra abajo. Se cierra con la cruz, con Esc y con la flecha de volver del móvil. Al entrar: el Asistente durante el alta, el Inicio después. Las direcciones antiguas (`#/chat/…`, `#/privacidad`, `?google=…`) siguen llevando a su sitio.
- **N.3 · Datos del Inicio (PC-24).** Una ruta nueva, `GET /api/portal/inicio`, con el negocio de la sesión (PC-02). El último cierre y «con el local cerrado» salen de la base, con el horario y los festivos del local, nunca del navegador. Cuentan solo las citas de `origen = 'agente'` y nunca las de prueba. Test SQL y de API.
- **N.4 · «Esperan tu llamada».** Nombre, teléfono y motivo de la lista fija; nunca el resumen (PL-12). Solo quien dejó teléfono. «Hecho» usa `resolverDerivacion`, la misma del panel (PC-05).
- **N.5 · Pantalla de Inicio**, día a día y durante el alta. En el móvil, la versión corta (PC-24); el Inicio del alta lleva la misma fila de arriba.
- **N.6 · Asistente.** Chats y búsqueda dentro; botones «Sí, guardar» y «Cambiar algo». El botón manda un mensaje del cliente por el mismo camino que si lo escribiera: la confirmación la sigue comprobando el código, no el modelo.
- **N.7 · Agenda (PC-27).** Panel al lado, «Nueva cita» siempre visible, la semana lleva al día, lista en el móvil, días cerrados fuera de la semana.
- **N.8 · Color por persona.** Lo da la API por orden de alta en el negocio, contando también a las desactivadas, para que no cambie cuando alguien se va. Sin columna nueva.
- **N.9 · Configuración (PC-26).** La portada y sus cuatro pantallas (en el móvil, con las secciones plegadas: pieza `Seccion`; abrir una cierra la anterior sin perder lo escrito, y un enlace directo o la guía la abre), sobre las mismas rutas de `src/api/admin/negocio.ts`. Zona horaria en lista. La pausa única se guarda como dos tramos en cada día que toque.
- **N.10 · Guía (PC-23).** Carteles y anclas nuevas; se repite desde la cuenta.
- **N.11 · El panel de Mariana** toma el mismo aspecto, con lo suyo (topes, contrato, activar) donde estaba.
- **N.12 · Pruebas y documentación.** `AGENTS.md` afectados, `README.md`, manual y capturas.
- **N.13 · El alta, más clara (PC-30 a PC-32).** Añadida por Mariana el 23/12/2026: el Inicio del alta con dos caminos, lo hecho a mano cuenta y se envía a revisión, la línea de tiempo hasta publicar, la ayuda del menú y el engranaje. Diseño: `https://claude.ai/artifact/2PpxE4suezSMki8ms9PXBK`.
- **N.14 · El acceso (PC-33, PC-35).** Añadida por Mariana el 23/12/2026: entrar y crear la cuenta con la cara de Tiqsi, el email ya puesto y «Enviar otro código». Diseño: el mismo documento, páginas «Acceso».
- **N.15 · La contraseña olvidada (PC-34).** Pedida por Mariana el 23/12/2026: código al email y contraseña nueva. Trae la migración `20261224130000_recuperar_password.sql`.

**Orden:** N.1 → N.2 → N.3 → N.4 → N.5 → N.6 → N.8 → N.7 → N.9 → N.10 → N.11 → N.12 → N.13 → N.14 → N.15.

## CUIDADO AL CONSTRUIR

- **La pausa única no puede borrar lo que ya hay.** Si un negocio tiene pausas distintas según el día, la pantalla lo dice y no las iguala hasta que se guarde un cambio de pausa.
- **La ficha y la agenda son compartidas.** Hasta N.11, comprobar el panel después de cada tarea que las toque.
- **Los avisos de hoy siguen** aunque no estén dibujados: citas afectadas (PI-21), cambio hecho por otra persona (PI-22), servicio que no hace nadie, persona sin días (PI-20), horario fuera del local (PI-18), páginas ilegibles, documento viejo, borrados en masa de Google (PG-06), lista vacía con «Pídeselo al Asistente» y cuenta sin publicar.
- **Los textos fijos no se cambian** salvo los del diseño; el aviso de PG-11 se lee entero antes de conectar.
- Si falta una pieza, se añade primero en el design system.
- **Nada en la nube** sin el visto bueno de Mariana.

## PLAN DE PRUEBAS

| # | Qué se intenta | Qué tiene que pasar |
|---|---|---|
| 1 | Entrar con el alta a medias y con el alta terminada | Asistente en el primer caso, Inicio en el segundo |
| 2 | Una reserva a las 22:14 con el local cerrado a las 20:00 | Sale en el recuadro negro a la mañana siguiente |
| 3 | Una cita apuntada a mano y una de prueba | No cuentan como reservadas por Tiqsi |
| 4 | Ninguna reserva desde el cierre | El recuadro cuenta lo de la semana |
| 5 | Lunes, tras un domingo cerrado y un festivo | «Desde el cierre» llega hasta el último día que abrió |
| 6 | Un negocio en Canarias | El cierre y «hoy» van con su hora |
| 7 | Alguien pide hablar con una persona y deja teléfono | Sale con nombre, teléfono y motivo, sin lo que escribió |
| 8 | Lo mismo sin teléfono | No sale en el portal; sí en el panel |
| 9 | Pulsar «Hecho» | Desaparece del portal y queda resuelta en el panel |
| 10 | Marcar «Hecho» en una de otro negocio | 404 y no cambia nada |
| 11 | «Sí, guardar» en el Asistente | Se guarda una vez, aunque se pulse dos |
| 12 | «Cambiar algo», y escribir «sí» en vez de pulsar | No guarda; y guarda, respectivamente |
| 13 | Pulsar el botón de un resumen antiguo | No guarda algo que ya cambió |
| 14 | Mover, cancelar y crear citas desde el panel lateral | Igual que antes; fuera de horario o encima de otra, no deja |
| 15 | Pinchar una cita en la semana | Lleva a su día, con la cita abierta |
| 16 | Domingo cerrado, y domingo con una persona de turno extra | No sale; y sale |
| 17 | Siete personas en el equipo, y desactivar a la segunda | Los colores se repiten desde la séptima y nadie cambia de color |
| 18 | Cambiar cada ajuste de la ficha, uno a uno | Se guarda lo mismo que con la ficha de antes |
| 19 | Negocio con pausas distintas por día | Se avisa y no se pierde ninguna |
| 20 | Dos personas cambian lo mismo a la vez | Sale el aviso de siempre (PI-22) |
| 21 | Un festivo con citas ya dadas | Sale la pregunta de siempre (PI-21) |
| 22 | Subir un documento que contradice un precio | Pregunta cuál vale |
| 23 | Cambiar color y logo del chat | Cambian en su web y en la vista previa; el portal sigue igual |
| 24 | Dos clientes distintos, uno al lado del otro | Mismo aspecto en los dos |
| 25 | Conectar Google y volver | Cae en Web y conexiones, con su mensaje |
| 26 | La guía entera, en ordenador y móvil | 4 y 4 carteles, cada uno señala lo suyo |
| 27 | Cerrar sesión en el móvil | Abajo en el menú, funciona |
| 28 | Todo con teclado, y con letra grande | Se llega a todo y nada se corta |
| 29 | Móvil pequeño, tableta y pantalla ancha | Sin moverse de lado |
| 30 | La API tarda o falla en el Inicio | Se dice con palabras y el resto del portal sigue |
| 31 | El panel de Mariana entero | Funciona todo; el portal no ve topes ni activar (PC-09) |
| 32 | Pedir el Inicio de otro negocio o sin sesión | No hay por dónde; 401 sin sesión |
| 33 | En el móvil, escribir en una sección y abrir otra | Se cierra la anterior, dice «Sin guardar» y no se pierde nada |
| 34 | Un documento con un precio que no coincide, en el móvil | Se ve en el resumen, sin abrir |
| 35 | Abrir el menú del móvil y cerrarlo con la cruz, Esc y volver | Se vuelve a donde se estaba |
| 36 | Escribir en el Asistente con el teclado del móvil abierto | Se ven la conversación y la caja |
| 37 | Hacer el alta entera en Configuración | Cada paso se marca solo; al final, «Enviar a revisión» y el aviso le llega a Mariana |
| 38 | Enviar a revisión con un paso vacío, dos veces o sin red | Dice cuál falta; no repite el aviso; lo dice y deja repetir |
| 39 | La ayuda del menú con ratón, teclado, Esc, guía abierta y en tableta | Sale al lado, se cierra, no pisa la guía; en tableta, escrita |
| 40 | Entrar: contraseña mal, verla, y dos peticiones que caducan a la vez | Lo dice; el aviso de sesión caducada no se borra |
| 41 | Primera vez: cambiar el email, pedir otro código, el código viejo, contraseñas distintas, enlace usado | El email no cambia; solo vale el último código; el enlace usado lleva a entrar |
| 42 | Sin conexión o demasiados códigos al abrir el enlace | No dice que el enlace no sirve; se puede reintentar |
| 43 | Contraseña olvidada: código malo, viejo, caducado, de otra cuenta, seis a la vez | No entra; como mucho cinco por hora |
| 44 | Contraseña olvidada con un email sin cuenta o desactivada | Se ve lo mismo y no sale ningún email |
| 45 | Cambiar la contraseña con otra sesión abierta | La otra se cierra; la contraseña vieja no vale |

**Tus pruebas (Mariana):** _añade aquí las que quieras._

## FUERA DEL ALCANCE

- La mascota en la web de las clínicas (PC-29) y temas o colores por cliente (PC-28).
- Cambiar el widget, las reglas de reserva o lo que dice el agente de las clientas.
- Registrar la mascota como logotipo: antes hay que comprobar que no se parezca a una marca.

## LO QUE SOLO PUEDE HACER MARIANA

1. Mergear `rgpd` y la rama de la guía antes que esta.
2. Revisar el plan de pruebas y, al final, el informe.
3. Dar el visto bueno para probar en la nube, y abrir y mergear el PR.

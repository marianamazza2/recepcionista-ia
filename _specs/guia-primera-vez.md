# GUÍA PARA QUIEN ENTRA POR PRIMERA VEZ (PC-23)
### Spec de ejecución · Recepcionista IA (Tiqsi)
**Depende de:** `decisiones-producto.md` (**PC-23**; toca PC-17, PC-18 y PC-19), `admin/AGENTS.md`, `src/api/AGENTS.md`, `supabase/AGENTS.md`.

> **Estado (23/12/2026):** decidida por Mariana. Va en la rama del rediseño, con un solo PR. El aspecto de los carteles es **provisional**: toma el del diseño que está haciendo Mariana cuando ella lo pase.
>
> **Cambio posterior:** los dos recorridos empiezan en Inicio y son 5 y 6 carteles, y los dos pasan por las cuatro opciones del menú. El orden que vale es el de **PC-23** en `decisiones-producto.md`.

## OBJETIVO

Que quien entra por primera vez entienda qué es cada parte y qué viene después, sin leer un manual ni gastar IA.

### Criterio de "terminada" (Definition of Done)

1. Una cuenta nueva ve los 4 carteles al entrar; el último ofrece «Empezar el alta».
2. Al terminar el alta ve los 5 del portal, cuando sale del chat en el que la terminó.
3. «Siguiente», «Atrás» y «Saltar» funcionan; en el último, «Terminar» o «Empezar el alta».
4. Cada recorrido sale una vez por cuenta, en cualquier navegador. Cerrar a mitad no cuenta.
5. Se repite desde el círculo: el del portal, solo con el alta terminada.
6. Las cuentas que ya existían no la ven sola al entrar.
7. Teclado (Tab no se escapa del cartel, Esc salta), lector de pantalla, `prefers-reduced-motion`, contraste AA y móvil.
8. Si lo que señala no está, el cartel sale igual en el centro; nada se bloquea si la API falla.
9. El panel de Mariana no la marca como vista.

## TAREAS

- **G.1 · Base.** `portal.cuentas.guia_entrada_at` y `guia_portal_at`; las cuentas de antes quedan marcadas. Test SQL.
- **G.2 · API.** `guia` en lo que devuelven `yo` y `chats`; `POST /api/portal/guia` la marca. La cuenta sale de la sesión (PC-02).
- **G.3 · Carteles.** `admin/src/portal/guia.ts` (pasos y cuándo sale, puro y con tests) y `CartelGuia.tsx` (el cartel). Señalan por `data-guia` o por el id de la sección de la ficha, que no se duplica ni cambia.
- **G.4 · Pruebas y documentación.**
- **G.5 · Aspecto definitivo**, con el diseño de Mariana.

## PLAN DE PRUEBAS

| # | Qué se intenta | Qué tiene que pasar |
|---|---|---|
| 1 | Crear una cuenta nueva y entrar | Sale el cartel 1 de 4 |
| 2 | Ir hasta el final, volver con «Atrás» | Cada cartel señala lo suyo; el 4 está en el portal |
| 3 | «Empezar el alta» | Abre el chat con el mensaje enviado; la guía queda vista |
| 4 | Recargar a mitad | Vuelve a salir desde el 1 |
| 5 | Saltar y entrar desde otro navegador | No sale |
| 6 | Terminar el alta | En ese chat no sale; al ir al portal, 1 de 5 |
| 7 | Los 5 carteles | Agenda, Festivos, Documentos, El chat en tu web y Google |
| 8 | Repetirla desde el círculo | Sale entera |
| 9 | Alta a medias | En el círculo solo está la del chat; el cartel 4 dice «Seguir con el alta» |
| 10 | Una cuenta que ya existía | No le sale sola |
| 11 | Solo con el teclado | Se recorre entera; el foco no se escapa; Esc salta |
| 12 | En el móvil | El cartel, abajo, sin tapar lo que señala |
| 13 | Otra cuenta, sin sesión o con la del panel | No puede marcar la de nadie más |
| 14 | La API falla al marcar | El portal sigue; volverá a salir otro día |

**Tus pruebas (Mariana):** _añade aquí las que quieras._

## FUERA DEL ALCANCE

- Vídeos, carteles en el panel interno y medir quién la termina.

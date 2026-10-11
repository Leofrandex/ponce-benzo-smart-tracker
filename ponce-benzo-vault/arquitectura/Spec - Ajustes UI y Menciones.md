---
title: "Spec — Ajustes de UI del hub y menciones con @"
date: 2026-10-10
status: diseño aprobado en chat, pendiente de revisión del spec
tags:
  - spec
  - hub
  - crm
  - ui
  - notificaciones
---

# Spec — Ajustes de UI del hub y menciones con @

> [!NOTE]
> Sale de la prueba en navegador de [[arquitectura/Spec - Navegacion Unificada del Hub|Navegación unificada]] (2026-10-10). Parte A son ajustes visuales sobre pantallas existentes; Parte B es una función nueva (menciones + notificaciones).

## 1. Objetivo y entrega

- **Parte A** entra en el despliegue único pendiente (Fase 1 CRM + navegación).
- **Parte B** (menciones) sale en el despliegue siguiente. Necesita una migración en producción (OK del usuario antes de aplicar).

**Éxito:** el hub se ve coherente (calendarios, casillas y botones con el mismo diseño), la ficha y Tareas se leen sin ruido, y cualquiera puede escribir `@nombre` en una nota para que esa persona lo vea y conteste.

---

# Parte A — Ajustes de UI

## A1. Calendario propio

- Componente compartido `app/components/ui/DatePicker.tsx` con dos modos: `single` (un día) y `range` (rango). Sale de extraer y generalizar `RangeCalendar` de `app/components/mapa/DateRangeChips.tsx`; el mapa pasa a usar el compartido.
- Disparador: botón con aspecto de `form-input` + ícono `Calendar`, muestra la fecha en formato `dd mmm yyyy` (es-VE) o el placeholder.
- Popover: fondo `--bg-surface`, borde `--border`, `--radius-md`, sombra de tarjeta. Mes con flechas `ChevronLeft/Right`, semana empieza en lunes, hoy marcado con anillo, día elegido con relleno `--accent`, rango con fondo `--accent` al 12 %.
- Animación: abre con opacidad 0→1 y escala 0.96→1 en 160 ms `var(--ease)`; cierra con la inversa antes de desmontar. Con `prefers-reduced-motion: reduce` aparece/desaparece sin animación.
- Teclado: flechas mueven el día enfocado (±1 / ±7), `PageUp/PageDown` cambian de mes, `Enter`/`Espacio` eligen, `Esc` cierra y devuelve el foco al disparador. Clic fuera cierra.
- Admite `min`/`max` opcionales y un botón "Limpiar" cuando el campo es opcional.
- Valor: string `YYYY-MM-DD` (igual que el `input type="date"` actual) para no tocar queries ni mutaciones.
- **Reemplaza los 6 campos nativos:** `TaskFilters` y `TimePeriodSelector` (dos campos `single` desde/hasta con `min`/`max` cruzados; se conserva el arrastre de fechas que ya hacen), `ActivitiesPanel`, `NewDealModal`, página de oportunidad (`[dealId]`), `RestockFormModal`.
- Lógica pura testeable en `app/lib/ui/calendario.ts`: matriz del mes (semanas con lunes primero, días de relleno), movimiento por teclado con saltos de mes, y "dentro del rango".

## A2. Botón de crear pequeño (navy)

- Nueva clase `.btn-crear` en `globals.css`: `width:auto`, alto ~32 px, `padding: 6px 12px`, `font-size: var(--text-sm)`, 600, fondo `--accent` (navy `#00205C`), texto blanco, `--radius-sm`, ícono `Plus` 14 px, hover `--accent-light`, `:active` escala .97, foco visible.
- Va en la esquina superior derecha del encabezado de cada página (misma fila del `h1`).
- Se aplica a: "Nueva oportunidad" (Pipeline, encabezado y estado vacío), "Cliente nuevo" (Clientes), "Oportunidad" y "Contacto" (ficha de cliente), "Agregar sucursal" (Sucursales; sigue siendo el aviso de "próximamente" que ya tiene).
- `.btn-primary` no se toca (lo usan formularios y modales).

## A3. Ficha de cliente en listas

- Pestañas **Sucursales** y **Oportunidades** usan la misma tabla `cfg-table` que Contactos, dentro de `section.card`.
- Sucursales: columnas Nombre · Estado · Municipio · Última visita (relativa, con `formatUltimaVisita`). Fila entera es enlace a `/panel/tiendas/{id}`.
- Oportunidades: Nombre · Etapa (punto con el color de la etapa + nombre) · Monto · Cierre esperado · Responsable. Fila enlaza a `/panel/crm/oportunidades/{id}`. Las cerradas siguen en el `<details>` plegable, también como tabla, con columna Resultado (Ganada/Perdida) en lugar de Etapa.
- En celular (<768 px) la tabla se desplaza horizontalmente con la primera columna fija, igual que Clientes.

## A4. Filtros del mapa

- Abrir/cerrar grupo con animación de altura (`grid-template-rows: 0fr ↔ 1fr`, 200 ms `var(--ease)`), chevron único que gira 90°. Sin animación con reduced-motion. Se mantiene `aria-expanded` y el contenido cerrado queda `inert`.
- Componente `app/components/ui/Checkbox.tsx`: botón `role="checkbox"` con `aria-checked` true/false/"mixed", 16 px, radio 4 px, borde 1.5 px `--text-muted`; marcado = relleno `--accent` + ícono `Check` blanco; mixto = relleno `--accent` + `Minus`. Transición de color 150 ms. `Espacio` alterna.
- Reemplaza la `Casilla` de grupo y los `input type="checkbox"` de ítems en `MapFilterSidebar`. Queda disponible para el resto de la app (el check de recordatorios de `ActivitiesPanel` también lo usa).

## A5. Tareas en dos pestañas

- `Segmented` arriba: **Tareas** | **Analíticas**, con `?tab=tareas|analiticas` (por defecto `tareas`), mismo patrón que la ficha de cliente (`parseTab` puro + test).
- Tareas: chips de estado, `TaskFilters` y la lista.
- Analíticas: todo `TaskSummaryPanel` (abiertas, antigüedad, por vendedor, más quiebres). Los filtros de vendedor/fechas aplican a ambas pestañas (siguen en la URL).

---

# Parte B — Menciones con @

## B1. Dónde

Se puede mencionar en:
1. Notas/actividades de una oportunidad (`deal_activities`).
2. Notas de sucursal y de contacto (`contact_engagements`; hoy toda nota pertenece a una sucursal, con o sin contacto).

## B2. Cómo se escribe

- Al teclear `@` en el campo de nota aparece una lista de usuarios mencionables filtrada por lo que se escribe (sin acentos, por nombre). Flechas + Enter o clic eligen; Esc cierra.
- En el texto guardado la mención queda como token `@[Nombre Apellido](uuid)`. En pantalla se pinta como `@Nombre Apellido` resaltado (fondo `--accent` 10 %, texto `--accent`, 600).
- **Mencionables:** usuarios activos con rol `admin`, `vendedor`, `colaborador`, o mercaderistas con `is_supervisor`. Los mercaderistas de calle no usan el hub y no aparecen. Se obtienen con `fn_usuarios_mencionables()` (definer, devuelve solo `id, full_name`).
- Lógica pura en `app/lib/menciones.ts`: detectar la consulta activa tras `@` según el cursor, insertar el token, separar el texto en partes (texto / mención) para pintar, y extraer ids.

## B3. Base de datos

**Tabla `mentions`:**

| Columna | Tipo | Nota |
|---|---|---|
| `mention_id` | uuid pk | |
| `mentioned_user_id` | uuid → users | a quién |
| `author_user_id` | uuid → users | quién escribió |
| `source` | text | `'deal_activity'` \| `'engagement'` |
| `activity_id` | uuid null → deal_activities (cascade) | |
| `engagement_id` | uuid null → contact_engagements (cascade) | |
| `deal_id` | uuid null | para el permiso y el enlace |
| `store_id` | uuid null | para el permiso y el enlace |
| `contexto` | text | "Cliente · Oportunidad" o "Sucursal" al momento de crear |
| `extracto` | text | primeros 140 caracteres de la nota con los tokens pasados a `@Nombre` |
| `created_at` | timestamptz | |
| `read_at` | timestamptz null | |

- Única por (`mentioned_user_id`, `activity_id`) y (`mentioned_user_id`, `engagement_id`).
- **RLS:** select y update solo filas propias (`mentioned_user_id = auth.uid()`); update solo puede cambiar `read_at`. Sin insert/delete para clientes: las filas las crea el trigger.
- **Trigger `AFTER INSERT`** (definer) en `deal_activities` y `contact_engagements`: extrae los uuid de los tokens, descarta el autor, ids repetidos y usuarios inactivos o no mencionables, y crea una fila por persona.
- Notas existentes no se reprocesan; editar una nota no está soportado hoy (no aplica).

## B4. Acceso de quien es mencionado (solo lectura + contestar)

- `fn_mencionado_en_deal(deal_id)` y `fn_mencionado_en_store(store_id)` (definer): existe una mención para `auth.uid()` ahí.
- **Oportunidad:** `deals_read` suma `or fn_mencionado_en_deal(deal_id)`. `deal_activities` se separa en políticas: lectura `fn_can_see_deal(deal_id) or fn_mencionado_en_deal(deal_id)`; insertar con la misma condición y `author_user_id = auth.uid()`; actualizar/borrar sigue solo con `fn_can_see_deal`. `deals_update` no cambia → no puede editar ni mover de etapa.
- **Sucursal:** `stores_read` suma `or fn_mencionado_en_store(store_id)`; `engagements_read` suma lo mismo. Insertar nota ya está permitido cuando `author_user_id = auth.uid()`. `stores_update` y contactos no cambian.
- En la página de oportunidad, si el usuario no puede editar, se muestra en modo lectura (ya existe `readOnly`) y el nombre del cliente sale de la oportunidad; si su RLS oculta el cliente, se usa `contexto` de la mención.
- El permiso no caduca.
- El composer de notas se muestra a todo el que puede abrir la oportunidad (incluido quien solo lee); "solo lectura" deshabilita editar campos, etapa y marcar recordatorios.
- El **Pipeline** (kanban/lista) sigue mostrando solo las oportunidades propias (o todas para gerencia): las ajenas donde te mencionaron no aparecen ahí, solo se abren desde la campanita o el enlace.

## B5. Campanita y bandeja

- Ícono `Bell` en el pie del menú (encima de Configuración), con contador de no leídas (máx. "9+"). En el menú contraído queda solo el ícono con el punto/contador. En celular va en el encabezado superior (junto a la fecha), siempre visible.
- Cuenta con `select count` sobre `mentions where read_at is null`; se refresca al cambiar de ruta, al volver a la pestaña (`visibilitychange`) y cada 60 s.
- Al hacer clic abre un panel (popover en escritorio, hoja en celular) con las últimas 30 menciones: avatar con iniciales del autor, "**Autor** te mencionó en *contexto*", extracto y tiempo relativo. No leídas con punto navy. Clic → marca como leída y navega (`/panel/crm/oportunidades/{deal_id}` o `/panel/tiendas/{store_id}`). Botón "Marcar todas como leídas".
- Mismo lenguaje visual que el resto (tokens, animación de apertura de A1).

## B5b. Composer

El campo muestra `@Nombre Apellido` mientras se escribe (nunca el token crudo); al guardar se convierte a token, con el nombre más largo primero y solo con borde de palabra. En notas de una línea Enter guarda salvo con la lista abierta; en multilínea Ctrl/⌘+Enter guarda.

## B6. Fuera de alcance

Correo, push al celular, Realtime, menciones en otras pantallas (notas propias del cliente, tareas), editar notas, quitar permisos.

---

## 7. Pruebas

- **Puras (node:test):** `calendario.ts` (matriz, teclado, rango), `parseTab` de Tareas, `menciones.ts` (consulta activa, insertar token, partir para pintar, extraer ids, nombres con acentos).
- **SQL (dry run con `rollback`):** trigger crea filas por persona, ignora autor/duplicados/inactivos/mercaderista de calle; mencionado lee la oportunidad y sus notas, puede insertar nota, **no** puede `update` en deals ni en `deal_activities` ajenas; mencionado en sucursal la lee y lee sus notas, no puede actualizar la sucursal; un tercero no ve las menciones de otro; anon no ejecuta las funciones.
- **Navegador (usuario):** cada ajuste A1–A5 y el flujo completo de mención con dos usuarios.

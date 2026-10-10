---
title: "Spec — Navegación unificada del hub (menú lateral, Clientes único, Inicio)"
date: 2026-10-10
status: diseño aprobado en chat, pendiente de revisión del spec
tags:
  - spec
  - hub
  - navegacion
  - crm
  - arquitectura
---

# Spec — Navegación unificada del hub

> [!NOTE]
> Sale de la prueba en navegador de la Fase 1 del CRM ([[arquitectura/Spec - CRM Pipeline de Ventas|Spec CRM]]). La decisión de fondo está en [[decisiones/ADR-013-Hub-Unico-Sin-Modulos-En-Navegacion|ADR-013]]. Mockups de la sesión: `.superpowers/brainstorm/71718-1791665910/content/` (`menu-lateral.html`, `clientes-unificado-v2.html`, `arrastre-tarjetas.html`).

## 1. Objetivo

El hub deja de verse como dos aplicaciones (Tracker y Ventas con un botón "Ir a…") y pasa a ser **un solo hub** con un menú lateral que agrupa las vistas. Se publica junto con la Fase 1 del CRM: **no se despliega nada hasta terminar esto**.

**Éxito:** un usuario entra, ve un único menú, encuentra clientes en un solo lugar y puede mover oportunidades en el kanban con un arrastre que se siente físico.

## 2. Alcance

**Entra:**
1. Menú lateral colapsable (propuesta B · por área).
2. Lista única de Clientes + ficha con pestañas.
3. Inicio = bienvenida + tablero actual del tracker.
4. Efecto de arrastre A (levantar e inclinar) en el kanban.

**No entra (después):** vista propia de Contactos · analíticas del Pipeline · pestaña "Usuarios y accesos" en Configuración (los roles de Ventas se siguen dando por SQL, ej. Jollalvis).

## 3. Menú lateral

### 3.1 Estructura (igual para todos los usuarios)

| Grupo | Ítem | Icono (lucide) | Ruta | Activo cuando |
|---|---|---|---|---|
| — | Inicio | `LayoutDashboard` | `/panel` | ruta exacta `/panel` |
| Cartera | Clientes | `Building2` | `/panel/clientes` | `/panel/clientes` y `/panel/clientes/*` |
| Cartera | Sucursales | `Store` | `/panel/tiendas` | `/panel/tiendas` y `/panel/tiendas/*` |
| Ventas | Pipeline | `SquareKanban` | `/panel/crm` | `/panel/crm` y `/panel/crm/oportunidades/*` |
| Trade | Tareas | `ClipboardList` | `/panel/tareas` | prefijo |
| Trade | Mercaderistas | `Users` | `/panel/mercaderistas` | prefijo |
| Trade | Mapa | `Map` | `/panel/mapa` | prefijo |

- "Tiendas" se renombra **Sucursales** en el menú y en el título de la página. La URL `/panel/tiendas` no cambia.
- La estructura vive en **un solo archivo de configuración** (lista de grupos e ítems) del que leen el menú lateral y la barra inferior. Se elimina el selector de módulos ("Ir a Ventas / Ir a Tracker") y la redirección por módulo.

### 3.2 Pie del menú (de arriba hacia abajo)

1. **Configuración** (`Settings`) → `/panel/configuracion`. Solo si `canConfigure(role)` (como hoy).
2. **Contraer / Expandir menú** (`PanelLeftClose` / `PanelLeftOpen`).
3. **Usuario**: iniciales + nombre + rol; botón de cerrar sesión (`LogOut`).

La fecha que hoy está en el pie del sidebar se elimina.

### 3.3 Comportamiento expandido / contraído

- Expandido: 248 px, icono + texto, títulos de grupo visibles.
- Contraído: 68 px, solo iconos; los títulos de grupo se convierten en una línea separadora; al pasar el ratón (o enfocar con teclado) aparece un tooltip con el nombre.
- Transición de ancho ~220 ms; el texto se desvanece, no salta.
- El estado se guarda en `localStorage` (`hub:sidebar`). Si `localStorage` falla, arranca expandido.
- Accesibilidad: el botón tiene `aria-expanded` y `aria-label`; los ítems contraídos conservan su nombre accesible (`aria-label`); el ítem activo lleva `aria-current="page"`.

### 3.4 Celular y tablet (< 1024 px)

Sin sidebar, como hoy: barra inferior con **Inicio · Clientes · Pipeline · Tareas** + **Más** (bottom sheet existente) con Sucursales, Mercaderistas, Mapa y, si aplica, Configuración. El encabezado móvil mantiene el botón Salir.

## 4. Permisos

- **Nadie tiene secciones ocultas**, salvo Configuración (solo `canConfigure`).
- Los **datos** siguen las reglas de la Fase 1 sin cambios en la base: el vendedor ve sus oportunidades y los clientes que atiende; gerencia y admin del CRM ven todo; el tracker sigue con su alcance por cliente (ADR-006).
- Se elimina el guard `panel/crm/layout.tsx` que mandaba a `/panel` a quien no tenía el módulo CRM.
- Quien no tiene rol en Ventas (`fn_crm_role()` nulo) entra al Pipeline y ve un estado vacío: "Tu usuario no tiene oportunidades asignadas. Pídele a un administrador acceso a Ventas." Los botones "+ Oportunidad" y "+ Cliente nuevo" no se muestran para ese usuario (la base igual los rechazaría con `sin_acceso_crm`).
- `user_modules` se conserva: las filas `crm` siguen dando el rol de Ventas. Las filas `tracker` dejan de usarse para la navegación (no se borran).

## 5. Clientes unificado

### 5.1 Lista `/panel/clientes`

Reemplaza a la lista actual del tracker (tarjetas → `/panel/tiendas?client=`) y a `/panel/crm/clientes`.

**Columnas** (la columna Cliente queda fija al deslizar horizontalmente):

| Columna | Origen |
|---|---|
| Cliente (nombre + RIF debajo) | `clients.name`, `clients.rif` |
| Canal | `clients.business_channel` |
| Estado | `clients.status` → badge Activo / Prospecto |
| Sucursales | nº de `stores` activas del cliente |
| Zonas | `estado` distintos de esas sucursales, ordenados por nº de sucursales: los 3 primeros + "+N" |
| Contacto principal | contacto de sede (`store_id` nulo) más antiguo del cliente: nombre + cargo |
| Lo atiende | nombres de `client_assignments` → `users`; "Sin asignar" si no hay |
| Última visita | `check_in_time` más reciente de una visita no `skipped` en sus sucursales, en relativo ("Hoy", "Ayer", "Hace N días") |
| Cumpl. mes | paradas planificadas en rutas no especiales del mes en curso hasta ayer, sobre sucursales del cliente, cumplidas (misma regla que `fn_dash_cumplimiento`: propia o cubierta) / planificadas. "—" si no hay planificadas |
| Oportunidades | abiertas visibles para el usuario: "N · $monto"; "—" si no hay |

**Controles:** búsqueda por nombre o RIF (sin acentos, como hoy) · filtro Activos / Prospectos / Todos (por defecto Todos) · filtros Estado, Municipio y Vendedor (los tres de la lista actual del tracker) · botón **+ Cliente nuevo** (solo con rol de Ventas; usa `NewClientModal` existente) · filtros en la URL como el resto del hub.

Con rol de Ventas y 2+ letras en la búsqueda se mantiene el bloque "De otros vendedores" de la Fase 1 (nombre + quién lo atiende, vía `fn_crm_buscar_clientes`).

Clic en una fila → ficha. **Celular:** cada cliente es una tarjeta con nombre, estado, sucursales, lo atiende y oportunidades.

### 5.2 Datos: funciones `fn_clientes_resumen()` y `fn_cliente_sucursales(uuid)`

`fn_clientes_resumen()` devuelve una fila por cliente con todas las columnas de 5.1 (más `municipios text[]`, `estados text[]` ordenados por nº de sucursales y `atienden_ids uuid[]` para filtrar en el cliente). `fn_cliente_sucursales(p_client_id)` devuelve las sucursales activas de un cliente con su última visita (pestaña Sucursales de la ficha).

- `SECURITY DEFINER`, `search_path = ''`, `STABLE`. **Corrección al diseño del chat:** con `SECURITY INVOKER` las columnas salían incompletas según el rol (un vendedor solo ve su propia fila de `client_assignments`, y quien no es admin del tracker no ve todas las sucursales/visitas), así que la función lee como definer y **aplica el alcance explícitamente**:
  - Clientes: el mismo criterio que la política `clients_select` hoy, sin mercaderistas: `fn_is_admin() or fn_is_colaborador() or fn_crm_is_manager() or client_id in fn_my_client_ids()`.
  - Oportunidades: el mismo criterio que `deals_read`: dueño = yo o gerencia/admin del CRM.
  - Sucursales, visitas, rutas, contactos y vendedores asignados: completos para cada cliente visible (son datos agregados del cliente, igual que hoy `fn_crm_buscar_clientes` ya muestra quién atiende a cualquier cliente).
- Solo `clients.active = true` y `stores.active = true`.
- Ejecutables por `authenticated`; revocadas a `anon` y `public`.
- Archivo: `tools/migraciones/2026-10-10-hub-01-clientes-resumen.sql`. **Se aplica en producción solo con OK explícito del usuario**, con verificación previa en un dry run dentro de `BEGIN … ROLLBACK`.

### 5.3 Ficha `/panel/clientes/[clientId]`

Se mueve la ficha actual de `/panel/crm/clientes/[clientId]` y se reorganiza en pestañas:

- **Encabezado:** nombre, badge de estado, RIF, canal, "Lo atiende", botón **+ Oportunidad** (solo con rol de Ventas).
- **Sucursales** (por defecto): tarjetas con nombre, estado · municipio y última visita (de `fn_cliente_sucursales`); enlazan a `/panel/tiendas/[storeId]`.
- **Contactos:** contactos de sede y de sucursal juntos, con cargo, dónde (Sede / nombre de sucursal) y cumpleaños; alta y edición con el `ContactFormModal` actual (selector de sucursal opcional, como hoy).
- **Oportunidades:** las visibles para el usuario (abiertas y cerradas), con etapa, dueño y monto; enlazan a la ficha de oportunidad.

La pestaña activa va en la URL (`?tab=sucursales|contactos|oportunidades`).

### 5.4 Redirecciones

- `/panel/crm/clientes` → `/panel/clientes`
- `/panel/crm/clientes/[clientId]` → `/panel/clientes/[clientId]`
- Todos los enlaces internos (pipeline, oportunidad, sucursal) apuntan a la ruta nueva.

## 6. Inicio

1. **Bienvenida:** "Hola, {nombre}" + fecha.
2. **Lo de hoy** (tarjetas compactas):
   - Mis oportunidades que cierran en los próximos 7 días (por `expected_close_date`, solo abiertas, dueño = yo). Oculta si no tengo rol de Ventas.
   - Cumpleaños de contactos en los próximos 7 días (se reutiliza el componente actual `Cumpleanos`).
3. **Accesos rápidos:** + Oportunidad (con rol de Ventas), Ver pipeline, Ver clientes.
4. **Tablero del tracker** tal cual hoy (selector de período, KPIs, cumplimiento, anomalías, tiendas críticas, etc.). El bloque de cumpleaños del tablero se quita para no repetirlo.

## 7. Arrastre en el Pipeline (efecto A)

- Se reemplaza el arrastre HTML5 nativo de `KanbanBoard` por **dnd-kit** (`@dnd-kit/core`), con sensores de puntero (umbral de 5 px para no robar clics), táctil y teclado.
- **Al tomar:** la tarjeta (en un `DragOverlay`) escala a 1.04, gana sombra profunda y se inclina según la velocidad horizontal (máx. ±8°), volviendo a 0° cuando se queda quieta.
- **Mientras arrastra:** en el origen queda un hueco punteado; la columna bajo el puntero se ilumina (azul en etapas abiertas, verde en Ganado, rojo en Perdido).
- **Al soltar:** la tarjeta viaja a su lugar y "aterriza" con un rebote corto (~380 ms). Ganado/Perdido siguen abriendo `CloseDealModal`; si se cancela, la tarjeta vuelve a su columna.
- **Teclado:** espacio para tomar, flechas para cambiar de columna, espacio para soltar, Esc para cancelar; anuncios en español para lectores de pantalla.
- **Movimiento reducido:** con `prefers-reduced-motion` no hay inclinación ni rebote, solo sombra.
- La vista lista (celular) no cambia.

## 8. Pruebas

- **Unitarias (`node:test`):**
  - Configuración del menú: el orden de grupos e ítems es el de la tabla 3.1; Configuración solo aparece con `canConfigure`; la barra inferior tiene exactamente Inicio, Clientes, Pipeline y Tareas y "Más" el resto.
  - `isActive`: `/panel` no activa nada más; `/panel/crm/oportunidades/x` activa Pipeline; `/panel/clientes/x` activa Clientes; `/panel/tiendas/x` activa Sucursales.
  - Formateo de la lista: zonas ("Caracas, Zulia, Lara +2"), última visita relativa, oportunidades "N · $monto" / "—", cumplimiento "—" sin planificadas.
  - Filtros de clientes: búsqueda por nombre/RIF sin acentos, Activos/Prospectos, estado y municipio; ida y vuelta por URL.
  - Inclinación del arrastre: función pura velocidad → grados, acotada a ±8.
- **SQL:** `tools/check_hub_clientes.sql` en dry run: un vendedor solo recibe sus clientes; gerencia recibe todos; el conteo de sucursales y el cumplimiento coinciden con consultas directas para un cliente de muestra.
- **Build:** `tsc`, `lint`, `next build` sin errores; suite completa en verde.
- **Prueba en navegador** del usuario antes de desplegar.

## 9. Entrega

1. Implementación en la rama `feat/crm-fase1` (sigue sin desplegar).
2. Migración `fn_clientes_resumen` en producción **con OK del usuario**.
3. Prueba en navegador → limpieza de datos de prueba → despliegue único de Fase 1 + navegación **con OK del usuario**.
4. Vault: Mapa de Módulos, Roadmap, Esquema Base Datos, Log; cierre V.O.L.T.

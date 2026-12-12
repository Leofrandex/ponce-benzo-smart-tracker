---
title: Registro de Decisiones Arquitectónicas (ADRs)
date: 2026-05-22
tags:
  - decisiones
  - adr
  - indice
---

# Registro de Decisiones Arquitectónicas (ADRs) — Ponzivenzo Smart Tracker

Este documento actúa como índice histórico de todas las decisiones importantes tomadas sobre la arquitectura, diseño técnico y stack tecnológico del proyecto. Cada decisión se detalla en una nota individual siguiendo el formato estándar de un ADR (Architectural Decision Record).

## 📂 Registro de ADRs

| Código | Decisión / Título | Estado | Fecha | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| [[decisiones/ADR-001-Next-RN-Split\|ADR-001]] | Split de Arquitectura Dual (Next.js + React Native Expo) | `aceptado` | 2026-05-22 | Separación del PWA en panel supervisor web y app móvil nativa por límites de geolocalización. |
| [[decisiones/ADR-002-Modelo-CRM\|ADR-002 — Modelo de Datos CRM]] | Modelo de Datos CRM (Contactos, Tareas, Competencia y Anomalías) | `aceptado` | 2026-06-01 | Expansión del esquema para CRM: contactos, bitácora, tareas, competencia, jerarquía supervisor y trigger anomalía→tarea. |
| [[decisiones/ADR-003-Supabase-Desde-Cero\|ADR-003]] | Recrear el proyecto Supabase desde cero con Schema v2.0 consolidado | `aceptado` | 2026-06-07 | Proyecto nuevo + schema de una sola capa alineado 1:1 con el UI; hardening RLS (SECURITY DEFINER, tasks sin INSERT de cliente); priority eliminado del producto. |
| [[decisiones/ADR-004-Nivel-Cliente-Piloto-Farmatodo\|ADR-004]] | Nivel Cliente (cadena) + Piloto Farmatodo como fuente de verdad | `aceptado` | 2026-06-15 | Tabla `clients` (cadena) + FK en stores; Excel de Farmatodo como SSOT del piloto (45 tiendas con datos + rutas); resto desactivado; alta de Jonathan. |
| [[decisiones/ADR-005-Anomaly-Type-Array\|ADR-005]] | Anomaly Type como Array (TEXT[] en Supabase + JSON en SQLite) | `aceptado` | 2026-06-22 | `visits.anomaly_type` migrado de `TEXT` a `TEXT[]`; móvil usa JSON-en-TEXT en SQLite; trigger `fn_create_task_from_anomaly` con UNNEST crea una task por anomalía con dedup. Alternativa `visit_anomalies` descartada por mayor complejidad de sync. |

| [[decisiones/ADR-006-Alcance-Por-Cliente\|ADR-006]] | Alcance por cliente asignado sustituye a la jerarquia supervisor-mercaderista | `aceptado` | 2026-08-13 | Tabla `client_assignments` (33 filas, 11 personas) + 4 funciones `SECURITY DEFINER`; RLS reescrita en 10 tablas y el bucket de fotos; rol `vendedor` en vez de `supervisor`; **rol y asignacion son ejes independientes** (un mercaderista puede tener cuentas); el gerente de distrito se modela como asignaciones explicitas, sin jerarquia en RLS. Cerrada de paso una escalada de privilegios preexistente en `users_own_profile`. |

| [[decisiones/ADR-007-Productos-Y-Supervision-Movil\|ADR-007]] | Productos en anomalías, supervisión de Jonathan y reportes sueltos | `aceptado` | 2026-08-17 | Catálogo `products` (34 SKUs) + tabla puente `visit_anomaly_products` **por tipo de anomalía**, aditiva: `visits.anomaly_type` sigue siendo `TEXT[]` (coherente con ADR-005). `users.is_supervisor` en vez de un cuarto rol, para no reauditar las políticas del ADR-006. `visits.supervisor_present_user_id` lo marca el mercaderista por visita. El reporte suelto reutiliza ruta especial + jornada corta (GPS solo durante el reporte) y **cubre la ruta del ausente** en `fn_dash_cumplimiento`. Índice único de `routes` partido en dos parciales. |

| [[decisiones/ADR-008-Cuenta-Maestra-Colaborador\|ADR-008]] | Cuenta maestra `colaborador` para recorridos de la dirección | `aceptado` | 2026-08-31 | Cuarto rol `colaborador` + **una sola cuenta compartida** que sustituye al `admin` entrando a la APK con su cuenta personal. `fn_is_colaborador()` se suma con `OR` **solo** a `stores_read`/`clients_select` (catálogo completo para el reporte suelto); **no** hereda la rama global de `fn_is_admin()` sobre visitas, tareas, pings ni storage. La escritura ya estaba cubierta por las políticas `*_own`. El admin conserva el login móvil, pierde la pestaña de reporte. Precio explícito: la visita no identifica a la persona — mitigable con el selector de acompañante del ADR-007. |

| [[decisiones/ADR-009-Reposiciones-Como-Registro-Propio\|ADR-009]] | Reposiciones como registro propio | `aceptado` | 2026-09-28 | Tablas `restocks` + `restock_products`; trigger sobre `visits` que copia `last_restock_date` (la app no cambia, nunca lanza); backfill de 77 visitas; alta desde el panel con RPC SECURITY INVOKER para admin/vendedor que ven la tienda; borrado por autor (panel) o admin. |
| [[decisiones/ADR-010-Tipografia-Hub\|ADR-010]] | Tipografía del hub: Plus Jakarta Sans y escala fija | `aceptado` | 2026-09-29 | `next/font` en lugar del `@import` roto, que dejaba Arial en producción. Tokens `--text-*` de 11 a 40 px, pesos 400/500/600 (700 solo en el KPI), sin subrayados. Solo el hub. |
| [[decisiones/ADR-011-Navegacion-Instantanea-Hub\|ADR-011]] | Navegación instantánea del hub | `aceptado` | 2026-09-29 | `loading.tsx` con skeleton por sección, caché stale-while-revalidate en `useSupabaseQuery` (con `key`, se vacía al cambiar de usuario) y middleware con `getSession()` en navegación RSC/prefetch (`getUser()` sigue en cargas completas). |
| [[decisiones/ADR-012-CRM-Centrado-En-Cuenta\|ADR-012]] | CRM centrado en la cuenta | `aceptado` | 2026-09-30 | La oportunidad y el contacto cuelgan del cliente (sucursal del contacto opcional); prospecto = cliente en estado prospecto; sucursales en negociación que se activan al ganar; tipos de negocio fijos; un pipeline con etapas configurables (Ganado/Perdido fijos). Ver [[arquitectura/Spec - CRM Pipeline de Ventas\|Spec CRM]]. |
| [[decisiones/ADR-013-Hub-Unico-Sin-Modulos-En-Navegacion|ADR-013]] | Hub único sin módulos en la navegación | `aceptado` | 2026-10-10 | Un solo menú lateral colapsable agrupado por área (Inicio · Cartera · Ventas · Trade), igual para todos; los datos siguen limitados por rol (RLS); una sola lista de Clientes. `user_modules` solo da el rol de Ventas. Ver [[arquitectura/Spec - Navegacion Unificada del Hub|Spec Navegación]]. |
| [[decisiones/ADR-014-Sucursales-Propuestas\|ADR-014]] | Sucursales propuestas desde la app | `aceptado` | 2026-10-15 | Tabla `store_proposals` separada de `stores` para sucursales registradas por GPS desde la app; un admin las aprueba (crea la sucursal) o las rechaza (duplicada, con opción de corregir GPS) desde el hub. No toca rutas ni genera visita. Migración escrita, pendiente de aplicar. |
| [[decisiones/ADR-015-Base-Comun-Vault\|ADR-015]] | El vault adopta la base común de oito | `aceptado` | 2026-10-21 | Se agregan `00-inicio.md` (entrada para V.O.L.T.) y `bitacora.md`; `Home.md`, `logs/`, `pendientes/` y `decisiones/` siguen igual y hacen de piezas de la base. Sin carpetas nuevas. |
| [[decisiones/ADR-016-Sucursales-Sin-GPS\|ADR-016]] | Sucursales sin GPS | `aceptado` | 2026-10-25 | `stores.master_lat/lng` opcionales (las dos o ninguna; null = GPS pendiente) para cargar 19 tiendas nuevas del CSV de rutas sin coordenada. El mapa las omite, la ficha muestra "Pendiente" y el check-in no avisa distancia. Si el CSV y la base difieren en GPS, manda la base. |
| [[decisiones/ADR-020-Permisos-Por-Area\|ADR-020]] | Permisos por área y alta de usuarios desde el hub | `aceptado` | 2026-12-09 | Tipos mercaderista/miembro/administrador, áreas Cartera/Ventas/Trade, reporte suelto, clientes asignados; Ventas por cliente asignado; dos fases (sincronía con roles viejos, luego RLS por área). Desaparecen supervisor y colaborador. |
| [[decisiones/ADR-019-Editor-Semana-A-Semana\|ADR-019]] | Editor de rutas semana a semana | `aceptado` | 2026-11-08 | El editor solo edita la semana que viene, arranca de lo que el mercaderista haría esa semana y guarda todo semanal desde ese lunes. Sin frecuencias ni fecha. Base sin cambios. |
| [[decisiones/ADR-018-Actualizaciones-OTA\|ADR-018]] | Actualizaciones OTA | `aceptado` | 2026-11-06 | Cambios de JavaScript por `eas update`, canal `preview`, con aviso y barra en la app. Los cambios nativos siguen por APK. |
| [[decisiones/ADR-017-Rutas-Fijas-Versionadas\|ADR-017]] | Rutas fijas versionadas | `aceptado` | 2026-10-29 | Una ruta fija por mercaderista (lunes a viernes), versionada en `route_plans`/`route_plan_stops`, con frecuencia de 1 a 4 semanas desde un lunes ancla. Se materializa en `routes` (hoy + 8 semanas) con cron nocturno; la app móvil y los dashboards no cambian. Sin migración automática: fecha límite 31-12-2026. |

---

## 🛠️ Cómo registrar un nuevo ADR
1. Crea un nuevo archivo en esta carpeta con el nombre `ADR-XXX-Nombre-ADR.md`.
2. Utiliza la plantilla [[templates/Template - ADR|Template - ADR]] para estructurarlo.
3. Rellena los metadatos YAML y las secciones correspondientes.
4. Agrega una nueva fila al final o inicio de la tabla en esta página enlazando la nota.
5. Los estados posibles son: `propuesto`, `aceptado`, `rechazado`, `superado`.

---
title: "Sesión: Log-2026-11-12 (CRM unido con master y limpieza de ramas)"
date: 2026-11-12
tags:
  - log
  - sesion
  - crm
  - git
---

# Log de Sesión: 2026-11-12 — CRM unido con master

## 📝 Resumen de la Sesión
Se retoma el CRM. La carpeta principal (`feat/crm-fase1`) acumulaba 43 archivos sin commitear: en su mayoría borradores de trabajo que después se publicó en `master` desde otros worktrees. Se separó lo único, se descartó lo repetido, se borraron las ramas terminadas y se unió `master` en la rama del CRM. La rama queda 44 commits por delante de `master` y 0 por detrás.

## 🛠️ Cambios Realizados
- **Commits en `feat/crm-fase1`**:
  - `203c1b3` textos del CRM en tuteo.
  - `f85c2de` arreglo de BUG-038 (login colgado en local), que se había documentado el 14-oct sin commitear.
  - `d2c606e` rescate de 7 logs del vault, ADR-016, scripts de rutas en `tools/` y `vendedores.json` (Donovan reemplaza a Milagros).
- **Descartado**: copias viejas de código del hub y de la app (base 1.3.2) que `master` ya tiene en una versión más nueva. Se verificó línea por línea: lo distinto era solo una implementación anterior del mismo arreglo (BUG-040, sucursales sin GPS).
- **Merge `master` → `feat/crm-fase1`** (`753a5c4`), con 9 conflictos:
  - `clientes/page.tsx`: queda la lista nueva del CRM, más la pestaña **Carga masiva** y el formulario con obligatorios (`ClientFormModal`) para admin, que vienen de `master`. Los vendedores sin rol admin siguen creando prospectos con `NewClientModal`.
  - `tiendas/page.tsx`: el botón "Agregar sucursal" ahora funciona (lógica de `master`, estilo `btn-crear` del CRM).
  - `DateRangeChips.tsx`: se queda el calendario propio (`CalendarioMes`).
  - `package.json` / lock: se suma `@dnd-kit/sortable` (editor de rutas).
  - Vault: índices unidos. Los bugs que solo vivían en la rama del CRM se renumeraron después de los de `master`: login colgado BUG-038, reporte suelto BUG-039 y teléfono compartido BUG-040.
- **Verificación**: `tsc` limpio, `next lint` limpio, 259/259 pruebas (`npx tsx --test`).
- **Ramas borradas** (ya unidas a `master`): `fix/ota-id-en-jornadas`, `feat/perfil-metricas`, `feat/ronda-11-04`, `fix/tiendas-sin-gps`, con sus worktrees `ponce-benzo-ota-id` y `ponce-benzo-perfil`. Se activó `core.longpaths` porque Windows no podía borrar `node_modules`.

> [!NOTE]
> Producción ya tiene las tablas del CRM (`deals`, `pipeline_stages`, `user_modules`, `deal_contacts`, `lost_reasons`) y `fn_clientes_resumen`. No hay tablas de menciones.

> [!WARNING]
> El worktree `ponce-benzo-rutas-fijas` (`feat/rutas-semana-a-semana`) tiene 17 cambios sin commitear del editor de rutas: no se tocó. `hub-only` es una historia aparte, sin base común con `master` (abril–junio), y queda pendiente de decidir.

## 🚀 Próximos Pasos
- [ ] Revisar el CRM en `localhost:3000` y publicarlo (merge a `master`).
- [ ] Menciones con @ (tareas 8–12 del plan del 11-oct).
- [ ] Decidir qué hacer con `hub-only` y con los cambios sin commitear de `ponce-benzo-rutas-fijas`.

## 🔗 Enlaces Relacionados
- [[pendientes/Pendientes|Pendientes]]
- [[bugs/Registro de Bugs|Registro de Bugs]]

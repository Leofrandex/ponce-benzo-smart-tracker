---
title: Ponce & Benzo — Inicio
date: 2026-10-21
tags:
  - home
  - moc
  - ponce-benzo
updated: 2026-12-16
---

# Ponce & Benzo (Ponzivenzo Smart Tracker) — Inicio

> [!NOTE]
> Punto de entrada del vault (base común de oito). Reglas del proyecto: `CLAUDE.md` / `AGENTS.md` en la raíz de `ponce-benzo/`. Estado agregado en la Bóveda: `volt_brain/oito/proyectos/ponce-benzo/ponce-benzo-tracker.md`. El mapa de siempre sigue vivo en [[Home]].

## Qué es
App de control de rutas para los mercaderistas de campo de **Ponce & Benzo** (check-in con foto y GPS, modo offline) y un **hub** web de supervisión (dashboard, tareas, mapa, clientes; en `https://ponce-benzo.oitove.com` desde el 11-nov) que ahora suma un **pipeline de ventas (CRM)**. Stack: hub en Next.js (`hub/`), app móvil en Expo (`mobile/`), Supabase con PostGIS. Detalle: [[resumen/Resumen General|Resumen General]].

## Último estado (2026-12-16, `master`)
- **Incidente de campo (Daniel Villegas):** ruta que aparecía finalizada ([[bugs/Registro de Bugs|BUG-041]]) y GPS trabado en reporte suelto (BUG-042). Corregidos y publicados por OTA (`d08f3c47`, `10eac38f`); reporte suelto activado a Daniel. Ver [[logs/Log-2026-12-16|Log 2026-12-16]].

## Estado 2026-12-12 (`master`)
- **CRM Fase 2 en producción:** OTA de la pestaña Hoy, migraciones 01a/01b/01c, clave de servicio en Vercel y hub nuevo (`d9ab1ec`, READY). Ver [[logs/Log-2026-12-12|Log 2026-12-12]].
- Falta: smoke de Sebastián y la fase 2 de permisos (RLS por área) antes del 31-dic. También las rutas fijas de todos antes del 01-01-2027.
- Inducción para la persona que toma el desarrollo: `docs/induccion/Induccion-Ponce-Benzo.pdf`.

## Estado 2026-12-09 (rama `feat/crm-fase1`)
- CRM Fase 2 construida y revisada, **sin aplicar ni publicar**: usuarios y permisos por área, editor del pipeline, cambiar contraseña y pestaña Hoy. Ver [[decisiones/ADR-020-Permisos-Por-Area|ADR-020]] y [[logs/Log-2026-12-09|Log 2026-12-09]].
- Salida en orden obligatorio (ver [[pendientes/Pendientes|Pendientes]]): OTA instalada → migraciones 01a/01b/01c → clave en Vercel → hub.

## Estado 2026-11-17
- Editor de rutas: también edita la semana en curso (lun–jue, cambios desde mañana). En `master` (`6c9df97`) y en producción. Ver [[logs/Log-2026-11-17|Log 2026-11-17]] y [[decisiones/ADR-019-Editor-Semana-A-Semana|ADR-019]].

## Estado 2026-11-12 (rama `feat/crm-fase1`)
- CRM unido con `master`: lista nueva de clientes, más carga masiva y formularios de `master`. 259/259 pruebas, sin publicar todavía. Ver [[logs/Log-2026-11-12-crm-merge|Log 2026-11-12 (CRM)]].
- Migraciones del CRM ya aplicadas en producción. Faltan las menciones con @ (tareas 8–12 del plan del 11-oct).
- Ramas vivas: `feat/crm-fase1`, `feat/sucursales-nuevas`, `feat/rutas-semana-a-semana` (con cambios sin commitear) y `hub-only` (vieja, por decidir).

## Estado 2026-11-06 (rama `master`, worktree `ponce-benzo-rutas-fijas`)
- App 1.4.0 corregida por OTA: fotos y banner pasaron en un teléfono de prueba. El APK del equipo sigue sin compilar y el link no se envía todavía.
- Rutas de Elvis, Willian y Carlos Zurita reemplazadas de forma permanente desde el 9-nov (`Rutas_Caracas_9-13nov_v3.csv`); 48 tiendas activas de Caracas quedan sin ruta, por confirmar con el negocio.
- Detalle en `master`: `logs/Log-2026-11-06.md`, `decisiones/ADR-018-Actualizaciones-OTA.md` y la sección "App 1.4.0 y OTA" de `pendientes/Pendientes.md`.

## Estado anterior (del tracker, 2026-10-26)
- **Fase:** piloto en campo (Fase 3 del [[roadmap/Roadmap|Roadmap]]), que desde el 25-oct incluye Maracaibo y Barcelona: 7 mercaderistas y rutas cargadas del 26-oct al 31-dic ([[logs/Log-2026-10-25|Log 2026-10-25]]). Además, CRM Fase 1 y navegación nueva del hub construidas, sin publicar.
- **26-oct** ([[logs/Log-2026-10-26|Log 2026-10-26]]):
  - Ruta semanal por mercaderista publicada en el hub.
  - Reporte suelto arreglado en la base ([[bugs/Registro de Bugs|BUG-039]]).
  - App **1.3.2** compilada para instalar: teléfono compartido ([[bugs/Registro de Bugs|BUG-040]]), tiendas sin GPS y textos en español de Venezuela.
- **Dinero:** CRM aprobado el 9-oct ($2.000 en 40/30/30, anticipo de $800 pendiente) y mantenimiento unificado de $250/mes.
- **Siguiente paso:** aplicar y publicar la captura de sucursales nuevas (APK 1.4.0); ajustes visuales del CRM y publicar Fase 1 + navegación juntos; luego menciones con @.
- **Bloqueos:** GPS de 19 tiendas nuevas y 2 PDV del CSV sin sucursal (cliente); DNS de `ponce-benzo.com` para el correo por tarea; instalar la app 1.3.2 en los 7 teléfonos (el link vence el 9-nov).
- Lo vivo: [[pendientes/Pendientes|Pendientes]].

## Mapa del vault (base común)
- **Pendientes** → [[pendientes/Pendientes|pendientes/Pendientes]] (la carpeta `pendientes/` es la pieza; no hay `pendientes.md` suelto).
- **Decisiones** → `decisiones/`: [[decisiones/Registro de Decisiones|Registro de Decisiones]] (ADR-001…016; ADR-014 lo usa la rama `feat/sucursales-nuevas`).
- **Bitácora** → [[bitacora]] (hitos del vault desde 2026-10-21). El registro por sesión sigue en `logs/`.
- **Referencias** → no hay carpeta `referencias/`; hacen ese papel:
  - `resumen/`: [[resumen/Resumen General|Resumen General]] · [[resumen/Constitucion|Constitución]] (reglas inmutables y schemas) · [[resumen/Findings|Findings]].
  - `arquitectura/`: [[arquitectura/Arquitectura General|Arquitectura General]] · [[arquitectura/Esquema Base Datos|Esquema de Base de Datos]] · [[arquitectura/Ingesta - Mapeo de Datos|Ingesta]] · SOPs [[arquitectura/01_session_lifecycle|01]], [[arquitectura/02_visit_checkin|02]], [[arquitectura/03_offline_sync|03]], [[arquitectura/04_anti_fraud_camera|04]] · specs del CRM ([[arquitectura/Spec - CRM Pipeline de Ventas|CRM]], [[arquitectura/Spec - Hub Escritura CRM|escritura]], [[arquitectura/Spec - Navegacion Unificada del Hub|navegación]], [[arquitectura/Spec - Ajustes UI y Menciones|ajustes y menciones]]).

## Carpetas propias
- `bugs/`: [[bugs/Registro de Bugs|Registro de Bugs]].
- `largo-plazo/`: [[largo-plazo/Mapa de Modulos del Hub|Mapa de Módulos del Hub]] · [[largo-plazo/Propuesta - Pipeline de Ventas CRM|Propuesta CRM]] · [[largo-plazo/Reunion 2026-09-25 - Ajustes Tracker y Pipeline|Reunión 2026-09-25]] · ideas ([[largo-plazo/Anaquel Exhibicion Ideal|Anaquel]], [[largo-plazo/Historico Rotacion Productos|Rotación]], [[largo-plazo/Bitacora Cumpleanos|Cumpleaños]]).
- `templates/`, `inbox/` (material crudo; lo procesado pasa a `inbox/procesados/`).

## Historial
- [[logs/Session Logs|Session Logs]] — un log por sesión desde 2026-05-22.
- [[decisiones/Registro de Decisiones|Registro de Decisiones]] — ADRs con fecha.
- [[Home]] — mapa original del vault.
- Historia comercial: `ponce-benzo-bitacora.md` en la Bóveda.

---
title: Ponce & Benzo — Inicio
date: 2026-10-21
tags:
  - home
  - moc
  - ponce-benzo
updated: 2026-10-21
---

# Ponce & Benzo (Ponzivenzo Smart Tracker) — Inicio

> [!NOTE]
> Punto de entrada del vault (base común de oito). Reglas del proyecto: `CLAUDE.md` / `AGENTS.md` en la raíz de `ponce-benzo/`. Estado agregado en la Bóveda: `volt_brain/oito/proyectos/ponce-benzo/ponce-benzo-tracker.md`. El mapa de siempre sigue vivo en [[Home]].

## Qué es
App de control de rutas para los mercaderistas de campo de **Ponce & Benzo** (check-in con foto y GPS, modo offline) y un **hub** web de supervisión (dashboard, tareas, mapa, clientes) que ahora suma un **pipeline de ventas (CRM)**. Stack: hub en Next.js (`hub/`), app móvil en Expo (`mobile/`), Supabase con PostGIS. Detalle: [[resumen/Resumen General|Resumen General]].

## Estado actual (del tracker, 2026-10-15)
- **Fase:** piloto en campo (Fase 3 del [[roadmap/Roadmap|Roadmap]]) + CRM Fase 1 y navegación nueva del hub construidas, sin publicar.
- **Dinero:** CRM aprobado el 9-oct ($2.000 en 40/30/30, anticipo de $800 pendiente) y mantenimiento unificado de $250/mes.
- **Siguiente paso:** aplicar y publicar la captura de sucursales nuevas (APK 1.4.0); ajustes visuales del CRM y publicar Fase 1 + navegación juntos; luego menciones con @.
- **Bloqueos:** datos de las 85 tiendas de Maracaibo/Barcelona (cliente); DNS de `ponce-benzo.com` para el correo por tarea; instalar la app en los teléfonos.
- Lo vivo: [[pendientes/Pendientes|Pendientes]].

## Mapa del vault (base común)
- **Pendientes** → [[pendientes/Pendientes|pendientes/Pendientes]] (la carpeta `pendientes/` es la pieza; no hay `pendientes.md` suelto).
- **Decisiones** → `decisiones/`: [[decisiones/Registro de Decisiones|Registro de Decisiones]] (ADR-001…015; ADR-014 lo usa la rama `feat/sucursales-nuevas`).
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

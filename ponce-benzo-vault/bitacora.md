---
title: Ponce & Benzo — Bitácora del vault
date: 2026-10-21
tags:
  - bitacora
  - ponce-benzo
updated: 2026-10-21
---

> [!info] Lo más nuevo arriba. Hitos del vault desde 2026-10-21. El detalle por sesión sigue en [[logs/Session Logs|logs/]] (procedimiento de `CLAUDE.md`); la historia comercial, en `ponce-benzo-bitacora.md` de la Bóveda.

## 2026-11-12 — perfil móvil como panel de métricas
- La pestaña Perfil de la app pasa a ser "Tu recorrido hoy": avance de la ruta, realizadas, completadas, con anomalías y omitidas, anomalías por tipo y los últimos 7 días. Cierra SX-016. Publicado por OTA el mismo día. Detalle: [[logs/Log-2026-11-12|Log 2026-11-12]].

## 2026-10-26 — ruta semanal en el hub, reporte suelto y app 1.3.2
- El hub muestra la ruta de cada mercaderista por semana. El reporte suelto funciona por primera vez ([[bugs/Registro de Bugs|BUG-039]]). La app 1.3.2 resuelve el teléfono compartido ([[bugs/Registro de Bugs|BUG-040]]) y pasa los textos a español de Venezuela. Detalle: [[logs/Log-2026-10-26|Log 2026-10-26]].

## 2026-10-25 — rutas nuevas desde CSV y sucursales sin GPS
- Rutas del CSV cargadas en producción (7 mercaderistas; entran Zulia y Anzoátegui). Ahora `stores.master_lat/lng` pueden ir vacíos: [[decisiones/ADR-016-Sucursales-Sin-GPS|ADR-016]]. Detalle: [[logs/Log-2026-10-25|Log 2026-10-25]].

## 2026-10-21 — base común de vault
- Se agregan [[00-inicio]] (entrada para V.O.L.T.) y esta bitácora. Nada se movió ni se renombró: `Home.md`, `logs/`, `pendientes/` y `decisiones/` siguen igual. Decisión: [[decisiones/ADR-015-Base-Comun-Vault|ADR-015]].

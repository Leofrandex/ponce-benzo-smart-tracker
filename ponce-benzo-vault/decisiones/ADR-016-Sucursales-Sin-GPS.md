---
title: "ADR-016: Sucursales sin GPS"
date: 2026-10-25
status: aceptado
tags:
  - adr
  - decisiones
  - datos
---

# ADR-016: Sucursales sin GPS

* **Estado**: `aceptado`
* **Fecha**: 2026-10-25
* **Autores**: Agente de IA & Usuario

---

## Contexto
El CSV de rutas del 25-oct (`rutas_tracker.csv`, 7 mercaderistas, 305 PDV) trae **19 tiendas nuevas sin coordenada**: 11 en Caracas y 8 en Zulia y Anzoátegui. `stores.master_lat` y `master_lng` eran `NOT NULL`, así que no se podían crear. El negocio pidió cargarlas igual.

Se evaluaron tres opciones: una coordenada provisional (el centro de la zona), dejar el GPS vacío o esperar a tener la coordenada. El usuario eligió **GPS vacío**.

## Decisión
- `master_lat` y `master_lng` pasan a ser **opcionales**. `null` significa "GPS pendiente". El CHECK `stores_gps_completo` exige que estén las dos o ninguna. `master_location` es una columna generada y queda en null sola. Migración: `tools/migraciones/2026-10-25-stores-gps-opcional.sql`.
- **Hub**: el mapa omite las tiendas sin GPS, la ficha muestra "Coordenadas: Pendiente" y el formulario de edición acepta dejar las dos coordenadas vacías. Cuando llegue la coordenada, se carga desde ahí.
- **Móvil**: el check-in no muestra el aviso de distancia si la tienda no tiene GPS.
- Cuando el CSV y la base no coinciden en el GPS de una tienda que ya existe, **manda la base**. Hay 12 casos a más de 500 m; FTD Susana está a 32 km, un error claro del CSV.

## Consecuencias
### Positivas 👍
- Las rutas se cargan completas sin inventar coordenadas que contaminen el mapa y la verificación de check-in.
- La deuda queda visible: "Pendiente" en la ficha, y la lista sale con `select … where master_lat is null`.

### Negativas / Riesgos 👎
- Los check-ins en esas tiendas no se pueden verificar por distancia hasta que tengan GPS. En los reportes del hub cuentan como no verificados.
- La APK anterior a este cambio muestra el aviso amarillo de "fuera de rango" en esas tiendas. No se cae, y el arreglo entra en la próxima build.
- Todo código nuevo que use `master_lat` o `master_lng` tiene que contemplar `null`.

## Enlaces Relacionados
- [[logs/Log-2026-10-25|Log 2026-10-25]]
- [[decisiones/Registro de Decisiones|Registro de Decisiones]]
- [[roadmap/Roadmap|Roadmap del Proyecto]]

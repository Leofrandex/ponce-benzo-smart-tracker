---
title: "ADR-014: El vault adopta la base común de oito"
date: 2026-10-21
status: aceptado
tags:
  - adr
  - decisiones
  - vault
---

# ADR-014: El vault adopta la base común de oito

* **Estado**: `aceptado`
* **Fecha**: 2026-10-21
* **Autores**: Agente de IA & Sebastián

---

## Contexto
oito normaliza los vaults de todos sus proyectos para que V.O.L.T. y su encargado por proyecto (`encargado-ponce-benzo`) entren siempre por el mismo lugar: `<slug>-vault/` con `00-inicio.md`, `bitacora.md`, `pendientes`, `decisiones/` y `referencias/`. Este vault ya se llamaba `ponce-benzo-vault/`, así que no hay renombre. La normalización la aprobó Sebastián en el plan de V.O.L.T. del 2026-10-21.

## Decisión
- Se agregan dos notas en la raíz del vault: [[00-inicio]] (entrada para V.O.L.T.) y [[bitacora]] (hitos del vault desde 2026-10-21).
- No se crea ninguna carpeta ni se mueve contenido. Las piezas de la base son las de siempre: `pendientes/` ([[pendientes/Pendientes|Pendientes]]), `decisiones/` (este registro), y `resumen/` + `arquitectura/` hacen de `referencias/`.
- El procedimiento de `CLAUDE.md` no cambia: cada sesión sigue dejando su log en `logs/` y su fila en [[logs/Session Logs|Session Logs]]. [[Home]] sigue siendo el mapa del vault.

## Consecuencias
### Positivas 👍
- El tracker de la Bóveda apunta a `ponce-benzo-vault/00-inicio.md`, una entrada corta con el estado y el mapa.

### Negativas / Riesgos 👎
- `00-inicio.md` repite el estado del tracker; si nadie lo actualiza, envejece. Manda el tracker de la Bóveda.

## Enlaces Relacionados
- [[decisiones/Registro de Decisiones|Registro de Decisiones]]
- Spec de V.O.L.T.: `docs/superpowers/specs/2026-10-21-normalizacion-vaults-design.md`

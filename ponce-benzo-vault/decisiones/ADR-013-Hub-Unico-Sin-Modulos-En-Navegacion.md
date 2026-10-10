---
title: "ADR-013: Hub único sin módulos en la navegación"
date: 2026-10-10
status: aceptado
tags:
  - adr
  - decisiones
  - hub
  - navegacion
---

# ADR-013: Hub único sin módulos en la navegación

* **Estado**: `aceptado`
* **Fecha**: 2026-10-10
* **Autores**: Agente de IA & Usuario

---

## Contexto
La Fase 1 del CRM se construyó como un "módulo" aparte: el hub mostraba el menú del Tracker o el de Ventas según la ruta, con un botón "Ir a Ventas / Ir a Tracker" y permisos de navegación por `user_modules`. Al probarlo, el usuario lo vio como dos aplicaciones pegadas. Además, varias vistas no son de un solo módulo: clientes y sucursales las usan tanto el tracker como el CRM, y había dos listas de clientes distintas.

## Decisión
- El hub es **una sola aplicación** con un menú lateral colapsable agrupado por área: Inicio · Cartera (Clientes, Sucursales) · Ventas (Pipeline) · Trade (Tareas, Mercaderistas, Mapa). Configuración, contraer/expandir y el usuario van al pie.
- **El menú es igual para todos.** No se ocultan secciones por módulo (solo Configuración por rol de administración).
- **Los datos siguen limitados por rol** en la base (RLS de la Fase 1 y ADR-006): el vendedor ve lo suyo; gerencia y admin ven todo.
- Una **sola lista de Clientes** con ficha en pestañas (Sucursales, Contactos, Oportunidades) reemplaza a las dos anteriores.
- `user_modules` se conserva solo como fuente del **rol de Ventas** (vendedor / gerencia / admin); deja de gobernar la navegación.

Detalle en [[arquitectura/Spec - Navegacion Unificada del Hub|Spec — Navegación unificada del hub]].

## Consecuencias
### Positivas 👍
- Un único lugar para cada cosa; nada de "cambiar de módulo".
- Lo compartido (cartera) queda separado de lo exclusivo de cada área, y los grupos son fáciles de explicar a P&B.
- Menos código de navegación condicional.

### Negativas / Riesgos 👎
- Un usuario sin rol de Ventas ve el Pipeline vacío; se mitiga con un mensaje claro.
- La lista de clientes necesita una función SQL de resumen nueva (migración en producción).
- Supera la idea de "lanzador de módulos" de [[largo-plazo/Mapa de Modulos del Hub|Mapa de Módulos del Hub]], que debe actualizarse.

## Enlaces Relacionados
- [[decisiones/ADR-012-CRM-Centrado-En-Cuenta|ADR-012]]
- [[decisiones/Registro de Decisiones|Registro de Decisiones]]
- [[roadmap/Roadmap|Roadmap del Proyecto]]

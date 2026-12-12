---
title: "ADR-020: Permisos por área, tipos de cuenta y alta de usuarios desde el hub"
date: 2026-12-09
status: aceptado
tags:
  - adr
  - decisiones
  - permisos
  - crm
---

# ADR-020: Permisos por área, tipos de cuenta y alta de usuarios desde el hub

* **Estado**: `aceptado` (código escrito; fase 1 pendiente de salida)
* **Fecha**: 2026-12-09
* **Autores**: Agente de IA & Sebastián

---

## Contexto
El modelo de usuarios creció a parches:
- 4 roles del tracker (`merchandiser`, `vendedor`, `admin`, `colaborador`);
- 3 roles de Ventas (`vendedor`, `gerencia`, `admin`);
- la bandera `is_supervisor` ([[decisiones/ADR-007-Productos-Y-Supervision-Movil|ADR-007]]) y la cuenta colaborador ([[decisiones/ADR-008-Cuenta-Maestra-Colaborador|ADR-008]]).

Dar de alta a alguien, cambiarle permisos o asignarle clientes exigía que Sebastián corriera SQL. La propuesta del CRM promete que Diego configure el sistema solo.

## Decisión
Modelo de clean-floor (2026-12-02):
- **Tipos de cuenta:** mercaderista, miembro y administrador.
- **Áreas:** Cartera, Ventas y Trade, cada una con Sin acceso, Lectura o Edición. Solo las tiene el miembro; el administrador tiene todo y el mercaderista nada.
- **Reporte suelto:** un permiso para mercaderistas y administradores.
- **Clientes asignados:** definen qué ve cada miembro.
- **Administración:** solo los administradores cambian permisos, con la RPC `admin_set_user_permissions`, que tiene guardas y log. Administrador y gerencia se fusionan.
- **Desaparecen** "supervisor de campo" y "colaborador". El colaborador pasa a ser mercaderista con reporte suelto.
- **Ventas por cliente asignado (opción B):** el miembro ve todos los negocios de sus clientes y edita solo los suyos.
- **Alta desde el hub:** la clave de servicio vive solo en el servidor. La contraseña temporal se muestra una vez. Desactivar una cuenta también la bloquea en Supabase Auth.
- **La app** tiene las pestañas Hoy, Historial y Perfil. Hoy ofrece un selector Ruta / Reporte suelto cuando aplica.
- **El pipeline** tiene etapas archivables (no se borran, para no perder historial) y motivos de pérdida editables.

**Dos fases:**
1. **Fase 1:** las columnas nuevas, más una sincronía con `users.role` y `user_modules`, de modo que la RLS actual sigue igual. Bajar a Lectura solo oculta en el hub.
2. **Fase 2:** RLS por área, unos días después y antes de fin de mes.

Spec: `docs/superpowers/specs/2026-12-07-fase2-pipeline-y-permisos-design.md`. Plan: `docs/superpowers/plans/2026-12-09-fase2-permisos-pipeline-hoy.md`.

## Consecuencias
### Positivas 👍
- Diego crea cuentas, asigna áreas y clientes, y edita el pipeline sin escribirnos.
- Se cierran dos agujeros:
  - un usuario podía borrar y reinsertar su propia fila de `users` con otro rol;
  - los admins podían escribir `user_modules` directo, sin pasar por ninguna guarda.
- Un solo lugar decide qué ve cada quien en el hub (`hub/app/lib/permissions.ts`).

### Negativas / Riesgos 👎
- Hasta la fase 2, Lectura no se aplica en la base.
- La salida exige un orden: primero la OTA, verificando que esté instalada en el colaborador y en la cuenta de prueba; después las migraciones; recién entonces el hub. Un hub nuevo con la base vieja dejaría a todos sin áreas; hay un respaldo en `permsFromProfile` que lo mitiga.
- El colaborador, como mercaderista, lee todos los contactos (igual que cualquier mercaderista) y aparece en la lista de Mercaderistas sin ruta.
- Las reposiciones quedan bajo Edición de Cartera, porque viven en la ficha de la sucursal. El spec las asociaba a Trade.
- Dos miembros que comparten un cliente ven los negocios del otro en ese cliente.

## Enlaces Relacionados
- [[decisiones/Registro de Decisiones|Registro de Decisiones]]
- [[logs/Log-2026-12-09|Log 2026-12-09]]
- Sustituye en lo que toca a [[decisiones/ADR-007-Productos-Y-Supervision-Movil|ADR-007]] (supervisor) y [[decisiones/ADR-008-Cuenta-Maestra-Colaborador|ADR-008]] (colaborador).

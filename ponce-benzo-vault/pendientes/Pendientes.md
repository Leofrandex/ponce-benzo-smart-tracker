---
title: Lista de Pendientes
date: 2026-05-22
tags:
  - pendientes
  - dudas
  - datos
---

# Lista de Pendientes — Ponzivenzo Smart Tracker

Este documento almacena las preguntas por resolver, datos necesarios por parte del negocio y tareas de investigación técnica pendientes de resolver.

---

## 🔐 CRM Fase 2: permisos por área, pipeline y Hoy (2026-12-09)

Código listo en `feat/crm-fase1` (`3e51b7f..803f3d9`), sin aplicar ni publicar. Ver [[decisiones/ADR-020-Permisos-Por-Area|ADR-020]] y [[logs/Log-2026-12-09|Log 2026-12-09]]. **Orden obligatorio, cada paso con OK de Sebastián:**
- [x] OTA publicada el 2026-12-12 (update `01a26b6d-9e2a-70db-b470-aad10366ba0e`, runtime 1.4.0). Se verifica con `sessions.ota_update_id`, porque `app_version` no cambia con una OTA.
- [ ] Confirmar que la cuenta de prueba de Sebastián abre una jornada con el update nuevo (hay que abrir la app dos veces: una para descargar y otra para aplicar).
- [ ] **Colaborador:** su teléfono tiene el APK 1.3.1 (última jornada el 26-oct), así que la OTA no le llega. Antes de 01a, o se le instala el APK 1.4.x o se acepta que pierde el reporte suelto hasta instalarlo.
- [x] `fn_clientes_resumen` y `fn_deals_before_write` de producción coinciden con el repo (2026-12-12).
- [x] 01a, 01b y 01c aplicadas en producción el 2026-12-12. Los chequeos 1a/1b dan exacto (4/10/8, grants y políticas). Prueba de comportamiento con rollback, todo OK: Diego admin, Diana sin negocios, colaborador con suelto, jleon ve el negocio ajeno de su cliente pero no lo edita, sin autoascenso y la RPC responde `solo_admin`. El colaborador sigue con APK 1.3.1 y pierde el suelto hasta instalar el APK nuevo (Sebastián lo aceptó).
- [x] Cargar `SUPABASE_SERVICE_ROLE_KEY` en Vercel ✅ 2026-12-12 (Production, sensible).
- [x] Merge a `master` ✅ 2026-12-12: merge `d9ab1ec`, push a origin; Vercel despliega desde el monorepo (root `hub/`), ya no hay espejo. Hub 333/333, móvil 312/312, build OK, sin `SERVICE_ROLE` en el bundle.
- [ ] Smoke en producción: alta de usuario, ficha, pipeline, cambiar contraseña y app Hoy en el teléfono. En el teléfono, revisar si queda doble margen arriba bajo el header.
- [ ] Fase 2 (RLS por área), unos días después: revocar UPDATE de `pipeline_stages.archived_at`, pasar los filtros `role === 'vendedor'` a `account_type` y retirar `role`, `user_modules` e `is_supervisor`.
- [ ] Más adelante: avisar en la ficha si al quitar un cliente quedan negocios abiertos huérfanos; dejar registro de los reseteos de contraseña; focus trap en los paneles.
- [ ] Confirmar con Sebastián que está bien que el colaborador pierda el acceso al hub (spec §9: pasa a mercaderista).

## 💼 CRM — Fase 1 (aprobado 2026-10-09)

- [x] Plan `docs/superpowers/plans/2026-10-09-crm-fase1.md` ejecutado en la rama `feat/crm-fase1` (2026-10-09/11).
- [ ] Confirmar el rol de Jollalvis en el CRM (el plan asume `gerencia`).
- [x] Migraciones `tools/migraciones/2026-10-09-crm-0{1..4}-*.sql` aplicadas en producción (verificado el 2026-11-12: `deals`, `pipeline_stages`, `user_modules`, `deal_contacts`, `lost_reasons`).
- [ ] Unir `feat/crm-fase1` con `master` y publicar el CRM (Fase 1 + navegación + ajustes UI).
- [ ] Menciones con @: tareas 8 a 12 del plan `docs/superpowers/plans/2026-10-11-ajustes-ui-y-menciones.md`.
- [ ] Fijar con Diego la fecha de la primera demo.

---

## 👥 Personal (2026-10-07)

- [x] Donovan Aponte (`daponte@`) reemplaza a Milagros: clientes, subordinados y tareas abiertas traspasados. Milagros inactiva. Ver [[logs/Log-2026-10-07|Log 2026-10-07]].
- [x] LOCATEL asignado a María Rodríguez.
- [x] ~~**Rutas nuevas recibidas (7-oct), sin cargar.**~~ ✅ *(2026-10-25)* Las reemplazó el CSV `rutas_tracker.csv`, ya cargado: 7 mercaderistas, Caracas, Zulia y Anzoátegui, del 26-oct al 31-dic. Ver [[logs/Log-2026-10-25|Log 2026-10-25]].
- [ ] **2 PDV del CSV sin cargar**: "Paramo" sin sucursal (William) y "Excelsior Gama" sin sucursal (Carlos Zurita). El usuario lo está preguntando. Se cargan con `OVERRIDES` en `tools/cargar-rutas-csv.ts`.
- [ ] **GPS de 19 tiendas nuevas** cargadas sin coordenada ([[decisiones/ADR-016-Sucursales-Sin-GPS|ADR-016]]). Se completan desde la ficha en el hub.
- [ ] Asignar asesor comercial a las 17 cadenas nuevas del CSV (Farmacias SAAS, Alkosto, Todo Hogar…).
- [ ] Build de la APK con el check-in que tolera tiendas sin GPS.
- [ ] Confirmar nombres completos: Eugenio ya es "Eugenio Gallardo"; falta Faria/Farías y Daniel Peraza Villegas.
- [ ] Entregar contraseñas temporales en privado.
- [x] CRM: que el admin asigne clientes a vendedores y dé de alta usuarios desde el hub. Código hecho el 2026-12-09 (pestaña Usuarios); falta la salida, ver la sección Fase 2 arriba.

---

## 📱 App 1.4.0 y OTA (2026-11-06)

Ver [[logs/Log-2026-11-06|Log 2026-11-06]] y [[decisiones/ADR-018-Actualizaciones-OTA|ADR-018]].

> [!IMPORTANT]
> El link del APK no se envía al equipo hasta terminar lo de abajo. No enviar el APK 1.4.0 anterior.

- [ ] Confirmar en teléfono: barra de descarga, aviso "App lista", sello `ef939bc` y diálogo de finalizar ruta (No, tocar fuera y Sí).
- [ ] Probar en una ruta real el GPS de fondo y la duración. Comprobar si cerrar la app aplica la actualización con una ruta activa; si no, agregar el botón "Actualizar ahora".
- [ ] Aclarar cómo llegó la 1.4.0 al teléfono de Willian Fermín. Hoy lleva 2 visitas subidas y ninguna completada sin fotos; revisar si recibió las OTA.
- [ ] Compilar el APK para el equipo, subir `VERSION_VIGENTE` a la versión compilada y entregar el link.
- [ ] Colaborador: entrar una vez en el teléfono para que la versión nueva repare o descarte la sesión `unknown`.
- [ ] Decidir si se borra lo del 26-oct de Colaborador en el servidor: sesión `bce4e605`, 3 visitas, 3 pings y 1 reporte de competencia, sin fotos. Entrar con Colaborador antes de borrar.
- [ ] Carlos Zurita: 2 visitas con tienda `store-001` rechazadas (22P02) en su cola. Revisar cómo limpiarlas antes o durante la instalación del APK.
- [ ] Reporte suelto sin finalizar: se cierra solo al día siguiente con duración cero. Decidir si se cambia.
- [ ] Correr `tools/backfill-pdv-codes.ts --commit` cuando Sebastián lo autorice: 311 códigos, hoy 0 en producción. Faltan 117 del archivo de Diego.
- [ ] Decidir: 28 tiendas repetidas, clientes de Diana Delgado, `npm audit` y política lenta `visit_photos_select_scoped`.
- [ ] Borrar el usuario de prueba o sus 2 visitas cuando ya no hagan falta. Hoy aparece en la lista de supervisores de la app.

---

## 🗺️ Rutas fijas (2026-10-30)

Ver [[decisiones/ADR-017-Rutas-Fijas-Versionadas|ADR-017]] y [[logs/Log-2026-10-30|Log 2026-10-30]].

> [!WARNING]
> Sin ruta fija, un mercaderista se queda sin ruta desde el 01-01-2027 (las filas del CSV llegan hasta el 31-12-2026).

- [x] Rutas fijas de los 7 mercaderistas cargadas desde el CSV del 2-nov, vigentes desde el 09-11-2026 (Eduward con ruta vacía: vacaciones). Ver [[logs/Log-2026-11-02|Log 2026-11-02]].
- [x] Rutas de Elvis, Willian y Zurita reemplazadas por `Rutas_Caracas_9-13nov_v3.csv`, permanentes desde el 09-11-2026. Ver [[logs/Log-2026-11-06|Log 2026-11-06]].
- [x] Editor semana a semana ([[decisiones/ADR-019-Editor-Semana-A-Semana|ADR-019]]): probado como admin, unido a `master` y publicado el 2026-11-12.
- [ ] Explicar al equipo la rutina de los viernes (ajustar la ruta de la semana que viene).
- [ ] Confirmar con el negocio qué pasa con las 48 tiendas activas de Caracas que quedaron sin ruta (Guarenas, Guatire, varias Gama, Plaza's, Locatel y SAAS). Lista y plan anterior en `datos/respaldos/rutas-fijas-antes-2026-11-06.json`.
- [ ] Confirmar FTD LIDER: está en la ruta de Eduward (lunes) y en la de Carlos Zurita (martes).
- [ ] Avisar a Elvis, Willian y Zurita de la ruta nueva antes del lunes 9-nov.
- [ ] Cuando Eduward vuelva de vacaciones: armarle la ruta en el editor.
- [ ] Cargar "Excelsior Gama" (PDV-0194, Carlos Zurita, viernes semanas 1 y 3) cuando el negocio diga qué sucursal es: agregarla en el editor.
- [ ] Revisar el GPS de las 8 tiendas creadas el 2-nov (varias sin coordenadas).
- [ ] Verificar el editor en el navegador como admin (no se hizo: sin credenciales de admin).
- [ ] Archivar `tools/cargar-rutas-csv.ts` y `revisar-rutas-*.ts` (reemplazados por `tools/cargar-rutas-fijas-csv.ts`).
- [ ] `fn_extender_rutas` debe omitir usuarios inactivos (`users.active = false`); hoy siguen recibiendo rutas y bajarían el cumplimiento. Mientras tanto: guardarles una ruta vacía al darlos de baja.
- [ ] Tomar el lock por usuario (`pg_advisory_xact_lock`) también en la extensión nocturna, para que no choque con un guardado a la 01:00.
- [ ] El error "Hay sucursales inactivas en la ruta." debería nombrar la sucursal y la fecha de la versión.
- [ ] Editor: anuncios de lector de pantalla en español, foco en el panel de la tienda, aviso al usar atrás/adelante del navegador.
- [ ] Revisar la sesión del 2026-07-29 ligada a una ruta del 2026-12-28 (posible dato de prueba o bug viejo de `pickRoute`).

---

## 🎨 Auditoría UX smart-ux (2026-09-29)

> [!IMPORTANT]
> Informe completo en `.smart-ux/auditoria.md` (raíz del repo): 77 hallazgos (16 alta, 34 media, 27 baja), método solo código, commit `1cb9bbf`. Se aplica con `/smart-ux:aplicar`.

- [x] Altas aplicadas el 2026-09-29 (15 de 16, ver [[logs/Log-2026-09-29|Log 2026-09-29]]). ~~Queda **SX-016** (perfil móvil con cifras fijas en 0)~~: resuelto el 2026-11-12 con el rediseño del perfil ([[logs/Log-2026-11-12|Log 2026-11-12]]).
- [ ] Perfil móvil nuevo, publicado por OTA `01a1d0a8…` el 2026-11-12: confirmarlo en un teléfono real (sobre todo el anillo de avance) y revisar que las jornadas traigan ese `ota_update_id`.
- [x] Hub publicado el 29-sep (altas y tipografía [[decisiones/ADR-010-Tipografia-Hub|ADR-010]]).
- [ ] Revisarlo en pantalla (escritorio y teléfono): "Más", filtros del mapa, errores con Reintentar, tipografía. La app móvil **no se toca**: sus cambios quedaron en `.smart-ux/mobile-altas-2026-09-29.patch`. BUG-030 sigue presente en la app.
- [ ] Siguiente: `/smart-ux:aplicar media` (34 hallazgos). La lista "Nuevos (sin auditar)" está al final del informe.
- [ ] 13 hallazgos **decide** esperan respuesta de negocio (métrica del perfil móvil, umbrales de rojo, clase A/B/C, presets de fecha, cerrar sesión con datos pendientes…).
- [ ] Bug colateral: `DateRangeChips` calcula "Últimos 7 días" en UTC y cuenta 8 días.

---

## 📋 Pedidos de la reunión con Diego (2026-09-25)

Fuente: [[largo-plazo/Reunion 2026-09-25 - Ajustes Tracker y Pipeline|Resumen de la reunión]]. Diego pasa a ser el **responsable único del tracker** (el que edita). Ven todo: Rosley, Maximino (nuevo gerente de trade marketing), Diego y su mamá.

### 🐛 Bugs
- [x] **Mapa sin fondo ("API KEY REQUIRED")** ✅ *(2026-09-26)*: la clave de CARTO se cargó en Vercel, se desplegó (`5bd57ec`) y se verificó en producción. Ver `BUG-028` en [[bugs/Registro de Bugs|Registro de Bugs]].
- [x] **Tarea abierta no aparece en la ficha de la tienda** ✅ *(commit `57767fc`, rama `feat/bloque1-tareas`, publicado el 2026-09-27)*: `ActivityFeed` recibía `tasks={[]}`; ahora usa `tasksForStore()` y `taskTitleLabel()`.

### ⚙️ Tracker — cambios pedidos

> [!IMPORTANT] **Spec escrito (2026-09-26)**: `docs/superpowers/specs/2026-09-26-ajustes-tracker-reunion-diego-design.md` (no versionado: `.gitignore` excluye `superpowers/`). Divide todo en 7 bloques: 1 Tareas → 3 Configuración → 4 Perfil del mercaderista → 2 Dashboard clicable → 5 Filtros → 6 Reposiciones → 7 App móvil 1.3.0. Corpañal quedó fuera. Pendiente: revisión del usuario y después los planes.
1. [x] **Usuario admin para Diego** ✅ *(Bloque 3, publicado en producción el 2026-09-27)*: sección **Configuración**, solo para admins (Diego y Rosli), con dos pantallas: vendedores por cadena y productos (línea y activo). Ver [[logs/Log-2026-09-27|Log 2026-09-27]].
2. [x] **Limpiar tareas viejas** ✅ *(2026-09-26)*: se cerraron en bloque 358 tareas abiertas creadas antes del 15-sep (9-jul → 14-sep), con la nota "Cierre masivo 26-sep-2026…" y `resolved_by` nulo. Respaldo de IDs en `tools/cierre-masivo-tareas-2026-09-26.json`. Quedan 137 abiertas desde el 15-sep.
3. [x] **Dashboard clicable** ✅ *(Bloque 2, publicado en producción el 2026-09-27)*: cada KPI, gráfico y lista del dashboard enlaza a su vista filtrada con el periodo; el periodo vive en la URL. Ver [[logs/Log-2026-09-27|Log 2026-09-27]].
   - ✅ **Perfil del mercaderista** *(Bloque 4, publicado en producción el 2026-09-27)*: lista `/panel/mercaderistas` y perfil con cumplimiento, detalle día por día, jornadas y visitas. El enlace desde la barra del dashboard llega con el Bloque 2.
4. [x] **Clientes y tiendas** ✅ *(Bloque 5, publicado en producción el 2026-09-27)*: filtros por estado, municipio y vendedor en la URL; Tiendas con columna "Última visita". Clasificación ABC sigue esperando la data de P&B. Ver [[logs/Log-2026-09-27|Log 2026-09-27]].
5. [x] **Dashboard dentro de Tareas** ✅ *(Bloque 1, publicado en producción el 2026-09-27)*: resumen reactivo con abiertas por antigüedad, tabla por vendedor y ranking de quiebres. Los filtros viven en la URL. Ver [[logs/Log-2026-09-27|Log 2026-09-27]].
6. [x] **Rediseñar los filtros del mapa** ✅ *(Bloque 5, publicado en producción el 2026-09-27)*: agrupado por cadena, "todas/ninguna", buscador, vendedor, resumen y filtros en la URL. Ver [[logs/Log-2026-09-27|Log 2026-09-27]].
7. [ ] **Móvil — app 1.3.0** 🟡 *(Bloque 7, publicado 2026-09-28: hub + APK 1.3.0 listo)*: fotos livianas con reintento sin re-subir, productos repuestos, versión reportada y columna "App" en el panel. **Reemplazada por la 1.3.2** *(2026-10-26: sucursales sin GPS, teléfono compartido (BUG-040), textos en español de Venezuela; la 1.3.1 quedó superada el mismo día)*: falta instalar el APK (https://expo.dev/artifacts/eas/nYY865pNOLD1yEPmvhfYNyy4Wq_OPS6it-05rbve3Bk.apk, vence el 9-nov; el de la 1.3.0 ya da 404) en los 7 teléfonos, verificar en campo y luego subir `VERSION_VIGENTE` a 1.3.2 en el hub. **2026-11-03: Elvis y Carlos Zurita siguen con la versión vieja y son los únicos con visitas sin fotos (`BUG-032`).** Ver [[logs/Log-2026-09-28|Log 2026-09-28]]. — Antes: **foto obligatoria**: 🔎 *(2026-09-26)* la app ya la exige desde `3d5cc69`. El problema real era `BUG-029`: las fotos se subían pero no quedaban enlazadas; ya se corrigió en el servidor y se recuperaron 632 visitas. Queda para la versión móvil: comprimir fotos, dar más plazo con mala señal, reportar la versión de la app y actualizar a Willian (tiene una versión anterior al 15-jul). La nota "falta distribuir la app" estaba desactualizada: 4 de 5 teléfonos ya tienen la versión del 17-ago.
8. [x] **Reposiciones** ✅ *(Bloque 6, publicado en producción el 2026-09-28)*: "Última reposición" con días desde, registro desde la ficha (vendedor/admin) con fecha, productos y nota, y pestaña de historial. Productos repuestos desde la app llegan con el Bloque 7. Ver [[decisiones/ADR-009-Reposiciones-Como-Registro-Propio|ADR-009]].
9. [ ] **Catálogo Corpañal**: segundo catálogo (P&B solo hace el trade marketing, no vende). El mercaderista ve productos de P&B y de Corpañal; hace falta una vista solo Corpañal. Diego envía la lista de productos.
10. [x] **Anomalías por producto** ✅ *(Bloque 1)*: filtros por anomalía, producto y línea (`products.line`, que se edita en el Bloque 3) y ranking "Más quiebres de stock".

> [!NOTE] Explicado en la reunión (no requiere cambio): "visitas" ≠ "cumplidas". Visitadas = completadas + anomalía + omitidas; cumplidas no cuentan las omitidas.

---

## 🧭 En diseño (2026-09-07): filtros en Tareas + correo al crear tarea

Spec `docs/superpowers/specs/2026-09-07-tareas-filtros-y-correo-design.md` aprobada en chat, ver [[logs/Log-2026-09-07|Log 2026-09-07]]. Planes: `docs/superpowers/plans/2026-09-07-tareas-filtros-vendedor.md` y `…/2026-09-07-correo-nueva-tarea.md`.

1. ✅ **Cambio A — filtros en Tareas** implementado en la rama `feat/tareas-filtros-vendedor` (ver [[logs/Log-2026-09-07|Log]]). **Desplegado en producción** (Vercel READY, commit `4770d77`). **Pendiente:** comprobar con un vendedor real que el selector solo lo muestra a él.
2. **Cambio B — correo al vendedor al crearse una tarea**: `notification_log` + trigger + `pg_net` → route handler `hub/app/api/notify-task` → Resend, reintento por `pg_cron`. Remitente `dmori@ponce-benzo.com`. **Bloqueo externo:** registros DKIM/SPF en el DNS de `ponce-benzo.com` (el usuario consigue el acceso). Secretos: 5 variables en Vercel + 2 en Supabase Vault.
3. Riesgo anotado: `fetchFullTasks` no tiene límite y PostgREST corta en 1.000 filas (~150 tareas hoy).

> [!NOTE] El pedido "observaciones al completar una tarea" ya está cubierto por la nota de cierre del 31-ago (en producción desde el 6-sep).

## ✅ Aplicado en producción (2026-09-06)

Verificado contra Supabase el mismo día: migración del 31-ago (columnas de nota de cierre, rol `colaborador`, `fn_is_colaborador`), cuenta `colaborador@ponce-benzo.com` dada de alta, y migración del 6-sep (`close_stale_sessions()`, trigger guardia probado, job `pg_cron`). Ver [[logs/Log-2026-09-06|Log 2026-09-06]].

### ⏳ Queda por hacer
1. ~~Desplegar el hub~~ ✅ commits `b2579d9` (ronda 31-ago) y `0b27dbb` (BUG-027) en `master`; deploy de producción en Vercel **READY** el 6-sep desde el monorepo (`ponce-benzo-hub.vercel.app`).
   - [x] Dominio `ponce-benzo.oitove.com` en vivo (11-nov): CNAME `ponce-benzo` → `9e153d18f11ca7aa.vercel-dns-017.com.` en Google Cloud DNS (zona `oitove.com`). El cert SSL no se emitió solo; se forzó con `issue_cert` de Vercel (`cert_2ofl5fAkZFPRwn3JJ3ut5ldF`, autoRenew).
   - [x] Agregar `https://ponce-benzo.oitove.com/**` en Supabase Auth → URL Configuration → Redirect URLs.
2. **Investigar el tracking en background de Willian Fermín**: dejó de emitir pings a las 13:33 UTC del 4-sep pero siguió registrando visitas hasta las 19:37 UTC.
3. **APK nueva**: el cambio de pestañas del [[decisiones/ADR-008-Cuenta-Maestra-Colaborador|ADR-008]] es de cliente.

### ❓ Decisión de negocio abierta

**La cuenta `colaborador` es compartida, así que la visita no dice quién la hizo** (`visits.user_id` apunta siempre a la cuenta maestra). Hoy existe una mitigación sin código: el selector **"supervisor presente"** del check-in ([[decisiones/ADR-007-Productos-Y-Supervision-Movil|ADR-007]]) permite que quien la usa se identifique, pero es **opcional**. ¿Se vuelve obligatorio para este rol, o se acepta el anonimato del registro?

## 🚧 Bloqueadores del rediseño del hub (2026-08-12)

Dependencias de la spec [[logs/Log-2026-08-12|Log-2026-08-12]]. Ninguna bloquea el diseño; todas bloquean algún paso de la puesta en producción.

1. **Excel de responsables por cliente** — ✅ *Recibido y procesado (2026-08-12)*. Archivado en `inbox/procesados/`. **Cubre 195 de 197 tiendas activas** sin trabajo manual: las asignaciones salen de las columnas *ASESOR* y *GERENTE DE DISTRITO*, deduplicadas por nombre → **11 personas, 33 filas** (sembradas en producción el 13-ago y verificadas). Pero **invalidó tres supuestos del diseño** — ver [[logs/Log-2026-08-12|Log-2026-08-12]] y §8 de la spec.
2. **Dirección remitente + administrador del DNS de `ponce-benzo.com`** — bloquea solo los correos. Hay que agregar registros SPF/DKIM para no caer en spam. Salida alterna si el cliente no puede tocar su DNS: enviar desde dominio propio con `responder-a` al de ellos.
3. **¿Milagros Fernández usa la APK?** — el rol `supervisor` desaparece y la app móvil aún lo tiene en sus tipos. Si solo entra por el hub, no hay nada que revisar.

### ❓ Preguntas al cliente derivadas del Excel de asesores (2026-08-12)

Ninguna bloquea el plan de implementación. Bloquean la siembra de asignaciones o los correos.

> [!NOTE] Resuelto por el cliente el mismo día
> **El gerente ve todo lo de sus clientes**, y la asignación se queda **a nivel de cliente**: que los 5 asesores de Locatel compartan sus 26 tiendas es aceptable porque todos reportan a Milagros. El gerente se modela como asignaciones explícitas, **sin jerarquía en RLS**. Se descarta `store_assignments`.

1. **¿El gerente de Locatel es Milagros o Jonathan?** El Excel se contradice: la columna del nombre dice `MILAGROS FERNÁNDEZ` en las 9 filas de Locatel y en Farmatención, pero la del correo dice `Jfernandez@`. Se asumió Milagros (el nombre es consistente en sus 23 filas).
2. **`DULCINEA 2019` y `HUMMY`** (1 tienda activa cada uno) no están en el Excel. ¿Quién las atiende?
3. **`FARMATUYA`, `TODO BARATIIICO`, `VIVA SUPERCENTRO`** están en el Excel pero no en el sistema. ¿Se incorporan al tracker?
4. **¿Qué son los buzones `Tracker*@ponce-benzo.com`?** (capital ×22, centroccidente ×4, occidente, FTD). Si son listas de distribución, las notificaciones quizá deban ir ahí.
5. **Iris Mujica, Yelitze Pérez, Nidia Rojas** (administración de ventas): ¿acceso al hub y con qué alcance?

---

## 🛑 Bloqueadores Críticos (Datos Requeridos)

Para realizar la migración completa a producción y conectar a los vendedores reales, el equipo de negocio de Ponce & Benzo debe definir:

1. **Correos Electrónicos de Vendedores:** ✅ *Resuelto (2026-06-07)* — el usuario entregó los correos reales (dominio `@ponce-benzo.com`); se incorporarán como `tools/vendedores.json` (mapeo nombre→correo) en el sub-proyecto de Ingesta.

   **Decisión de alcance (2026-06-07):** la primera ingesta trabaja **solo con las 4 rutas definidas** en `RUTAS 05-12-25 (1).xlsx`. Set inicial de cuentas (6):
   * Merchandisers (con ruta): **Elvis Rondón, Willian Fermín, Eduward Martínez, Carlos Zurita**.
   * Supervisor: **Milagros Fernández** (gerente de los 4 según `ESTRUCTURA P&B - LP`).
   * Admin (ve todo): **Rosli Aponte** (Director de Ventas).

   **Personal pendiente de alta** (sin ruta en este Excel — se agregan cuando sus zonas entren al tracker):
   * Mercaderista sin ruta: Jonathan Fernández.
   * Asesores sin ruta individual: Betsy Castro, Joseph Padilla, Juan León, Martha Viloria.
   * Gerentes de otras zonas (→ supervisor a futuro): Andreina Rangel, Diana Delgado, Dubraska Pérez.
   * Administración (rol por definir): Nidia Rojas, Yelitze Pérez, Iris Mujica.
   * ~~**"Aliado Comercial Caracas"**~~ ✅ *Resuelto (2026-08-12)* — el Excel de asesores lo aclara: `aliadocomercialcaracas@ponce-benzo.com` **es el correo de MARÍA RODRÍGUEZ**, asesora comercial y la que más cuentas tiene (8: Gama, Plazas, Plan Suárez, Emporium, Fresco Market, Viva Supercentro, Río Vida, La Muralla). No es un buzón genérico sin dueño. *(Queda aparte la duda de la **hoja 5 sin nombre** de `RUTAS` — mini-ruta Melani / Albita / Locatel La Castellana.)*
2. **Coordenadas GPS de Tiendas:** 🟢 *Gran avance (2026-07-14)* — el negocio entregó la data ampliada (`datos/fuentes/tiendas.xlsx`, ex `Coordenadas Tiendas 09 07 2026.xlsx`): **red multi-cadena nacional** (~19 cadenas). Ingesta rediseñada cargó **187 sucursales activas** (20 cadenas) con GPS/dirección/encargado + rutas jul→dic 2026. Ver [[logs/Log-2026-07-14|Log 2026-07-14]]. **Pendiente del negocio (Excel de revisión `datos/revision/tiendas-incompletas-2026-07-14.xlsx`, 138 filas):**
   - Completar día de visita / mercaderista / semana de las tiendas incompletas (col "Qué falta").
   - Corregir **4 coordenadas duplicadas** (2 pares: EL AVILA/LA CANDELARIA y INDIGO/RUBI comparten coordenada exacta) → hoy excluidas.
   - Aclarar **1 día ambiguo "MR"** (¿martes o miércoles?).
   Al recibir correcciones, se re-corre la ingesta (idempotente) para ampliar el piloto. *(Histórico: el piloto arrancó con 45 tiendas Farmatodo desde `Copia de CoordenadasTiendasFarmatodo REVISION.xlsx`, ahora superado; ver [[decisiones/ADR-004-Nivel-Cliente-Piloto-Farmatodo|ADR-004]].)*

---

## ⚙️ Pendientes de Desarrollo Técnico

- [ ] **Sucursales nuevas desde la app ([[decisiones/ADR-014-Sucursales-Propuestas|ADR-014]], 2026-10-15)** — **publicado el 2026-11-12** ([[logs/Log-2026-11-12-sucursales|Log]]). Falta probar en un teléfono.
  * **Orden de salida (obligatorio):**
    1. [x] Aplicar la migración `2026-10-14-sucursales-nuevas.sql` con OK de Sebastián (2026-11-12).
    2. [x] Verificar el nombre de la FK: `store_proposals_user_id_fkey` ✅.
    3. [x] Verificaciones de `tools/check_store_proposals.sql`: 7/7 en producción, todo con rollback.
    4. [x] Hub publicado el 2026-11-12 (`457ea77`).
    5. [x] OTA publicada el 2026-11-12 (`01a1d166`, canal `preview`).
  * [ ] Avisar a los mercaderistas del botón "Registrar sucursal nueva" (prioridad: Maracaibo/Barcelona).
  * [ ] Avisar a Diego de la pestaña Sucursales nuevas.

- [x] **Carga del Excel de coordenadas del 2026-08-05** ✅ — validado en seco contra Supabase (`tools/ingesta/diffExcelVsDb.ts`) y cargado con `--commit`: **197 sucursales activas**, 470 rutas / 4.193 visitas hasta diciembre, historial preservado. Corrigió de paso el canal de **74 supermercados** mal clasificados como `otro` (typo "Super**n**ercados" en los Excel previos). Ver [[logs/Log-2026-08-05|Log 2026-08-05]].
  * Pendiente: **avisar a los mercaderistas** que recarguen la ruta — 5 tiendas cambiaron de día (FTD TEREPAIMA MAR→VIE, FTD LA CASTELLANA VE VIE→LUN, FTD ZONA FRANCA JUE→MIE, FTD GRACIELA VIE→MAR, RIO LOS NARANJOS MAR→MIE).
  * Pendiente del negocio: coordenadas de las **2 tiendas SABANA GRANDE** (TIO AMMI y MUNDO TOTAL) — siguen siendo las únicas 2 filas incompletas del archivo.

- [ ] **Fotos del hub para el rol `admin` (BUG-025, 2026-08-05)** — policy RLS corregida **en producción** ✅ y fix de código **desplegado** ✅ (monorepo `b95439e`; commit espejo `e658b1f` en `Leofrandex/ponce-benzo-hub`, deploy Vercel `READY`).
  * Pendiente: confirmar con el coordinador que ya ve las fotos en la ficha de sucursal.
  * A futuro: si entran gerentes de otras zonas, revisar si necesitan acceso a fotos fuera de la cadena supervisor↔mercaderista.

- [x] **Corrección de 5 rutas (Día de visita)** ✅ *(2026-07-23)* — el usuario cargó un Excel actualizado; validado contra Supabase: coordenadas sin cambios, las correcciones eran 5 cambios de día de visita (LA CASTELLANA VE LUN→VIE, RIOFARO JUE→LUN, CLAVELINAS JUE→LUN-JUE, MUCURA LUN→VIE, MONICA LUN→MIE). Aplicadas quirúrgicamente en `datos/fuentes/tiendas.xlsx` + `import-data.ts --commit` (191 sucursales actualizadas, 458 rutas regeneradas, historial preservado). Verificado en `routes`. Ver [[logs/Log-2026-07-23|Log 2026-07-23]].
  * Pendiente: **avisar a los mercaderistas afectados** que recarguen su ruta en la app (los días cambiaron).
  * Pendiente: commitear a git `datos/fuentes/tiendas.xlsx` + archivos del vault.
- [x] **Carga del Excel definitivo de rutas** ✅ *(2026-07-17, sesión 2)* — cargado con `--commit` tras el OK del usuario: 188 sucursales actualizadas + 3 creadas (191 activas), 476 rutas (4.122 visitas) jul→dic, historial preservado. BUG-024 resuelto en la ingesta (llave `cliente+coord+nombre` + matching por nombre en coords compartidas — el negocio descartó el micro-offset). Verificado: la ruta del viernes de Willian ya incluye FTD INDIGO y FTD RUBI; AVILA/LA CANDELARIA reactivadas con su historial. Ver [[logs/Log-2026-07-17|Log 2026-07-17]].
  * Pendiente: coordenadas de las 2 filas **SABANA GRANDE** (Eduward, MIE) — siguen fuera del catálogo por falta de coord.
  * Pendiente: commitear a git los cambios de `tools/ingesta/`.
  * Avisar a Willian que recargue la ruta en la app para ver las 2 tiendas hoy.
- [ ] **Post mejoras hub (2026-07-16, sesión 2):**
  * ~~Mergear a `master` y pushear~~ ✅ hecho (merge `fc11f29`, push a origin con los 27 commits acumulados). **Desplegado en Vercel** ✅ (commit espejo `1d21873` en `Leofrandex/ponce-benzo-hub`).
  * > [!IMPORTANT] **Deploy del hub**: Vercel despliega desde el repo espejo `Leofrandex/ponce-benzo-hub` (contenido de `hub/` en la raíz), NO desde el monorepo. Tras cambios en `hub/`: espejar `app/`+`public/`+configs al repo espejo y pushear a `master` con autor `sebastiancm7162@gmail.com` (Vercel bloquea el email autogenerado de la máquina). A futuro: unificar apuntando Vercel al monorepo con root `hub/`.
  * Semántica de "Resueltas" en el dashboard: cuenta tareas resueltas *creadas* en el período (no existe `resolved_at`); decidir si se agrega la columna para contar por fecha de resolución.
  * ~~Limpieza de datos: el cliente viejo "Farmatodo"~~ ✅ *(2026-07-17)* — eliminado junto con sus 84 tiendas huérfanas del seed; FTD AVILA y FTD LA CANDELARIA (con historial) reasignadas a `FARMATODO,C.A.`. Además, nombres de clientes estandarizados a MAYÚSCULAS (`GAMA`, `LOCATEL`, `PLAZA'S`). Ver [[logs/Log-2026-07-17|Log 2026-07-17]].
  * ~~Refactor menor: helper compartido `signPhotoPaths()` (3 copias en `reports.ts`/`visitDetail.ts`) con manejo del error de firmado~~ ✅ *(2026-08-05)* — hecho como parte de `BUG-025`: `hub/app/lib/queries/photos.ts` (`signVisitPhotos`/`signedPhotoUrls`), las 3 copias eliminadas y las fotos sin permiso ya no se renderizan como imagen rota. Queda pendiente la a11y de thumbnails (role/tabIndex) como barrida única.
- [ ] **🔥 Post BUG-022 (2026-07-16) — ingesta debe hacer *match-y-actualizar*:**
  * Corregir `tools/ingesta/` para que al re-ingestar haga match de tiendas existentes (cliente+coordenada o dirección normalizada) y las **actualice** en vez de desactivar-y-crear; si no, cada re-ingesta vuelve a dejar el historial (visitas/contactos/tareas/rutas) huérfano. Ver [[logs/Log-2026-07-16|Log 2026-07-16]].
  * Decidir con el negocio qué hacer con **FTD AVILA** y **FTD LA CANDELARIA** (Sambil La Candelaria, 1 visita c/u): *(avance 2026-07-17)* reasignadas al cliente `FARMATODO,C.A.` (inactivas, historial visible bajo el cliente correcto); entrarán al catálogo cuando se resuelva BUG-024 y se cargue el Excel del 17-jul.
  * Borrar las tablas de respaldo `_mig_*_20260716` de Supabase cuando se confirme en el hub que el historial migrado se ve bien.
- [ ] **🔥 Post-fix motor offline (2026-07-15, BUG-020/021) — validación en campo:**
  * Pedir a Eduward y Elvis abrir la app con WiFi ~2 min (antes de salir a ruta) para rescatar los registros del 15-jul atrapados en sus teléfonos; validar contra la DB (jornada de Elvis completa + visitas de Eduward posteriores a las 12:46 UTC).
  * Distribuir el build con los fixes (OTA vía `expo-updates` si el canal lo permite — no se agregaron módulos nativos a propósito; si no, APK nuevo).
  * Investigar por qué el teléfono de Elvis no subió ni los `device_logs` del 15-jul (¿app nunca abierta con conexión? ¿auth caducada?).
  * Considerar dead-letter para fotos con URI perdida (hoy reintentan por siempre; el registro ya está a salvo).
  * [ ] *(2026-11-03, `BUG-032`)* Copiar las fotos de la caché a `documentDirectory` al capturarlas (Android puede borrar la caché) y registrar en `device_logs` los fallos de subida de fotos.
- [x] **Configuración de Variables de Entorno:** ✅ *(2026-06-07)* `hub/.env.local` y `.env` raíz con las claves del proyecto nuevo `poncebenzo`; handshake Python verificado.
- [x] **Modificar Ingesta de Excel:** ✅ *(2026-06-08)* `tools/import-data.ts` reescrito como pipeline idempotente (`tools/ingesta/`). Cargó 6 usuarios + 192 tiendas + 20 rutas. **Cambio de fuente:** las tiendas salen de `RUTAS`, no de MAESTRO (ver [[arquitectura/Ingesta - Mapeo de Datos|Mapeo]]). Falta el **enriquecimiento** de sucursales (dirección/encargado/clasificación/GPS) → [[pendientes/Solicitud de Datos a P&B|Solicitud a P&B]].
- [ ] **Validación de RLS Móvil:**
  * Probar que las llamadas a la base de datos de Supabase desde la app móvil respeten estrictamente la restricción de que un mercaderista solo vea sus propias visitas y rutas.
- [ ] **Compresión de Imágenes:**
  * Implementar compresión automática de imágenes utilizando `expo-image-manipulator` en la aplicación móvil antes de guardarlas en disco para evitar saturación del storage.

---

## 🧩 Pendientes del Modelo de Datos CRM (ADR-002)

- [ ] **Normalizar zona geográfica:** mover `stores.estado` / `municipio` / `urbanizacion` (hoy texto libre, decisión D3) a tablas lookup normalizadas a futuro para evitar inconsistencias de escritura.
- [x] **Restricción `tasks.status` en Supabase:** ✅ *(2026-06-07)* el schema v2.0 nace con `CHECK (status IN ('open','resolved'))`, columna `description` (el trigger copia las observaciones del check-in) y sin `priority` (eliminada también del UI del hub). Tipo `Task` del hub reconciliado.
- [/] **Cablear el bloque hub a Supabase:** ✅ *lectura hecha (2026-06-08)* — las 5 superficies leen datos reales vía RLS (`queries/*.ts` + `useSupabaseQuery`), auth real con `@supabase/ssr`. Ver [[logs/Log-2026-06-08-hub|Log Hub]]. **Falta la ESCRITURA** (CRUD de contactos/sucursales/engagements, resolver tareas) y los joins de nombres para los gráficos del dashboard y el feed de tareas (hoy en estado vacío). Ver siguiente ítem.
- [x] **Cablear hub — escritura (CRM):** ✅ *(2026-06-08)* `EngagementsPanel` crear/cerrar, CRUD de `contacts` (encargado único vía RPC) y edición de `stores`, resolver `tasks`. Mutación+refetch, verificado E2E. Ver [[logs/Log-2026-06-08-hub-escritura|Log]].
- [ ] **Hub — joins de nombres (depende del mobile):** reconciliar `SupervisorTask` (UI mock) con `Task`/`FullTaskRow` y joinar `visits`→`users`/tienda para mostrar nombres en `ActivityFeed`, `AnomaliesByClientChart`, `StoresPerMerchandiserChart`, `TasksProgress` (hoy en estado vacío). Inútil hasta que el mobile genere visitas. Pendiente menor: desmarcar encargado actual; crear sucursales nuevas desde el hub.
- [ ] **CRM funcional (cablear engagements):** `EngagementsPanel` funciona sobre estado local (mock) desde la sesión 2026-06-06; al cablear, persistir crear/cerrar en `contact_engagements` de Supabase.
- [ ] **Cablear CRUD de contactos y de sucursales:** desde 2026-06-06 la ficha del cliente permite crear/editar/eliminar contactos (encargado único) y editar toda la info de la sucursal (zona, canal, clasificación, GPS, activa/desactivar); la lista de Clientes permite crear sucursales nuevas. Todo sobre estado local. Al cablear: INSERT/UPDATE/DELETE en `contacts` (el delete debe borrar también en Supabase), INSERT/UPDATE en `stores`. ~~Garantizar encargado único en BD~~ ✅ resuelto en schema v2.0 (índice único parcial `uq_contacts_primary_per_store`); las políticas de escritura de `stores` para staff también ya existen.
- [ ] **Ingesta de `MAESTRO.xlsx` (columnas CRM):** mapear las columnas de estado / municipio / urbanización / canal / clasificación del Excel a las nuevas columnas de `stores`.
- [x] **GAP — Crear `location_pings` en Supabase:** ✅ *(2026-06-07)* creada en el schema v2.0 con GEOGRAPHY generada, índices (incl. GiST) y RLS (dueño escribe/lee, supervisor lee). El SQLite local ganó `user_id` para el sync 1:1.
- [x] **Endurecer RLS `tasks_assignee`:** ✅ *(2026-06-07)* reemplazada en v2.0 por `tasks_select` + `tasks_update` (sin INSERT de cliente — solo el trigger `SECURITY DEFINER` crea tareas).
- [ ] **Recolección de data para features de largo plazo:** definir quién y cómo recolecta la data para el histórico de rotación de productos y el anaquel de exhibición ideal. Ver [[largo-plazo/Historico Rotacion Productos|Histórico de Rotación]] y [[largo-plazo/Anaquel Exhibicion Ideal|Anaquel de Exhibición Ideal]].

---

## 📱 Bloque Mobile (completado 2026-06-02)

- [x] **Bloque Mobile (UI/UX):** rutas especiales (personalizables), agregar/quitar sucursal, fecha de última reposición en el check-in, dropdowns de omisión y anomalía (Ionicons, bottom-sheet), y reportaje de competencia (slide-over). Implementado mock-first sobre SQLite. Ver [[logs/Log-2026-06-02-bloque-mobile|Log Bloque Mobile]] y [[pendientes/Bloque Mobile|Bloque Mobile — Requisitos]].
- [ ] **Follow-ups menores de calidad (no bloqueantes):**
  * ~~`CompetitionTab` usa `top: 200` fijo~~ — la pestaña fue rediseñada (más finita, `top: 170`) y ahora vive dentro del check-in (2026-06-06). Verificar alineación en pantallas chicas durante QA de dispositivos.
  * `addStoreToRoute` hace no-op silencioso si el `storeId` no existe — agregar `console.warn` al cablear data real.
  * Evaluar (decisión de producto) si el botón "Agregar sucursal" debe ocultarse mientras la sesión está activa (hoy se oculta sólo al finalizar la ruta).
- [x] **Cablear el bloque mobile a Supabase:** ✅ *(2026-06-15)* login + rutas (2026-06-08) y **motor de sync** (2026-06-15): cola SQLite→Supabase de sessions/pings/visits/competencia + subida de fotos a Storage (`photo_uri` JSON local → `photo_urls`), casi en vivo e idempotente. Ver [[logs/Log-2026-06-15-mobile-sync|Log Mobile Sync]]. **Pendiente:** E2E en dispositivo. ✅ *signed URLs en el hub (2026-06-18, BUG-007)*; ✅ *sync de pings en background + pings por tiempo (2026-06-18, BUG-010)* — falta validar en build EAS (el background sólo corre en APK, no en Expo Go). ✅ *estado de sesión por día / no reiniciar ruta finalizada (2026-06-18, BUG-009)*.
- [ ] **Al cablear visitas a Supabase:** `visits.photo_uri` local guarda JSON de URIs → subir a Storage (`visit-photos`) y mapear a `photo_urls`. Aplica tanto a fotos de la visita como al reporte de competencia adjunto.
- [x] **Caché offline de ruta:** ✅ *(2026-07-05)* `routeCache.ts` guarda un snapshot (ruta+tiendas) en la tabla `meta` de SQLite; `loadRoute` pasa a network-first con fallback a caché → un cold-start **sin conexión** muestra la ruta guardada y deja empezar la jornada (antes: pantalla de error, trabado). Banner "Modo offline" en `RouteScreen`. 6 tests TDD. Ver [[logs/Log-2026-07-05|Log 2026-07-05]]. **Pendiente:** validar en dev client Android.
- [x] **Bloque Productos, Supervisión y Reportes Sueltos:** ✅ *(2026-08-17)* tabla `products` (34 SKUs), vínculos `visit_anomaly_products`, banderas de supervisión `users.is_supervisor` / `visits.supervisor_present_user_id`, selector de productos en check-in, servicio offline/sync, pestaña "Reporte" para supervisores/admins y cálculo de cobertura en el hub. 31/31 tests pasando. Ver [[logs/Log-2026-08-17|Log 2026-08-17]] y [[decisiones/ADR-007-Productos-Y-Supervision-Movil|ADR-007]].
  * **Pendiente:** Distribuir nuevo build móvil (APK / OTA) a mercaderistas y supervisores.
  * **Pendiente:** Avisar a Jonathan (`jfernandez@ponce-benzo.com`) sobre su nueva pestaña "Reporte" y el registro de acompañamiento.
- [ ] **Pruebas manuales en Expo** (emulador/dispositivo) del flujo completo mobile.

## Enlaces Relacionados
- [[pendientes/Bloque Mobile|Bloque Mobile — Requisitos de UI/UX]] — alcance detallado de la próxima sesión.
- [[roadmap/Roadmap|Roadmap del Proyecto]] — Hitos del desarrollo general.
- [[decisiones/ADR-002-Modelo-CRM|ADR-002 — Modelo de Datos CRM]] — Decisiones del esquema CRM.
- [[resumen/Constitucion|Constitución]] — Reglas y restricciones a respetar en las soluciones.
- [[arquitectura/Esquema Base Datos|Esquema de Base de Datos]] — Tablas destino de los datos a importar.

-- Verificación Fase 2 CRM (01): permisos por área, RPC de usuarios y pipeline.
-- Migraciones: tools/migraciones/2026-12-09-fase2-01a-permisos.sql (y las de
-- las Tareas 2 y 3, que suman sus bloques al final de este archivo).
--
-- Correr BLOQUE POR BLOQUE: los bloques que deben fallar abortan su
-- transacción. Todo lo que escribe termina en rollback.

-- ============================================================
-- 0) VISTA PREVIA — correr ANTES de aplicar la migración 01a.
--    Solo lectura. Muestra el antes (role, is_supervisor, crm) y el después
--    que escribiría el mapeo de §9. Las expresiones `case` son las mismas
--    del paso 2 de la migración. (Después de aplicada ya no sirve: el
--    colaborador pasa a role 'merchandiser' e is_supervisor queda en false.)
-- ============================================================
select p.*,
       -- Después (sincronía §4.3, paso 3 de la migración):
       case p.account_type when 'administrador' then 'admin' when 'miembro' then 'vendedor'
                           when 'mercaderista' then 'merchandiser' end as role_despues,
       case when p.account_type = 'administrador' then 'admin'
            when p.account_type = 'miembro' then 'vendedor' end as tracker_despues,
       case when p.account_type = 'administrador' then 'admin'
            when p.account_type = 'miembro' and p.perm_ventas <> 'ninguno' then 'vendedor' end as crm_despues
from (
select u.email, u.full_name, u.role, u.is_supervisor, u.active,
       (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'tracker') as tracker_role,
       (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'crm') as crm_role,
       case u.role
         when 'admin'        then 'administrador'
         when 'vendedor'     then 'miembro'
         when 'colaborador'  then 'mercaderista'
         when 'merchandiser' then 'mercaderista'
       end as account_type,
       case when u.role in ('admin','vendedor') then 'edicion' else 'ninguno' end as perm_cartera,
       case
         when u.role = 'admin' then 'edicion'
         when u.role = 'vendedor' and exists (
                select 1 from public.user_modules um
                where um.user_id = u.id and um.module = 'crm') then 'edicion'
         else 'ninguno'
       end as perm_ventas,
       case when u.role in ('admin','vendedor') then 'edicion' else 'ninguno' end as perm_trade,
       case u.role
         when 'admin'       then coalesce(u.is_supervisor, false)
         when 'colaborador' then true
         else false
       end as can_report_adhoc
from public.users u
) p
order by p.account_type, p.perm_ventas, p.email;
-- Esperado (22 filas, verificado en producción por el controlador):
--   4 administradores, todo 'edicion' (solo sebastian.castro@oitove.com con
--     can_report_adhoc = true);
--   10 miembros, Cartera y Trade 'edicion', can_report_adhoc = false; 6 con
--     Ventas 'edicion' y 4 con 'ninguno': Diana Delgado, Jonathan Fernández,
--     Joseph Padilla y Milagros Fernández (role vendedor, active = false);
--   8 mercaderistas todo 'ninguno' (7 merchandiser + colaborador@ponce-benzo.com
--     con can_report_adhoc = true).
--   Ninguna fila con account_type null.
-- Columnas *_despues: los 4 administradores role/tracker/crm = admin (Jollalvis
-- y Sebastián ganan crm admin; Rosli pasa de gerencia a admin); los 10 miembros
-- role/tracker = vendedor (también Milagros: la sincronía no mira active),
-- crm = vendedor salvo los 4 sin Ventas (null); los 8 mercaderistas role =
-- merchandiser y sin módulos (el colaborador pierde su fila tracker).

-- ============================================================
-- 1) ESTADO DESPUÉS DE LA MIGRACIÓN
-- ============================================================

-- 1a) Conteos por tipo y sincronía §4.3.
select
  (select count(*) from public.users where account_type = 'administrador') as administradores_debe_ser_4,
  (select count(*) from public.users where account_type = 'miembro')       as miembros_debe_ser_10,
  (select count(*) from public.users where account_type = 'mercaderista')  as mercaderistas_debe_ser_8,
  (select count(*) from public.users where account_type = 'miembro' and perm_ventas = 'ninguno') as miembros_sin_ventas_debe_ser_4,
  (select count(*) from public.users where can_report_adhoc) as con_suelto_debe_ser_2,
  (select count(*) from public.users where role = 'colaborador') as colaboradores_debe_ser_0,
  (select count(*) from public.users where is_supervisor) as supervisores_debe_ser_0,
  (select count(*) from public.user_modules where module = 'crm' and role = 'gerencia') as gerencia_debe_ser_0,
  (select count(*) from public.users) - (select count(distinct user_id) from public.user_permission_log) as sin_log_debe_ser_0,
  (select count(*) from public.users where role = 'admin')        as role_admin_debe_ser_4,
  (select count(*) from public.users where role = 'vendedor')     as role_vendedor_debe_ser_10,
  (select count(*) from public.users where role = 'merchandiser') as role_merch_debe_ser_8,
  (select count(*) from public.user_modules where module = 'crm' and role = 'admin')        as crm_admin_debe_ser_4,
  (select count(*) from public.user_modules where module = 'crm' and role = 'vendedor')     as crm_vendedor_debe_ser_6,
  (select count(*) from public.user_modules where module = 'tracker' and role = 'admin')    as tracker_admin_debe_ser_4,
  (select count(*) from public.user_modules where module = 'tracker' and role = 'vendedor') as tracker_vendedor_debe_ser_10,
  (select count(*) from public.user_modules um join public.users u on u.id = um.user_id
     where u.account_type = 'mercaderista') as modulos_de_mercaderistas_debe_ser_0;
-- Esperado: 4, 10, 8, 4, 2, 0, 0, 0, 0, 4, 10, 8, 4, 6, 4, 10, 0. (§9 con los
-- datos reales: 4 admin → administrador; 10 vendedores → miembro, 4 sin fila
-- crm (Diana, Jonathan, Joseph y Milagros, inactiva); 7 merchandiser +
-- colaborador → mercaderista; suelto = Sebastián (admin con is_supervisor) +
-- colaborador. §4.3 completa: role sigue al tipo; crm admin = los 4
-- administradores (Diego, Rosli ex gerencia, Jollalvis y Sebastián nuevos);
-- crm vendedor = los 6 miembros con Ventas; tracker = 4 admin + 10 vendedor
-- (la sincronía no filtra por active: Milagros también tiene fila tracker);
-- mercaderistas sin módulos.)

-- 1b) Grants y políticas de users / user_modules.
select
  has_table_privilege('authenticated', 'public.users', 'INSERT')   as insert_debe_ser_false,
  has_table_privilege('authenticated', 'public.users', 'DELETE')   as delete_debe_ser_false,
  has_table_privilege('authenticated', 'public.users', 'TRUNCATE') as truncate_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'full_name', 'UPDATE') as update_nombre_debe_ser_true,
  has_column_privilege('authenticated', 'public.users', 'role', 'UPDATE')      as update_role_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'active', 'UPDATE')    as update_active_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'account_type', 'UPDATE')     as update_tipo_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'perm_cartera', 'UPDATE')     as update_cartera_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'perm_ventas', 'UPDATE')      as update_ventas_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'perm_trade', 'UPDATE')       as update_trade_debe_ser_false,
  has_column_privilege('authenticated', 'public.users', 'can_report_adhoc', 'UPDATE') as update_suelto_debe_ser_false,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'users'
     and policyname = 'users_own_profile') as own_profile_debe_ser_0,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'user_modules'
     and cmd <> 'SELECT') as escritura_user_modules_debe_ser_0;
-- Esperado: false, false, false, true, false, false, false ×5 (columnas nuevas:
-- el grant de columna solo cubre full_name), 0, 0. (Paso 6 revoca
-- insert/delete/truncate y deja el grant de columna full_name; paso 7 borra
-- user_modules_admin_all, la única política de escritura de user_modules.)

-- ============================================================
-- 2) UN VENDEDOR (jleon) SOBRE users Y user_modules
--    Bloques 2b–2f deben FALLAR (abortan su transacción).
-- ============================================================

-- 2a) Edita su propio full_name y sigue leyendo su fila.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
with u as (
  update public.users set full_name = full_name || ' (prueba)' where id = auth.uid() returning 1
) select count(*) as filas_debe_ser_1 from u;
select count(*) as lee_su_fila_debe_ser_1 from public.users where id = auth.uid();
rollback;
-- Esperado: 1 y 1. users_own_update (using id = auth.uid()) + grant de
-- columna full_name; la lectura sigue por users_staff_read.

-- 2b) Se sube a admin: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
update public.users set role = 'admin' where id = auth.uid();
rollback;
-- Esperado: ERROR permission denied for table users (sin grant UPDATE en la
-- columna role; el grant de columnas solo incluye full_name).

-- 2c) Se cambia active: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
update public.users set active = true where id = auth.uid();
rollback;
-- Esperado: ERROR permission denied for table users (mismo motivo que 2b).

-- 2d) Borra su fila: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
delete from public.users where id = auth.uid();
rollback;
-- Esperado: ERROR permission denied for table users (revoke delete, paso 6).

-- 2e) Inserta una fila en users: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.users (id, full_name, email, role, account_type)
values (gen_random_uuid(), 'Intruso', 'intruso@example.com', 'admin', 'administrador');
rollback;
-- Esperado: ERROR permission denied for table users (revoke insert, paso 6).

-- 2f) Se agrega un módulo: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.user_modules (user_id, module, role) values (auth.uid(), 'crm', 'admin');
rollback;
-- Esperado: ERROR new row violates row-level security policy for table
-- "user_modules" (no queda ninguna política de escritura, paso 7).

-- 2g) Un administrador (Diego) tampoco escribe user_modules directo (§12).
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
with u as (
  update public.user_modules set role = 'vendedor' where module = 'crm' returning 1
) select count(*) as filas_debe_ser_0 from u;
insert into public.user_modules (user_id, module, role)
values ((select id from public.users where email='jleon@ponce-benzo.com'), 'tracker', 'admin');
rollback;
-- Esperado: filas_debe_ser_0 = 0 (sin política de update, RLS filtra todo) y
-- luego ERROR new row violates row-level security policy for table "user_modules".

-- ============================================================
-- 3) HELPERS
-- ============================================================

-- 3a) Diego (administrador): todo en edición, es admin de cuenta.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_perm('ventas') as ventas_debe_ser_edicion,
       public.fn_perm('cartera') as cartera_debe_ser_edicion,
       public.fn_is_account_admin() as admin_debe_ser_true,
       public.fn_can_report_adhoc() as suelto_debe_ser_false;
rollback;
-- Esperado: edicion, edicion, true, false (admin sin is_supervisor → sin suelto).

-- 3b) Diana Delgado (vendedor sin crm): Ventas sin acceso, Cartera en edición.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where full_name ilike 'diana delgado%' limit 1),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_perm('ventas') as ventas_debe_ser_ninguno,
       public.fn_perm('cartera') as cartera_debe_ser_edicion,
       public.fn_is_account_admin() as admin_debe_ser_false;
rollback;
-- Esperado: ninguno, edicion, false (§9: vendedor sin fila crm).

-- 3c) Un mercaderista activo: todo sin acceso.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where account_type='mercaderista' and active and not can_report_adhoc limit 1),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_perm('ventas') as ventas_debe_ser_ninguno,
       public.fn_perm('trade') as trade_debe_ser_ninguno,
       public.fn_can_report_adhoc() as suelto_debe_ser_false;
rollback;
-- Esperado: ninguno, ninguno, false.

-- 3d) Reporte suelto: el colaborador sí; Jonathan (ex is_supervisor) no; Sebastián sí.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='colaborador@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_can_report_adhoc() as colaborador_debe_ser_true;
rollback;

begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where full_name ilike 'jonathan fern%' limit 1),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_can_report_adhoc() as jonathan_debe_ser_false;
rollback;

begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='sebastian.castro@oitove.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_can_report_adhoc() as sebastian_debe_ser_true;
rollback;
-- Esperado: true, false, true. (§9: colaborador → mercaderista con suelto;
-- Jonathan pasa a miembro y el check de §4.2 no permite suelto a un miembro;
-- Sebastián es admin con is_supervisor → administrador con suelto.)

-- 3e) Área inválida: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_perm('pipeline');
rollback;
-- Esperado: ERROR area_invalida: pipeline.

-- 3f) Coherencia (§4.2): un miembro con reporte suelto: debe fallar.
begin;
update public.users set can_report_adhoc = true where email = 'jleon@ponce-benzo.com';
rollback;
-- Esperado: ERROR new row for relation "users" violates check constraint
-- "users_permisos_coherentes_chk".

-- ============================================================
-- 4) VENTAS POR CLIENTE ASIGNADO (§5.1 paso 7)
--    A = jleon. B = otro vendedor con crm. Para no depender de que ya
--    compartan un cliente, se le asigna a A (dentro de la transacción) un
--    cliente de B, y se crea un negocio y una actividad de B en ese cliente.
--    El último insert debe FALLAR.
-- ============================================================
begin;
select set_config('t.b', (
  select um.user_id::text from public.user_modules um
  join public.users u on u.id = um.user_id
  where um.module = 'crm' and um.role = 'vendedor' and u.active
    and u.email <> 'jleon@ponce-benzo.com'
    and exists (select 1 from public.client_assignments ca where ca.user_id = um.user_id)
  order by u.email limit 1), true);
select set_config('t.cli', (
  select ca.client_id::text from public.client_assignments ca
  join public.clients c on c.client_id = ca.client_id and c.active
  where ca.user_id = current_setting('t.b')::uuid
  order by ca.client_id limit 1), true);
insert into public.client_assignments (user_id, client_id)
values ((select id from public.users where email='jleon@ponce-benzo.com'), current_setting('t.cli')::uuid)
on conflict do nothing;
with ins as (
  insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
  values ('Negocio de B', current_setting('t.cli')::uuid, current_setting('t.b')::uuid,
          (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 'linea_nueva')
  returning deal_id
) select set_config('t.deal', deal_id::text, true) from ins;
insert into public.deal_activities (deal_id, type, body, author_user_id)
values (current_setting('t.deal')::uuid, 'nota', 'Nota de B', current_setting('t.b')::uuid);

select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select count(*) > 0 as ve_negocio_de_b_debe_ser_true
  from public.deals where deal_id = current_setting('t.deal')::uuid;
select count(*) as ve_actividad_de_b_debe_ser_1
  from public.deal_activities where deal_id = current_setting('t.deal')::uuid;
select opps_abiertas >= 1 as resumen_cuenta_negocio_de_b_debe_ser_true
  from public.fn_clientes_resumen() where client_id = current_setting('t.cli')::uuid;
with u as (
  update public.deals set title = 'Editado por A' where deal_id = current_setting('t.deal')::uuid returning 1
) select count(*) as update_debe_ser_0 from u;
with d as (
  delete from public.deal_activities where deal_id = current_setting('t.deal')::uuid returning 1
) select count(*) as delete_actividad_debe_ser_0 from d;
insert into public.deal_activities (deal_id, type, body)
values (current_setting('t.deal')::uuid, 'nota', 'A escribe en negocio de B');
rollback;
-- Esperado:
--   ve_negocio_de_b = true (deals_read: fila crm + cliente asignado);
--   ve_actividad_de_b = 1 (deal_activities_read usa fn_can_see_deal);
--   resumen_cuenta_negocio_de_b = true (CTE opps con la misma rama);
--   update_debe_ser_0 = 0 (deals_update no cambió: dueño o gerencia);
--   delete_actividad_debe_ser_0 = 0 (deal_activities_all usa fn_can_edit_deal
--     también en using);
--   el insert final: ERROR new row violates row-level security policy for
--     table "deal_activities" (with check fn_can_edit_deal).

-- 4b) Un vendedor sin crm (Diana) no ve negocios aunque el cliente sea suyo.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where full_name ilike 'diana delgado%' limit 1),'role','authenticated')::text, true);
set local role authenticated;
select count(*) as negocios_debe_ser_0 from public.deals;
rollback;
-- Esperado: 0 (la rama de cliente exige fn_crm_role() is not null; Diana no es
-- dueña de ningún negocio).

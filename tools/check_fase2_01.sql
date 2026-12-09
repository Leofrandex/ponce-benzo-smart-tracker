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

-- ============================================================
-- 5) RPCs DE USUARIOS (migración 01b, §4.3, §6.2, §6.3)
--    Correr DESPUÉS de aplicar 2026-12-09-fase2-01b-rpc-usuarios.sql.
--    Diego = dmori (administrador). jleon = miembro con Ventas. Diana =
--    miembro sin Ventas. Los fixtures (asignaciones, negocios) se crean como
--    postgres ANTES del `set local role`; las verificaciones finales corren
--    tras `reset role` para no depender de la RLS de lectura.
--    Bloques 5a–5g y 5k deben FALLAR con el código indicado.
--    `ultimo_admin` no tiene bloque: es una guarda defensiva que el camino
--    normal no alcanza (quien llama ya es admin activo y bajarse a sí mismo lo
--    frena no_te_quites_admin).
-- ============================================================

-- 5a) Un vendedor llama a la RPC: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(auth.uid(), 'administrador', 'edicion', 'edicion', 'edicion', false, true, null);
rollback;
-- Esperado: ERROR solo_admin.

-- 5b) Diego se pasa a miembro: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(auth.uid(), 'miembro', 'edicion', 'edicion', 'edicion', false, true, null);
rollback;
-- Esperado: ERROR no_te_quites_admin.

-- 5c) Diego se desactiva: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(auth.uid(), 'administrador', 'edicion', 'edicion', 'edicion', false, false, null);
rollback;
-- Esperado: ERROR no_te_quites_admin.

-- 5d) jleon a mercaderista con Cartera en lectura: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions((select id from public.users where email='jleon@ponce-benzo.com'),
  'mercaderista', 'lectura', 'ninguno', 'ninguno', false, true, null);
rollback;
-- Esperado: ERROR permisos_incoherentes (lo fijo del mercaderista es 'ninguno';
-- null se normaliza, otro valor se rechaza).

-- 5e) jleon miembro con las tres áreas en ninguno: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions((select id from public.users where email='jleon@ponce-benzo.com'),
  'miembro', 'ninguno', 'ninguno', 'ninguno', false, true, null);
rollback;
-- Esperado: ERROR miembro_sin_areas.

-- 5f) jleon con un negocio abierto pierde Ventas: debe fallar.
--     Fixture: un cliente asignado a jleon y un negocio abierto suyo en él.
begin;
select set_config('t.jleon', (select id::text from public.users where email='jleon@ponce-benzo.com'), true);
select set_config('t.cli', (select client_id::text from public.clients where active order by client_id limit 1), true);
insert into public.client_assignments (user_id, client_id)
values (current_setting('t.jleon')::uuid, current_setting('t.cli')::uuid)
on conflict do nothing;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Abierto de jleon', current_setting('t.cli')::uuid, current_setting('t.jleon')::uuid,
        (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 'linea_nueva');
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.jleon')::uuid,
  'miembro', 'edicion', 'ninguno', 'edicion', false, true, null);
rollback;
-- Esperado: ERROR tiene_negocios_abiertos (Ventas edicion → ninguno con
-- negocios closed_at is null).

-- 5g) Mismo fixture, ahora se desactiva a jleon: debe fallar.
begin;
select set_config('t.jleon', (select id::text from public.users where email='jleon@ponce-benzo.com'), true);
select set_config('t.cli', (select client_id::text from public.clients where active order by client_id limit 1), true);
insert into public.client_assignments (user_id, client_id)
values (current_setting('t.jleon')::uuid, current_setting('t.cli')::uuid)
on conflict do nothing;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Abierto de jleon', current_setting('t.cli')::uuid, current_setting('t.jleon')::uuid,
        (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 'linea_nueva');
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.jleon')::uuid,
  'miembro', 'edicion', 'edicion', 'edicion', false, false, null);
rollback;
-- Esperado: ERROR tiene_negocios_abiertos (active true → false con negocios
-- abiertos).

-- 5h) Diana (miembro sin Ventas) pasa a Ventas en lectura.
begin;
select set_config('t.diana', (select id::text from public.users where full_name ilike 'diana delgado%' limit 1), true);
select set_config('t.diana_active', (select coalesce(active, false)::text from public.users where id = current_setting('t.diana')::uuid), true);
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.diana')::uuid,
  'miembro', 'edicion', 'lectura', 'edicion', false, current_setting('t.diana_active')::boolean, null);
reset role;
select u.role as role_debe_ser_vendedor,
       u.perm_ventas as ventas_debe_ser_lectura,
       (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'crm') as crm_debe_ser_vendedor,
       (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'tracker') as tracker_debe_ser_vendedor,
       u.is_supervisor as supervisor_debe_ser_false
from public.users u where u.id = current_setting('t.diana')::uuid;
rollback;
-- Esperado: vendedor, lectura, vendedor, vendedor, false (§4.3: miembro con
-- Ventas ≠ ninguno lleva fila crm vendedor).

-- 5i) Diana pasa a mercaderista: pierde módulos, conserva clientes.
--     Fixture: se le asigna un cliente para que el conteo no sea 0 por azar.
begin;
select set_config('t.diana', (select id::text from public.users where full_name ilike 'diana delgado%' limit 1), true);
select set_config('t.diana_active', (select coalesce(active, false)::text from public.users where id = current_setting('t.diana')::uuid), true);
insert into public.client_assignments (user_id, client_id)
values (current_setting('t.diana')::uuid, (select client_id from public.clients where active order by client_id limit 1))
on conflict do nothing;
select set_config('t.clientes_antes', (
  select coalesce(jsonb_agg(client_id order by client_id), '[]'::jsonb)::text
  from public.client_assignments where user_id = current_setting('t.diana')::uuid), true);
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.diana')::uuid,
  'mercaderista', 'ninguno', 'ninguno', 'ninguno', false, current_setting('t.diana_active')::boolean,
  array[(select client_id from public.clients where active order by client_id desc limit 1)]);
reset role;
select u.role as role_debe_ser_merchandiser,
       u.account_type as tipo_debe_ser_mercaderista,
       (select count(*) from public.user_modules um where um.user_id = u.id) as modulos_debe_ser_0,
       (select coalesce(jsonb_agg(client_id order by client_id), '[]'::jsonb)
          from public.client_assignments where user_id = u.id)
         = current_setting('t.clientes_antes')::jsonb as clientes_iguales_debe_ser_true,
       jsonb_array_length(current_setting('t.clientes_antes')::jsonb) >= 1 as tenia_clientes_debe_ser_true
from public.users u where u.id = current_setting('t.diana')::uuid;
rollback;
-- Esperado: merchandiser, mercaderista, 0, true, true. (§6.2: si deja de ser
-- miembro, sus asignaciones no se tocan, aunque llegue p_client_ids.)

-- 5j) Clientes {X,Y} para jleon, luego null no los toca; log de cada llamada.
begin;
select set_config('t.jleon', (select id::text from public.users where email='jleon@ponce-benzo.com'), true);
select set_config('t.diego', (select id::text from public.users where email='dmori@ponce-benzo.com'), true);
select set_config('t.x', (select client_id::text from public.clients where active order by client_id limit 1), true);
select set_config('t.y', (select client_id::text from public.clients where active order by client_id limit 1 offset 1), true);
select set_config('t.clientes_antes', (
  select coalesce(jsonb_agg(client_id order by client_id), '[]'::jsonb)::text
  from public.client_assignments where user_id = current_setting('t.jleon')::uuid), true);
select set_config('t.logs_antes', (
  select count(*)::text from public.user_permission_log where user_id = current_setting('t.jleon')::uuid), true);
select set_config('request.jwt.claims', json_build_object('sub',current_setting('t.diego'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.jleon')::uuid,
  'miembro', 'edicion', 'edicion', 'edicion', false, true,
  array[current_setting('t.x')::uuid, current_setting('t.y')::uuid]);
reset role;
select (select array_agg(client_id order by client_id) from public.client_assignments
         where user_id = current_setting('t.jleon')::uuid)
         = array[current_setting('t.x')::uuid, current_setting('t.y')::uuid] as solo_x_y_debe_ser_true,
       l.changed_by = current_setting('t.diego')::uuid as changed_by_diego_debe_ser_true,
       l.before -> 'client_ids' = current_setting('t.clientes_antes')::jsonb as before_clientes_debe_ser_true,
       l.after -> 'client_ids' = jsonb_build_array(current_setting('t.x'), current_setting('t.y')) as after_clientes_debe_ser_true
from public.user_permission_log l
where l.user_id = current_setting('t.jleon')::uuid
order by l.changed_at desc, l.log_id desc limit 1;
set local role authenticated;
select public.admin_set_user_permissions(current_setting('t.jleon')::uuid,
  'miembro', 'edicion', 'edicion', 'edicion', false, true, null);
reset role;
select (select array_agg(client_id order by client_id) from public.client_assignments
         where user_id = current_setting('t.jleon')::uuid)
         = array[current_setting('t.x')::uuid, current_setting('t.y')::uuid] as null_no_toca_debe_ser_true,
       (select count(*) from public.user_permission_log where user_id = current_setting('t.jleon')::uuid)
         - current_setting('t.logs_antes')::int as logs_nuevos_debe_ser_2,
       (select count(*) from public.user_permission_log
         where user_id = current_setting('t.jleon')::uuid
           and changed_by = current_setting('t.diego')::uuid
           and after -> 'client_ids' = jsonb_build_array(current_setting('t.x'), current_setting('t.y'))
           and before ? 'client_ids') as logs_de_diego_con_x_y_debe_ser_2;
rollback;
-- Esperado: true, true, true, true; luego true, 2, 2. (X < Y por el order by;
-- client_ids del log va ordenado. Dentro de una transacción now() no avanza,
-- por eso el primer select desempata por log_id y el segundo cuenta filas.)
-- Nota: logs_de_diego_con_x_y = 2 porque la segunda llamada deja X,Y en
-- before y after.

-- 5k) Un vendedor llama a la reasignación: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_reassign_open_deals(auth.uid(), auth.uid());
rollback;
-- Esperado: ERROR solo_admin.

-- 5l) Reasignar los negocios abiertos de jleon a Diego.
--     Fixture: 2 negocios abiertos y 1 ganado (cerrado) de jleon en un
--     cliente suyo.
begin;
select set_config('t.jleon', (select id::text from public.users where email='jleon@ponce-benzo.com'), true);
select set_config('t.diego', (select id::text from public.users where email='dmori@ponce-benzo.com'), true);
select set_config('t.cli', (select client_id::text from public.clients where active order by client_id limit 1), true);
insert into public.client_assignments (user_id, client_id)
values (current_setting('t.jleon')::uuid, current_setting('t.cli')::uuid)
on conflict do nothing;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
select 'Fixture abierto ' || g, current_setting('t.cli')::uuid, current_setting('t.jleon')::uuid,
       (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 'linea_nueva'
from generate_series(1, 2) g;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type, won_note)
values ('Fixture ganado', current_setting('t.cli')::uuid, current_setting('t.jleon')::uuid,
        (select stage_id from public.pipeline_stages where kind = 'won' order by position limit 1), 'linea_nueva', 'Prueba');
select set_config('t.abiertos', (
  select count(*)::text from public.deals
  where owner_user_id = current_setting('t.jleon')::uuid and closed_at is null), true);
select set_config('request.jwt.claims', json_build_object('sub',current_setting('t.diego'),'role','authenticated')::text, true);
set local role authenticated;
select public.admin_open_deals_count(current_setting('t.jleon')::uuid)
         = current_setting('t.abiertos')::int as conteo_antes_debe_ser_true;
select public.admin_reassign_open_deals(current_setting('t.jleon')::uuid, current_setting('t.diego')::uuid)
         = current_setting('t.abiertos')::int as movidos_debe_ser_true;
select public.admin_open_deals_count(current_setting('t.jleon')::uuid) as conteo_despues_debe_ser_0;
reset role;
select
  (select count(*) from public.deals where title like 'Fixture abierto %'
     and client_id = current_setting('t.cli')::uuid
     and owner_user_id = current_setting('t.diego')::uuid) as abiertos_de_diego_debe_ser_2,
  (select owner_user_id = current_setting('t.jleon')::uuid from public.deals
     where title = 'Fixture ganado' and client_id = current_setting('t.cli')::uuid) as ganado_sigue_de_jleon_debe_ser_true,
  (select count(*) from public.deal_activities a join public.deals d on d.deal_id = a.deal_id
     where d.title like 'Fixture abierto %' and d.client_id = current_setting('t.cli')::uuid
       and a.type = 'nota' and a.author_user_id = current_setting('t.diego')::uuid
       and a.body = format('Reasignado de %s a %s',
                           (select full_name from public.users where id = current_setting('t.jleon')::uuid),
                           (select full_name from public.users where id = current_setting('t.diego')::uuid))
  ) as notas_debe_ser_2,
  (select count(*) from public.deal_activities a join public.deals d on d.deal_id = a.deal_id
     where d.title = 'Fixture ganado' and d.client_id = current_setting('t.cli')::uuid) as notas_ganado_debe_ser_0;
rollback;
-- Esperado: true, true, 0; luego 2, true, 2, 0. (Mueve solo closed_at is null;
-- una nota "Reasignado de <jleon> a <Diego>" por negocio, autor Diego.
-- Diego pasa fn_deals_before_write por role = 'admin'.)

-- ============================================================
-- 6) ETAPAS ARCHIVABLES (migración 01c, §7.1)
--    Correr DESPUÉS de aplicar 2026-12-09-fase2-01c-pipeline.sql.
--    Cada bloque arma su pipeline de prueba 'Fixture 01c' como postgres:
--    abiertas A(1), B(2), C(3), Ganado(10), Perdido(11). Diego = dmori
--    (administrador). jleon = vendedor.
--    Bloques 6a–6f, 6h, 6i, 6k, 6l y 6m deben FALLAR con el código indicado.
-- ============================================================

-- 6a) Un vendedor archiva una etapa: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage((select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), null);
rollback;
-- Esperado: ERROR solo_admin.

-- 6b) Un vendedor reordena: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_reorder_stages(array[(select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1)]);
rollback;
-- Esperado: ERROR solo_admin.

-- 6c) Archivar Ganado: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage((select stage_id from public.pipeline_stages where kind = 'won' limit 1), null);
rollback;
-- Esperado: ERROR etapa_fija.

-- 6d) Archivar Perdido: debe fallar.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage((select stage_id from public.pipeline_stages where kind = 'lost' limit 1), null);
rollback;
-- Esperado: ERROR etapa_fija.

-- 6e) Archivar la última abierta: debe fallar.
--     Fixture: pipeline con una sola etapa abierta.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage((select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id)
                                  where p.name = 'Fixture 01c' and s.name = 'A'), null);
rollback;
-- Esperado: ERROR ultima_etapa_abierta.

-- 6f) Archivar una etapa con negocios y sin destino: debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('C', 3, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Fixture 01c', (select client_id from public.clients where active order by client_id limit 1),
        (select id from public.users where email='dmori@ponce-benzo.com'),
        (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'A'),
        'linea_nueva');
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage((select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id)
                                  where p.name = 'Fixture 01c' and s.name = 'A'), null);
rollback;
-- Esperado: ERROR destino_requerido.

-- 6g) Archivar A moviendo sus 2 negocios a B: historial y archived_at.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('C', 3, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
select set_config('t.a', (select s.stage_id::text from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'A'), true);
select set_config('t.b', (select s.stage_id::text from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'B'), true);
select set_config('t.diego', (select id::text from public.users where email='dmori@ponce-benzo.com'), true);
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
select 'Fixture 01c ' || g, (select client_id from public.clients where active order by client_id limit 1),
       current_setting('t.diego')::uuid, current_setting('t.a')::uuid, 'linea_nueva'
from generate_series(1, 2) g;
select set_config('request.jwt.claims', json_build_object('sub',current_setting('t.diego'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_archive_stage(current_setting('t.a')::uuid, current_setting('t.b')::uuid) as movidos_debe_ser_2;
reset role;
select (select archived_at is not null from public.pipeline_stages where stage_id = current_setting('t.a')::uuid) as archivada_debe_ser_true,
       (select count(*) from public.deals where title like 'Fixture 01c %' and stage_id = current_setting('t.b')::uuid) as en_b_debe_ser_2,
       (select count(*) from public.deal_stage_history h join public.deals d on d.deal_id = h.deal_id
         where d.title like 'Fixture 01c %' and h.from_stage_id = current_setting('t.a')::uuid
           and h.to_stage_id = current_setting('t.b')::uuid
           and h.changed_by = current_setting('t.diego')::uuid) as historial_a_b_debe_ser_2;
rollback;
-- Esperado: 2; luego true, 2, 2. (Una fila de deal_stage_history por negocio,
-- changed_by = Diego porque el UPDATE de deals corre con auth.uid().)

-- 6h) Insertar un negocio en una etapa archivada: debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
update public.pipeline_stages set archived_at = now()
 where name = 'A' and pipeline_id = (select pipeline_id from public.pipelines where name = 'Fixture 01c');
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Fixture 01c', (select client_id from public.clients where active order by client_id limit 1),
        (select id from public.users where email='dmori@ponce-benzo.com'),
        (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'A'),
        'linea_nueva');
rollback;
-- Esperado: ERROR etapa_archivada.

-- 6i) Mover un negocio existente a una etapa archivada: debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Fixture 01c', (select client_id from public.clients where active order by client_id limit 1),
        (select id from public.users where email='dmori@ponce-benzo.com'),
        (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'B'),
        'linea_nueva');
update public.pipeline_stages set archived_at = now()
 where name = 'A' and pipeline_id = (select pipeline_id from public.pipelines where name = 'Fixture 01c');
update public.deals
   set stage_id = (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'A')
 where title = 'Fixture 01c';
rollback;
-- Esperado: ERROR etapa_archivada. (Un negocio que ya está en una etapa
-- archivada y no cambia de etapa sí se puede editar: la rama solo mira
-- inserts y cambios de stage_id.)

-- 6j) Un nombre archivado se puede reusar; un nombre activo duplicado no.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
update public.pipeline_stages set archived_at = now()
 where name = 'A' and pipeline_id = (select pipeline_id from public.pipelines where name = 'Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select pipeline_id, 'A', 1, 'open' from public.pipelines where name = 'Fixture 01c';
select count(*) as etapas_a_debe_ser_2,
       count(*) filter (where archived_at is null) as activas_a_debe_ser_1
from public.pipeline_stages s join public.pipelines p using (pipeline_id)
where p.name = 'Fixture 01c' and s.name = 'A';
rollback;
-- Esperado: 2, 1. (uq_stage_name_active es parcial: where archived_at is null.)

-- 6k) Nombre activo repetido: debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('A', 2, 'open')) as s(name, position, kind)
where p.name = 'Fixture 01c';
rollback;
-- Esperado: ERROR duplicate key value violates unique constraint
-- "uq_stage_name_active".

-- 6l) Reordenar con una lista que omite una etapa: debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('C', 3, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_reorder_stages(array(
  select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id)
  where p.name = 'Fixture 01c' and s.name in ('A', 'B')));
rollback;
-- Esperado: ERROR orden_invalido (falta C: lista desactualizada).

-- 6m) Reordenar con una etapa de más (Ganado en la lista): debe fallar.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('C', 3, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_reorder_stages(array(
  select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id)
  where p.name = 'Fixture 01c' and s.name in ('A', 'B', 'C', 'Ganado')));
rollback;
-- Esperado: ERROR orden_invalido (Ganado no es una etapa abierta).

-- 6n) Reordenar con la lista exacta: C, A, B → 1, 2, 3; Ganado 4; Perdido 5.
begin;
insert into public.pipelines (name) values ('Fixture 01c');
insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p, (values ('A', 1, 'open'), ('B', 2, 'open'), ('C', 3, 'open'), ('Ganado', 10, 'won'), ('Perdido', 11, 'lost')) as s(name, position, kind)
where p.name = 'Fixture 01c';
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.crm_reorder_stages(array[
  (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'C'),
  (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'A'),
  (select s.stage_id from public.pipeline_stages s join public.pipelines p using (pipeline_id) where p.name = 'Fixture 01c' and s.name = 'B')]);
reset role;
select s.name, s.position
from public.pipeline_stages s join public.pipelines p using (pipeline_id)
where p.name = 'Fixture 01c' order by s.position;
rollback;
-- Esperado: C 1, A 2, B 3, Ganado 4, Perdido 5.

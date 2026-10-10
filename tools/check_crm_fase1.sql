-- Verificación CRM Fase 1. Correr BLOQUE POR BLOQUE: los bloques que deben
-- fallar abortan su transacción. Todo termina en rollback.

-- 1a) Siembra de módulos: Diego admin, Rosli gerencia, vendedores activos vendedor.
select u.email, um.module, um.role
from public.user_modules um join public.users u on u.id = um.user_id
where um.module = 'crm' order by um.role, u.email;
-- Esperado: dmori=admin; raponte=gerencia; 6 vendedores activos=vendedor; Milagros (inactiva) no aparece.

-- 1b) fn_crm_role por usuario.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_crm_role() as debe_ser_admin, public.fn_crm_is_manager() as debe_ser_true;
rollback;

begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_crm_role() as debe_ser_vendedor, public.fn_crm_is_manager() as debe_ser_false;
-- Un vendedor solo ve sus propias filas de user_modules.
select count(*) as debe_ser_2 from public.user_modules; -- tracker + crm
rollback;

begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where role='merchandiser' and active limit 1),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_crm_role() is null as debe_ser_true;
rollback;

-- 2a) Migración de contactos: todos con cliente, y el de su sucursal.
select
  (select count(*) from public.contacts) as total_debe_ser_234_o_mas,
  (select count(*) from public.contacts where client_id is null) as sin_cliente_debe_ser_0,
  (select count(*) from public.contacts c join public.stores s using (store_id)
    where s.client_id is distinct from c.client_id) as distinto_de_su_sucursal_debe_ser_0;

-- 2b) Mismo resultado del tracker: un vendedor ve los mismos contactos que antes
--     (los de las sucursales de sus clientes).
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select
  (select count(*) from public.contacts) as visibles,
  (select count(*) from public.contacts c where public.fn_can_see_store(c.store_id)) as por_sucursal_iguales;
rollback;

-- 2c) Insertar como en el tracker (solo store_id) llena client_id.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.contacts (store_id, full_name)
  select store_id, 'Prueba CRM' from public.stores where client_id is not null limit 1;
select (c.client_id = s.client_id) as debe_ser_true
  from public.contacts c join public.stores s using (store_id) where c.full_name = 'Prueba CRM';
rollback;

-- 2d) Contacto de sede (sin sucursal) en un cliente: funciona.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='dmori@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.contacts (client_id, full_name) select client_id, 'Comprador sede' from public.clients limit 1;
select count(*) as debe_ser_1 from public.contacts where full_name = 'Comprador sede' and store_id is null;
rollback;

-- 2e) Sucursal y cliente que no coinciden: debe fallar con contacto_cliente_distinto.
begin;
insert into public.contacts (store_id, client_id, full_name)
select s.store_id, (select client_id from public.clients where client_id <> s.client_id limit 1), 'Mal'
from public.stores s where s.client_id is not null limit 1;
rollback;

-- 2f) Vendedor no ve contactos de un cliente que no atiende.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select count(*) as debe_ser_0 from public.contacts c
where c.client_id not in (select public.fn_my_client_ids());
rollback;

-- 3a) Clientes actuales quedan activos.
select status, count(*) from public.clients group by status; -- solo 'activo'

-- 3b) Vendedor busca un cliente que no atiende: ve nombre y quién lo atiende, es_mio = false.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select * from public.fn_crm_buscar_clientes('farma');
rollback;

-- 3c) Vendedor crea un prospecto: queda asignado a él y lo ve.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select set_config('t.cli', public.fn_crm_crear_cliente('  Prueba Prospecto CRM ', 'J-1234567-8', 'farmacia')::text, true);
select name, status, rif from public.clients where client_id = current_setting('t.cli')::uuid;
-- Esperado: 'Prueba Prospecto CRM', 'prospecto', 'J-1234567-8'
rollback;

-- 3d) Duplicado por nombre (sin importar mayúsculas): debe fallar con cliente_existe.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select public.fn_crm_crear_cliente(lower((select name from public.clients limit 1)), null, null);
rollback;

-- 3e) Mercaderista (sin CRM): debe fallar con sin_acceso_crm; y buscar devuelve 0 filas.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where role='merchandiser' and active limit 1),'role','authenticated')::text, true);
set local role authenticated;
select count(*) as debe_ser_0 from public.fn_crm_buscar_clientes('farma');
select public.fn_crm_crear_cliente('X', null, null);
rollback;

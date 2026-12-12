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

-- 4a) Siembra: un pipeline, 6 etapas (Ganado y Perdido fijas), 5 motivos.
select s.position, s.name, s.kind from public.pipeline_stages s order by s.position;
select name from public.lost_reasons order by position;

-- 4b) Vendedor crea una oportunidad en un cliente suyo; queda historial.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.deals (title, client_id, owner_user_id, stage_id, amount, deal_type)
values ('Prueba', (select client_id from public.fn_my_client_ids() client_id limit 1), auth.uid(),
        (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 1500, 'linea_nueva');
select count(*) as historial_debe_ser_1 from public.deal_stage_history where deal_id = (select deal_id from public.deals where title = 'Prueba');
rollback;

-- 4c) Vendedor en un cliente que NO atiende: debe fallar (RLS).
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Ajena', (select client_id from public.clients where client_id not in (select public.fn_my_client_ids()) limit 1),
        auth.uid(), (select stage_id from public.pipeline_stages where kind = 'open' limit 1), 'cliente_nuevo');
rollback;

-- 4d) Ganado sin nota: debe fallar con ganado_requiere_nota.
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('G', (select client_id from public.clients limit 1), (select id from public.users where email='jleon@ponce-benzo.com'),
        (select stage_id from public.pipeline_stages where kind = 'won'), 'cliente_nuevo');
rollback;

-- 4e) Perdido sin motivo: debe fallar con perdido_requiere_motivo.
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('P', (select client_id from public.clients limit 1), (select id from public.users where email='jleon@ponce-benzo.com'),
        (select stage_id from public.pipeline_stages where kind = 'lost'), 'cliente_nuevo');
rollback;

-- 4f) Ganar una oportunidad de un prospecto: el cliente pasa a activo y closed_at se llena.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select set_config('t.cli', public.fn_crm_crear_cliente('Prospecto a ganar', null, null)::text, true);
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Ganar', current_setting('t.cli')::uuid, auth.uid(),
        (select stage_id from public.pipeline_stages where kind = 'open' order by position limit 1), 'cliente_nuevo');
update public.deals set stage_id = (select stage_id from public.pipeline_stages where kind = 'won'), won_note = 'Contrato firmado'
  where title = 'Ganar';
select (closed_at is not null) as cerrado_debe_ser_true from public.deals where title = 'Ganar';
select status as debe_ser_activo from public.clients where client_id = current_setting('t.cli')::uuid;
select count(*) as historial_debe_ser_2 from public.deal_stage_history h join public.deals d using (deal_id) where d.title = 'Ganar';
rollback;

-- 4g) Vendedor intenta reasignar su oportunidad a otro: debe fallar (RLS with check).
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
select 'Reasignar', ca.client_id, ca.user_id,
       (select stage_id from public.pipeline_stages where kind = 'open' limit 1), 'cliente_nuevo'
from public.client_assignments ca join public.users u on u.id = ca.user_id
where u.email = 'jleon@ponce-benzo.com' limit 1;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='jleon@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
update public.deals set owner_user_id = (select id from public.users where email='bcastro@ponce-benzo.com')
  where title = 'Reasignar';
rollback;

-- 4h) Otro vendedor no ve la oportunidad; gerencia sí.
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
select 'Privada', ca.client_id, ca.user_id,
       (select stage_id from public.pipeline_stages where kind = 'open' limit 1), 'cliente_nuevo'
from public.client_assignments ca join public.users u on u.id = ca.user_id
where u.email = 'jleon@ponce-benzo.com' limit 1;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='bcastro@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select count(*) as otro_vendedor_debe_ser_0 from public.deals where title = 'Privada';
reset role;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='raponte@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
select count(*) as gerencia_debe_ser_1 from public.deals where title = 'Privada';
rollback;

-- 4i) Contacto de otro cliente en la oportunidad: debe fallar con contacto_de_otro_cliente.
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Contactos', (select client_id from public.contacts limit 1), (select id from public.users where email='dmori@ponce-benzo.com'),
        (select stage_id from public.pipeline_stages where kind = 'open' limit 1), 'cliente_nuevo');
insert into public.deal_contacts (deal_id, contact_id, role)
select (select deal_id from public.deals where title = 'Contactos'), c.contact_id, 'decide'
from public.contacts c where c.client_id <> (select client_id from public.deals where title = 'Contactos') limit 1;
rollback;

-- 2g) Sucursal sin cliente (46 viejas, inactivas): debe fallar con sucursal_sin_cliente.
begin;
insert into public.contacts (store_id, full_name) select store_id, 'X' from public.stores where client_id is null limit 1;
rollback;

-- 4j) Gerencia asigna una oportunidad a un vendedor que no atiende ese cliente: debe fallar con dueno_sin_cliente.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.users where email='raponte@ponce-benzo.com'),'role','authenticated')::text, true);
set local role authenticated;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type)
values ('Mal asignada',
  (select client_id from public.clients where client_id not in (
     select ca.client_id from public.client_assignments ca join public.users u on u.id = ca.user_id where u.email='jleon@ponce-benzo.com') limit 1),
  (select id from public.users where email='jleon@ponce-benzo.com'),
  (select stage_id from public.pipeline_stages where kind = 'open' limit 1), 'cliente_nuevo');
rollback;

-- 4k) closed_at no se edita sin cambiar de etapa; won_note se limpia al volver a una etapa abierta.
begin;
insert into public.deals (title, client_id, owner_user_id, stage_id, deal_type, won_note)
select 'Cerrada', ca.client_id, ca.user_id, (select stage_id from public.pipeline_stages where kind = 'won'), 'cliente_nuevo', 'ok'
from public.client_assignments ca join public.users u on u.id = ca.user_id where u.email = 'jleon@ponce-benzo.com' limit 1;
update public.deals set closed_at = '2020-01-01' where title = 'Cerrada';
select (closed_at::date <> '2020-01-01') as debe_ser_true from public.deals where title = 'Cerrada';
update public.deals set stage_id = (select stage_id from public.pipeline_stages where kind = 'open' limit 1) where title = 'Cerrada';
select won_note is null as debe_ser_true from public.deals where title = 'Cerrada';
rollback;

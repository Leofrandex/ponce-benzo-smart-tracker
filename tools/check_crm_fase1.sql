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

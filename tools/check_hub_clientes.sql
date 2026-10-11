-- Verificación de fn_clientes_resumen / fn_cliente_sucursales (Spec Navegación §5.2 y §8).
-- Dry run: correr dentro de la misma transacción que crea las funciones. Termina en
-- raise exception 'DRYRUN …': nada persiste y el mensaje trae los resultados.
-- Esperado: h1 vend = asig · h2 admin = activos · h3 farmatodo = directo ·
--           h5 deals = directo · h6 ajenas = 0 · h7 anon = false
do $chk$
declare
  v_vend uuid; v_admin uuid; v_ajeno uuid;
  n_asig int; n_activos int; n_suc_directo int; n_deals_directo int;
  n_vend int; n_deals int; n_ajenas int; n_admin int; n_suc int; v_anon boolean;
begin
  select id into v_vend  from public.users where email = 'jleon@ponce-benzo.com';
  select id into v_admin from public.users where email = 'dmori@ponce-benzo.com';
  -- Cifras directas, leídas como superusuario antes de cambiar de rol.
  select count(*) into n_asig
    from public.client_assignments ca join public.clients c on c.client_id = ca.client_id
   where ca.user_id = v_vend and c.active;
  select count(*) into n_activos from public.clients where active;
  select count(*) into n_suc_directo
    from public.stores s join public.clients c on c.client_id = s.client_id
   where s.active and c.name ilike 'FARMATODO%';
  select count(*) into n_deals_directo
    from public.deals d join public.clients c on c.client_id = d.client_id
   where d.owner_user_id = v_vend and d.closed_at is null and c.active;
  select c.client_id into v_ajeno from public.clients c
   where c.active
     and c.client_id not in (select ca.client_id from public.client_assignments ca where ca.user_id = v_vend)
     and exists (select 1 from public.stores s where s.client_id = c.client_id and s.active)
   limit 1;
  v_anon := has_function_privilege('anon', 'public.fn_clientes_resumen()', 'execute');

  -- Como vendedor.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_vend, 'role', 'authenticated')::text, true);
  select count(*), coalesce(sum(r.opps_abiertas), 0) into n_vend, n_deals from public.fn_clientes_resumen() r;
  select count(*) into n_ajenas from public.fn_cliente_sucursales(v_ajeno);

  -- Como admin.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  select count(*) into n_admin from public.fn_clientes_resumen();
  select r.sucursales into n_suc from public.fn_clientes_resumen() r where r.name ilike 'FARMATODO%' limit 1;

  raise exception 'DRYRUN h1 vend=% asig=% | h2 admin=% activos=% | h3 farmatodo=% directo=% | h5 deals=% directo=% | h6 ajenas=% | h7 anon=%',
    n_vend, n_asig, n_admin, n_activos, n_suc, n_suc_directo, n_deals, n_deals_directo, n_ajenas, v_anon;
end $chk$;

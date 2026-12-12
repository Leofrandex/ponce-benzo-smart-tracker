-- ============================================================
-- Migración 2026-12-09 — Fase 2 CRM (01b): RPCs de usuarios
-- Spec: docs/superpowers/specs/2026-12-07-fase2-pipeline-y-permisos-design.md
--       (§4.3 sincronía, §6.2 admin_set_user_permissions, §6.3 reasignar)
--
-- Requiere la 01a (2026-12-09-fase2-01a-permisos.sql) aplicada. Aplicar en el
-- SQL editor de Supabase (producción) SOLO con el OK explícito de Sebastián.
-- Idempotente (create or replace). Chequeos: bloques 5) de
-- tools/check_fase2_01.sql.
--
-- Contenido:
--   1. fn_user_perm_snapshot  (privada): estado para el log.
--   2. fn_sync_legacy_permissions (privada): sincronía §4.3 de UN usuario,
--      la misma del paso 3 de la 01a.
--   3. admin_set_user_permissions (§6.2).
--   4. admin_open_deals_count (la lee la ficha).
--   5. admin_reassign_open_deals (§6.3).
--
-- Errores: `raise exception '<código>'` con el código como mensaje exacto;
-- el hub compara contra él.
-- ============================================================

begin;

-- ── 1. Foto del usuario para user_permission_log ────────────
-- Mismas claves que el `after` de la 01a: account_type, perm_*,
-- can_report_adhoc, active y client_ids (ordenados).
create or replace function public.fn_user_perm_snapshot(p_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'account_type',     u.account_type,
           'perm_cartera',     u.perm_cartera,
           'perm_ventas',      u.perm_ventas,
           'perm_trade',       u.perm_trade,
           'can_report_adhoc', u.can_report_adhoc,
           'active',           u.active,
           'client_ids',       coalesce((select jsonb_agg(ca.client_id order by ca.client_id)
                                         from public.client_assignments ca
                                         where ca.user_id = u.id), '[]'::jsonb)
         )
  from public.users u
  where u.id = p_user_id;
$$;
revoke execute on function public.fn_user_perm_snapshot(uuid) from public, anon, authenticated;

-- ── 2. Sincronía §4.3 de un usuario ─────────────────────────
-- Copia por usuario del paso 3 de la 01a (misma tabla):
--   administrador → role admin,        tracker admin,    crm admin
--   miembro       → role vendedor,     tracker vendedor, crm vendedor si Ventas ≠ ninguno (si no, se borra)
--   mercaderista  → role merchandiser, sin tracker ni crm
--   is_supervisor = false.
-- Lee las columnas nuevas ya escritas. No mira active (igual que la 01a).
create or replace function public.fn_sync_legacy_permissions(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.users set
    role = case account_type
             when 'administrador' then 'admin'
             when 'miembro'       then 'vendedor'
             when 'mercaderista'  then 'merchandiser'
           end,
    is_supervisor = false
  where id = p_user_id
    and (role is distinct from case account_type
                                 when 'administrador' then 'admin'
                                 when 'miembro'       then 'vendedor'
                                 when 'mercaderista'  then 'merchandiser'
                               end
         or is_supervisor is distinct from false);

  insert into public.user_modules (user_id, module, role)
  select u.id, 'tracker', case u.account_type when 'administrador' then 'admin' else 'vendedor' end
  from public.users u
  where u.id = p_user_id
    and u.account_type in ('administrador','miembro')
  on conflict (user_id, module) do update set role = excluded.role
    where public.user_modules.role is distinct from excluded.role;

  insert into public.user_modules (user_id, module, role)
  select u.id, 'crm', case u.account_type when 'administrador' then 'admin' else 'vendedor' end
  from public.users u
  where u.id = p_user_id
    and (u.account_type = 'administrador'
         or (u.account_type = 'miembro' and u.perm_ventas <> 'ninguno'))
  on conflict (user_id, module) do update set role = excluded.role
    where public.user_modules.role is distinct from excluded.role;

  delete from public.user_modules um
  using public.users u
  where u.id = um.user_id
    and u.id = p_user_id
    and (u.account_type = 'mercaderista'
         or (um.module = 'crm' and u.account_type = 'miembro' and u.perm_ventas = 'ninguno'));
end $$;
revoke execute on function public.fn_sync_legacy_permissions(uuid) from public, anon, authenticated;

-- ── 3. admin_set_user_permissions (§6.2) ────────────────────
-- Orden de las guardas:
--   solo_admin → (usuario_no_existe) → no_te_quites_admin →
--   permisos_incoherentes → miembro_sin_areas → ultimo_admin →
--   tiene_negocios_abiertos.
-- Normalización: lo fijo (administrador = todo edicion, mercaderista = todo
-- ninguno) se completa si llega null; si llega otro valor, permisos_incoherentes.
-- p_client_ids: solo se aplica a un miembro; null = no tocar. Si el usuario
-- deja de ser miembro (o no lo es), sus asignaciones no se tocan (§6.2).
create or replace function public.admin_set_user_permissions(
  p_user_id          uuid,
  p_account_type     text,
  p_cartera          text,
  p_ventas           text,
  p_trade            text,
  p_can_report_adhoc boolean,
  p_active           boolean,
  p_client_ids       uuid[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old     public.users%rowtype;
  v_before  jsonb;
  v_cartera text := p_cartera;
  v_ventas  text := p_ventas;
  v_trade   text := p_trade;
  v_fijo    text;
begin
  if not public.fn_is_account_admin() then
    raise exception 'solo_admin';
  end if;

  -- Lock de los administradores activos ANTES que el del usuario: mismo orden
  -- en toda llamada, así dos admins que se bajan mutuamente no se bloquean
  -- en cruz (lo usa la guarda ultimo_admin).
  -- ponytail: serializa toda llamada contra los admins activos; son pocos y la RPC es rara.
  perform 1 from public.users
   where account_type = 'administrador' and active
   for update;

  select * into v_old from public.users where id = p_user_id for update;
  if not found then
    raise exception 'usuario_no_existe';
  end if;

  -- Uno mismo no se quita el administrador ni se desactiva.
  if p_user_id = auth.uid()
     and (p_account_type is distinct from 'administrador' or p_active is distinct from true) then
    raise exception 'no_te_quites_admin';
  end if;

  -- Valores válidos y coherencia con §4.2.
  if p_account_type is null or p_account_type not in ('administrador','miembro','mercaderista')
     or p_can_report_adhoc is null or p_active is null then
    raise exception 'permisos_incoherentes';
  end if;

  if p_account_type in ('administrador','mercaderista') then
    v_fijo    := case p_account_type when 'administrador' then 'edicion' else 'ninguno' end;
    v_cartera := coalesce(v_cartera, v_fijo);
    v_ventas  := coalesce(v_ventas,  v_fijo);
    v_trade   := coalesce(v_trade,   v_fijo);
    if v_cartera <> v_fijo or v_ventas <> v_fijo or v_trade <> v_fijo then
      raise exception 'permisos_incoherentes';
    end if;
  else
    if v_cartera is null or v_cartera not in ('ninguno','lectura','edicion')
       or v_ventas is null or v_ventas not in ('ninguno','lectura','edicion')
       or v_trade is null or v_trade not in ('ninguno','lectura','edicion') then
      raise exception 'permisos_incoherentes';
    end if;
    if p_can_report_adhoc then
      raise exception 'permisos_incoherentes';
    end if;
    if v_cartera = 'ninguno' and v_ventas = 'ninguno' and v_trade = 'ninguno' then
      raise exception 'miembro_sin_areas';
    end if;
  end if;

  -- Guarda defensiva: el sistema no queda sin administradores activos.
  -- Las filas de los administradores activos ya están bloqueadas (arriba).
  if v_old.account_type = 'administrador' and coalesce(v_old.active, false)
     and (p_account_type <> 'administrador' or not p_active) then
    if not exists (
      select 1 from public.users
      where account_type = 'administrador' and active and id <> p_user_id
    ) then
      raise exception 'ultimo_admin';
    end if;
  end if;

  -- Antes de bajar active o quitar Ventas: negocios abiertos sin reasignar.
  if ((coalesce(v_old.active, false) and not p_active)
      or (v_old.perm_ventas <> 'ninguno' and v_ventas = 'ninguno'))
     and exists (
       select 1 from public.deals d
       where d.owner_user_id = p_user_id and d.closed_at is null
     ) then
    raise exception 'tiene_negocios_abiertos';
  end if;

  v_before := public.fn_user_perm_snapshot(p_user_id);

  update public.users set
    account_type     = p_account_type,
    perm_cartera     = v_cartera,
    perm_ventas      = v_ventas,
    perm_trade       = v_trade,
    can_report_adhoc = p_can_report_adhoc,
    active           = p_active
  where id = p_user_id;

  perform public.fn_sync_legacy_permissions(p_user_id);

  -- Clientes asignados: reemplaza el conjunto (solo miembro, solo si no es null).
  if p_client_ids is not null and p_account_type = 'miembro' then
    -- Sin nulos: con un null en el arreglo, `= any` da null y no borraría filas viejas.
    p_client_ids := array_remove(p_client_ids, null);
    delete from public.client_assignments ca
    where ca.user_id = p_user_id
      and not (ca.client_id = any (p_client_ids));
    insert into public.client_assignments (user_id, client_id)
    select distinct p_user_id, x.client_id
    from unnest(p_client_ids) as x(client_id)
    where x.client_id is not null
    on conflict (user_id, client_id) do nothing;
  end if;

  insert into public.user_permission_log (user_id, changed_by, before, after)
  values (p_user_id, auth.uid(), v_before, public.fn_user_perm_snapshot(p_user_id));
end $$;
revoke execute on function public.admin_set_user_permissions(uuid, text, text, text, text, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.admin_set_user_permissions(uuid, text, text, text, text, boolean, boolean, uuid[]) to authenticated;

-- ── 4. admin_open_deals_count ───────────────────────────────
-- Negocios abiertos (closed_at is null) de los que el usuario es dueño. Es el
-- mismo criterio de la guarda tiene_negocios_abiertos.
create or replace function public.admin_open_deals_count(p_user_id uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.fn_is_account_admin() then
    raise exception 'solo_admin';
  end if;
  return (select count(*)::int from public.deals d
          where d.owner_user_id = p_user_id and d.closed_at is null);
end $$;
revoke execute on function public.admin_open_deals_count(uuid) from public, anon;
grant execute on function public.admin_open_deals_count(uuid) to authenticated;

-- ── 5. admin_reassign_open_deals (§6.3) ─────────────────────
-- Mueve el dueño de los negocios abiertos de p_from a p_to y deja una nota
-- "Reasignado de X a Y" en cada uno. Devuelve cuántos movió.
-- El destino tiene que ser un usuario activo con Ventas en edición o
-- administrador (el selector de §6.3): si no, destino_sin_ventas.
-- fn_deals_before_write sigue validando que el destino vea el cliente
-- (dueno_sin_cliente); si falla en un negocio, no se mueve ninguno.
create or replace function public.admin_reassign_open_deals(p_from uuid, p_to uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_from_name text;
  v_to_name   text;
  v_n         integer;
begin
  if not public.fn_is_account_admin() then
    raise exception 'solo_admin';
  end if;

  select u.full_name into v_to_name
  from public.users u
  where u.id = p_to and u.active
    and (u.account_type = 'administrador' or u.perm_ventas = 'edicion');
  if not found then
    raise exception 'destino_sin_ventas';
  end if;

  if p_from is null or p_from = p_to then
    return 0;
  end if;

  select u.full_name into v_from_name from public.users u where u.id = p_from;

  with movidos as (
    update public.deals d
       set owner_user_id = p_to
     where d.owner_user_id = p_from and d.closed_at is null
    returning d.deal_id
  )
  insert into public.deal_activities (deal_id, type, body, author_user_id)
  select m.deal_id, 'nota',
         format('Reasignado de %s a %s', coalesce(v_from_name, 'usuario borrado'), v_to_name),
         auth.uid()
  from movidos m;

  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.admin_reassign_open_deals(uuid, uuid) from public, anon;
grant execute on function public.admin_reassign_open_deals(uuid, uuid) to authenticated;

commit;

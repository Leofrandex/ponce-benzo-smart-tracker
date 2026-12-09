-- ============================================================
-- Migración 2026-12-09 — Fase 2 CRM (01a): permisos por área
-- Spec: docs/superpowers/specs/2026-12-07-fase2-pipeline-y-permisos-design.md
--       (§4 modelo de permisos, §5.1 fase 1, §9 mapeo de usuarios)
--
-- Aplicar en el SQL editor de Supabase (producción) SOLO con el OK explícito
-- de Sebastián, y después de revisar la vista previa (primer bloque de
-- tools/check_fase2_01.sql). Idempotente: se puede correr dos veces; la
-- segunda vez no pisa lo que ya haya escrito la RPC admin_set_user_permissions
-- (el mapeo solo llena filas con account_type null).
--
-- En orden:
--   1. Columnas nuevas de users (nullable).
--   2. Mapeo de §9.
--   3. Sincronía §4.3 completa sobre las columnas viejas (users.role,
--      user_modules tracker/crm, is_supervisor = false).
--   4. not null, defaults y checks (§4.2).
--   5. user_permission_log + una fila por usuario.
--   6. Cierre de users (sin FOR ALL, sin INSERT/DELETE para authenticated).
--   7. user_modules sin escritura directa (solo la RPC).
--   8. Helpers fn_perm, fn_is_account_admin, fn_can_report_adhoc.
--   9. Ventas por cliente asignado (§5.1 paso 7): lectura de deals y sus
--      hijas, escritura sigue siendo del dueño o la gerencia.
--  10. fn_clientes_resumen cuenta los negocios con el mismo criterio.
-- ============================================================

begin;

-- ── 0. Foto del estado viejo (para el `before` del log) ─────
-- Se toma antes de tocar nada. En una segunda corrida refleja el estado ya
-- migrado, pero ahí el insert del log no hace nada (where not exists).
create temp table _fase2_antes on commit drop as
select u.id as user_id,
       jsonb_build_object(
         'role',          u.role,
         'is_supervisor', u.is_supervisor,
         'active',        u.active,
         'tracker_role',  (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'tracker'),
         'crm_role',      (select um.role from public.user_modules um where um.user_id = u.id and um.module = 'crm')
       ) as before
from public.users u;

-- ── 1. Columnas (§4.2), primero nullable ────────────────────
alter table public.users add column if not exists account_type     text;
alter table public.users add column if not exists perm_cartera     text;
alter table public.users add column if not exists perm_ventas      text;
alter table public.users add column if not exists perm_trade       text;
alter table public.users add column if not exists can_report_adhoc boolean;

-- ── 2. Mapeo de §9 ──────────────────────────────────────────
-- Misma expresión que la vista previa de tools/check_fase2_01.sql.
-- Un role desconocido deja account_type en null y el `set not null` de abajo
-- aborta la migración: mejor fallar que adivinar.
update public.users u set
  account_type = case u.role
                   when 'admin'        then 'administrador'
                   when 'vendedor'     then 'miembro'
                   when 'colaborador'  then 'mercaderista'
                   when 'merchandiser' then 'mercaderista'
                 end,
  perm_cartera = case when u.role in ('admin','vendedor') then 'edicion' else 'ninguno' end,
  perm_ventas  = case
                   when u.role = 'admin' then 'edicion'
                   when u.role = 'vendedor' and exists (
                          select 1 from public.user_modules um
                          where um.user_id = u.id and um.module = 'crm') then 'edicion'
                   else 'ninguno'
                 end,
  perm_trade   = case when u.role in ('admin','vendedor') then 'edicion' else 'ninguno' end,
  can_report_adhoc = case u.role
                       when 'admin'       then coalesce(u.is_supervisor, false)
                       when 'colaborador' then true
                       else false
                     end
where u.account_type is null;

-- ── 3. Sincronía §4.3 sobre las columnas viejas ─────────────
-- Tabla completa de §4.3, derivada de las columnas nuevas (la misma que
-- escribe la RPC), para todos los usuarios:
--   administrador → role admin,        tracker admin,    crm admin
--   miembro       → role vendedor,     tracker vendedor, crm vendedor si Ventas ≠ ninguno (si no, se borra)
--   mercaderista  → role merchandiser, sin tracker ni crm
--   is_supervisor = false para todos.
-- Con los datos de hoy: Jollalvis y Sebastián ganan crm admin, Rosli pasa de
-- gerencia a admin y el colaborador pierde su fila tracker.
update public.users set role = case account_type
                                 when 'administrador' then 'admin'
                                 when 'miembro'       then 'vendedor'
                                 when 'mercaderista'  then 'merchandiser'
                               end
where role is distinct from case account_type
                              when 'administrador' then 'admin'
                              when 'miembro'       then 'vendedor'
                              when 'mercaderista'  then 'merchandiser'
                            end;
update public.users set is_supervisor = false where is_supervisor;

insert into public.user_modules (user_id, module, role)
select u.id, 'tracker', case u.account_type when 'administrador' then 'admin' else 'vendedor' end
from public.users u
where u.account_type in ('administrador','miembro')
on conflict (user_id, module) do update set role = excluded.role
  where public.user_modules.role is distinct from excluded.role;

insert into public.user_modules (user_id, module, role)
select u.id, 'crm', case u.account_type when 'administrador' then 'admin' else 'vendedor' end
from public.users u
where u.account_type = 'administrador'
   or (u.account_type = 'miembro' and u.perm_ventas <> 'ninguno')
on conflict (user_id, module) do update set role = excluded.role
  where public.user_modules.role is distinct from excluded.role;

delete from public.user_modules um
using public.users u
where u.id = um.user_id
  and (u.account_type = 'mercaderista'
       or (um.module = 'crm' and u.account_type = 'miembro' and u.perm_ventas = 'ninguno'));

-- ── 4. not null, defaults y checks (§4.2) ───────────────────
alter table public.users alter column account_type     set not null;
alter table public.users alter column perm_cartera     set default 'ninguno';
alter table public.users alter column perm_cartera     set not null;
alter table public.users alter column perm_ventas      set default 'ninguno';
alter table public.users alter column perm_ventas      set not null;
alter table public.users alter column perm_trade       set default 'ninguno';
alter table public.users alter column perm_trade       set not null;
alter table public.users alter column can_report_adhoc set default false;
alter table public.users alter column can_report_adhoc set not null;

alter table public.users drop constraint if exists users_account_type_chk;
alter table public.users add constraint users_account_type_chk
  check (account_type in ('administrador','miembro','mercaderista'));
alter table public.users drop constraint if exists users_perm_cartera_chk;
alter table public.users add constraint users_perm_cartera_chk
  check (perm_cartera in ('ninguno','lectura','edicion'));
alter table public.users drop constraint if exists users_perm_ventas_chk;
alter table public.users add constraint users_perm_ventas_chk
  check (perm_ventas in ('ninguno','lectura','edicion'));
alter table public.users drop constraint if exists users_perm_trade_chk;
alter table public.users add constraint users_perm_trade_chk
  check (perm_trade in ('ninguno','lectura','edicion'));

-- Coherencia: administrador = todo en edición; mercaderista = nada;
-- reporte suelto solo para mercaderista o administrador.
alter table public.users drop constraint if exists users_permisos_coherentes_chk;
alter table public.users add constraint users_permisos_coherentes_chk check (
  (account_type <> 'administrador'
     or (perm_cartera = 'edicion' and perm_ventas = 'edicion' and perm_trade = 'edicion'))
  and (account_type <> 'mercaderista'
     or (perm_cartera = 'ninguno' and perm_ventas = 'ninguno' and perm_trade = 'ninguno'))
  and (not can_report_adhoc or account_type in ('mercaderista','administrador'))
);

-- ── 5. user_permission_log ──────────────────────────────────
-- `after` (y el `before` que escriba la RPC) lleva: account_type, perm_cartera,
-- perm_ventas, perm_trade, can_report_adhoc, active y client_ids (ordenados).
-- La fila inicial de esta migración lleva en `before` el estado viejo
-- (role, is_supervisor, active, tracker_role, crm_role) y changed_by null.
create table if not exists public.user_permission_log (
  log_id     uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete set null,  -- el log sobrevive al borrado
  changed_by uuid references public.users(id) on delete set null,
  before     jsonb,
  after      jsonb,
  changed_at timestamptz not null default now()
);
create index if not exists idx_user_permission_log_user
  on public.user_permission_log(user_id, changed_at desc);

alter table public.user_permission_log enable row level security;
revoke all on public.user_permission_log from anon, authenticated;
grant select on public.user_permission_log to authenticated;

-- Lo lee el admin; nadie escribe desde el cliente (solo la RPC, definer).
drop policy if exists user_permission_log_admin_read on public.user_permission_log;
create policy user_permission_log_admin_read on public.user_permission_log
  for select to authenticated using (public.fn_is_admin());

insert into public.user_permission_log (user_id, changed_by, before, after)
select u.id, null, a.before,
       jsonb_build_object(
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
left join _fase2_antes a on a.user_id = u.id
where not exists (select 1 from public.user_permission_log l where l.user_id = u.id);

-- ── 6. Cierre de users ──────────────────────────────────────
-- users_own_profile era FOR ALL sin with check. La lectura la cubre
-- users_staff_read (select using true); la escritura propia queda solo en
-- update, y el grant de columnas ya limita authenticated a full_name.
drop policy if exists users_own_profile on public.users;
drop policy if exists users_own_update on public.users;
create policy users_own_update on public.users
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- TRUNCATE no pasa por RLS: también se revoca. anon nunca debió tenerlos.
revoke insert, delete, truncate on public.users from authenticated, anon;

-- ── 7. user_modules: solo escribe la RPC ────────────────────
drop policy if exists user_modules_admin_all on public.user_modules;

-- ── 8. Helpers ──────────────────────────────────────────────
-- Nivel del usuario actual en un área. Los checks de §4.2 garantizan que un
-- administrador tiene todo en 'edicion' y un mercaderista todo en 'ninguno';
-- un inactivo (o sin fila) recibe 'ninguno'. Un área desconocida es un error
-- de código: se rechaza en vez de negar en silencio.
create or replace function public.fn_perm(p_area text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if p_area is null or p_area not in ('cartera','ventas','trade') then
    raise exception 'area_invalida: %', p_area;
  end if;
  select case p_area
           when 'cartera' then u.perm_cartera
           when 'ventas'  then u.perm_ventas
           when 'trade'   then u.perm_trade
         end
    into v
  from public.users u
  where u.id = auth.uid() and u.active;
  return coalesce(v, 'ninguno');
end $$;
revoke execute on function public.fn_perm(text) from public, anon;
grant execute on function public.fn_perm(text) to authenticated;

create or replace function public.fn_is_account_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and active and account_type = 'administrador'
  );
$$;
revoke execute on function public.fn_is_account_admin() from public, anon;
grant execute on function public.fn_is_account_admin() to authenticated;

-- Reemplaza `is_supervisor or role = 'colaborador'` (2026-10-26). Las
-- políticas routes_special_* que la llaman no cambian.
create or replace function public.fn_can_report_adhoc()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and active and can_report_adhoc
  );
$$;
revoke execute on function public.fn_can_report_adhoc() from public, anon;
grant execute on function public.fn_can_report_adhoc() to authenticated;

-- ── 9. Ventas por cliente asignado (§5.1 paso 7) ────────────
-- Lectura: dueño, gerencia/admin del CRM, o quien tiene fila crm y el cliente
-- asignado. Escritura: como antes (dueño o gerencia/admin), vía deals_update
-- (sin cambios) y fn_can_edit_deal en las tablas hijas.
create or replace function public.fn_can_see_deal(p_deal_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.deals d
    where d.deal_id = p_deal_id
      and (d.owner_user_id = auth.uid()
           or public.fn_crm_is_manager()
           or (public.fn_crm_role() is not null
               and d.client_id in (select public.fn_my_client_ids())))
  );
$$;
revoke execute on function public.fn_can_see_deal(uuid) from public, anon;
grant execute on function public.fn_can_see_deal(uuid) to authenticated;

-- El criterio que antes tenía fn_can_see_deal: dueño o gerencia/admin del CRM.
create or replace function public.fn_can_edit_deal(p_deal_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.deals d
    where d.deal_id = p_deal_id
      and (d.owner_user_id = auth.uid() or public.fn_crm_is_manager())
  );
$$;
revoke execute on function public.fn_can_edit_deal(uuid) from public, anon;
grant execute on function public.fn_can_edit_deal(uuid) to authenticated;

drop policy if exists deals_read on public.deals;
create policy deals_read on public.deals for select to authenticated
  using (
    owner_user_id = auth.uid()
    or public.fn_crm_is_manager()
    or (public.fn_crm_role() is not null and client_id in (select public.fn_my_client_ids()))
  );
-- deals_insert y deals_update no cambian.

-- Tablas hijas: una política de lectura (alcance amplio) y otra de escritura
-- (FOR ALL) con fn_can_edit_deal en using y with check. Con using amplio en un
-- FOR ALL, un miembro podría borrar filas de un negocio ajeno (DELETE solo
-- mira using); por eso la lectura va en una política aparte.
drop policy if exists deal_contacts_read on public.deal_contacts;
create policy deal_contacts_read on public.deal_contacts for select to authenticated
  using (public.fn_can_see_deal(deal_id));
drop policy if exists deal_contacts_all on public.deal_contacts;
create policy deal_contacts_all on public.deal_contacts for all to authenticated
  using (public.fn_can_edit_deal(deal_id)) with check (public.fn_can_edit_deal(deal_id));

drop policy if exists deal_products_read on public.deal_products;
create policy deal_products_read on public.deal_products for select to authenticated
  using (public.fn_can_see_deal(deal_id));
drop policy if exists deal_products_all on public.deal_products;
create policy deal_products_all on public.deal_products for all to authenticated
  using (public.fn_can_edit_deal(deal_id)) with check (public.fn_can_edit_deal(deal_id));

drop policy if exists deal_stores_read on public.deal_stores;
create policy deal_stores_read on public.deal_stores for select to authenticated
  using (public.fn_can_see_deal(deal_id));
drop policy if exists deal_stores_all on public.deal_stores;
create policy deal_stores_all on public.deal_stores for all to authenticated
  using (public.fn_can_edit_deal(deal_id)) with check (public.fn_can_edit_deal(deal_id));

drop policy if exists deal_activities_read on public.deal_activities;
create policy deal_activities_read on public.deal_activities for select to authenticated
  using (public.fn_can_see_deal(deal_id));
drop policy if exists deal_activities_all on public.deal_activities;
create policy deal_activities_all on public.deal_activities for all to authenticated
  using (public.fn_can_edit_deal(deal_id)) with check (public.fn_can_edit_deal(deal_id));

-- deal_history_read ya usa fn_can_see_deal: hereda la rama de cliente.

-- ── 10. fn_clientes_resumen ─────────────────────────────────
-- Igual a 2026-10-10-hub-01-clientes-resumen.sql salvo el CTE `opps`, que
-- suma la rama de cliente asignado para quedar igual que deals_read.
create or replace function public.fn_clientes_resumen()
returns table(
  client_id uuid, name text, rif text, business_channel text, status text,
  sucursales int, estados text[], municipios text[],
  contacto_nombre text, contacto_cargo text,
  atienden text[], atienden_ids uuid[],
  ultima_visita date, planificadas int, hechas int,
  opps_abiertas int, monto_abierto numeric
)
language sql stable security definer set search_path = '' as $$
  with vis as (
    select c.client_id, c.name, c.rif, c.business_channel, c.status
    from public.clients c
    where c.active
      and (public.fn_is_admin() or public.fn_is_colaborador() or public.fn_crm_is_manager()
           or c.client_id in (select public.fn_my_client_ids()))
  ),
  st as (
    select s.store_id, s.client_id, s.estado, s.municipio
    from public.stores s join vis on vis.client_id = s.client_id
    where s.active
  ),
  nst as (select st.client_id, count(*)::int as n from st group by 1),
  est as (
    -- Estados ordenados por nº de sucursales (la columna Zonas muestra los primeros).
    select x.client_id, array_agg(x.estado order by x.n desc, x.estado) as estados
    from (select st.client_id, st.estado, count(*) as n from st where st.estado is not null group by 1, 2) x
    group by 1
  ),
  mun as (
    select st.client_id, array_agg(distinct st.municipio order by st.municipio) as municipios
    from st where st.municipio is not null group by 1
  ),
  contacto as (
    -- Contacto principal = el de sede (sin sucursal) más antiguo.
    select distinct on (ct.client_id) ct.client_id, ct.full_name, ct.role_title
    from public.contacts ct join vis on vis.client_id = ct.client_id
    where ct.store_id is null and ct.active
    order by ct.client_id, ct.created_at, ct.contact_id
  ),
  atiende as (
    select ca.client_id,
           array_agg(u.full_name order by u.full_name) as nombres,
           array_agg(u.id order by u.full_name) as ids
    from public.client_assignments ca
    join public.users u on u.id = ca.user_id
    join vis on vis.client_id = ca.client_id
    where u.active
    group by 1
  ),
  ultima as (
    select st.client_id, max(public.fn_fecha_local(v.check_in_time)) as d
    from public.visits v join st on st.store_id = v.store_id
    where v.status <> 'skipped'
    group by 1
  ),
  planificado as (
    -- Misma regla que fn_dash_cumplimiento: mes en curso hasta ayer, rutas no especiales.
    select r.user_id as uid, r.route_date, x.store_id, st.client_id
    from public.routes r
    cross join lateral unnest(r.store_ids) as x(store_id)
    join st on st.store_id = x.store_id
    where not r.is_special
      and r.route_date between date_trunc('month', public.fn_hoy())::date and public.fn_hoy() - 1
  ),
  cumpl as (
    select p.client_id,
           count(*)::int as planificadas,
           count(*) filter (where
             exists (
               select 1 from public.visits v
               where v.user_id = p.uid and v.store_id = p.store_id
                 and public.fn_fecha_local(v.check_in_time) = p.route_date
                 and v.status <> 'skipped')
             or exists (
               select 1
               from public.visits v
               join public.sessions se on se.session_id = v.session_id
               join public.routes r2 on r2.route_id = se.route_id
               join public.users u2 on u2.id = v.user_id
               where v.store_id = p.store_id
                 and public.fn_fecha_local(v.check_in_time) = p.route_date
                 and v.status <> 'skipped'
                 and r2.is_special
                 and (u2.is_supervisor or u2.role = 'admin'))
           )::int as hechas
    from planificado p group by 1
  ),
  opps as (
    select d.client_id, count(*)::int as n, sum(d.amount) as monto
    from public.deals d join vis on vis.client_id = d.client_id
    where d.closed_at is null
      and (d.owner_user_id = auth.uid()
           or public.fn_crm_is_manager()
           or (public.fn_crm_role() is not null
               and d.client_id in (select public.fn_my_client_ids())))
    group by 1
  )
  select vis.client_id, vis.name, vis.rif, vis.business_channel, vis.status,
         coalesce(nst.n, 0), coalesce(est.estados, '{}'), coalesce(mun.municipios, '{}'),
         contacto.full_name, contacto.role_title,
         coalesce(atiende.nombres, '{}'), coalesce(atiende.ids, '{}'),
         ultima.d, coalesce(cumpl.planificadas, 0), coalesce(cumpl.hechas, 0),
         coalesce(opps.n, 0), coalesce(opps.monto, 0)
  from vis
  left join nst      on nst.client_id      = vis.client_id
  left join est      on est.client_id      = vis.client_id
  left join mun      on mun.client_id      = vis.client_id
  left join contacto on contacto.client_id = vis.client_id
  left join atiende  on atiende.client_id  = vis.client_id
  left join ultima   on ultima.client_id   = vis.client_id
  left join cumpl    on cumpl.client_id    = vis.client_id
  left join opps     on opps.client_id     = vis.client_id
  order by vis.name;
$$;
revoke execute on function public.fn_clientes_resumen() from public, anon;
grant execute on function public.fn_clientes_resumen() to authenticated;

commit;

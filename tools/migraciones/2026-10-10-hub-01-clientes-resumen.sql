-- ============================================================
-- Migración 2026-10-10 — Hub: resumen de clientes para la lista única
-- (Spec Navegación unificada §5.2, ADR-013). Aplicar con el OK del usuario.
-- Idempotente (create or replace).
--
-- SECURITY DEFINER con el alcance escrito a mano: como invoker, un vendedor solo
-- vería su propia fila de client_assignments y quien no es admin del tracker no
-- vería todas las sucursales/visitas, así que las columnas saldrían a medias.
--   · Clientes: mismo criterio que la política clients_select (sin mercaderistas).
--   · Oportunidades: mismo criterio que deals_read (dueño o gerencia/admin del CRM).
-- ============================================================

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
      and (d.owner_user_id = auth.uid() or public.fn_crm_is_manager())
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

-- Pestaña Sucursales de la ficha: sucursales activas con su última visita.
create or replace function public.fn_cliente_sucursales(p_client_id uuid)
returns table(store_id uuid, name text, estado text, municipio text, ultima_visita date)
language sql stable security definer set search_path = '' as $$
  select s.store_id, s.name, s.estado, s.municipio,
         (select max(public.fn_fecha_local(v.check_in_time))
            from public.visits v
           where v.store_id = s.store_id and v.status <> 'skipped')
  from public.stores s
  join public.clients c on c.client_id = s.client_id
  where s.client_id = p_client_id and s.active and c.active
    and (public.fn_is_admin() or public.fn_is_colaborador() or public.fn_crm_is_manager()
         or s.client_id in (select public.fn_my_client_ids()))
  order by s.name;
$$;
revoke execute on function public.fn_cliente_sucursales(uuid) from public, anon;
grant execute on function public.fn_cliente_sucursales(uuid) to authenticated;

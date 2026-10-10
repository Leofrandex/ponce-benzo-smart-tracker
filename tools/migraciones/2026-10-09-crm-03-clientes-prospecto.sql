-- ============================================================
-- Migración 2026-10-09 — CRM Fase 1 (3/4): prospectos y búsqueda antes de crear
-- Aplicar con el OK del usuario. Idempotente.
--
-- Un prospecto es un cliente con status = 'prospecto' (ADR-012). El tracker
-- solo muestra clientes activos. Antes de crear un cliente el vendedor busca
-- en TODOS los clientes, pero solo ve nombre y quién lo atiende.
-- ============================================================

alter table public.clients
  add column if not exists status text not null default 'activo'
    check (status in ('prospecto','activo'));
alter table public.clients add column if not exists rif text;

-- RIF comparado sin guiones, espacios ni mayúsculas: J-12345678-9 = j123456789.
create or replace function public.fn_norm_rif(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), '');
$$;

create unique index if not exists uq_clients_rif
  on public.clients (public.fn_norm_rif(rif)) where rif is not null;

create or replace function public.fn_crm_buscar_clientes(p_q text)
returns table (client_id uuid, name text, status text, atendido_por text, es_mio boolean)
language sql stable security definer set search_path = '' as $$
  select c.client_id, c.name, c.status,
    coalesce((select string_agg(u.full_name, ', ' order by u.full_name)
              from public.client_assignments ca join public.users u on u.id = ca.user_id
              where ca.client_id = c.client_id and u.active), ''),
    public.fn_can_see_client(c.client_id)
  from public.clients c
  where public.fn_crm_role() is not null
    and length(trim(coalesce(p_q, ''))) >= 2
    and c.active
    and (c.name ilike '%' || trim(p_q) || '%'
         or public.fn_norm_rif(c.rif) = public.fn_norm_rif(p_q))
  order by c.name
  limit 20;
$$;
revoke execute on function public.fn_crm_buscar_clientes(text) from public, anon;
grant execute on function public.fn_crm_buscar_clientes(text) to authenticated;

-- Crea el prospecto y lo asigna a quien lo crea (si no, el vendedor no lo vería).
create or replace function public.fn_crm_crear_cliente(p_name text, p_rif text, p_channel text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id   uuid;
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_rif  text := nullif(trim(coalesce(p_rif, '')), '');
begin
  if public.fn_crm_role() is null then raise exception 'sin_acceso_crm'; end if;
  if v_name = '' then raise exception 'nombre_vacio'; end if;
  if exists (select 1 from public.clients
             where lower(name) = lower(v_name)
                or (v_rif is not null and public.fn_norm_rif(rif) = public.fn_norm_rif(v_rif))) then
    raise exception 'cliente_existe';
  end if;
  insert into public.clients (name, rif, business_channel, status, active)
  values (v_name, v_rif, nullif(p_channel, ''), 'prospecto', true)
  returning client_id into v_id;
  insert into public.client_assignments (user_id, client_id) values (auth.uid(), v_id);
  return v_id;
end $$;
revoke execute on function public.fn_crm_crear_cliente(text, text, text) from public, anon;
grant execute on function public.fn_crm_crear_cliente(text, text, text) to authenticated;

-- ============================================================
-- Migración 2026-10-09 — CRM Fase 1 (1/4): módulos y roles por módulo
--
-- Aplicar en el SQL editor de Supabase (producción), con el OK del usuario.
-- Idempotente: se puede correr dos veces.
--
-- Cada usuario tiene acceso a uno o más módulos del hub, con un rol por
-- módulo. En el tracker los permisos siguen saliendo de users.role; la fila
-- 'tracker' solo dice "este usuario ve el módulo". En el CRM el rol de aquí
-- es el que manda (RLS vía fn_crm_role()).
-- ============================================================

create table if not exists public.user_modules (
  user_id    uuid not null references public.users(id) on delete cascade,
  module     text not null check (module in ('tracker','crm')),
  role       text not null check (role in ('vendedor','gerencia','admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, module)
);
alter table public.user_modules enable row level security;

-- SECURITY DEFINER: las políticas de user_modules y de las tablas del CRM
-- la llaman; sin definer habría recursión.
create or replace function public.fn_crm_role()
returns text language sql stable security definer set search_path = '' as $$
  select um.role
  from public.user_modules um
  join public.users u on u.id = um.user_id
  where um.user_id = auth.uid() and um.module = 'crm' and u.active;
$$;
revoke execute on function public.fn_crm_role() from public, anon;
grant execute on function public.fn_crm_role() to authenticated;

create or replace function public.fn_crm_is_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.fn_crm_role() in ('gerencia','admin'), false);
$$;
revoke execute on function public.fn_crm_is_manager() from public, anon;
grant execute on function public.fn_crm_is_manager() to authenticated;

drop policy if exists user_modules_read on public.user_modules;
create policy user_modules_read on public.user_modules
  for select to authenticated
  using (user_id = auth.uid() or public.fn_is_admin() or public.fn_crm_is_manager());

drop policy if exists user_modules_admin_all on public.user_modules;
create policy user_modules_admin_all on public.user_modules
  for all to authenticated
  using (public.fn_is_admin()) with check (public.fn_is_admin());

-- ── Siembra ──────────────────────────────────────────────────
-- Tracker: todos los usuarios activos del hub (no los mercaderistas, que usan la app).
insert into public.user_modules (user_id, module, role)
select id, 'tracker', case when role = 'admin' then 'admin' else 'vendedor' end
from public.users
where active and role in ('admin','vendedor','colaborador')
on conflict (user_id, module) do nothing;

-- CRM: Diego admin; Rosli gerencia; vendedores activos vendedor.
-- (Jollalvis queda fuera hasta confirmar su rol con el cliente.)
insert into public.user_modules (user_id, module, role)
select id, 'crm',
  case email
    when 'dmori@ponce-benzo.com'   then 'admin'
    when 'raponte@ponce-benzo.com' then 'gerencia'
    else 'vendedor'
  end
from public.users
where active
  and (role = 'vendedor' or email in ('dmori@ponce-benzo.com','raponte@ponce-benzo.com'))
on conflict (user_id, module) do nothing;

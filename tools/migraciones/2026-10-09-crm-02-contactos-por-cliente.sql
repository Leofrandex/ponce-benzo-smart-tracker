-- ============================================================
-- Migración 2026-10-09 — CRM Fase 1 (2/4): el contacto cuelga del cliente
-- (ADR-012). Aplicar con el OK del usuario. Idempotente.
--
-- contacts.client_id pasa a ser obligatorio y store_id opcional. Los 234
-- contactos actuales toman el cliente de su sucursal, así que el tracker
-- (cumpleaños, ficha de tienda, check-in) no cambia. El hub y la ingesta
-- siguen insertando solo store_id: el trigger llena client_id.
-- ============================================================

alter table public.contacts
  add column if not exists client_id uuid references public.clients(client_id) on delete cascade;

update public.contacts c
set client_id = s.client_id
from public.stores s
where s.store_id = c.store_id and c.client_id is null;

do $$
begin
  if exists (select 1 from public.contacts where client_id is null) then
    raise exception 'contactos sin cliente tras la migración: revisar sus sucursales antes de seguir';
  end if;
end $$;

alter table public.contacts alter column client_id set not null;
alter table public.contacts alter column store_id drop not null;
create index if not exists idx_contacts_client on public.contacts(client_id);

-- Con sucursal: el cliente sale de la sucursal (y si viene, debe coincidir).
-- SECURITY DEFINER: lee stores sin depender de lo que el usuario ve.
create or replace function public.fn_contacts_fill_client()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_client uuid;
begin
  if new.store_id is not null then
    select client_id into v_client from public.stores where store_id = new.store_id;
    -- 46 sucursales viejas (todas inactivas) no tienen cliente: error claro en vez de NOT NULL.
    if v_client is null then
      raise exception 'sucursal_sin_cliente';
    elsif new.client_id is null then
      new.client_id := v_client;
    elsif v_client is distinct from new.client_id then
      raise exception 'contacto_cliente_distinto';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_contacts_fill_client() from public, anon, authenticated;

drop trigger if exists trg_contacts_fill_client on public.contacts;
create trigger trg_contacts_fill_client
  before insert or update of store_id, client_id on public.contacts
  for each row execute function public.fn_contacts_fill_client();

-- Alcance por cliente (mismo eje que fn_can_see_store, ADR-006) + gerencia del CRM.
create or replace function public.fn_can_see_client(p_client_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_is_admin()
      or public.fn_crm_is_manager()
      or p_client_id in (select public.fn_my_client_ids());
$$;
revoke execute on function public.fn_can_see_client(uuid) from public, anon;
grant execute on function public.fn_can_see_client(uuid) to authenticated;

-- contacts: de "por sucursal" a "por cliente". Para los contactos actuales
-- es equivalente (su cliente es el de su sucursal).
drop policy if exists "contacts_read" on public.contacts;
create policy "contacts_read" on public.contacts
  for select to authenticated
  using (public.fn_is_merchandiser() or public.fn_can_see_client(client_id));

drop policy if exists "contacts_write_staff" on public.contacts;
create policy "contacts_write_staff" on public.contacts
  for all to authenticated
  using (public.fn_can_see_client(client_id))
  with check (public.fn_can_see_client(client_id));

-- clients: la gerencia del CRM ve todos los clientes.
drop policy if exists "clients_select" on public.clients;
create policy "clients_select" on public.clients
  for select to authenticated using (
    public.fn_is_admin()
    or public.fn_is_merchandiser()
    or public.fn_is_colaborador()
    or public.fn_crm_is_manager()
    or client_id in (select public.fn_my_client_ids())
  );

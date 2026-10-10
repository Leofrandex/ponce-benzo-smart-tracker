-- ============================================================
-- Migración 2026-10-09 — CRM Fase 1 (4/4): pipeline y oportunidades
-- Aplicar con el OK del usuario. Idempotente.
--
-- v1 entrega UN pipeline; la tabla existe para habilitar más sin rehacer.
-- Las reglas de cierre viven en triggers (no en el hub): Ganado exige nota,
-- Perdido exige motivo, al ganar el prospecto pasa a activo, y cada cambio
-- de etapa queda en deal_stage_history (base de las métricas de Fase 2).
-- ============================================================

create table if not exists public.pipelines (
  pipeline_id uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now()
);

create table if not exists public.pipeline_stages (
  stage_id    uuid primary key default gen_random_uuid(),
  pipeline_id uuid not null references public.pipelines(pipeline_id) on delete cascade,
  name        text not null,
  position    int  not null,
  kind        text not null check (kind in ('open','won','lost')),
  unique (pipeline_id, name)
);
-- Una sola etapa Ganado y una sola Perdido por pipeline.
create unique index if not exists uq_stage_won_lost
  on public.pipeline_stages(pipeline_id, kind) where kind in ('won','lost');

create table if not exists public.lost_reasons (
  lost_reason_id uuid primary key default gen_random_uuid(),
  name           text not null unique,
  position       int  not null default 0,
  active         boolean not null default true
);

create table if not exists public.deals (
  deal_id             uuid primary key default gen_random_uuid(),
  title               text not null check (length(trim(title)) > 0),
  client_id           uuid not null references public.clients(client_id),
  owner_user_id       uuid not null references public.users(id),
  stage_id            uuid not null references public.pipeline_stages(stage_id),
  amount              numeric(14,2) not null default 0 check (amount >= 0),
  expected_close_date date,
  deal_type           text not null check (deal_type in ('cliente_nuevo','linea_nueva','sucursal_nueva','aumento_volumen')),
  won_note            text,
  lost_reason_id      uuid references public.lost_reasons(lost_reason_id),
  closed_at           timestamptz,
  created_by          uuid references public.users(id) default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists idx_deals_owner  on public.deals(owner_user_id);
create index if not exists idx_deals_client on public.deals(client_id);
create index if not exists idx_deals_stage  on public.deals(stage_id);

create table if not exists public.deal_contacts (
  deal_id    uuid not null references public.deals(deal_id) on delete cascade,
  contact_id uuid not null references public.contacts(contact_id) on delete cascade,
  role       text not null check (role in ('decide','compra','influye')),
  primary key (deal_id, contact_id)
);

create table if not exists public.deal_products (
  deal_product_id uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references public.deals(deal_id) on delete cascade,
  product_id uuid references public.products(product_id),
  line       text,
  check ((product_id is null) <> (line is null))
);
create unique index if not exists uq_deal_products_product on public.deal_products(deal_id, product_id) where product_id is not null;
create unique index if not exists uq_deal_products_line    on public.deal_products(deal_id, line)       where line is not null;

create table if not exists public.deal_stores (
  deal_id  uuid not null references public.deals(deal_id) on delete cascade,
  store_id uuid not null references public.stores(store_id) on delete cascade,
  primary key (deal_id, store_id)
);

create table if not exists public.deal_activities (
  activity_id    uuid primary key default gen_random_uuid(),
  deal_id        uuid not null references public.deals(deal_id) on delete cascade,
  type           text not null check (type in ('nota','llamada','reunion','recordatorio')),
  body           text not null check (length(trim(body)) > 0),
  due_date       date,
  done           boolean not null default false,
  author_user_id uuid references public.users(id) default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists idx_deal_activities_deal on public.deal_activities(deal_id, created_at desc);

create table if not exists public.deal_stage_history (
  history_id    uuid primary key default gen_random_uuid(),
  deal_id       uuid not null references public.deals(deal_id) on delete cascade,
  from_stage_id uuid references public.pipeline_stages(stage_id),
  to_stage_id   uuid not null references public.pipeline_stages(stage_id),
  changed_by    uuid references public.users(id),
  changed_at    timestamptz not null default now()
);
create index if not exists idx_deal_history_deal on public.deal_stage_history(deal_id, changed_at);

-- ── Reglas de cierre ─────────────────────────────────────────
-- SECURITY DEFINER: valida al dueño contra client_assignments y user_modules
-- de otro usuario, que quien escribe no siempre puede leer.
create or replace function public.fn_deals_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text;
begin
  if tg_op = 'UPDATE' and new.client_id is distinct from old.client_id then
    raise exception 'no_se_cambia_cliente';
  end if;
  -- El dueño tiene que poder ver el cliente; si no, la oportunidad le queda sin cliente ni contactos.
  if (tg_op = 'INSERT' or new.owner_user_id is distinct from old.owner_user_id) and not exists (
    select 1 from public.users u
    where u.id = new.owner_user_id and u.active
      and (u.role = 'admin'
           or exists (select 1 from public.user_modules um
                      where um.user_id = u.id and um.module = 'crm' and um.role in ('gerencia','admin'))
           or exists (select 1 from public.client_assignments ca
                      where ca.user_id = u.id and ca.client_id = new.client_id))
  ) then
    raise exception 'dueno_sin_cliente';
  end if;
  select kind into v_kind from public.pipeline_stages where stage_id = new.stage_id;
  if v_kind = 'won' and coalesce(trim(new.won_note), '') = '' then
    raise exception 'ganado_requiere_nota';
  end if;
  if v_kind = 'lost' and new.lost_reason_id is null then
    raise exception 'perdido_requiere_motivo';
  end if;
  -- Los datos de cierre los decide la base, no quien escribe: sin etapa nueva no cambian,
  -- y la nota o el motivo de un cierre anterior no sobreviven a otro tipo de etapa.
  if v_kind = 'open' then
    new.closed_at := null;
  elsif tg_op = 'INSERT' or new.stage_id is distinct from old.stage_id then
    new.closed_at := now();
  else
    new.closed_at := old.closed_at;
  end if;
  if v_kind <> 'won'  then new.won_note := null; end if;
  if v_kind <> 'lost' then new.lost_reason_id := null; end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.fn_deals_before_write() from public, anon, authenticated;

drop trigger if exists trg_deals_before_write on public.deals;
create trigger trg_deals_before_write
  before insert or update on public.deals
  for each row execute function public.fn_deals_before_write();

-- SECURITY DEFINER: escribe historial y cambia el estado del cliente,
-- cosas que el vendedor no puede hacer directo.
create or replace function public.fn_deals_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.stage_id is distinct from old.stage_id then
    insert into public.deal_stage_history (deal_id, from_stage_id, to_stage_id, changed_by)
    values (new.deal_id, case when tg_op = 'UPDATE' then old.stage_id end, new.stage_id, auth.uid());
    if (select kind from public.pipeline_stages where stage_id = new.stage_id) = 'won' then
      update public.clients set status = 'activo' where client_id = new.client_id and status = 'prospecto';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_deals_after_write() from public, anon, authenticated;

drop trigger if exists trg_deals_after_write on public.deals;
create trigger trg_deals_after_write
  after insert or update of stage_id on public.deals
  for each row execute function public.fn_deals_after_write();

-- Contactos y sucursales de la oportunidad: del mismo cliente.
create or replace function public.fn_deal_child_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_deal_client uuid; v_child_client uuid;
begin
  select client_id into v_deal_client from public.deals where deal_id = new.deal_id;
  if tg_table_name = 'deal_contacts' then
    select client_id into v_child_client from public.contacts where contact_id = new.contact_id;
    if v_child_client is distinct from v_deal_client then raise exception 'contacto_de_otro_cliente'; end if;
  else
    select client_id into v_child_client from public.stores where store_id = new.store_id;
    if v_child_client is distinct from v_deal_client then raise exception 'sucursal_de_otro_cliente'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_deal_child_validate() from public, anon, authenticated;

drop trigger if exists trg_deal_contacts_validate on public.deal_contacts;
create trigger trg_deal_contacts_validate
  before insert or update on public.deal_contacts
  for each row execute function public.fn_deal_child_validate();

drop trigger if exists trg_deal_stores_validate on public.deal_stores;
create trigger trg_deal_stores_validate
  before insert or update on public.deal_stores
  for each row execute function public.fn_deal_child_validate();

-- ── RLS ──────────────────────────────────────────────────────
alter table public.pipelines          enable row level security;
alter table public.pipeline_stages    enable row level security;
alter table public.lost_reasons       enable row level security;
alter table public.deals              enable row level security;
alter table public.deal_contacts      enable row level security;
alter table public.deal_products      enable row level security;
alter table public.deal_stores        enable row level security;
alter table public.deal_activities    enable row level security;
alter table public.deal_stage_history enable row level security;

create or replace function public.fn_can_see_deal(p_deal_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.deals d
    where d.deal_id = p_deal_id
      and (d.owner_user_id = auth.uid() or public.fn_crm_is_manager())
  );
$$;
revoke execute on function public.fn_can_see_deal(uuid) from public, anon;
grant execute on function public.fn_can_see_deal(uuid) to authenticated;

-- Catálogos: los lee cualquiera con CRM; los edita el admin del CRM (UI en Fase 2).
drop policy if exists pipelines_read on public.pipelines;
create policy pipelines_read on public.pipelines for select to authenticated using (public.fn_crm_role() is not null);
drop policy if exists pipelines_admin on public.pipelines;
create policy pipelines_admin on public.pipelines for all to authenticated
  using (public.fn_crm_role() = 'admin') with check (public.fn_crm_role() = 'admin');

drop policy if exists stages_read on public.pipeline_stages;
create policy stages_read on public.pipeline_stages for select to authenticated using (public.fn_crm_role() is not null);
drop policy if exists stages_admin on public.pipeline_stages;
create policy stages_admin on public.pipeline_stages for all to authenticated
  using (public.fn_crm_role() = 'admin') with check (public.fn_crm_role() = 'admin');

drop policy if exists lost_reasons_read on public.lost_reasons;
create policy lost_reasons_read on public.lost_reasons for select to authenticated using (public.fn_crm_role() is not null);
drop policy if exists lost_reasons_admin on public.lost_reasons;
create policy lost_reasons_admin on public.lost_reasons for all to authenticated
  using (public.fn_crm_role() = 'admin') with check (public.fn_crm_role() = 'admin');

-- deals: el vendedor ve y mueve las suyas en clientes que atiende; la gerencia todo.
-- Sin política de DELETE: una oportunidad se cierra como Perdida, no se borra.
drop policy if exists deals_read on public.deals;
create policy deals_read on public.deals for select to authenticated
  using (owner_user_id = auth.uid() or public.fn_crm_is_manager());

drop policy if exists deals_insert on public.deals;
create policy deals_insert on public.deals for insert to authenticated
  with check (
    public.fn_crm_is_manager()
    or (public.fn_crm_role() is not null and owner_user_id = auth.uid() and public.fn_can_see_client(client_id))
  );

-- with check impide que el vendedor ponga a otro como dueño (reasignar es de gerencia).
drop policy if exists deals_update on public.deals;
create policy deals_update on public.deals for update to authenticated
  using (owner_user_id = auth.uid() or public.fn_crm_is_manager())
  with check (public.fn_crm_is_manager() or owner_user_id = auth.uid());

drop policy if exists deal_contacts_all on public.deal_contacts;
create policy deal_contacts_all on public.deal_contacts for all to authenticated
  using (public.fn_can_see_deal(deal_id)) with check (public.fn_can_see_deal(deal_id));

drop policy if exists deal_products_all on public.deal_products;
create policy deal_products_all on public.deal_products for all to authenticated
  using (public.fn_can_see_deal(deal_id)) with check (public.fn_can_see_deal(deal_id));

drop policy if exists deal_stores_all on public.deal_stores;
create policy deal_stores_all on public.deal_stores for all to authenticated
  using (public.fn_can_see_deal(deal_id)) with check (public.fn_can_see_deal(deal_id));

drop policy if exists deal_activities_all on public.deal_activities;
create policy deal_activities_all on public.deal_activities for all to authenticated
  using (public.fn_can_see_deal(deal_id)) with check (public.fn_can_see_deal(deal_id));

-- Historial: solo lectura; lo escribe el trigger.
drop policy if exists deal_history_read on public.deal_stage_history;
create policy deal_history_read on public.deal_stage_history for select to authenticated
  using (public.fn_can_see_deal(deal_id));

-- ── Siembra ──────────────────────────────────────────────────
insert into public.pipelines (name) values ('Ventas') on conflict (name) do nothing;

insert into public.pipeline_stages (pipeline_id, name, position, kind)
select p.pipeline_id, s.name, s.position, s.kind
from public.pipelines p,
  (values ('Prospección', 1, 'open'), ('Primer contacto', 2, 'open'), ('Propuesta enviada', 3, 'open'),
          ('Negociación', 4, 'open'), ('Ganado', 5, 'won'), ('Perdido', 6, 'lost')) as s(name, position, kind)
where p.name = 'Ventas'
on conflict (pipeline_id, name) do nothing;

insert into public.lost_reasons (name, position) values
  ('Precio', 1), ('Eligió a la competencia', 2), ('Sin presupuesto', 3), ('Sin respuesta', 4), ('Otro', 5)
on conflict (name) do nothing;

-- ============================================================
-- Migración 2026-12-09 — Fase 2 CRM (01c): etapas archivables
-- Spec: docs/superpowers/specs/2026-12-07-fase2-pipeline-y-permisos-design.md (§7.1)
--
-- Requiere la 01a (fn_is_account_admin) aplicada. Aplicar en el SQL editor de
-- Supabase (producción) SOLO con el OK explícito de Sebastián. Idempotente.
-- Chequeos: bloques 6) de tools/check_fase2_01.sql.
--
-- Contenido:
--   1. pipeline_stages.archived_at + único (pipeline_id, name) solo entre
--      etapas no archivadas (un nombre archivado se puede reusar).
--   2. Trigger before update: no se archiva Ganado/Perdido ni la última
--      etapa abierta.
--   3. fn_deals_before_write: rechaza etapas archivadas (etapa_archivada).
--   4. crm_archive_stage (mueve los negocios a otra etapa abierta).
--   5. crm_reorder_stages.
--
-- Errores: `raise exception '<código>'` con el código como mensaje exacto;
-- el hub compara contra él.
-- ============================================================

begin;

-- ── 1. Columna y único parcial ──────────────────────────────
alter table public.pipeline_stages add column if not exists archived_at timestamptz;

-- El único inline de crm-04 se llama pipeline_stages_pipeline_id_name_key.
alter table public.pipeline_stages drop constraint if exists pipeline_stages_pipeline_id_name_key;
create unique index if not exists uq_stage_name_active
  on public.pipeline_stages(pipeline_id, name) where archived_at is null;

-- ── 2. Guardas de archivado ─────────────────────────────────
create or replace function public.fn_stages_before_archive()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.archived_at is null and new.archived_at is not null then
    if new.kind <> 'open' then
      raise exception 'etapa_fija';
    end if;
    if not exists (
      select 1 from public.pipeline_stages s
      where s.pipeline_id = new.pipeline_id and s.kind = 'open'
        and s.archived_at is null and s.stage_id <> new.stage_id
    ) then
      raise exception 'ultima_etapa_abierta';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_stages_before_archive() from public, anon, authenticated;

drop trigger if exists trg_stages_before_archive on public.pipeline_stages;
create trigger trg_stages_before_archive
  before update of archived_at on public.pipeline_stages
  for each row execute function public.fn_stages_before_archive();

-- ── 3. Negocios: no entran a etapas archivadas ──────────────
-- Cuerpo de crm-04 sin cambios, más la rama etapa_archivada (insert, o update
-- que cambia stage_id).
create or replace function public.fn_deals_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_archived timestamptz;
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
  select kind, archived_at into v_kind, v_archived from public.pipeline_stages where stage_id = new.stage_id;
  if v_archived is not null and (tg_op = 'INSERT' or new.stage_id is distinct from old.stage_id) then
    raise exception 'etapa_archivada';
  end if;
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

-- ── 4. crm_archive_stage ────────────────────────────────────
-- Archiva una etapa abierta y mueve sus negocios a p_move_to (otra etapa
-- abierta, no archivada, del mismo pipeline). Devuelve cuántos movió.
-- El archivado va primero: el trigger de la etapa rechaza Ganado/Perdido y la
-- última abierta (etapa_fija / ultima_etapa_abierta). Después, si quedan
-- negocios y no hay destino: destino_requerido (la transacción se deshace).
-- Mover con UPDATE deals.stage_id deja el historial por el trigger de deals
-- (changed_by = auth.uid()).
create or replace function public.crm_archive_stage(p_stage_id uuid, p_move_to uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_stage public.pipeline_stages%rowtype;
  v_dest  public.pipeline_stages%rowtype;
  v_n     integer := 0;
begin
  if not public.fn_is_account_admin() then
    raise exception 'solo_admin';
  end if;

  select * into v_stage from public.pipeline_stages where stage_id = p_stage_id for update;
  if not found then
    raise exception 'etapa_no_existe';
  end if;
  if v_stage.archived_at is not null then
    raise exception 'etapa_archivada';
  end if;

  if p_move_to is not null then
    select * into v_dest from public.pipeline_stages where stage_id = p_move_to for update;
    if not found or v_dest.pipeline_id <> v_stage.pipeline_id or v_dest.kind <> 'open'
       or v_dest.archived_at is not null or v_dest.stage_id = v_stage.stage_id then
      raise exception 'destino_invalido';
    end if;
  end if;

  update public.pipeline_stages set archived_at = now() where stage_id = p_stage_id;

  if exists (select 1 from public.deals where stage_id = p_stage_id) then
    if p_move_to is null then
      raise exception 'destino_requerido';
    end if;
    update public.deals set stage_id = p_move_to where stage_id = p_stage_id;
    get diagnostics v_n = row_count;
  end if;

  return v_n;
end $$;
revoke execute on function public.crm_archive_stage(uuid, uuid) from public, anon;
grant execute on function public.crm_archive_stage(uuid, uuid) to authenticated;

-- ── 5. crm_reorder_stages ───────────────────────────────────
-- Recibe TODAS las etapas abiertas no archivadas de un pipeline, en el orden
-- nuevo. Posiciones: abiertas 1..n, Ganado n+1, Perdido n+2. Una lista
-- desactualizada (omite una etapa nueva, repite o trae una ajena o archivada)
-- → orden_invalido; la UI recarga y avisa. Las etapas archivadas no se tocan.
create or replace function public.crm_reorder_stages(p_stage_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_pipeline uuid;
  v_n        integer;
begin
  if not public.fn_is_account_admin() then
    raise exception 'solo_admin';
  end if;

  v_n := coalesce(cardinality(p_stage_ids), 0);
  if v_n = 0 or array_position(p_stage_ids, null) is not null then
    raise exception 'orden_invalido';
  end if;

  select pipeline_id into v_pipeline from public.pipeline_stages where stage_id = p_stage_ids[1];
  if v_pipeline is null then
    raise exception 'orden_invalido';
  end if;

  -- Congela las etapas del pipeline: una alta o archivado concurrente espera.
  perform 1 from public.pipeline_stages where pipeline_id = v_pipeline for update;

  if (select count(distinct x) from unnest(p_stage_ids) x) <> v_n
     or v_n <> (select count(*) from public.pipeline_stages
                where pipeline_id = v_pipeline and kind = 'open' and archived_at is null)
     or exists (
       select 1 from unnest(p_stage_ids) x
       where not exists (select 1 from public.pipeline_stages s
                         where s.stage_id = x and s.pipeline_id = v_pipeline
                           and s.kind = 'open' and s.archived_at is null)
     ) then
    raise exception 'orden_invalido';
  end if;

  update public.pipeline_stages s set position = o.ord
  from unnest(p_stage_ids) with ordinality as o(stage_id, ord)
  where s.stage_id = o.stage_id and s.position is distinct from o.ord;

  update public.pipeline_stages s
     set position = case s.kind when 'won' then v_n + 1 else v_n + 2 end
   where s.pipeline_id = v_pipeline and s.kind in ('won','lost') and s.archived_at is null
     and s.position is distinct from case s.kind when 'won' then v_n + 1 else v_n + 2 end;
end $$;
revoke execute on function public.crm_reorder_stages(uuid[]) from public, anon;
grant execute on function public.crm_reorder_stages(uuid[]) to authenticated;

commit;

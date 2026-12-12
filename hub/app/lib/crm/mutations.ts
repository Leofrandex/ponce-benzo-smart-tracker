import { getSupabaseBrowser } from "../supabase/client";
import type { ContactFormValue } from "@/app/components/clientes/ContactFormModal";
import { errorHumano } from "../usuarios/errores";
import { dbErrorMessage } from "./pipeline";
import type { ActivityType, ContactRole, DealType } from "./types";

type Result = { error: string | null };
const done = (error: { message: string } | null): Result => ({ error: error ? dbErrorMessage(error.message) : null });

// RLS no falla un UPDATE sin permiso: lo deja en 0 filas. Sin fila devuelta, no se guardo nada.
const updated = (data: unknown[] | null, error: { message: string } | null): Result =>
  error ? done(error) : { error: data && data.length > 0 ? null : errorHumano("sin_permiso") };

export interface NewDealValue {
  title: string; client_id: string; owner_user_id: string; stage_id: string;
  amount: number; expected_close_date: string | null; deal_type: DealType;
}

export async function createDeal(v: NewDealValue): Promise<{ error: string | null; dealId?: string }> {
  const { data, error } = await getSupabaseBrowser().from("deals")
    .insert({ ...v, title: v.title.trim() }).select("deal_id").single();
  if (error) return done(error);
  return { error: null, dealId: (data as { deal_id: string }).deal_id };
}

export async function moveDeal(dealId: string, stageId: string, extra: { won_note?: string; lost_reason_id?: string } = {}): Promise<Result> {
  const { data, error } = await getSupabaseBrowser().from("deals").update({ stage_id: stageId, ...extra }).eq("deal_id", dealId).select("deal_id");
  return updated(data, error);
}

export interface DealPatch {
  title?: string; amount?: number; expected_close_date?: string | null; deal_type?: DealType;
  owner_user_id?: string; won_note?: string | null;
}

export async function updateDeal(dealId: string, patch: DealPatch): Promise<Result> {
  const { data, error } = await getSupabaseBrowser().from("deals").update(patch).eq("deal_id", dealId).select("deal_id");
  return updated(data, error);
}

export async function setDealContact(dealId: string, contactId: string, role: ContactRole): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_contacts")
    .upsert({ deal_id: dealId, contact_id: contactId, role }, { onConflict: "deal_id,contact_id" });
  return done(error);
}

export async function removeDealContact(dealId: string, contactId: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_contacts").delete().eq("deal_id", dealId).eq("contact_id", contactId);
  return done(error);
}

export async function addDealProduct(dealId: string, item: { product_id: string } | { line: string }): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_products").insert({ deal_id: dealId, ...item });
  return done(error);
}

export async function removeDealProduct(dealProductId: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_products").delete().eq("deal_product_id", dealProductId);
  return done(error);
}

export async function addDealStore(dealId: string, storeId: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_stores").insert({ deal_id: dealId, store_id: storeId });
  return done(error);
}

export async function removeDealStore(dealId: string, storeId: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_stores").delete().eq("deal_id", dealId).eq("store_id", storeId);
  return done(error);
}

export async function addActivity(dealId: string, v: { type: ActivityType; body: string; due_date: string | null }): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_activities").insert({ deal_id: dealId, ...v, body: v.body.trim() });
  return done(error);
}

export async function setActivityDone(activityId: string, isDone: boolean): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deal_activities").update({ done: isDone }).eq("activity_id", activityId);
  return done(error);
}

export async function createCrmClient(name: string, rif: string, channel: string): Promise<{ error: string | null; clientId?: string }> {
  const { data, error } = await getSupabaseBrowser().rpc("fn_crm_crear_cliente", { p_name: name, p_rif: rif, p_channel: channel });
  if (error) return done(error);
  return { error: null, clientId: data as string };
}

// Con sucursal, "encargado" sigue siendo por sucursal (fn_set_primary_contact). Sin sucursal se ignora.
export async function createCrmContact(clientId: string, storeId: string | null, v: ContactFormValue): Promise<Result> {
  const sb = getSupabaseBrowser();
  const { data, error } = await sb.from("contacts").insert({
    client_id: clientId, store_id: storeId, full_name: v.full_name.trim(), role_title: v.role_title || null,
    phone: v.phone || null, email: v.email || null, birthday: v.birthday || null, is_primary: false, active: true,
  }).select("contact_id").single();
  if (error) return done(error);
  if (v.is_primary && storeId && data) {
    const { error: e } = await sb.rpc("fn_set_primary_contact", { p_store_id: storeId, p_contact_id: (data as { contact_id: string }).contact_id });
    return done(e);
  }
  return { error: null };
}

export async function updateCrmContact(contactId: string, storeId: string | null, v: ContactFormValue): Promise<Result> {
  const sb = getSupabaseBrowser();
  const { error } = await sb.from("contacts").update({
    store_id: storeId, full_name: v.full_name.trim(), role_title: v.role_title || null,
    phone: v.phone || null, email: v.email || null, birthday: v.birthday || null,
  }).eq("contact_id", contactId);
  if (error) return done(error);
  if (v.is_primary && storeId) {
    const { error: e } = await sb.rpc("fn_set_primary_contact", { p_store_id: storeId, p_contact_id: contactId });
    return done(e);
  }
  return { error: null };
}

// ── Editor del pipeline (solo administradores; la base lo exige) ──
const NOMBRE_REPETIDO = "Ya existe uno con ese nombre.";
const editorError = (error: { message: string; code?: string } | null): Result =>
  ({ error: !error ? null : error.code === "23505" ? NOMBRE_REPETIDO : errorHumano(error.message) });

// Una etapa nueva entra antes de Ganado: se inserta con position = abiertas + 1 y crm_reorder_stages
// recibe la lista completa de abiertas (con la nueva al final), que corre Ganado y Perdido detrás.
// Si el reorden falla (otro admin cambió el pipeline) la fila queda y la UI recarga.
export async function addStage(pipelineId: string, name: string, idsAbiertas: string[]): Promise<Result> {
  const sb = getSupabaseBrowser();
  const { data, error } = await sb.from("pipeline_stages")
    .insert({ pipeline_id: pipelineId, name: name.trim(), kind: "open", position: idsAbiertas.length + 1 })
    .select("stage_id").single();
  if (error) return editorError(error);
  const { error: e } = await sb.rpc("crm_reorder_stages", { p_stage_ids: [...idsAbiertas, (data as { stage_id: string }).stage_id] });
  return editorError(e);
}

export async function renameStage(stageId: string, name: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("pipeline_stages").update({ name: name.trim() }).eq("stage_id", stageId);
  return editorError(error);
}

export async function archiveStage(stageId: string, moveTo: string | null): Promise<Result> {
  const { error } = await getSupabaseBrowser().rpc("crm_archive_stage", { p_stage_id: stageId, p_move_to: moveTo });
  return editorError(error);
}

export async function reorderStages(stageIds: string[]): Promise<Result> {
  const { error } = await getSupabaseBrowser().rpc("crm_reorder_stages", { p_stage_ids: stageIds });
  return editorError(error);
}

export async function addLostReason(name: string, position: number): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("lost_reasons").insert({ name: name.trim(), position });
  return editorError(error);
}

export async function renameLostReason(id: string, name: string): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("lost_reasons").update({ name: name.trim() }).eq("lost_reason_id", id);
  return editorError(error);
}

export async function setLostReasonActive(id: string, active: boolean): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("lost_reasons").update({ active }).eq("lost_reason_id", id);
  return editorError(error);
}

// Sin RPC: una escritura por motivo cuyo lugar cambió (son pocos).
export async function reorderLostReasons(ids: string[]): Promise<Result> {
  const sb = getSupabaseBrowser();
  for (let i = 0; i < ids.length; i++) {
    const { error } = await sb.from("lost_reasons").update({ position: i + 1 }).eq("lost_reason_id", ids[i]);
    if (error) return editorError(error);
  }
  return { error: null };
}

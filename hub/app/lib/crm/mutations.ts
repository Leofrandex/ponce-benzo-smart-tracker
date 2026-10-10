import { getSupabaseBrowser } from "../supabase/client";
import type { ContactFormValue } from "@/app/components/clientes/ContactFormModal";
import { dbErrorMessage } from "./pipeline";
import type { ActivityType, ContactRole, DealType } from "./types";

type Result = { error: string | null };
const done = (error: { message: string } | null): Result => ({ error: error ? dbErrorMessage(error.message) : null });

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
  const { error } = await getSupabaseBrowser().from("deals").update({ stage_id: stageId, ...extra }).eq("deal_id", dealId);
  return done(error);
}

export interface DealPatch {
  title?: string; amount?: number; expected_close_date?: string | null; deal_type?: DealType;
  owner_user_id?: string; won_note?: string | null;
}

export async function updateDeal(dealId: string, patch: DealPatch): Promise<Result> {
  const { error } = await getSupabaseBrowser().from("deals").update(patch).eq("deal_id", dealId);
  return done(error);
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

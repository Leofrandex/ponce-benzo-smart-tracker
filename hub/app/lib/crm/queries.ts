import { getSupabaseBrowser } from "../supabase/client";
import type {
  ActivityRow, ClientSearchHit, CrmClient, CrmContact, CrmUser, DealContactRow, DealDetail, DealProductRow,
  DealRow, DealStoreRow, LostReason, Stage, StageHistoryRow,
} from "./types";

type Named = { full_name: string } | null;
type DealJoin = Omit<DealRow, "client_name" | "owner_name" | "amount"> & {
  amount: number | string; clients: { name: string } | null; owner: Named;
};

const DEAL_COLS = "deal_id, title, client_id, owner_user_id, stage_id, amount, expected_close_date, deal_type, closed_at, clients(name), owner:users!deals_owner_user_id_fkey(full_name)";

function toDealRow(d: DealJoin): DealRow {
  const { clients, owner, ...rest } = d;
  return { ...rest, amount: Number(d.amount), client_name: clients?.name ?? "(sin cliente)", owner_name: owner?.full_name ?? "(sin dueño)" };
}

// v1: un solo pipeline. Las archivadas no se ofrecen (tablero, selectores); el historial las nombra por su FK.
export async function fetchStages(): Promise<Stage[]> {
  const { data, error } = await getSupabaseBrowser().from("pipeline_stages").select("stage_id, name, position, kind")
    .is("archived_at", null).order("position");
  if (error) throw error;
  return (data ?? []) as Stage[];
}

// ponytail: sin paginar; PostgREST corta en 1.000 filas. Paginar con paginate.ts cuando el pipeline pase de ~800.
export async function fetchDeals(): Promise<DealRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deals").select(DEAL_COLS);
  if (error) throw error;
  return ((data ?? []) as unknown as DealJoin[]).map(toDealRow);
}

export async function fetchLostReasons(): Promise<LostReason[]> {
  const { data, error } = await getSupabaseBrowser().from("lost_reasons").select("lost_reason_id, name").eq("active", true).order("position");
  if (error) throw error;
  return (data ?? []) as LostReason[];
}

// Quienes tienen el CRM (para el filtro y para reasignar). RLS: solo gerencia/admin ven las de otros.
export async function fetchCrmUsers(): Promise<CrmUser[]> {
  const { data, error } = await getSupabaseBrowser()
    .from("user_modules").select("role, users(id, full_name, active)").eq("module", "crm");
  if (error) throw error;
  return ((data ?? []) as unknown as { role: string; users: { id: string; full_name: string; active: boolean } | null }[])
    .filter((r) => r.users?.active)
    .map((r) => ({ id: r.users!.id, full_name: r.users!.full_name, role: r.role }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "es"));
}

export async function fetchDeal(dealId: string): Promise<DealDetail | null> {
  const { data, error } = await getSupabaseBrowser().from("deals")
    .select(`${DEAL_COLS}, won_note, lost_reason_id, created_at, lost_reasons(name), client:clients(status)`)
    .eq("deal_id", dealId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const d = data as unknown as DealJoin & {
    won_note: string | null; lost_reason_id: string | null; created_at: string;
    lost_reasons: { name: string } | null; client: { status: "prospecto" | "activo" } | null;
  };
  const { lost_reasons, client, ...rest } = d;
  return { ...toDealRow(rest), won_note: d.won_note, lost_reason_id: d.lost_reason_id, created_at: d.created_at,
    lost_reason_name: lost_reasons?.name ?? null, client_status: client?.status ?? "activo" };
}

export async function fetchDealContacts(dealId: string): Promise<DealContactRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deal_contacts")
    .select("contact_id, role, contacts(full_name, role_title)").eq("deal_id", dealId);
  if (error) throw error;
  return ((data ?? []) as unknown as { contact_id: string; role: DealContactRow["role"]; contacts: { full_name: string; role_title: string | null } | null }[])
    .map((r) => ({ contact_id: r.contact_id, role: r.role, full_name: r.contacts?.full_name ?? "", role_title: r.contacts?.role_title ?? null }));
}

export async function fetchDealProducts(dealId: string): Promise<DealProductRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deal_products")
    .select("deal_product_id, product_id, line, products(name)").eq("deal_id", dealId);
  if (error) throw error;
  return ((data ?? []) as unknown as { deal_product_id: string; product_id: string | null; line: string | null; products: { name: string } | null }[])
    .map((r) => ({ deal_product_id: r.deal_product_id, product_id: r.product_id, line: r.line,
      label: r.products?.name ?? (r.line ? `Línea: ${r.line}` : "") }));
}

export async function fetchDealStores(dealId: string): Promise<DealStoreRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deal_stores").select("store_id, stores(name)").eq("deal_id", dealId);
  if (error) throw error;
  return ((data ?? []) as unknown as { store_id: string; stores: { name: string } | null }[])
    .map((r) => ({ store_id: r.store_id, name: r.stores?.name ?? "" }));
}

export async function fetchDealActivities(dealId: string): Promise<ActivityRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deal_activities")
    .select("activity_id, type, body, due_date, done, created_at, author:users!deal_activities_author_user_id_fkey(full_name)")
    .eq("deal_id", dealId).order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as (Omit<ActivityRow, "author_name"> & { author: Named })[])
    .map(({ author, ...r }) => ({ ...r, author_name: author?.full_name ?? "" }));
}

export async function fetchDealHistory(dealId: string): Promise<StageHistoryRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deal_stage_history")
    .select(`history_id, changed_at,
      from:pipeline_stages!deal_stage_history_from_stage_id_fkey(name),
      to:pipeline_stages!deal_stage_history_to_stage_id_fkey(name),
      by:users!deal_stage_history_changed_by_fkey(full_name)`)
    .eq("deal_id", dealId).order("changed_at");
  if (error) throw error;
  return ((data ?? []) as unknown as { history_id: string; changed_at: string; from: { name: string } | null; to: { name: string } | null; by: Named }[])
    .map((r) => ({ history_id: r.history_id, changed_at: r.changed_at, from_name: r.from?.name ?? null,
      to_name: r.to?.name ?? "", changed_by_name: r.by?.full_name ?? "" }));
}

// RLS ya acota: el vendedor ve sus clientes asignados; la gerencia todos.
export async function fetchCrmClients(): Promise<CrmClient[]> {
  const { data, error } = await getSupabaseBrowser().from("clients")
    .select("client_id, name, status, rif, business_channel").eq("active", true).order("name");
  if (error) throw error;
  return (data ?? []) as CrmClient[];
}

export async function fetchCrmClient(clientId: string): Promise<CrmClient | null> {
  const { data, error } = await getSupabaseBrowser().from("clients")
    .select("client_id, name, status, rif, business_channel").eq("client_id", clientId).maybeSingle();
  if (error) throw error;
  return (data as CrmClient | null) ?? null;
}

export async function fetchClientContacts(clientId: string): Promise<CrmContact[]> {
  const { data, error } = await getSupabaseBrowser().from("contacts")
    .select("*, stores(name)").eq("client_id", clientId).eq("active", true).order("full_name");
  if (error) throw error;
  return ((data ?? []) as unknown as (Omit<CrmContact, "store_name"> & { stores: { name: string } | null })[])
    .map(({ stores, ...c }) => ({ ...c, store_name: stores?.name ?? null }));
}

export async function fetchClientStores(clientId: string): Promise<DealStoreRow[]> {
  const { data, error } = await getSupabaseBrowser().from("stores")
    .select("store_id, name").eq("client_id", clientId).eq("active", true).order("name");
  if (error) throw error;
  return (data ?? []) as DealStoreRow[];
}

export async function fetchClientDeals(clientId: string): Promise<DealRow[]> {
  const { data, error } = await getSupabaseBrowser().from("deals").select(DEAL_COLS).eq("client_id", clientId);
  if (error) throw error;
  return ((data ?? []) as unknown as DealJoin[]).map(toDealRow);
}

export async function fetchClientOwners(clientId: string): Promise<string[]> {
  const { data, error } = await getSupabaseBrowser().from("client_assignments")
    .select("users(full_name, active)").eq("client_id", clientId);
  if (error) throw error;
  return ((data ?? []) as unknown as { users: { full_name: string; active: boolean } | null }[])
    .filter((r) => r.users?.active).map((r) => r.users!.full_name).sort((a, b) => a.localeCompare(b, "es"));
}

export async function searchClients(q: string): Promise<ClientSearchHit[]> {
  if (q.trim().length < 2) return [];
  const { data, error } = await getSupabaseBrowser().rpc("fn_crm_buscar_clientes", { p_q: q });
  if (error) throw error;
  return (data ?? []) as ClientSearchHit[];
}

// ── Editor del pipeline (Configuración → Pipeline) ──────────
export interface EtapaEditor extends Stage { pipeline_id: string; negocios: number }
export interface MotivoEditor { lost_reason_id: string; name: string; position: number; active: boolean; usos: number }

// ponytail: los conteos bajan las filas de deals (PostgREST corta en 1.000); pasar a un RPC de conteo si el pipeline crece.
export async function fetchEtapasEditor(): Promise<EtapaEditor[]> {
  const sb = getSupabaseBrowser();
  const [st, dl] = await Promise.all([
    sb.from("pipeline_stages").select("stage_id, pipeline_id, name, position, kind").is("archived_at", null).order("position"),
    sb.from("deals").select("stage_id").is("closed_at", null),
  ]);
  if (st.error) throw st.error;
  if (dl.error) throw dl.error;
  const n = new Map<string, number>();
  for (const d of (dl.data ?? []) as { stage_id: string }[]) n.set(d.stage_id, (n.get(d.stage_id) ?? 0) + 1);
  return ((st.data ?? []) as Omit<EtapaEditor, "negocios">[]).map((s) => ({ ...s, negocios: n.get(s.stage_id) ?? 0 }));
}

// Todos los motivos (también los inactivos) con cuántos negocios los usan.
export async function fetchMotivosEditor(): Promise<MotivoEditor[]> {
  const sb = getSupabaseBrowser();
  const [lr, dl] = await Promise.all([
    sb.from("lost_reasons").select("lost_reason_id, name, position, active").order("position"),
    sb.from("deals").select("lost_reason_id").not("lost_reason_id", "is", null),
  ]);
  if (lr.error) throw lr.error;
  if (dl.error) throw dl.error;
  const n = new Map<string, number>();
  for (const d of (dl.data ?? []) as { lost_reason_id: string }[]) n.set(d.lost_reason_id, (n.get(d.lost_reason_id) ?? 0) + 1);
  return ((lr.data ?? []) as Omit<MotivoEditor, "usos">[]).map((m) => ({ ...m, usos: n.get(m.lost_reason_id) ?? 0 }));
}

import { getSupabaseBrowser } from "../supabase/client";
import type { UsuarioFila } from "../usuarios/filtros";

// Usuarios + cuántos clientes tiene asignados cada uno (client_assignments).
// Solo un admin ve todas las filas (RLS).
export async function fetchUsuarios(): Promise<UsuarioFila[]> {
  const sb = getSupabaseBrowser();
  const [u, a] = await Promise.all([
    sb.from("users").select("id, full_name, email, active, account_type, perm_cartera, perm_ventas, perm_trade, can_report_adhoc").order("full_name"),
    sb.from("client_assignments").select("user_id"),
  ]);
  if (u.error) throw u.error;
  if (a.error) throw a.error;
  const n = new Map<string, number>();
  for (const r of (a.data ?? []) as { user_id: string }[]) n.set(r.user_id, (n.get(r.user_id) ?? 0) + 1);
  return ((u.data ?? []) as Omit<UsuarioFila, "n_clientes">[]).map((x) => ({ ...x, n_clientes: n.get(x.id) ?? 0 }));
}

export async function fetchClientesDe(userId: string): Promise<string[]> {
  const { data, error } = await getSupabaseBrowser().from("client_assignments").select("client_id").eq("user_id", userId);
  if (error) throw error;
  return ((data ?? []) as { client_id: string }[]).map((r) => r.client_id);
}

export interface ClienteOpcion { client_id: string; name: string }

export async function fetchTodosClientes(): Promise<ClienteOpcion[]> {
  const { data, error } = await getSupabaseBrowser().from("clients").select("client_id, name").order("name");
  if (error) throw error;
  return (data ?? []) as ClienteOpcion[];
}

export async function negociosAbiertosDe(userId: string): Promise<number> {
  const { data, error } = await getSupabaseBrowser().rpc("admin_open_deals_count", { p_user_id: userId });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function reasignarNegocios(from: string, to: string): Promise<{ error: string | null }> {
  const { error } = await getSupabaseBrowser().rpc("admin_reassign_open_deals", { p_from: from, p_to: to });
  return { error: error ? error.message : null };
}

import { getSupabaseBrowser } from "../supabase/client";
import type { ClienteResumen } from "./lista";

// Una fila por cliente visible, con todo lo que muestra la lista (Spec Navegación §5.2).
export async function fetchClientesResumen(): Promise<ClienteResumen[]> {
  const { data, error } = await getSupabaseBrowser().rpc("fn_clientes_resumen");
  if (error) throw error;
  return ((data ?? []) as (Omit<ClienteResumen, "monto_abierto"> & { monto_abierto: number | string })[])
    .map((r) => ({ ...r, monto_abierto: Number(r.monto_abierto) }));
}

export interface SucursalCliente {
  store_id: string; name: string; estado: string | null; municipio: string | null; ultima_visita: string | null;
}

export async function fetchClienteSucursales(clientId: string): Promise<SucursalCliente[]> {
  const { data, error } = await getSupabaseBrowser().rpc("fn_cliente_sucursales", { p_client_id: clientId });
  if (error) throw error;
  return (data ?? []) as SucursalCliente[];
}

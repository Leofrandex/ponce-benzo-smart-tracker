import { normalizeText } from "../queries/taskFilters";
import { formatUsd } from "../crm/pipeline";
import type { StoreGeoRow } from "../queries/clients";

// Una fila de fn_clientes_resumen (Spec Navegación §5.2).
export interface ClienteResumen {
  client_id: string; name: string; rif: string | null; business_channel: string | null;
  status: "prospecto" | "activo";
  sucursales: number; estados: string[]; municipios: string[];
  contacto_nombre: string | null; contacto_cargo: string | null;
  atienden: string[]; atienden_ids: string[];
  ultima_visita: string | null; planificadas: number; hechas: number;
  opps_abiertas: number; monto_abierto: number;
}

export type EstadoCliente = "" | "activo" | "prospecto";
export interface ClientesListaFiltro { q: string; estado: EstadoCliente; geo: string; municipio: string; vendedor: string }
export const FILTRO_VACIO: ClientesListaFiltro = { q: "", estado: "", geo: "", municipio: "", vendedor: "" };

// Mismas claves que la lista vieja del tracker (estado_geo, municipio, vendedor): los enlaces siguen sirviendo.
export function parseListaParams(p: URLSearchParams): ClientesListaFiltro {
  const g = (k: string) => (p.get(k) ?? "").trim();
  const e = g("estado");
  return {
    q: p.get("q") ?? "",
    estado: e === "activo" || e === "prospecto" ? e : "",
    geo: g("estado_geo"), municipio: g("municipio"), vendedor: g("vendedor"),
  };
}

export function serializeListaParams(f: ClientesListaFiltro): string {
  const out = new URLSearchParams();
  if (f.q) out.set("q", f.q);
  if (f.estado) out.set("estado", f.estado);
  if (f.geo) out.set("estado_geo", f.geo);
  if (f.municipio) out.set("municipio", f.municipio);
  if (f.vendedor) out.set("vendedor", f.vendedor);
  return out.toString();
}

const soloAlfanum = (s: string) => s.replace(/[^0-9a-z]/gi, "").toUpperCase();

export function filtrarLista(rows: ClienteResumen[], storeGeo: StoreGeoRow[], f: ClientesListaFiltro): ClienteResumen[] {
  const q = normalizeText(f.q);
  const qRif = soloAlfanum(f.q);
  const geo = !!(f.geo || f.municipio);
  // Con zona, el conteo de sucursales pasa a ser el de la zona (como la lista vieja).
  const enZona = new Map<string, number>();
  if (geo) {
    for (const s of storeGeo) {
      if (!s.client_id) continue;
      if (f.geo && s.estado !== f.geo) continue;
      if (f.municipio && s.municipio !== f.municipio) continue;
      enZona.set(s.client_id, (enZona.get(s.client_id) ?? 0) + 1);
    }
  }
  return rows
    .filter((c) => !q || normalizeText(c.name).includes(q) || (!!c.rif && qRif.length > 0 && soloAlfanum(c.rif).includes(qRif)))
    .filter((c) => !f.estado || c.status === f.estado)
    .filter((c) => !f.vendedor || c.atienden_ids.includes(f.vendedor))
    .filter((c) => !geo || (enZona.get(c.client_id) ?? 0) > 0)
    .map((c) => (geo ? { ...c, sucursales: enZona.get(c.client_id)! } : c));
}

export function formatZonas(estados: string[], max = 3): string {
  if (estados.length === 0) return "—";
  const extra = estados.length - max;
  return estados.slice(0, max).join(", ") + (extra > 0 ? ` +${extra}` : "");
}

// Fechas 'YYYY-MM-DD' (la base ya las da en hora de Caracas): diferencia en días sin zona horaria.
export function formatUltimaVisita(fecha: string | null, hoy: string): string {
  if (!fecha) return "—";
  const dias = Math.round((Date.parse(hoy + "T00:00:00Z") - Date.parse(fecha + "T00:00:00Z")) / 86_400_000);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return `Hace ${dias} días`;
}

export function formatCumplimiento(planificadas: number, hechas: number): string {
  return planificadas > 0 ? `${Math.round((100 * hechas) / planificadas)}%` : "—";
}

export function formatOportunidades(n: number, monto: number): string {
  return n > 0 ? `${n} · ${formatUsd(monto)}` : "—";
}

export function formatAtienden(nombres: string[]): string {
  return nombres.length > 0 ? nombres.join(", ") : "Sin asignar";
}

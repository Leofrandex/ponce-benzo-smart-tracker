"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { isCrmManager } from "@/app/lib/modules";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchCrmClients, fetchDeals, searchClients } from "@/app/lib/crm/queries";
import { formatUsd } from "@/app/lib/crm/pipeline";
import { normalizeText } from "@/app/lib/queries/taskFilters";
import { NewClientModal } from "@/app/components/crm/NewClientModal";
import SectionError from "@/app/components/ui/SectionError";
import { ClientesSkeleton } from "@/app/components/ui/Skeleton";
import type { ClientSearchHit } from "@/app/lib/crm/types";

export default function CrmClientesPage() {
  const { modules } = useAuth();
  const router = useRouter();
  const { data: clients, loading, error, refetch } = useSupabaseQuery(fetchCrmClients, [], "crm:clients");
  const { data: deals } = useSupabaseQuery(fetchDeals, [], "crm:deals");
  const [q, setQ] = useState("");
  const [others, setOthers] = useState<ClientSearchHit[]>([]);
  const [creating, setCreating] = useState(false);

  // Dinero abierto por cliente (closed_at nulo = etapa abierta).
  const openByClient = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of deals ?? []) if (!d.closed_at) m.set(d.client_id, (m.get(d.client_id) ?? 0) + d.amount);
    return m;
  }, [deals]);
  const shown = (clients ?? []).filter((c) => !q || normalizeText(c.name).includes(normalizeText(q)));

  // Clientes que no son tuyos: solo nombre y quién lo atiende (spec §5).
  const onSearch = async (v: string) => {
    setQ(v);
    const hits = await searchClients(v).catch(() => []);
    setOthers(hits.filter((h) => !h.es_mio));
  };

  if (error) return <SectionError what="los clientes" detail={error} onRetry={refetch} />;
  if (loading) return <ClientesSkeleton />;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>Clientes</h1>
          <p className="text-muted text-sm" style={{ marginTop: "4px" }}>{isCrmManager(modules) ? "Todos los clientes" : "Tus clientes y prospectos"}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Cliente nuevo</button>
      </div>
      <input className="form-input" aria-label="Buscar cliente" placeholder="Buscar por nombre o RIF" value={q}
        onChange={(e) => onSearch(e.target.value)} style={{ maxWidth: "320px" }} />
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="cfg-table" style={{ width: "100%" }}>
          <thead><tr><th>Cliente</th><th>Estado</th><th className="cfg-num">En juego</th></tr></thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.client_id}>
                <td><Link href={`/panel/crm/clientes/${c.client_id}`}>{c.name}</Link></td>
                <td>{c.status === "prospecto" ? <span className="badge badge-warning">Prospecto</span> : <span className="badge">Activo</span>}</td>
                <td className="cfg-num">{formatUsd(openByClient.get(c.client_id) ?? 0)}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={3} className="text-muted">Ningún cliente tuyo coincide.</td></tr>}
          </tbody>
        </table>
      </div>
      {others.length > 0 && (
        <div className="card" style={{ padding: "12px 16px", fontSize: "var(--text-sm)" }}>
          <p style={{ fontWeight: 600, marginBottom: "6px" }}>De otros vendedores</p>
          <ul>{others.map((h) => <li key={h.client_id}>{h.name} <span className="text-muted">— {h.atendido_por || "sin vendedor"}</span></li>)}</ul>
        </div>
      )}
      <NewClientModal open={creating} onClose={() => setCreating(false)}
        onCreated={async (id) => { setCreating(false); await refetch(); router.push(`/panel/crm/clientes/${id}`); }} />
    </>
  );
}

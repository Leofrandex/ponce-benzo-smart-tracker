"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit, canView, isAdmin } from "@/app/lib/permissions";
import { createClient } from "@/app/lib/mutations/clients";
import { ClientFormModal } from "@/app/components/clientes/ClientFormModal";
import { CargaMasivaPanel } from "@/app/components/carga/CargaMasivaPanel";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchStoreGeo } from "@/app/lib/queries/clients";
import { opcionesGeoClientes } from "@/app/lib/queries/clientFilters";
import { searchClients } from "@/app/lib/crm/queries";
import { fetchClientesResumen } from "@/app/lib/clientes/queries";
import {
  FILTRO_VACIO, filtrarLista, formatAtienden, formatCumplimiento, formatOportunidades, formatUltimaVisita,
  formatZonas, parseListaParams, serializeListaParams, type ClienteResumen, type ClientesListaFiltro,
} from "@/app/lib/clientes/lista";
import type { ClientSearchHit } from "@/app/lib/crm/types";
import { iso } from "@/app/components/dashboard/TimePeriodSelector";
import { CHANNEL_LABELS } from "@/app/components/clientes/ClientesTable";
import { NewClientModal } from "@/app/components/crm/NewClientModal";
import { Select } from "@/app/components/ui/Select";
import Segmented from "@/app/components/ui/Segmented";
import SectionError from "@/app/components/ui/SectionError";
import { ClientesSkeleton } from "@/app/components/ui/Skeleton";

type Vista = "todos" | "activo" | "prospecto";

function EstadoBadge({ status }: { status: ClienteResumen["status"] }) {
  return status === "prospecto" ? <span className="badge badge-warning">Prospecto</span> : <span className="badge badge-success">Activo</span>;
}

const canal = (c: string | null) => (c ? CHANNEL_LABELS[c] ?? c : "—");

function ClientesInner() {
  const { perms } = useAuth();
  const ventas = canView(perms, "ventas");
  // Admin crea clientes con los obligatorios y hace carga masiva; quien edita Cartera crea prospectos.
  const admin = isAdmin(perms);
  const puedeCrear = canEdit(perms, "cartera");
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qs = sp.toString();
  const f = useMemo(() => parseListaParams(new URLSearchParams(qs)), [qs]);
  const vista = admin && sp.get("vista") === "carga" ? "carga" : "lista";
  const setVista = (v: "lista" | "carga") => {
    const p = new URLSearchParams(qs);
    if (v === "carga") p.set("vista", "carga"); else p.delete("vista");
    const next = p.toString();
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  };
  const setF = (next: ClientesListaFiltro) => {
    const s = serializeListaParams(next);
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const { data, loading, error, refetch } = useSupabaseQuery(fetchClientesResumen, [], "clientes:resumen");
  const { data: storeGeo } = useSupabaseQuery(fetchStoreGeo, [], "stores:geo");
  const [creating, setCreating] = useState(false);
  const [others, setOthers] = useState<ClientSearchHit[]>([]);

  const { estados, municipios } = useMemo(() => opcionesGeoClientes(storeGeo ?? [], f.geo), [storeGeo, f.geo]);
  // Vendedores = los que atienden algún cliente visible (sale del mismo resumen).
  const vendedores = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of data ?? []) c.atienden_ids.forEach((id, i) => m.set(id, c.atienden[i]));
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [data]);
  const rows = useMemo(() => filtrarLista(data ?? [], storeGeo ?? [], f), [data, storeGeo, f]);
  const hoy = iso(new Date());

  // Clientes que no son tuyos: solo nombre y quién lo atiende (Spec CRM §5).
  useEffect(() => {
    if (!ventas || f.q.trim().length < 2) { setOthers([]); return; }
    let vivo = true;
    searchClients(f.q)
      .then((h) => { if (vivo) setOthers(h.filter((x) => !x.es_mio)); })
      .catch(() => { if (vivo) setOthers([]); });
    return () => { vivo = false; };
  }, [ventas, f.q]);

  if (error) return <SectionError what="los clientes" detail={error} onRetry={refetch} />;
  if (loading || !data) return <ClientesSkeleton />;

  const hayFiltros = !!(f.q || f.estado || f.geo || f.municipio || f.vendedor);
  const abrir = (id: string) => router.push(`/panel/clientes/${id}`);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600, letterSpacing: "var(--tracking-tight)" }}>Clientes</h1>
          <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
            {hayFiltros ? `${rows.length} de ${data.length} clientes` : `${data.length} clientes`}
          </p>
        </div>
        {puedeCrear && vista === "lista" && (
          <button type="button" className="btn-crear" onClick={() => setCreating(true)}><Plus size={14} /> Cliente nuevo</button>
        )}
      </div>

      {admin && (
        <Segmented ariaLabel="Vista de clientes" value={vista} onChange={setVista} style={{ maxWidth: "360px" }}
          options={[{ value: "lista", label: "Clientes" }, { value: "carga", label: "Carga masiva" }]} />
      )}

      {vista === "carga" ? (
        <CargaMasivaPanel tipo="clientes" onCargado={() => void refetch()} />
      ) : (<>
      <div className="card" style={{ padding: "12px", display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "flex-end" }}>
        <input className="form-input" aria-label="Buscar cliente" placeholder="Buscar por nombre o RIF" value={f.q}
          onChange={(e) => setF({ ...f, q: e.target.value })} style={{ maxWidth: "260px" }} />
        <Segmented<Vista> ariaLabel="Activos o prospectos" value={f.estado || "todos"}
          onChange={(v) => setF({ ...f, estado: v === "todos" ? "" : v })}
          options={[{ value: "todos", label: "Todos" }, { value: "activo", label: "Activos" }, { value: "prospecto", label: "Prospectos" }]} />
        <Select label="Estado" value={f.geo} options={estados.map((e) => ({ value: e, label: e }))}
          onChange={(geo) => setF({ ...f, geo, municipio: "" })} />
        <Select label="Municipio" value={f.municipio} options={municipios.map((m) => ({ value: m, label: m }))}
          disabled={!f.geo || municipios.length === 0} onChange={(municipio) => setF({ ...f, municipio })} />
        <Select label="Vendedor" value={f.vendedor} options={vendedores} onChange={(vendedor) => setF({ ...f, vendedor })} />
        {hayFiltros && (
          <button className="filter-chip" onClick={() => setF(FILTRO_VACIO)}
            style={{ display: "flex", alignItems: "center", gap: "4px", marginLeft: "auto" }}>
            <X size={12} /> Limpiar filtros
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">Sin clientes</div>
          <div className="empty-desc">Ningún cliente coincide con los filtros.</div>
        </div>
      ) : (
        <>
          <div className="card clientes-tabla">
            <table className="cfg-table">
              <thead>
                <tr>
                  <th>Cliente</th><th>Canal</th><th>Estado</th><th className="cfg-num">Sucursales</th><th>Zonas</th>
                  <th>Contacto principal</th><th>Lo atiende</th><th>Última visita</th>
                  <th className="cfg-num">Cumpl. mes</th><th className="cfg-num">Oportunidades</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.client_id} className="clientes-fila" onClick={() => abrir(c.client_id)}>
                    <td>
                      <Link href={`/panel/clientes/${c.client_id}`} onClick={(e) => e.stopPropagation()} style={{ fontWeight: 600 }}>{c.name}</Link>
                      {c.rif && <small>{c.rif}</small>}
                    </td>
                    <td>{canal(c.business_channel)}</td>
                    <td><EstadoBadge status={c.status} /></td>
                    <td className="cfg-num">{c.sucursales}</td>
                    <td>{formatZonas(c.estados)}</td>
                    <td>{c.contacto_nombre ?? "—"}{c.contacto_cargo && <small>{c.contacto_cargo}</small>}</td>
                    <td>{formatAtienden(c.atienden)}</td>
                    <td>{formatUltimaVisita(c.ultima_visita, hoy)}</td>
                    <td className="cfg-num">{formatCumplimiento(c.planificadas, c.hechas)}</td>
                    <td className="cfg-num">{formatOportunidades(c.opps_abiertas, c.monto_abierto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="clientes-cards">
            {rows.map((c) => (
              <li key={c.client_id}>
                <Link href={`/panel/clientes/${c.client_id}`} className="card clientes-card">
                  <span style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "center" }}>
                    <strong>{c.name}</strong><EstadoBadge status={c.status} />
                  </span>
                  <span className="text-muted text-sm">{c.sucursales} sucursales · {formatAtienden(c.atienden)}</span>
                  <span className="text-sm">Oportunidades: {formatOportunidades(c.opps_abiertas, c.monto_abierto)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {others.length > 0 && (
        <div className="card" style={{ padding: "12px 16px", fontSize: "var(--text-sm)" }}>
          <p style={{ fontWeight: 600, marginBottom: "6px" }}>De otros vendedores</p>
          <ul>{others.map((h) => <li key={h.client_id}>{h.name} <span className="text-muted">— {h.atendido_por || "sin vendedor"}</span></li>)}</ul>
        </div>
      )}

      </>)}

      {admin ? (
        <ClientFormModal open={creating} onClose={() => setCreating(false)}
          onSave={async (input) => {
            const { error } = await createClient(input);
            if (error) return { error };
            await refetch();
            return {};
          }} />
      ) : (
      <NewClientModal open={creating} onClose={() => setCreating(false)}
        onCreated={async (id) => { setCreating(false); await refetch(); abrir(id); }} />
      )}
    </>
  );
}

export default function ClientesPage() {
  return (
    <Suspense fallback={<ClientesSkeleton />}>
      <ClientesInner />
    </Suspense>
  );
}

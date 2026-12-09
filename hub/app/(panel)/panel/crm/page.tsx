"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit, isAdmin } from "@/app/lib/permissions";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchCrmClients, fetchCrmUsers, fetchDeals, fetchLostReasons, fetchStages } from "@/app/lib/crm/queries";
import { moveDeal } from "@/app/lib/crm/mutations";
import { canEditDeal, closeRequirement, filterDeals, formatUsd, groupDealsByStage, parseDealParams, serializeDealParams, type DealFilters } from "@/app/lib/crm/pipeline";
import { DEAL_TYPES, DEAL_TYPE_LABEL } from "@/app/lib/crm/types";
import { KanbanBoard } from "@/app/components/crm/KanbanBoard";
import { DealList } from "@/app/components/crm/DealList";
import { CloseDealModal } from "@/app/components/crm/CloseDealModal";
import { NewDealModal } from "@/app/components/crm/NewDealModal";
import { NewClientModal } from "@/app/components/crm/NewClientModal";
import { Select } from "@/app/components/ui/Select";
import Segmented from "@/app/components/ui/Segmented";
import SectionError from "@/app/components/ui/SectionError";
import { PanelSkeleton } from "@/app/components/ui/Skeleton";

type Pending = { dealId: string; stageId: string; kind: "won" | "lost" };

function PipelineInner() {
  const { profile, perms } = useAuth();
  const manager = isAdmin(perms);
  // Crear y mover oportunidades; en Lectura el pipeline solo se mira.
  const ventas = canEdit(perms, "ventas");
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = parseDealParams(new URLSearchParams(sp.toString()));
  const setFilters = (f: DealFilters) => {
    const qs = serializeDealParams(f);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { data: stages, error: stagesError, refetch: refetchStages } = useSupabaseQuery(fetchStages, [], "crm:stages");
  const { data: deals, loading, error: dealsError, refetch: refetchDeals } = useSupabaseQuery(fetchDeals, [], "crm:deals");
  const { data: reasons } = useSupabaseQuery(fetchLostReasons, [], "crm:lost");
  const { data: clients, refetch: refetchClients } = useSupabaseQuery(fetchCrmClients, [], "crm:clients");
  const { data: users } = useSupabaseQuery(fetchCrmUsers, [], "crm:users");

  // Celular: lista por defecto (spec §6). Se decide una vez al montar.
  const [view, setView] = useState<"kanban" | "lista">("kanban");
  useEffect(() => { if (window.matchMedia("(max-width: 1023px)").matches) setView("lista"); }, []);

  // Movimiento optimista: la tarjeta cambia de columna ya; si la base lo rechaza, vuelve.
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [moveError, setMoveError] = useState<string | null>(null);
  const [closing, setClosing] = useState<Pending | null>(null);
  const [newDeal, setNewDeal] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [newClientId, setNewClientId] = useState<string | undefined>();

  // Acceso rápido desde Inicio: /panel/crm?nueva=1 abre el modal y limpia el parámetro.
  useEffect(() => {
    if (!ventas || sp.get("nueva") !== "1") return;
    setNewDeal(true);
    const qs = serializeDealParams(filters);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventas, sp]);

  const shown = useMemo(
    () => filterDeals((deals ?? []).map((d) => (moved[d.deal_id] ? { ...d, stage_id: moved[d.deal_id] } : d)), filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deals, moved, filters.owner, filters.type, filters.q],
  );
  const columns = useMemo(() => groupDealsByStage(stages ?? [], shown), [stages, shown]);
  const openTotal = columns.filter((c) => c.stage.kind === "open").reduce((n, c) => n + c.total, 0);

  async function applyMove(dealId: string, stageId: string, extra = {}): Promise<string | null> {
    setMoveError(null);
    setMoved((m) => ({ ...m, [dealId]: stageId }));
    const { error } = await moveDeal(dealId, stageId, extra);
    if (error) {
      setMoved((m) => { const { [dealId]: _, ...rest } = m; return rest; });
      return error;
    }
    await refetchDeals();
    setMoved((m) => { const { [dealId]: _, ...rest } = m; return rest; });
    return null;
  }

  function onMove(dealId: string, stageId: string) {
    if (!ventas) return;
    const current = (deals ?? []).find((d) => d.deal_id === dealId);
    if (!current || !canEditDeal(perms, profile?.id, current) || (moved[dealId] ?? current.stage_id) === stageId) return;
    const stage = (stages ?? []).find((s) => s.stage_id === stageId);
    if (!stage) return;
    const req = closeRequirement(stage.kind);
    if (req === "none") { applyMove(dealId, stageId).then((e) => e && setMoveError(e)); return; }
    setClosing({ dealId, stageId, kind: stage.kind as "won" | "lost" });
  }

  if (stagesError || dealsError) {
    return <SectionError what="el pipeline" detail={stagesError ?? dealsError} onRetry={() => { refetchStages(); refetchDeals(); }} />;
  }
  if (loading || !stages) return <PanelSkeleton />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600, letterSpacing: "var(--tracking-tight)" }}>Pipeline</h1>
          <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
            {manager ? "Todas las oportunidades" : ventas ? "Oportunidades de tus clientes" : "Solo lectura"} · {formatUsd(openTotal)} en juego
          </p>
        </div>
        {ventas && (
          <button type="button" className="btn-crear" onClick={() => { setNewClientId(undefined); setNewDeal(true); }}>
            <Plus size={14} /> Nueva oportunidad
          </button>
        )}
      </div>

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
        <input className="form-input" aria-label="Buscar oportunidad o cliente" placeholder="Buscar oportunidad o cliente"
          value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} style={{ maxWidth: "260px" }} />
        {manager && (
          <Select label="Vendedor" value={filters.owner} onChange={(v) => setFilters({ ...filters, owner: v })}
            options={(users ?? []).map((u) => ({ value: u.id, label: u.full_name }))} />
        )}
        <Select label="Tipo" value={filters.type} onChange={(v) => setFilters({ ...filters, type: v as DealFilters["type"] })}
          options={DEAL_TYPES.map((t) => ({ value: t, label: DEAL_TYPE_LABEL[t] }))} />
        <Segmented ariaLabel="Vista" value={view} onChange={setView}
          options={[{ value: "kanban", label: "Tablero" }, { value: "lista", label: "Lista" }]} />
      </div>

      {moveError && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{moveError}</p>}

      {(deals ?? []).length === 0 ? (
        <div className="empty-state">
          {ventas ? (
            <>
              <p style={{ fontWeight: 600 }}>Todavía no hay oportunidades</p>
              <p className="text-muted text-sm">Crea la primera con el cliente y el monto en juego.</p>
              <button type="button" className="btn-crear" onClick={() => setNewDeal(true)}><Plus size={14} /> Nueva oportunidad</button>
            </>
          ) : (
            <>
              <p style={{ fontWeight: 600 }}>Todavía no hay oportunidades</p>
              <p className="text-muted text-sm">Tu acceso a Ventas es de solo lectura.</p>
            </>
          )}
        </div>
      ) : view === "kanban" ? <KanbanBoard columns={columns} onMove={onMove} readOnly={!ventas}
        editable={(d) => canEditDeal(perms, profile?.id, d)} /> : <DealList columns={columns} />}

      <CloseDealModal open={!!closing} kind={closing?.kind ?? "won"} reasons={reasons ?? []}
        onCancel={() => setClosing(null)}
        onConfirm={async (extra) => {
          const err = await applyMove(closing!.dealId, closing!.stageId, extra);
          if (!err) setClosing(null);
          return err;
        }} />
      <NewDealModal open={newDeal} stages={stages} clients={clients ?? []} users={users ?? []} canPickOwner={manager}
        myId={profile?.id ?? ""} initialClientId={newClientId} onClose={() => setNewDeal(false)}
        onCreated={(id) => { setNewDeal(false); refetchDeals(); router.push(`/panel/crm/oportunidades/${id}`); }}
        onNewClient={() => setNewClient(true)} />
      <NewClientModal open={newClient} onClose={() => setNewClient(false)}
        onCreated={async (id) => { setNewClient(false); await refetchClients(); setNewClientId(id); }} />
    </>
  );
}

export default function PipelinePage() {
  return <Suspense fallback={<PanelSkeleton />}><PipelineInner /></Suspense>;
}

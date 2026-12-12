"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit as canEditArea, isAdmin } from "@/app/lib/permissions";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchCrmUsers, fetchDeal, fetchDealHistory, fetchLostReasons, fetchStages } from "@/app/lib/crm/queries";
import { moveDeal, updateDeal } from "@/app/lib/crm/mutations";
import { closeRequirement, formatUsd } from "@/app/lib/crm/pipeline";
import { DEAL_TYPES, DEAL_TYPE_LABEL, type DealType } from "@/app/lib/crm/types";
import { CloseDealModal } from "@/app/components/crm/CloseDealModal";
import { DealRelations } from "@/app/components/crm/DealRelations";
import { ActivitiesPanel } from "@/app/components/crm/ActivitiesPanel";
import { Select } from "@/app/components/ui/Select";
import { DatePicker } from "@/app/components/ui/DatePicker";
import SectionError from "@/app/components/ui/SectionError";
import { DetailSkeleton } from "@/app/components/ui/Skeleton";

export default function DealPage() {
  const { dealId } = useParams<{ dealId: string }>();
  const { profile, perms } = useAuth();
  const manager = isAdmin(perms);
  const { data: deal, loading, error, refetch } = useSupabaseQuery(() => fetchDeal(dealId), [dealId], "deal");
  const { data: stages } = useSupabaseQuery(fetchStages, [], "crm:stages");
  const { data: reasons } = useSupabaseQuery(fetchLostReasons, [], "crm:lost");
  const { data: users } = useSupabaseQuery(fetchCrmUsers, [], "crm:users");
  const { data: history, refetch: refetchHistory } = useSupabaseQuery(() => fetchDealHistory(dealId), [dealId], "deal:history");

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [close, setClose] = useState("");
  const [type, setType] = useState<DealType | "">("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [closing, setClosing] = useState<{ stageId: string; kind: "won" | "lost" } | null>(null);
  const titleId = useId(); const amountId = useId(); const closeId = useId();

  useEffect(() => {
    if (!deal) return;
    setTitle(deal.title); setAmount(String(deal.amount)); setClose(deal.expected_close_date ?? ""); setType(deal.deal_type);
  }, [deal]);

  if (error) return <SectionError what="la oportunidad" detail={error} onRetry={refetch} />;
  if (loading) return <DetailSkeleton back="Pipeline" />;
  if (!deal) return <div className="empty-state"><p>No encontramos esta oportunidad o no tienes acceso.</p><Link href="/panel/crm">Volver al pipeline</Link></div>;

  const canEdit = manager || (canEditArea(perms, "ventas") && deal.owner_user_id === profile?.id);
  const stage = (stages ?? []).find((s) => s.stage_id === deal.stage_id);

  const after = async (p: Promise<{ error: string | null }>, ok: string) => {
    setSaveMsg(null);
    const { error: e } = await p;
    setSaveMsg(e ?? ok);
    if (!e) { await refetch(); refetchHistory(); }
    return e;
  };

  const onStage = (stageId: string) => {
    const s = (stages ?? []).find((x) => x.stage_id === stageId);
    if (!s || stageId === deal.stage_id) return;
    if (closeRequirement(s.kind) === "none") after(moveDeal(dealId, stageId), "Etapa actualizada.");
    else setClosing({ stageId, kind: s.kind as "won" | "lost" });
  };

  const saveData = () => {
    const n = Number(amount.replace(",", "."));
    if (!title.trim()) return setSaveMsg("El nombre no puede quedar vacío.");
    if (!Number.isFinite(n) || n < 0) return setSaveMsg("El monto debe ser un número positivo.");
    after(updateDeal(dealId, { title: title.trim(), amount: n, expected_close_date: close || null, deal_type: (type || deal.deal_type) as DealType }), "Guardado.");
  };

  return (
    <>
      <Link href="/panel/crm" className="text-muted text-sm" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
        <ArrowLeft size={14} /> Pipeline
      </Link>
      <div>
        <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>{deal.title}</h1>
        <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
          <Link href={`/panel/clientes/${deal.client_id}`}>{deal.client_name}</Link>
          {deal.client_status === "prospecto" && " (prospecto)"} · {formatUsd(deal.amount)} · {deal.owner_name}
        </p>
        {stage?.kind === "won" && deal.won_note && <p className="badge badge-success" style={{ marginTop: "8px" }}>Ganada: {deal.won_note}</p>}
        {stage?.kind === "lost" && <p className="badge badge-danger" style={{ marginTop: "8px" }}>Perdida: {deal.lost_reason_name}</p>}
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px" }}>
        <Select label="Etapa" value={deal.stage_id} placeholder="Etapa" disabled={!canEdit} onChange={onStage}
          options={(stages ?? []).map((s) => ({ value: s.stage_id, label: s.name }))} />
        {manager && (
          <Select label="Vendedor" value={deal.owner_user_id} placeholder="Vendedor"
            onChange={(v) => v && after(updateDeal(dealId, { owner_user_id: v }), "Reasignada.")}
            options={(users ?? []).map((u) => ({ value: u.id, label: u.full_name }))} />
        )}
        <div>
          <label htmlFor={titleId} className="form-label">Nombre</label>
          <input id={titleId} className="form-input" value={title} disabled={!canEdit} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: "140px" }}>
            <label htmlFor={amountId} className="form-label">Monto (USD)</label>
            <input id={amountId} className="form-input" inputMode="decimal" value={amount} disabled={!canEdit} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div style={{ flex: 1, minWidth: "140px" }}>
            <label htmlFor={closeId} className="form-label">Cierre esperado</label>
            <DatePicker id={closeId} variant="form" value={close} disabled={!canEdit} onChange={setClose} clearable />
          </div>
        </div>
        <Select label="Tipo de negocio" value={type} placeholder="Tipo" disabled={!canEdit} onChange={(v) => setType(v as DealType)}
          options={DEAL_TYPES.map((t) => ({ value: t, label: DEAL_TYPE_LABEL[t] }))} />
        {saveMsg && <p role="status" style={{ fontSize: "var(--text-sm)" }}>{saveMsg}</p>}
        {canEdit && <button type="button" className="btn btn-primary" onClick={saveData} style={{ alignSelf: "flex-end" }}>Guardar cambios</button>}
      </div>

      <div className="card" style={{ padding: "16px" }}>
        <DealRelations dealId={dealId} clientId={deal.client_id} readOnly={!canEdit} />
      </div>

      <div className="card" style={{ padding: "16px" }}>
        <ActivitiesPanel dealId={dealId} readOnly={!canEdit} />
      </div>

      <section className="card" style={{ padding: "16px" }}>
        <h2 className="section-title">Historial de etapas</h2>
        <ol style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px", fontSize: "var(--text-sm)" }}>
          {(history ?? []).map((h) => (
            <li key={h.history_id}>
              {h.from_name ? `${h.from_name} → ${h.to_name}` : `Creada en ${h.to_name}`}
              <span className="text-muted"> · {h.changed_by_name} · {h.changed_at.slice(0, 10)}</span>
            </li>
          ))}
        </ol>
      </section>

      <CloseDealModal open={!!closing} kind={closing?.kind ?? "won"} reasons={reasons ?? []} onCancel={() => setClosing(null)}
        onConfirm={async (extra) => {
          const e = await after(moveDeal(dealId, closing!.stageId, extra), "Etapa actualizada.");
          if (!e) setClosing(null);
          return e;
        }} />
    </>
  );
}

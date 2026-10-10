"use client";

import { useState } from "react";
import Link from "next/link";
import { formatUsd, type StageColumn } from "@/app/lib/crm/pipeline";
import { DEAL_TYPE_LABEL, type DealRow } from "@/app/lib/crm/types";

export function DealCard({ deal, draggable, onDragStart }: { deal: DealRow; draggable?: boolean; onDragStart?: () => void }) {
  return (
    <Link href={`/panel/crm/oportunidades/${deal.deal_id}`} className="card crm-card" draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", deal.deal_id); onDragStart?.(); }}
      style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "10px 12px" }}>
      <span style={{ fontWeight: 600, fontSize: "var(--text-sm)" }}>{deal.title}</span>
      <span className="text-muted" style={{ fontSize: "var(--text-xs)" }}>{deal.client_name} · {DEAL_TYPE_LABEL[deal.deal_type]}</span>
      <span style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-xs)" }}>
        <strong style={{ fontVariantNumeric: "tabular-nums" }}>{formatUsd(deal.amount)}</strong>
        <span className="text-muted">{deal.expected_close_date ?? "Sin fecha"}</span>
      </span>
      <span className="text-muted" style={{ fontSize: "var(--text-2xs)" }}>{deal.owner_name}</span>
    </Link>
  );
}

// Arrastrar nativo (HTML5): sin dependencias. En el celular se usa la vista lista.
export function KanbanBoard({ columns, onMove }: { columns: StageColumn[]; onMove: (dealId: string, stageId: string) => void }) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div style={{ display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px", minHeight: "60vh" }}>
      {columns.map((col) => (
        <section key={col.stage.stage_id} aria-label={col.stage.name}
          onDragOver={(e) => { e.preventDefault(); setOver(col.stage.stage_id); }}
          onDragLeave={() => setOver((o) => (o === col.stage.stage_id ? null : o))}
          onDrop={(e) => {
            e.preventDefault(); setOver(null);
            const id = e.dataTransfer.getData("text/plain");
            if (id) onMove(id, col.stage.stage_id);
          }}
          style={{
            flex: "0 0 260px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px",
            background: over === col.stage.stage_id ? "var(--bg-elevated)" : "var(--bg-base)",
            border: "1px solid var(--border)", borderRadius: "var(--radius-md)",
          }}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ fontSize: "var(--text-sm)", fontWeight: 700 }}>{col.stage.name} <span className="text-muted">({col.deals.length})</span></h2>
            <span style={{ fontSize: "var(--text-xs)", fontVariantNumeric: "tabular-nums" }}>{formatUsd(col.total)}</span>
          </header>
          {col.deals.map((d) => <DealCard key={d.deal_id} deal={d} draggable />)}
          {col.deals.length === 0 && <p className="text-muted" style={{ fontSize: "var(--text-xs)", textAlign: "center", padding: "12px 0" }}>Arrastrá aquí</p>}
        </section>
      ))}
    </div>
  );
}

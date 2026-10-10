"use client";

import { formatUsd, type StageColumn } from "@/app/lib/crm/pipeline";
import { DealCard } from "./KanbanBoard";

// Vista lista (por defecto en el celular): una sección por etapa. Mover de etapa se hace en la ficha.
export function DealList({ columns }: { columns: StageColumn[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {columns.map((col) => (
        <section key={col.stage.stage_id} aria-label={col.stage.name}>
          <h2 style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-sm)", fontWeight: 700, marginBottom: "8px" }}>
            <span>{col.stage.name} <span className="text-muted">({col.deals.length})</span></span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatUsd(col.total)}</span>
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {col.deals.map((d) => <DealCard key={d.deal_id} deal={d} />)}
            {col.deals.length === 0 && <p className="text-muted" style={{ fontSize: "var(--text-xs)" }}>Sin oportunidades.</p>}
          </div>
        </section>
      ))}
    </div>
  );
}

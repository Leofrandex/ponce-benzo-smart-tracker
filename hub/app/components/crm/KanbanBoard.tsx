"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
  type Announcements, type DragEndEvent, type DragMoveEvent, type DragStartEvent, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { formatUsd, type StageColumn } from "@/app/lib/crm/pipeline";
import { KEYBOARD_CODES, columnaVecina, decayTilt, dropTarget, tiltStep } from "@/app/lib/crm/drag";
import { DEAL_TYPE_LABEL, type DealRow } from "@/app/lib/crm/types";

export function DealCard({ deal }: { deal: DealRow }) {
  return (
    <Link href={`/panel/crm/oportunidades/${deal.deal_id}`} className="card crm-card" draggable={false}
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

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

// Teclado: ← → saltan a la columna vecina (por defecto dnd-kit mueve de a 25 px).
const columnJump: KeyboardCoordinateGetter = (event, { currentCoordinates, context }) => {
  if (event.code !== "ArrowRight" && event.code !== "ArrowLeft") return undefined;
  const { collisionRect, droppableRects } = context;
  if (!collisionRect) return undefined;
  event.preventDefault();
  const lefts = Array.from(droppableRects.values()).map((r) => r.left);
  const next = columnaVecina(lefts, collisionRect.left, event.code === "ArrowRight" ? 1 : -1);
  if (next === null) return undefined;
  return { x: currentCoordinates.x + (next + 8 - collisionRect.left), y: currentCoordinates.y };
};

function DraggableCard({ deal, landed }: { deal: DealRow; landed: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: deal.deal_id });
  // Mientras se arrastra queda el hueco punteado en el origen (la tarjeta viaja en el DragOverlay).
  return (
    <div ref={(n) => { setNodeRef(n); setActivatorNodeRef(n); }} {...listeners} {...attributes} aria-label={`Mover ${deal.title}`}
      className={`crm-drag-wrap${isDragging ? " is-hole" : ""}${landed ? " crm-card-landed" : ""}`}>
      <DealCard deal={deal} />
    </div>
  );
}

function Column({ col, readOnly, children }: { col: StageColumn; readOnly: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.stage.stage_id });
  return (
    <section ref={setNodeRef} aria-label={col.stage.name} className={`crm-col crm-col-${col.stage.kind}${isOver ? " is-over" : ""}`}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h2 style={{ fontSize: "var(--text-sm)", fontWeight: 700 }}>{col.stage.name} <span className="text-muted">({col.deals.length})</span></h2>
        <span style={{ fontSize: "var(--text-xs)", fontVariantNumeric: "tabular-nums" }}>{formatUsd(col.total)}</span>
      </header>
      {children}
      {col.deals.length === 0 && <p className="text-muted" style={{ fontSize: "var(--text-xs)", textAlign: "center", padding: "12px 0" }}>{readOnly ? "Sin oportunidades" : "Arrastra aquí"}</p>}
    </section>
  );
}

// Arrastre con dnd-kit: ratón, dedo (mantener 200 ms) y teclado. En el celular se usa la vista lista.
// readOnly (Ventas en Lectura): las tarjetas son solo enlaces, sin arrastre.
// editable(deal): solo las tarjetas que devuelven true se arrastran (dueno o administrador).
export function KanbanBoard({ columns, onMove, readOnly = false, editable }: {
  columns: StageColumn[]; onMove: (dealId: string, stageId: string) => void; readOnly?: boolean;
  editable?: (deal: DealRow) => boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),  // un clic sigue abriendo la ficha
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnJump, keyboardCodes: KEYBOARD_CODES }),
  );
  const byId = useMemo(() => new Map(columns.flatMap((c) => c.deals).map((d) => [d.deal_id, d])), [columns]);
  const stageName = useMemo(() => new Map(columns.map((c) => [c.stage.stage_id, c.stage.name])), [columns]);

  const [active, setActive] = useState<DealRow | null>(null);
  const [tilt, setTilt] = useState(0);
  const [landed, setLanded] = useState<string | null>(null);
  const lastX = useRef(0);

  // Quieta, la tarjeta se endereza sola.
  useEffect(() => {
    if (!active || reduced) return;
    const t = setInterval(() => setTilt((r) => decayTilt(r)), 40);
    return () => clearInterval(t);
  }, [active, reduced]);

  function onDragStart(e: DragStartEvent) {
    setActive(byId.get(String(e.active.id)) ?? null);
    lastX.current = 0;
    setTilt(0);
  }
  function onDragMove(e: DragMoveEvent) {
    if (reduced) return;
    const vx = e.delta.x - lastX.current;
    lastX.current = e.delta.x;
    setTilt((r) => tiltStep(r, vx));
  }
  function onDragEnd(e: DragEndEvent) {
    const id = String(e.active.id);
    setActive(null);
    setTilt(0);
    const target = dropTarget(byId.get(id)?.stage_id, e.over ? String(e.over.id) : null);
    if (target) onMove(id, target);
    if (!reduced) {
      setLanded(id);
      setTimeout(() => setLanded((x) => (x === id ? null : x)), 400);
    }
  }

  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Tomaste ${byId.get(String(a.id))?.title ?? "la oportunidad"}.`,
    onDragOver: ({ over }) => (over ? `Sobre la etapa ${stageName.get(String(over.id))}.` : "Fuera de las etapas."),
    onDragEnd: ({ over }) => (over ? `Soltaste en ${stageName.get(String(over.id))}.` : "Soltaste fuera; no se movió."),
    onDragCancel: () => "Cancelado; la oportunidad volvió a su lugar.",
  };

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd}
      onDragCancel={() => { setActive(null); setTilt(0); }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "Para mover una oportunidad presiona espacio, usa las flechas para cambiar de etapa y espacio para soltar. Esc cancela." },
      }}>
      <div style={{ display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px", minHeight: "60vh" }}>
        {columns.map((col) => (
          <Column key={col.stage.stage_id} col={col} readOnly={readOnly}>
            {col.deals.map((d) => readOnly || (editable && !editable(d))
              ? <DealCard key={d.deal_id} deal={d} />
              : <DraggableCard key={d.deal_id} deal={d} landed={landed === d.deal_id} />)}
          </Column>
        ))}
      </div>
      <DragOverlay dropAnimation={reduced ? null : { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }}>
        {active && (
          <div className="crm-card-lift" style={reduced ? undefined : { transform: `rotate(${tilt}deg) scale(1.04)` }}>
            <DealCard deal={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

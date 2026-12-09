"use client";

import { useEffect, useState } from "react";
import { DndContext, KeyboardCode, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { FilaOrdenable } from "./FilaOrdenable";
import { nombreValido } from "@/app/lib/crm/etapas";
import { addLostReason, renameLostReason, reorderLostReasons, setLostReasonActive } from "@/app/lib/crm/mutations";
import type { MotivoEditor } from "@/app/lib/crm/queries";

const ERR_NOMBRE = { vacio: "Escribe un nombre.", repetido: "Ya existe un motivo con ese nombre." };

export default function EditorMotivos({ motivos, onRecargar }: { motivos: MotivoEditor[]; onRecargar: () => Promise<unknown> }) {
  const [lista, setLista] = useState(motivos);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setLista(motivos); }, [motivos]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: [KeyboardCode.Space], cancel: [KeyboardCode.Esc], end: [KeyboardCode.Space, KeyboardCode.Tab] },
    }),
  );
  const nombres = lista.map((m) => m.name);
  const setErr = (k: string, v: string | null) => setErrores((e) => { const n = { ...e }; if (v) n[k] = v; else delete n[k]; return n; });

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const previa = lista;
    const from = lista.findIndex((m) => m.lost_reason_id === active.id);
    const to = lista.findIndex((m) => m.lost_reason_id === over.id);
    const siguiente = arrayMove(lista, from, to);
    setLista(siguiente);
    const { error } = await reorderLostReasons(siguiente.map((m) => m.lost_reason_id));
    if (error) { setLista(previa); setErr("__lista", error); }
    else setErr("__lista", null);
    await onRecargar();
  }

  async function renombrar(m: MotivoEditor) {
    const raw = borrador[m.lost_reason_id];
    if (raw === undefined) return;
    const limpiar = () => setBorrador((b) => { const n = { ...b }; delete n[m.lost_reason_id]; return n; });
    if (raw.trim() === m.name) { limpiar(); return; }
    const v = nombreValido(raw, nombres, m.name);
    if (v) { setErr(m.lost_reason_id, ERR_NOMBRE[v]); return; }
    const { error } = await renameLostReason(m.lost_reason_id, raw);
    if (error) { setErr(m.lost_reason_id, error); return; }
    setErr(m.lost_reason_id, null); limpiar();
    await onRecargar();
  }

  async function alternar(m: MotivoEditor) {
    const { error } = await setLostReasonActive(m.lost_reason_id, !m.active);
    setErr(m.lost_reason_id, error);
    await onRecargar();
  }

  async function agregar() {
    if (nuevo === null) return;
    const v = nombreValido(nuevo, nombres);
    if (v) { setErr("__nuevo", ERR_NOMBRE[v]); return; }
    setOcupado(true);
    const { error } = await addLostReason(nuevo, Math.max(0, ...lista.map((m) => m.position)) + 1);
    setOcupado(false);
    if (error) { setErr("__nuevo", error); return; }
    setNuevo(null); setErr("__nuevo", null);
    await onRecargar();
  }

  return (
    <section aria-labelledby="motivos-titulo" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div className="page-head">
        <h2 id="motivos-titulo" style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Motivos de pérdida</h2>
        <button type="button" className="btn-crear" onClick={() => setNuevo("")} disabled={nuevo !== null}>+ Motivo</button>
      </div>
      {errores.__lista && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{errores.__lista}</p>}
      <div className="card" style={{ padding: 0 }}>
        {nuevo !== null && (
          <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input className="cfg-inline-input" style={{ borderColor: "var(--border)" }} autoFocus value={nuevo} placeholder="Nombre del motivo"
                aria-label="Nombre del motivo nuevo" disabled={ocupado} onChange={(e) => setNuevo(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") agregar(); if (e.key === "Escape") setNuevo(null); }} />
              <button type="button" className="btn-crear" onClick={agregar} disabled={ocupado}>Agregar</button>
              <button type="button" className="btn btn-secondary" onClick={() => setNuevo(null)} disabled={ocupado}>Cancelar</button>
            </div>
            {errores.__nuevo && <div role="alert" style={{ marginTop: "4px", fontSize: "var(--text-xs)", color: "var(--danger)" }}>{errores.__nuevo}</div>}
          </div>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={lista.map((m) => m.lost_reason_id)} strategy={verticalListSortingStrategy}>
            <ul style={{ margin: 0, padding: 0 }}>
              {lista.map((m) => (
                <FilaOrdenable key={m.lost_reason_id} id={m.lost_reason_id} etiqueta={m.name}>
                  <div style={{ flex: 1, minWidth: 0, opacity: m.active ? 1 : 0.6 }}>
                    <input className="cfg-inline-input" aria-label={`Nombre del motivo ${m.name}`} value={borrador[m.lost_reason_id] ?? m.name}
                      onChange={(e) => setBorrador((b) => ({ ...b, [m.lost_reason_id]: e.target.value }))}
                      onBlur={() => renombrar(m)}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                    {errores[m.lost_reason_id] && <div role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--danger)", paddingLeft: "10px" }}>{errores[m.lost_reason_id]}</div>}
                  </div>
                  <span className="text-muted text-sm" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {m.active ? "" : "inactivo · "}{m.usos} {m.usos === 1 ? "uso" : "usos"}
                  </span>
                  <button type="button" className="btn btn-secondary" onClick={() => alternar(m)}>{m.active ? "Desactivar" : "Reactivar"}</button>
                </FilaOrdenable>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        {lista.length === 0 && <p className="text-muted text-sm" style={{ padding: "14px" }}>Todavía no hay motivos de pérdida.</p>}
      </div>
      <p className="text-muted text-sm">Un motivo inactivo deja de ofrecerse al marcar un negocio como perdido; los negocios que ya lo usan lo siguen mostrando.</p>
    </section>
  );
}

"use client";

import { useEffect, useId, useState } from "react";
import { Select } from "@/app/components/ui/Select";
import type { LostReason } from "@/app/lib/crm/types";

// Ganado pide nota (contrato o justificación); Perdido pide motivo.
// La base exige lo mismo: esto solo evita el viaje de ida y vuelta.
export function CloseDealModal({ open, kind, reasons, onCancel, onConfirm }: {
  open: boolean;
  kind: "won" | "lost";
  reasons: LostReason[];
  onCancel: () => void;
  onConfirm: (extra: { won_note?: string; lost_reason_id?: string }) => Promise<string | null>;
}) {
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const noteId = useId();

  useEffect(() => { if (open) { setNote(""); setReason(""); setError(null); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirm = async () => {
    if (kind === "won" && !note.trim()) { setError("Escribe la nota de cierre."); return; }
    if (kind === "lost" && !reason) { setError("Elige un motivo."); return; }
    setSaving(true);
    const err = await onConfirm(kind === "won" ? { won_note: note.trim() } : { lost_reason_id: reason });
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="close-deal-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <h2 id="close-deal-title" className="modal-title">{kind === "won" ? "Marcar como ganada" : "Marcar como perdida"}</h2>
        {kind === "won" ? (
          <div>
            <label htmlFor={noteId} className="form-label">Nota de cierre *</label>
            <textarea id={noteId} className="form-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="Contrato firmado, orden de compra, acuerdo…" style={{ width: "100%", resize: "vertical" }} autoFocus />
          </div>
        ) : (
          <Select label="Motivo *" value={reason} placeholder="Elige un motivo"
            options={reasons.map((r) => ({ value: r.lost_reason_id, label: r.name }))} onChange={setReason} />
        )}
        {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={confirm} disabled={saving}>
            {saving ? "Guardando…" : kind === "won" ? "Marcar ganada" : "Marcar perdida"}
          </button>
        </div>
      </div>
    </div>
  );
}

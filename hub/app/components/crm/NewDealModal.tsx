"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Select } from "@/app/components/ui/Select";
import { DatePicker } from "@/app/components/ui/DatePicker";
import { createDeal } from "@/app/lib/crm/mutations";
import { DEAL_TYPES, DEAL_TYPE_LABEL, type CrmClient, type CrmUser, type DealType, type Stage } from "@/app/lib/crm/types";

export function NewDealModal({ open, stages, clients, users, canPickOwner, myId, initialClientId, onClose, onCreated, onNewClient }: {
  open: boolean; stages: Stage[]; clients: CrmClient[]; users: CrmUser[]; canPickOwner: boolean; myId: string;
  initialClientId?: string; onClose: () => void; onCreated: (dealId: string) => void; onNewClient: () => void;
}) {
  const openStages = stages.filter((s) => s.kind === "open").sort((a, b) => a.position - b.position);
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [type, setType] = useState<DealType | "">("");
  const [amount, setAmount] = useState("");
  const [close, setClose] = useState("");
  const [owner, setOwner] = useState(myId);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const titleId = useId(); const amountId = useId(); const closeId = useId();

  // Se limpia solo al abrir. Crear un cliente con el modal abierto cambia initialClientId:
  // eso elige el cliente nuevo sin borrar lo que ya se escribió.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setTitle(""); setClientId(initialClientId ?? ""); setType(""); setAmount(""); setClose(""); setOwner(myId); setError(null);
    }
    wasOpen.current = open;
  }, [open, initialClientId, myId]);
  useEffect(() => { if (open && initialClientId) setClientId(initialClientId); }, [open, initialClientId]);

  if (!open) return null;

  const save = async () => {
    const n = Number(amount.replace(",", "."));
    if (!title.trim()) return setError("Escribí un nombre para la oportunidad.");
    if (!clientId) return setError("Elegí el cliente.");
    if (!type) return setError("Elegí el tipo de negocio.");
    if (!Number.isFinite(n) || n < 0) return setError("El monto debe ser un número positivo.");
    if (!openStages[0]) return setError("El pipeline no tiene etapas abiertas.");
    setSaving(true);
    const { error: err, dealId } = await createDeal({
      title, client_id: clientId, owner_user_id: owner, stage_id: openStages[0].stage_id,
      amount: n, expected_close_date: close || null, deal_type: type,
    });
    setSaving(false);
    if (err) return setError(err);
    onCreated(dealId!);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="new-deal-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <h2 id="new-deal-title" className="modal-title">Nueva oportunidad</h2>
        <div>
          <label htmlFor={titleId} className="form-label">Nombre *</label>
          <input id={titleId} className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: Línea de vitaminas en Farmatodo" autoFocus />
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <Select label="Cliente *" value={clientId} placeholder="Elegí un cliente" onChange={setClientId}
              options={clients.map((c) => ({ value: c.client_id, label: c.status === "prospecto" ? `${c.name} (prospecto)` : c.name }))} />
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onNewClient}>+ Cliente nuevo</button>
        </div>
        <Select label="Tipo de negocio *" value={type} placeholder="Elegí el tipo" onChange={(v) => setType(v as DealType)}
          options={DEAL_TYPES.map((t) => ({ value: t, label: DEAL_TYPE_LABEL[t] }))} />
        <div style={{ display: "flex", gap: "8px" }}>
          <div style={{ flex: 1 }}>
            <label htmlFor={amountId} className="form-label">Monto (USD)</label>
            <input id={amountId} className="form-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>
          <div style={{ flex: 1 }}>
            <label htmlFor={closeId} className="form-label">Cierre esperado</label>
            <DatePicker id={closeId} variant="form" value={close} onChange={setClose} clearable />
          </div>
        </div>
        {canPickOwner && (
          <Select label="Vendedor" value={owner} placeholder="Yo" onChange={(v) => setOwner(v || myId)}
            options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
        )}
        {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Creando…" : "Crear"}</button>
        </div>
      </div>
    </div>
  );
}

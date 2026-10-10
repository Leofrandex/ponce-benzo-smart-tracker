"use client";

import { useEffect, useId, useState } from "react";
import { searchClients } from "@/app/lib/crm/queries";
import { createCrmClient } from "@/app/lib/crm/mutations";
import { normalizeText } from "@/app/lib/queries/taskFilters";
import { Select } from "@/app/components/ui/Select";
import type { ClientSearchHit } from "@/app/lib/crm/types";

const CHANNELS = ["drogueria", "farmacia", "supermercado", "autoservicio", "mayorista", "otro"];

// Regla 6 del spec: antes de crear se busca; si existe, se avisa quién lo atiende.
export function NewClientModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (clientId: string) => void }) {
  const [name, setName] = useState("");
  const [rif, setRif] = useState("");
  const [channel, setChannel] = useState("");
  const [hits, setHits] = useState<ClientSearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  const rifId = useId();

  useEffect(() => { if (open) { setName(""); setRif(""); setChannel(""); setHits([]); setError(null); } }, [open]);

  // Busca mientras escribe (nombre o RIF), con un respiro de 250 ms.
  useEffect(() => {
    const q = rif.trim().length >= 2 ? rif : name;
    const t = setTimeout(() => { searchClients(q).then(setHits).catch(() => setHits([])); }, 250);
    return () => clearTimeout(t);
  }, [name, rif]);

  if (!open) return null;
  const exact = hits.find((h) => normalizeText(h.name) === normalizeText(name));

  const save = async () => {
    setSaving(true);
    const { error: err, clientId } = await createCrmClient(name, rif, channel);
    setSaving(false);
    if (err) { setError(err); return; }
    onCreated(clientId!);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="new-client-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <h2 id="new-client-title" className="modal-title">Cliente nuevo (prospecto)</h2>
        <div>
          <label htmlFor={nameId} className="form-label">Nombre *</label>
          <input id={nameId} className="form-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div>
          <label htmlFor={rifId} className="form-label">RIF</label>
          <input id={rifId} className="form-input" value={rif} onChange={(e) => setRif(e.target.value)} placeholder="J-12345678-9" />
        </div>
        <Select label="Canal" value={channel} placeholder="Sin canal" onChange={setChannel}
          options={CHANNELS.map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))} />
        {hits.length > 0 && (
          <div role="status" className="card" style={{ padding: "10px 12px", fontSize: "var(--text-sm)" }}>
            <p style={{ fontWeight: 600, marginBottom: "6px" }}>Ya existen clientes parecidos:</p>
            <ul style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {hits.slice(0, 5).map((h) => (
                <li key={h.client_id}>
                  {h.es_mio ? <a href={`/panel/crm/clientes/${h.client_id}`}>{h.name}</a> : h.name}
                  <span className="text-muted"> — {h.atendido_por ? `lo atiende ${h.atendido_por}` : "sin vendedor"}{h.es_mio ? " (tuyo)" : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving || !name.trim() || !!exact}>
            {saving ? "Creando…" : exact ? "Ya existe" : "Crear prospecto"}
          </button>
        </div>
      </div>
    </div>
  );
}

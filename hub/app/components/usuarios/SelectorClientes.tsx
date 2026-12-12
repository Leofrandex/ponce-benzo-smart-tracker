"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/app/components/ui/Checkbox";
import { normalizeText } from "@/app/lib/queries/taskFilters";
import type { ClienteOpcion } from "@/app/lib/queries/usuarios";

// Lista con buscador y casillas. Lee y escribe la misma client_assignments que "Vendedores por cadena".
export function SelectorClientes({ clientes, value, onChange, disabled }: {
  clientes: ClienteOpcion[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const sel = useMemo(() => new Set(value), [value]);
  const visibles = useMemo(() => {
    const n = normalizeText(q);
    return n ? clientes.filter((c) => normalizeText(c.name).includes(n)) : clientes;
  }, [clientes, q]);

  const toggle = (id: string, on: boolean) => onChange(on ? [...value, id] : value.filter((x) => x !== id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px", opacity: disabled ? 0.5 : 1 }}>
      <input className="form-input" type="search" placeholder="Buscar cliente…" aria-label="Buscar cliente" value={q}
        disabled={disabled} onChange={(e) => setQ(e.target.value)} />
      <div className="text-xs text-muted" role="status">{value.length} de {clientes.length} seleccionados</div>
      <div style={{ maxHeight: "220px", overflowY: "auto", border: "1px solid var(--border)", borderRadius: "var(--radius-md)" }}>
        {visibles.length === 0 && <div className="text-sm text-muted" style={{ padding: "10px 12px" }}>Sin resultados.</div>}
        {visibles.map((c) => (
          <label key={c.client_id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "7px 12px", fontSize: "var(--text-sm)", cursor: disabled ? "default" : "pointer" }}>
            <Checkbox checked={sel.has(c.client_id)} disabled={disabled} label={c.name} onChange={(on) => toggle(c.client_id, on)} />
            <span>{c.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Select } from "@/app/components/ui/Select";
import { errorHumano } from "@/app/lib/usuarios/errores";
import { reasignarNegocios } from "@/app/lib/queries/usuarios";

export interface Candidato { id: string; name: string }

// §6.3: antes de desactivar o quitar Ventas, los negocios abiertos pasan a otra persona.
export function ReasignarNegocios({ desde, cantidad, candidatos, onHecho }: {
  desde: string;
  cantidad: number;
  candidatos: Candidato[];
  onHecho: () => void | Promise<void>;
}) {
  const [destino, setDestino] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reasignar() {
    setBusy(true); setError(null);
    const { error: e } = await reasignarNegocios(desde, destino);
    if (e) { setError(errorHumano(e)); setBusy(false); return; }
    await onHecho();
    setBusy(false);
  }

  return (
    <div className="card" style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "10px", borderColor: "var(--warning)" }}>
      <p className="text-sm" style={{ fontWeight: 600 }}>
        Tiene {cantidad} {cantidad === 1 ? "negocio abierto" : "negocios abiertos"}. ¿A quién se los pasamos?
      </p>
      <Select label="Pasar negocios a" value={destino} placeholder="Elige una persona" onChange={setDestino}
        options={candidatos.map((c) => ({ value: c.id, label: c.name }))} disabled={busy} />
      {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={!destino || busy} onClick={reasignar}>
          {busy ? "Reasignando…" : "Reasignar"}
        </button>
      </div>
    </div>
  );
}

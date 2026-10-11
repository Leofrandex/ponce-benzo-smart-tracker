"use client";

import { useId, useState } from "react";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchDealActivities } from "@/app/lib/crm/queries";
import { addActivity, setActivityDone } from "@/app/lib/crm/mutations";
import { ACTIVITY_LABEL, type ActivityType } from "@/app/lib/crm/types";
import Segmented from "@/app/components/ui/Segmented";
import { DatePicker } from "@/app/components/ui/DatePicker";
import { Checkbox } from "@/app/components/ui/Checkbox";
import SectionError from "@/app/components/ui/SectionError";

const TYPES = Object.keys(ACTIVITY_LABEL) as ActivityType[];

export function ActivitiesPanel({ dealId, readOnly }: { dealId: string; readOnly: boolean }) {
  const { data, error, refetch } = useSupabaseQuery(() => fetchDealActivities(dealId), [dealId], "deal:activities");
  const [type, setType] = useState<ActivityType>("nota");
  const [body, setBody] = useState("");
  const [due, setDue] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const bodyId = useId(); const dueId = useId();

  const save = async () => {
    if (!body.trim()) return;
    setSaving(true); setSaveError(null);
    const { error: e } = await addActivity(dealId, { type, body, due_date: type === "recordatorio" && due ? due : null });
    setSaving(false);
    if (e) return setSaveError(e);
    setBody(""); setDue(""); refetch();
  };

  if (error) return <SectionError what="las actividades" detail={error} compact onRetry={refetch} />;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <h2 className="section-title">Actividades</h2>
      {!readOnly && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px" }}>
          <Segmented ariaLabel="Tipo de actividad" value={type} onChange={setType} options={TYPES.map((t) => ({ value: t, label: ACTIVITY_LABEL[t] }))} />
          <label htmlFor={bodyId} className="sr-only">Detalle</label>
          <textarea id={bodyId} className="form-input" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Qué pasó o qué hay que hacer" style={{ resize: "vertical" }} />
          {type === "recordatorio" && (
            <div>
              <label htmlFor={dueId} className="form-label">Fecha</label>
              <DatePicker id={dueId} variant="form" value={due} onChange={setDue} clearable />
            </div>
          )}
          {saveError && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{saveError}</p>}
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || !body.trim()} style={{ alignSelf: "flex-end" }}>
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      )}
      <ul style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {(data ?? []).map((a) => (
          <li key={a.activity_id} className="card" style={{ padding: "10px 12px", display: "flex", gap: "10px", alignItems: "flex-start" }}>
            {a.type === "recordatorio" && (
              <span style={{ marginTop: "2px" }}>
                <Checkbox checked={a.done} label="Hecho" disabled={readOnly}
                  onChange={(next) => setActivityDone(a.activity_id, next).then(() => refetch())} />
              </span>
            )}
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: "var(--text-sm)", textDecoration: a.done ? "line-through" : undefined }}>{a.body}</p>
              <p className="text-muted" style={{ fontSize: "var(--text-2xs)" }}>
                {ACTIVITY_LABEL[a.type]}{a.due_date ? ` · para el ${a.due_date}` : ""} · {a.author_name} · {a.created_at.slice(0, 10)}
              </p>
            </div>
          </li>
        ))}
        {(data ?? []).length === 0 && <li className="text-muted text-sm">Sin actividades todavía.</li>}
      </ul>
    </section>
  );
}

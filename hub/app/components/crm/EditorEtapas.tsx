"use client";

import { useEffect, useState } from "react";
import {
  DndContext, KeyboardCode, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Select } from "@/app/components/ui/Select";
import { FilaOrdenable } from "./FilaOrdenable";
import { aplicarOrden, idsAbiertas, nombreValido } from "@/app/lib/crm/etapas";
import { addStage, archiveStage, renameStage, reorderStages } from "@/app/lib/crm/mutations";
import type { EtapaEditor } from "@/app/lib/crm/queries";
import { errorHumano } from "@/app/lib/usuarios/errores";

const PIPELINE_CAMBIO = errorHumano("orden_invalido");
const ERR_NOMBRE = { vacio: "Escribe un nombre.", repetido: "Ya existe una etapa con ese nombre." };

export default function EditorEtapas({ etapas, onRecargar }: { etapas: EtapaEditor[]; onRecargar: () => Promise<unknown> }) {
  const [lista, setLista] = useState(etapas);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [nueva, setNueva] = useState<string | null>(null);
  const [archivando, setArchivando] = useState<EtapaEditor | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setLista(etapas); }, [etapas]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: [KeyboardCode.Space], cancel: [KeyboardCode.Esc], end: [KeyboardCode.Space, KeyboardCode.Tab] },
    }),
  );
  const abiertas = lista.filter((s) => s.kind === "open");
  const fijas = lista.filter((s) => s.kind !== "open");
  const nombres = lista.map((s) => s.name);

  async function recargarConAviso(msg: string) {
    setAviso(msg);
    await onRecargar();
  }

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = lista.findIndex((s) => s.stage_id === active.id);
    const to = lista.findIndex((s) => s.stage_id === over.id);
    const previa = lista;
    const siguiente = aplicarOrden(lista, from, to);
    setAviso(null);
    setLista(siguiente); // optimista
    const { error } = await reorderStages(idsAbiertas(siguiente));
    if (error) { setLista(previa); await recargarConAviso(error); }
    else await onRecargar();
  }

  async function renombrar(s: EtapaEditor) {
    const raw = borrador[s.stage_id];
    if (raw === undefined) return;
    const limpiar = () => setBorrador((b) => { const n = { ...b }; delete n[s.stage_id]; return n; });
    if (raw.trim() === s.name) { limpiar(); return; }
    const v = nombreValido(raw, nombres, s.name);
    if (v) { setErrores((e) => ({ ...e, [s.stage_id]: ERR_NOMBRE[v] })); return; }
    setErrores((e) => { const n = { ...e }; delete n[s.stage_id]; return n; });
    const { error } = await renameStage(s.stage_id, raw);
    if (error) { setErrores((e) => ({ ...e, [s.stage_id]: error })); return; }
    limpiar();
    await onRecargar();
  }

  async function agregar() {
    if (nueva === null) return;
    const v = nombreValido(nueva, nombres);
    if (v) { setErrores((e) => ({ ...e, __nueva: ERR_NOMBRE[v] })); return; }
    setOcupado(true);
    const { error } = await addStage(lista[0]?.pipeline_id ?? "", nueva, idsAbiertas(lista));
    setOcupado(false);
    if (error) {
      if (error === PIPELINE_CAMBIO) await recargarConAviso(error);
      else setErrores((e) => ({ ...e, __nueva: error }));
      return;
    }
    setNueva(null);
    setErrores((e) => { const n = { ...e }; delete n.__nueva; return n; });
    await onRecargar();
  }

  return (
    <section aria-labelledby="etapas-titulo" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div className="page-head">
        <h2 id="etapas-titulo" style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Etapas del pipeline</h2>
        <button type="button" className="btn-crear" onClick={() => setNueva("")} disabled={nueva !== null}>+ Etapa</button>
      </div>
      {aviso && <p role="status" style={{ color: "var(--warning, var(--text-secondary))", fontSize: "var(--text-sm)" }}>{aviso}</p>}
      <div className="card" style={{ padding: 0 }}>
        {nueva !== null && (
          <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input className="cfg-inline-input" style={{ borderColor: "var(--border)" }} autoFocus value={nueva} placeholder="Nombre de la etapa"
                aria-label="Nombre de la etapa nueva" disabled={ocupado} onChange={(e) => setNueva(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") agregar(); if (e.key === "Escape") setNueva(null); }} />
              <button type="button" className="btn-crear" onClick={agregar} disabled={ocupado}>Agregar</button>
              <button type="button" className="btn btn-secondary" onClick={() => setNueva(null)} disabled={ocupado}>Cancelar</button>
            </div>
            {errores.__nueva && <div role="alert" style={{ marginTop: "4px", fontSize: "var(--text-xs)", color: "var(--danger)" }}>{errores.__nueva}</div>}
          </div>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={abiertas.map((s) => s.stage_id)} strategy={verticalListSortingStrategy}>
            <ul style={{ margin: 0, padding: 0 }}>
              {abiertas.map((s) => (
                <FilaOrdenable key={s.stage_id} id={s.stage_id} etiqueta={s.name}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <input className="cfg-inline-input" aria-label={`Nombre de la etapa ${s.name}`} value={borrador[s.stage_id] ?? s.name}
                      onChange={(e) => setBorrador((b) => ({ ...b, [s.stage_id]: e.target.value }))}
                      onBlur={() => renombrar(s)}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                    {errores[s.stage_id] && <div role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--danger)", paddingLeft: "10px" }}>{errores[s.stage_id]}</div>}
                  </div>
                  <span className="text-muted text-sm" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {s.negocios} {s.negocios === 1 ? "negocio" : "negocios"}
                  </span>
                  <button type="button" className="btn btn-secondary" disabled={abiertas.length <= 1}
                    title={abiertas.length <= 1 ? "Tiene que quedar al menos una etapa abierta" : undefined}
                    onClick={() => setArchivando(s)}>Archivar</button>
                </FilaOrdenable>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        {fijas.map((s) => (
          <div key={s.stage_id} style={{ display: "flex", gap: "8px", padding: "10px 12px 10px 44px", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
            {s.name} <span className="text-muted">(fija)</span>
          </div>
        ))}
      </div>
      <DialogoArchivar etapa={archivando} destinos={abiertas.filter((s) => s.stage_id !== archivando?.stage_id)}
        onCancel={() => setArchivando(null)}
        onConfirm={async (destino) => {
          if (!archivando) return null;
          const { error } = await archiveStage(archivando.stage_id, destino);
          if (error) {
            if (error === PIPELINE_CAMBIO) { setArchivando(null); await recargarConAviso(error); return null; }
            return error;
          }
          setArchivando(null);
          await onRecargar();
          return null;
        }} />
    </section>
  );
}

function DialogoArchivar({ etapa, destinos, onCancel, onConfirm }: {
  etapa: EtapaEditor | null; destinos: EtapaEditor[]; onCancel: () => void; onConfirm: (destino: string | null) => Promise<string | null>;
}) {
  const [destino, setDestino] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const abierto = etapa !== null;
  useEffect(() => { if (abierto) { setDestino(""); setError(null); } }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [abierto, onCancel]);
  if (!etapa) return null;
  const n = etapa.negocios;

  const confirmar = async () => {
    if (n > 0 && !destino) { setError("Elige a qué etapa pasar los negocios."); return; }
    setSaving(true);
    const err = await onConfirm(n > 0 ? destino : null);
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="archivar-etapa-titulo" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <h2 id="archivar-etapa-titulo" className="modal-title">Archivar {etapa.name}</h2>
        {n > 0 ? (
          <>
            <p style={{ fontSize: "var(--text-sm)" }}>
              {etapa.name} tiene {n} {n === 1 ? "negocio abierto" : "negocios abiertos"}. ¿A qué etapa los pasamos?
            </p>
            <Select label="Etapa de destino *" value={destino} placeholder="Elige una etapa"
              options={destinos.map((d) => ({ value: d.stage_id, label: d.name }))} onChange={setDestino} />
          </>
        ) : (
          <p style={{ fontSize: "var(--text-sm)" }}>¿Archivar {etapa.name}? Dejará de aparecer en el tablero; el historial de los negocios la sigue nombrando.</p>
        )}
        {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={confirmar} disabled={saving}>
            {saving ? "Archivando…" : n > 0 ? "Mover y archivar" : "Archivar"}
          </button>
        </div>
      </div>
    </div>
  );
}

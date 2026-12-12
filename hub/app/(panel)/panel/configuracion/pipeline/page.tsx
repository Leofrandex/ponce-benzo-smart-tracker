"use client";

import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchEtapasEditor, fetchMotivosEditor } from "@/app/lib/crm/queries";
import EditorEtapas from "@/app/components/crm/EditorEtapas";
import EditorMotivos from "@/app/components/crm/EditorMotivos";
import { ConfigTableSkeleton } from "@/app/components/ui/Skeleton";

// El layout ya deja pasar solo a administradores.
export default function PipelinePage() {
  const qE = useSupabaseQuery(fetchEtapasEditor, [], "pipeline:etapas");
  const qM = useSupabaseQuery(fetchMotivosEditor, [], "pipeline:motivos");
  const error = qE.error ?? qM.error;
  if (error) return <div className="empty-state"><div className="empty-title">Error al cargar</div><div className="empty-desc">{error}</div></div>;
  if (!qE.data || !qM.data) return <ConfigTableSkeleton label="Cargando el pipeline…" />;
  return (
    <>
      <EditorEtapas etapas={qE.data} onRecargar={qE.refetch} />
      <EditorMotivos motivos={qM.data} onRecargar={qM.refetch} />
    </>
  );
}

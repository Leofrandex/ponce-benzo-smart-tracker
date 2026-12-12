"use client";

import Link from "next/link";
import { Building2, Plus, SquareKanban } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit, canView } from "@/app/lib/permissions";
import { firstName } from "@/app/lib/nav";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchDeals } from "@/app/lib/crm/queries";
import { dealsQueCierran, formatUsd } from "@/app/lib/crm/pipeline";
import { fetchCumpleanos } from "@/app/lib/queries/dashboard";
import { iso } from "@/app/components/dashboard/TimePeriodSelector";
import Cumpleanos from "@/app/components/dashboard/Cumpleanos";
import SectionError from "@/app/components/ui/SectionError";
import { SkeletonList } from "@/app/components/ui/Skeleton";

// Bienvenida de Inicio (Spec Navegación §6): saludo, lo de hoy y accesos rápidos.
export default function Bienvenida() {
  // Las tarjetas y accesos de un área en Sin acceso no aparecen.
  const { profile, perms } = useAuth();
  const ventas = canView(perms, "ventas");
  const cartera = canView(perms, "cartera");
  const qDeals = useSupabaseQuery(fetchDeals, [], "crm:deals");
  const qCumples = useSupabaseQuery(() => fetchCumpleanos(7), [], "dash:cumples");
  const cierran = dealsQueCierran(qDeals.data ?? [], profile?.id ?? "", iso(new Date()), 7);
  const fecha = new Date().toLocaleDateString("es-VE", { weekday: "long", day: "numeric", month: "long" });
  const nombre = firstName(profile?.full_name);

  return (
    <section aria-labelledby="bienvenida-titulo" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div>
        <h1 id="bienvenida-titulo" style={{ fontSize: "var(--text-xl)", fontWeight: 600, letterSpacing: "var(--tracking-tight)" }}>
          {nombre ? `Hola, ${nombre}` : "Hola"}
        </h1>
        <p className="text-muted text-sm" style={{ marginTop: "4px" }}>{fecha.charAt(0).toUpperCase() + fecha.slice(1)}</p>
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {canEdit(perms, "ventas") && <Link href="/panel/crm?nueva=1" className="btn btn-primary"><Plus size={16} /> Oportunidad</Link>}
        {ventas && <Link href="/panel/crm" className="btn btn-secondary"><SquareKanban size={16} /> Ver pipeline</Link>}
        {cartera && <Link href="/panel/clientes" className="btn btn-secondary"><Building2 size={16} /> Ver clientes</Link>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px", alignItems: "start" }}>
        {ventas && (
          <div className="card" style={{ padding: "16px" }}>
            <h2 style={{ fontSize: "14px", fontWeight: 600, marginBottom: "8px" }}>Tus oportunidades que cierran esta semana</h2>
            {qDeals.error ? (
              <SectionError what="tus oportunidades" detail={qDeals.error} onRetry={qDeals.refetch} compact />
            ) : !qDeals.data ? (
              <SkeletonList rows={3} />
            ) : cierran.length === 0 ? (
              <p className="text-muted text-sm">Ninguna cierra en los próximos 7 días.</p>
            ) : (
              <ul style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "var(--text-sm)" }}>
                {cierran.map((d) => (
                  <li key={d.deal_id}>
                    <Link href={`/panel/crm/oportunidades/${d.deal_id}`} style={{ fontWeight: 600 }}>{d.title}</Link>{" "}
                    <span className="text-muted">· {d.client_name} · {formatUsd(d.amount)} · {d.expected_close_date}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {cartera && <Cumpleanos rows={qCumples.data} error={qCumples.error} onRetry={qCumples.refetch} />}
      </div>
    </section>
  );
}

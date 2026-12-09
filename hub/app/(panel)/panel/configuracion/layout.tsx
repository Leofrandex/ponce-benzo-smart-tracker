"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/app/lib/auth-context";
import { isAdmin } from "@/app/lib/permissions";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { PROPOSALS_CHANGED_EVENT } from "@/app/lib/storeProposals";
import { countPendingProposals } from "@/app/lib/queries/storeProposals";
import { ConfigSkeleton } from "@/app/components/ui/Skeleton";

const TABS = [
  { href: "/panel/configuracion/usuarios",  label: "Usuarios" },
  { href: "/panel/configuracion/pipeline",  label: "Pipeline" },
  { href: "/panel/configuracion/vendedores", label: "Vendedores por cadena" },
  { href: "/panel/configuracion/productos",  label: "Productos" },
  { href: "/panel/configuracion/sucursales-nuevas", label: "Sucursales nuevas" },
];

export default function ConfiguracionLayout({ children }: { children: React.ReactNode }) {
  const { perms, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = isAdmin(perms);

  // Solo cuenta si es admin: la consulta no corre mientras carga el perfil.
  const qPend = useSupabaseQuery(() => (allowed ? countPendingProposals() : Promise.resolve(0)), [allowed, pathname], "prop:count");

  useEffect(() => {
    const h = () => { qPend.refetch(); };
    window.addEventListener(PROPOSALS_CHANGED_EVENT, h);
    return () => window.removeEventListener(PROPOSALS_CHANGED_EVENT, h);
  }, [qPend]);

  useEffect(() => {
    if (!loading && !allowed) router.replace("/panel");
  }, [loading, allowed, router]);

  // Mientras carga el perfil, o si no es admin, no se monta la página hija:
  // así tampoco dispara consultas.
  if (loading || !allowed) {
    return <ConfigSkeleton />;
  }

  return (
    <>
      <div>
        <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600, letterSpacing: "var(--tracking-tight)" }}>Configuración</h1>
        <p className="text-muted text-sm" style={{ marginTop: "4px" }}>Usuarios, pipeline y catálogo</p>
      </div>
      {/* Pestañas = navegación (subrayado); los filter-chip quedan para filtrar dentro de cada pestaña. */}
      <nav aria-label="Secciones de configuración" style={{ display: "flex", gap: "20px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
        {TABS.map((t) => {
          const active = pathname.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className="cfg-tab" style={{
              padding: "8px 0", marginBottom: "-1px", fontSize: "var(--text-base)", fontWeight: active ? 700 : 500,
              color: active ? "var(--text-primary)" : "var(--text-secondary)",
              borderBottom: `2px solid ${active ? "var(--accent)" : "transparent"}`,
            }}>
              {t.label}{t.href.endsWith("sucursales-nuevas") && (qPend.data ?? 0) > 0 ? ` (${qPend.data})` : ""}
            </Link>
          );
        })}
      </nav>
      {children}
      {/* Hover de pestañas e input en línea; la tabla .cfg-table vive en globals.css. */}
      <style>{`
        .cfg-tab:hover { color: var(--text-primary) !important; }
        .cfg-inline-input { width: 100%; min-width: 160px; padding: 6px 10px; font-family: inherit; font-size: var(--text-sm); color: var(--text-primary);
          background: transparent; border: 1px solid transparent; border-radius: var(--radius-sm); transition: border-color var(--duration) var(--ease); }
        .cfg-table tr:hover .cfg-inline-input, .cfg-inline-input:focus { border-color: var(--border); background: var(--bg-surface); }
        .cfg-inline-input:focus { border-color: var(--accent); }
        .cfg-inline-input:disabled { opacity: 0.5; }
      `}</style>
    </>
  );
}

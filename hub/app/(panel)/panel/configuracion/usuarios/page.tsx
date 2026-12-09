"use client";

import { Suspense, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/lib/auth-context";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchTodosClientes, fetchUsuarios } from "@/app/lib/queries/usuarios";
import { contarPorTipo, filtrarUsuarios, parseTipo, type TipoFiltro, type UsuarioFila } from "@/app/lib/usuarios/filtros";
import { UsuariosTabla } from "@/app/components/usuarios/UsuariosTabla";
import { FichaUsuario, type ResultadoGuardado } from "@/app/components/usuarios/FichaUsuario";
import { PasswordUnaVez } from "@/app/components/usuarios/PasswordUnaVez";
import { ConfigTableSkeleton } from "@/app/components/ui/Skeleton";

const CHIPS: { tipo: TipoFiltro; label: string }[] = [
  { tipo: "todos", label: "Todos" }, { tipo: "administradores", label: "Administradores" },
  { tipo: "miembros", label: "Miembros" }, { tipo: "mercaderistas", label: "Mercaderistas" }, { tipo: "inactivos", label: "Inactivos" },
];

type Ficha = { usuario: UsuarioFila | null } | null;
interface Clave { nombre: string; password: string; rutaHref?: string }

function UsuariosInner() {
  const { profile } = useAuth();
  const { data, loading, error, refetch } = useSupabaseQuery(fetchUsuarios, [], "config:usuarios");
  const clientesQ = useSupabaseQuery(fetchTodosClientes, [], "config:usuarios-clientes");
  const [ficha, setFicha] = useState<Ficha>(null);
  const [clave, setClave] = useState<Clave | null>(null);

  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = sp.get("q") ?? "";
  const tipo = parseTipo(sp.get("tipo"));
  const setParams = (next: { q?: string; tipo?: TipoFiltro }) => {
    const p = new URLSearchParams(sp.toString());
    const nq = next.q ?? q;
    const nt = next.tipo ?? tipo;
    if (nq) p.set("q", nq); else p.delete("q");
    if (nt !== "todos") p.set("tipo", nt); else p.delete("tipo");
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const lista = useMemo(() => data ?? [], [data]);
  const conteos = useMemo(() => contarPorTipo(lista), [lista]);
  const filas = useMemo(() => filtrarUsuarios(lista, q, tipo), [lista, q, tipo]);

  async function guardado(r: ResultadoGuardado) {
    setFicha(null);
    // La clave primero: si el refetch falla, igual hay que mostrarla (la cuenta ya existe).
    if (r.password) {
      setClave({ nombre: r.nombre, password: r.password, rutaHref: r.tipo === "mercaderista" ? `/panel/mercaderistas/${r.userId}/ruta` : undefined });
    }
    await refetch();
  }

  const dialogoClave = clave && <PasswordUnaVez nombre={clave.nombre} password={clave.password} rutaHref={clave.rutaHref} onClose={() => setClave(null)} />;

  if (error) return <><div className="empty-state"><div className="empty-title">Error al cargar</div><div className="empty-desc">{error}</div></div>{dialogoClave}</>;
  if (loading && !data) return <><ConfigTableSkeleton label="Cargando usuarios…" />{dialogoClave}</>;

  return (
    <>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <input className="form-input" type="search" style={{ maxWidth: "320px" }} placeholder="Buscar por nombre o correo…"
          aria-label="Buscar usuario" value={q} onChange={(e) => setParams({ q: e.target.value })} />
        <button type="button" className="btn-crear" onClick={() => setFicha({ usuario: null })}>+ Usuario</button>
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {CHIPS.map((c) => (
          <button key={c.tipo} type="button" aria-pressed={tipo === c.tipo} className={`filter-chip ${tipo === c.tipo ? "active" : ""}`}
            onClick={() => setParams({ tipo: c.tipo })}>
            {c.label} ({conteos[c.tipo]})
          </button>
        ))}
      </div>

      <UsuariosTabla filas={filas} onAbrir={(u) => setFicha({ usuario: u })} />

      {ficha && (
        <FichaUsuario
          key={ficha.usuario?.id ?? "nuevo"}
          usuario={ficha.usuario}
          esYoMismo={!!ficha.usuario && ficha.usuario.id === profile?.id}
          clientes={clientesQ.data ?? []}
          usuarios={lista}
          onClose={() => setFicha(null)}
          onGuardado={guardado}
          onPassword={(nombre, password) => setClave({ nombre, password })}
        />
      )}
      {dialogoClave}
    </>
  );
}

export default function UsuariosPage() {
  return (
    <Suspense fallback={<ConfigTableSkeleton />}>
      <UsuariosInner />
    </Suspense>
  );
}

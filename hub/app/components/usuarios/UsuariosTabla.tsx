"use client";

import { ACCOUNT_LABEL, type Nivel } from "@/app/lib/permissions";
import type { UsuarioFila } from "@/app/lib/usuarios/filtros";

const NIVEL_LABEL: Record<Nivel, string> = { ninguno: "Sin acceso", lectura: "Lectura", edicion: "Edición" };

function Area({ u, n }: { u: UsuarioFila; n: Nivel }) {
  if (u.account_type !== "miembro") return <span className="text-muted" aria-label="No aplica">—</span>;
  return <span style={{ color: n === "ninguno" ? "var(--text-muted)" : "var(--text-primary)" }}>{NIVEL_LABEL[n]}</span>;
}

export function UsuariosTabla({ filas, onAbrir }: { filas: UsuarioFila[]; onAbrir: (u: UsuarioFila) => void }) {
  return (
    <div className="card" style={{ padding: 0, overflowX: "auto" }}>
      <table className="cfg-table">
        <thead>
          <tr>
            <th>Usuario</th><th>Tipo</th><th>Cartera</th><th>Ventas</th><th>Trade</th>
            <th className="cfg-num">Clientes</th><th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 && (
            <tr><td colSpan={7} style={{ padding: "18px 14px", color: "var(--text-muted)" }}>Nadie coincide con esos filtros.</td></tr>
          )}
          {filas.map((u) => (
            <tr key={u.id} style={{ cursor: "pointer" }} onClick={() => onAbrir(u)}>
              <td>
                <button type="button" className="focus-ring" onClick={(e) => { e.stopPropagation(); onAbrir(u); }}
                  style={{ background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: "inherit" }}>
                  <div style={{ fontWeight: 600, color: "var(--text-primary)", whiteSpace: "nowrap" }}>{u.full_name}</div>
                  <div className="text-xs text-muted">{u.email}</div>
                </button>
              </td>
              <td style={{ whiteSpace: "nowrap" }}>{ACCOUNT_LABEL[u.account_type]}</td>
              <td><Area u={u} n={u.perm_cartera} /></td>
              <td><Area u={u} n={u.perm_ventas} /></td>
              <td><Area u={u} n={u.perm_trade} /></td>
              <td className="cfg-num">
                {u.account_type === "administrador" ? "Todos" : u.account_type === "mercaderista" ? <span className="text-muted">—</span> : u.n_clientes}
              </td>
              <td style={{ whiteSpace: "nowrap" }}>
                <span className={`badge ${u.active ? "badge-success" : "badge-pending"}`}>{u.active ? "Activo" : "Inactivo"}</span>
                {u.account_type === "mercaderista" && u.active && (
                  <span className="text-xs text-muted"> · Suelto {u.can_report_adhoc ? "sí" : "no"}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

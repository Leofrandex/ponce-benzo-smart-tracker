import type { AccountType, Nivel } from "../permissions";
import { normalizeText } from "../queries/taskFilters";

export interface UsuarioFila {
  id: string;
  full_name: string;
  email: string;
  active: boolean;
  account_type: AccountType;
  perm_cartera: Nivel;
  perm_ventas: Nivel;
  perm_trade: Nivel;
  can_report_adhoc: boolean;
  n_clientes: number;
}

export type TipoFiltro = "todos" | "administradores" | "miembros" | "mercaderistas" | "inactivos";
export const TIPOS_FILTRO: readonly TipoFiltro[] = ["todos", "administradores", "miembros", "mercaderistas", "inactivos"];

export function parseTipo(v: string | null | undefined): TipoFiltro {
  return TIPOS_FILTRO.includes(v as TipoFiltro) ? (v as TipoFiltro) : "todos";
}

const TIPO_DE: Record<Exclude<TipoFiltro, "todos" | "inactivos">, AccountType> = {
  administradores: "administrador",
  miembros: "miembro",
  mercaderistas: "mercaderista",
};

export function filtrarUsuarios(list: UsuarioFila[], q: string, tipo: TipoFiltro): UsuarioFila[] {
  const n = normalizeText(q);
  return list.filter((u) => {
    if (tipo === "inactivos") { if (u.active) return false; }
    else {
      if (!u.active) return false;
      if (tipo !== "todos" && u.account_type !== TIPO_DE[tipo]) return false;
    }
    return !n || normalizeText(u.full_name).includes(n) || normalizeText(u.email).includes(n);
  });
}

export function contarPorTipo(list: UsuarioFila[]): Record<TipoFiltro, number> {
  const c = { todos: 0, administradores: 0, miembros: 0, mercaderistas: 0, inactivos: 0 };
  for (const u of list) {
    if (!u.active) { c.inactivos++; continue; }
    c.todos++;
    if (u.account_type === "administrador") c.administradores++;
    else if (u.account_type === "miembro") c.miembros++;
    else c.mercaderistas++;
  }
  return c;
}

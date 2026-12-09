import type { User } from "./types";

// Único lugar donde el hub decide qué ve y qué edita cada cuenta (spec fase 2 §4.1 y §10).
// La protección real es RLS; esto decide qué se muestra y a dónde se redirige.
export type AccountType = "administrador" | "miembro" | "mercaderista";
export type Area = "cartera" | "ventas" | "trade";
export type Nivel = "ninguno" | "lectura" | "edicion";
export interface Perms { type: AccountType | null; cartera: Nivel; ventas: Nivel; trade: Nivel; reporteSuelto: boolean }

export const ACCOUNT_LABEL: Record<AccountType, string> = {
  administrador: "Administrador",
  miembro: "Miembro",
  mercaderista: "Mercaderista",
};

const NIVELES: readonly Nivel[] = ["ninguno", "lectura", "edicion"];
const nivel = (v: unknown): Nivel => (NIVELES.includes(v as Nivel) ? (v as Nivel) : "ninguno");

type PermRow = Pick<User, "account_type" | "perm_cartera" | "perm_ventas" | "perm_trade" | "can_report_adhoc" | "active">;

export function permsFromProfile(p: PermRow | null): Perms {
  const type = p?.active ? p.account_type : null;
  if (type === "administrador") {
    return { type, cartera: "edicion", ventas: "edicion", trade: "edicion", reporteSuelto: !!p!.can_report_adhoc };
  }
  if (type === "miembro") {
    return { type, cartera: nivel(p!.perm_cartera), ventas: nivel(p!.perm_ventas), trade: nivel(p!.perm_trade), reporteSuelto: false };
  }
  // Mercaderista, inactivo, sin perfil o sin las columnas nuevas: ninguna área.
  return {
    type: type === "mercaderista" ? type : null,
    cartera: "ninguno", ventas: "ninguno", trade: "ninguno",
    reporteSuelto: type === "mercaderista" && !!p!.can_report_adhoc,
  };
}

export const canView = (p: Perms, a: Area) => p[a] !== "ninguno";
export const canEdit = (p: Perms, a: Area) => p[a] === "edicion";
export const isAdmin = (p: Perms) => p.type === "administrador";

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");
const AREA_DE: [string, Area | "config"][] = [
  ["/panel/clientes", "cartera"], ["/panel/tiendas", "cartera"],
  ["/panel/crm", "ventas"],
  ["/panel/tareas", "trade"], ["/panel/mercaderistas", "trade"], ["/panel/mapa", "trade"],
  ["/panel/configuracion", "config"],
];

export function areaOfPath(pathname: string): Area | "config" | null {
  return AREA_DE.find(([base]) => under(pathname, base))?.[1] ?? null;
}

// Inicio (y cualquier ruta sin área) la ve todo el que entra al hub.
export function canOpenPath(p: Perms, pathname: string): boolean {
  const a = areaOfPath(pathname);
  if (a === null) return true;
  return a === "config" ? isAdmin(p) : canView(p, a);
}

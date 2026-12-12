import { canOpenPath, isAdmin, type Perms } from "./permissions";

// Menú del hub (ADR-013): uno solo; cada cuenta ve los grupos de sus áreas. Lo leen el sidebar y la barra inferior.
export type NavIcon =
  | "inicio" | "clientes" | "sucursales" | "pipeline" | "tareas" | "mercaderistas" | "mapa" | "configuracion";
// `also`: otras rutas (y lo que cuelga de ellas) que marcan el ítem como activo.
export interface NavItem { href: string; label: string; icon: NavIcon; also?: string[] }
export interface NavGroup { label: string | null; items: NavItem[] }

export const NAV_GROUPS: NavGroup[] = [
  { label: null, items: [{ href: "/panel", label: "Inicio", icon: "inicio" }] },
  { label: "Cartera", items: [
    { href: "/panel/clientes", label: "Clientes", icon: "clientes" },
    { href: "/panel/tiendas", label: "Sucursales", icon: "sucursales" },
  ] },
  { label: "Ventas", items: [
    // La ficha de oportunidad cuelga del pipeline.
    { href: "/panel/crm", label: "Pipeline", icon: "pipeline", also: ["/panel/crm/oportunidades"] },
  ] },
  { label: "Trade", items: [
    { href: "/panel/tareas", label: "Tareas", icon: "tareas" },
    { href: "/panel/mercaderistas", label: "Mercaderistas", icon: "mercaderistas" },
    { href: "/panel/mapa", label: "Mapa", icon: "mapa" },
  ] },
];

export const CONFIG_ITEM: NavItem = { href: "/panel/configuracion", label: "Configuración", icon: "configuracion" };

// En la barra inferior (< 1024px) caben 4 fijas + "Más". Si alguna está oculta, entra la siguiente visible.
const BOTTOM_PRIMARY = ["/panel", "/panel/clientes", "/panel/crm", "/panel/tareas"];

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/panel") return pathname === "/panel";
  if (item.also) return pathname === item.href || item.also.some((b) => under(pathname, b));
  return under(pathname, item.href);
}

// Las áreas en Sin acceso no aparecen; un grupo sin ítems visibles tampoco.
export function visibleNavGroups(p: Perms): NavGroup[] {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => canOpenPath(p, i.href)) }))
    .filter((g) => g.items.length > 0);
}

export function bottomNav(p: Perms): { primary: NavItem[]; more: NavItem[] } {
  const all = visibleNavGroups(p).flatMap((g) => g.items);
  const fijas = all.filter((i) => BOTTOM_PRIMARY.includes(i.href));
  const primary = [...fijas, ...all.filter((i) => !fijas.includes(i))].slice(0, 4)
    .sort((a, b) => all.indexOf(a) - all.indexOf(b));
  return {
    primary,
    more: [...all.filter((i) => !primary.includes(i)), ...(isAdmin(p) ? [CONFIG_ITEM] : [])],
  };
}

const words = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/).filter(Boolean);

// Primera letra del primer y del último nombre: "María José Pérez Gómez" → "MG".
export function initials(fullName: string | null | undefined): string {
  const w = words(fullName);
  if (w.length === 0) return "?";
  const first = w[0][0], last = w.length > 1 ? w[w.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function firstName(fullName: string | null | undefined): string {
  return words(fullName)[0] ?? "";
}

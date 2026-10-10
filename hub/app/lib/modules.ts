export type ModuleKey = "tracker" | "crm";
export type ModuleRole = "vendedor" | "gerencia" | "admin";
export interface UserModule { module: ModuleKey; role: ModuleRole }

// Único lugar donde se nombra un módulo y su pantalla de inicio.
export const MODULES: Record<ModuleKey, { label: string; home: string }> = {
  tracker: { label: "Tracker", home: "/panel" },
  crm:     { label: "Ventas",  home: "/panel/crm" },
};

export function moduleOfPath(pathname: string): ModuleKey {
  return pathname === "/panel/crm" || pathname.startsWith("/panel/crm/") ? "crm" : "tracker";
}

export function hasModule(mods: UserModule[], m: ModuleKey): boolean {
  return mods.some((x) => x.module === m);
}

export function moduleRole(mods: UserModule[], m: ModuleKey): ModuleRole | null {
  return mods.find((x) => x.module === m)?.role ?? null;
}

// Gerencia y admin del CRM ven todo el pipeline y reasignan. La protección real es RLS.
export function isCrmManager(mods: UserModule[]): boolean {
  const r = moduleRole(mods, "crm");
  return r === "gerencia" || r === "admin";
}

export function homeFor(mods: UserModule[]): string {
  if (!hasModule(mods, "tracker") && hasModule(mods, "crm")) return MODULES.crm.home;
  return MODULES.tracker.home;
}

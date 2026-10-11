export type ModuleKey = "tracker" | "crm";
export type ModuleRole = "vendedor" | "gerencia" | "admin";
export interface UserModule { module: ModuleKey; role: ModuleRole }

// ADR-013: los módulos ya no deciden la navegación; user_modules solo da el rol de Ventas.
export function hasModule(mods: UserModule[], m: ModuleKey): boolean {
  return mods.some((x) => x.module === m);
}

export function moduleRole(mods: UserModule[], m: ModuleKey): ModuleRole | null {
  return mods.find((x) => x.module === m)?.role ?? null;
}

// Con rol de Ventas se puede crear oportunidades y clientes. La protección real es RLS.
export function hasCrmRole(mods: UserModule[]): boolean {
  return moduleRole(mods, "crm") !== null;
}

// Gerencia y admin del CRM ven todo el pipeline y reasignan. La protección real es RLS.
export function isCrmManager(mods: UserModule[]): boolean {
  const r = moduleRole(mods, "crm");
  return r === "gerencia" || r === "admin";
}

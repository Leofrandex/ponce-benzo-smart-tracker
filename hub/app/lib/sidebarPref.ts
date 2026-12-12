// Si el menú quedó contraído, por navegador. Si el storage falla (modo privado,
// sitio bloqueado) el menú arranca expandido y el cambio dura solo la sesión.
export const SIDEBAR_KEY = "hub:sidebar";
type StoreLike = Pick<Storage, "getItem" | "setItem">;

export function browserStorage(): StoreLike | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function readCollapsed(s: StoreLike | null | undefined): boolean {
  try { return s?.getItem(SIDEBAR_KEY) === "collapsed"; } catch { return false; }
}

export function writeCollapsed(s: StoreLike | null | undefined, collapsed: boolean): void {
  try { s?.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded"); } catch { /* sin storage */ }
}

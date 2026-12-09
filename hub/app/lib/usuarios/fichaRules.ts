import type { AccountType, Nivel } from "../permissions";

// Reglas puras de la ficha de usuario; reflejan las de la RPC (la RPC manda).
export interface FichaState {
  account_type: AccountType;
  cartera: Nivel;
  ventas: Nivel;
  trade: Nivel;
  can_report_adhoc: boolean;
  active: boolean;
  client_ids: string[];
}

export function normalizar(s: FichaState): FichaState {
  const r: FichaState = { ...s, client_ids: [...s.client_ids] };
  if (s.account_type === "administrador") {
    Object.assign(r, { cartera: "edicion", ventas: "edicion", trade: "edicion", client_ids: [] });
  } else if (s.account_type === "mercaderista") {
    Object.assign(r, { cartera: "ninguno", ventas: "ninguno", trade: "ninguno", client_ids: [] });
  } else {
    r.can_report_adhoc = false;
  }
  return r;
}

// true = control habilitado.
export function controles(s: FichaState, esYoMismo: boolean) {
  const miembro = s.account_type === "miembro";
  return {
    areas: miembro,
    suelto: !miembro,
    clientes: miembro,
    tipo: !esYoMismo,
    activo: !esYoMismo,
  };
}

export function hayCambios(a: FichaState, b: FichaState): boolean {
  const ids = (s: FichaState) => [...s.client_ids].sort().join("\u0000");
  return (
    a.account_type !== b.account_type ||
    a.cartera !== b.cartera || a.ventas !== b.ventas || a.trade !== b.trade ||
    a.can_report_adhoc !== b.can_report_adhoc ||
    a.active !== b.active ||
    ids(a) !== ids(b)
  );
}

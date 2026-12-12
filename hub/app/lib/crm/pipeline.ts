import { normalizeText } from "../queries/taskFilters";
import { canEdit, isAdmin, type Perms } from "../permissions";
import { DEAL_TYPES, type DealRow, type DealType, type Stage, type StageKind } from "./types";

export interface StageColumn { stage: Stage; deals: DealRow[]; total: number }

// Sin fecha de cierre va al final de la columna: lo urgente arriba.
function byCloseDate(a: DealRow, b: DealRow): number {
  if (a.expected_close_date === b.expected_close_date) return a.title.localeCompare(b.title, "es");
  if (!a.expected_close_date) return 1;
  if (!b.expected_close_date) return -1;
  return a.expected_close_date < b.expected_close_date ? -1 : 1;
}

export function groupDealsByStage(stages: Stage[], deals: DealRow[]): StageColumn[] {
  return [...stages]
    .sort((a, b) => a.position - b.position)
    .map((stage) => {
      const ds = deals.filter((d) => d.stage_id === stage.stage_id).sort(byCloseDate);
      const total = Math.round(ds.reduce((n, d) => n + d.amount, 0) * 100) / 100;
      return { stage, deals: ds, total };
    });
}

export function closeRequirement(kind: StageKind): "none" | "won_note" | "lost_reason" {
  return kind === "won" ? "won_note" : kind === "lost" ? "lost_reason" : "none";
}

export interface DealFilters { owner: string; type: DealType | ""; q: string }
export const EMPTY_DEAL_FILTERS: DealFilters = { owner: "", type: "", q: "" };

export function parseDealParams(sp: URLSearchParams): DealFilters {
  const type = sp.get("tipo") ?? "";
  return {
    owner: sp.get("vendedor") ?? "",
    type: (DEAL_TYPES as readonly string[]).includes(type) ? (type as DealType) : "",
    q: sp.get("q") ?? "",
  };
}

export function serializeDealParams(f: DealFilters): string {
  const sp = new URLSearchParams();
  if (f.owner) sp.set("vendedor", f.owner);
  if (f.type) sp.set("tipo", f.type);
  if (f.q) sp.set("q", f.q);
  return sp.toString();
}

export function filterDeals(deals: DealRow[], f: DealFilters): DealRow[] {
  const q = normalizeText(f.q);
  return deals.filter((d) =>
    (!f.owner || d.owner_user_id === f.owner) &&
    (!f.type || d.deal_type === f.type) &&
    (!q || normalizeText(`${d.title} ${d.client_name}`).includes(q)),
  );
}

// Sin Intl a propósito: el resultado no depende del ICU del navegador.
export function formatUsd(n: number): string {
  return "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// "Lo de hoy" en Inicio: mis oportunidades abiertas con cierre estimado entre hoy y hoy+días.
// Fechas 'YYYY-MM-DD': se comparan como texto, sin zona horaria.
export function dealsQueCierran(deals: DealRow[], myId: string, hoy: string, dias: number): DealRow[] {
  const limite = new Date(Date.parse(hoy + "T00:00:00Z") + dias * 86_400_000).toISOString().slice(0, 10);
  return deals
    .filter((d) => d.owner_user_id === myId && !d.closed_at && !!d.expected_close_date
      && d.expected_close_date >= hoy && d.expected_close_date <= limite)
    .sort((a, b) => a.expected_close_date!.localeCompare(b.expected_close_date!));
}

const DB_ERRORS: [string, string][] = [
  ["ganado_requiere_nota", "Para marcarla como ganada escribe la nota de cierre (contrato o justificación)."],
  ["perdido_requiere_motivo", "Para marcarla como perdida elige un motivo."],
  ["no_se_cambia_cliente", "Una oportunidad no puede cambiar de cliente. Crea una nueva."],
  ["contacto_de_otro_cliente", "Ese contacto es de otro cliente."],
  ["sucursal_de_otro_cliente", "Esa sucursal es de otro cliente."],
  ["contacto_cliente_distinto", "La sucursal elegida es de otro cliente."],
  ["dueno_sin_cliente", "Ese vendedor no atiende este cliente. Asígnale el cliente en Configuración o elige a otro."],
  ["sucursal_sin_cliente", "Esta sucursal no tiene cliente asignado; no se le pueden cargar contactos."],
  ["cliente_existe", "Ese cliente ya existe. Buscalo y pedile acceso a quien lo atiende."],
  ["nombre_vacio", "Escribe el nombre del cliente."],
  ["sin_acceso_crm", "Tu usuario no tiene acceso a Ventas."],
  ["row-level security", "No tienes permiso para hacer esto."],
];

export function dbErrorMessage(msg: string): string {
  return DB_ERRORS.find(([code]) => msg.includes(code))?.[1] ?? msg;
}

// Quien puede mover o editar un negocio: administrador, o el dueno si tiene Ventas en Edicion.
// (deals_update en la base lo exige igual; deals_read deja ver los de otros.)
export function canEditDeal(perms: Perms, userId: string | null | undefined, deal: { owner_user_id: string }): boolean {
  if (!canEdit(perms, "ventas")) return false;
  return isAdmin(perms) || (!!userId && deal.owner_user_id === userId);
}

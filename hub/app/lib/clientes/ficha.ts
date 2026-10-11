import type { Stage, StageKind } from "../crm/types";

export const FICHA_TABS = ["sucursales", "contactos", "oportunidades"] as const;
export type FichaTab = (typeof FICHA_TABS)[number];

// La pestaña vive en la URL (?tab=); cualquier otro valor abre Sucursales.
export function parseFichaTab(v: string | null): FichaTab {
  return (FICHA_TABS as readonly string[]).includes(v ?? "") ? (v as FichaTab) : "sucursales";
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

// '1990-10-14' → '14 oct' (sin Date: no depende de la zona horaria).
export function formatCumple(birthday: string | null): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(birthday ?? "");
  if (!m) return "—";
  const mes = Number(m[1]), dia = Number(m[2]);
  return mes >= 1 && mes <= 12 ? `${dia} ${MESES[mes - 1]}` : "—";
}

export const RESULTADO_LABEL: Record<"won" | "lost", string> = { won: "Ganada", lost: "Perdida" };

export function etapaDeOportunidad(stageId: string, stages: Stage[]): { nombre: string; kind: StageKind } {
  const s = stages.find((x) => x.stage_id === stageId);
  return s ? { nombre: s.name, kind: s.kind } : { nombre: "—", kind: "open" };
}

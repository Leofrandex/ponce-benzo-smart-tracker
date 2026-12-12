// Reglas puras del editor del pipeline. Sin red ni React.

type Etapa = { stage_id: string; kind: string };

// Mueve una etapa abierta de fromIdx a toIdx (índices de la lista completa). Solo reordena
// entre las abiertas: un destino en Ganado/Perdido se recorta a la última abierta, y las
// fijas quedan siempre al final en su orden. Índices inválidos o una fija: no cambia nada.
export function aplicarOrden<T extends Etapa>(stages: T[], fromIdx: number, toIdx: number): T[] {
  const abiertas = stages.filter((s) => s.kind === "open");
  const fijas = stages.filter((s) => s.kind !== "open");
  const from = stages[fromIdx];
  if (!from || from.kind !== "open") return stages;
  const a = abiertas.indexOf(from);
  const b = Math.min(Math.max(toIdx, 0), abiertas.length - 1);
  const mover = [...abiertas];
  mover.splice(a, 1);
  mover.splice(b, 0, from);
  return [...mover, ...fijas];
}

export function idsAbiertas(stages: Etapa[]): string[] {
  return stages.filter((s) => s.kind === "open").map((s) => s.stage_id);
}

const norm = (s: string) => s.trim().toLowerCase();

// null = ok. `propio` es el nombre actual de la fila que se renombra (no cuenta como repetido).
export function nombreValido(nombre: string, existentes: string[], propio?: string): "vacio" | "repetido" | null {
  const n = norm(nombre);
  if (!n) return "vacio";
  const p = propio === undefined ? null : norm(propio);
  return existentes.some((e) => norm(e) === n && norm(e) !== p) ? "repetido" : null;
}

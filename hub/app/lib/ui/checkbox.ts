export type CheckState = boolean | "mixed";

// Patrón tri-estado de WAI-ARIA: desde "a medias" un clic marca todo.
export function siguienteCheck(c: CheckState): boolean {
  return c !== true;
}

export function estadoACheck(e: "todas" | "algunas" | "ninguna"): CheckState {
  return e === "todas" ? true : e === "algunas" ? "mixed" : false;
}

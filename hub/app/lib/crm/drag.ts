// Física del arrastre del kanban (efecto A, Spec Navegación §7).
export const MAX_TILT = 8;

// Un paso hacia la inclinación que pide la velocidad horizontal (px desde el último
// movimiento), suavizado para que la tarjeta no tiemble.
export function tiltStep(prev: number, vx: number): number {
  const target = Math.max(-MAX_TILT, Math.min(MAX_TILT, vx * 0.6));
  return prev + (target - prev) * 0.25;
}

// Quieta, la tarjeta se endereza; por debajo de 0.1° se apaga del todo.
export function decayTilt(rot: number): number {
  const next = rot * 0.8;
  return Math.abs(next) <= 0.1 ? 0 : next;
}

// Etapa a la que hay que mover, o null si no hay que tocar la base.
export function dropTarget(currentStageId: string | undefined, overId: string | null | undefined): string | null {
  if (!currentStageId || !overId || overId === currentStageId) return null;
  return overId;
}

// Teclado: ← → van a la columna vecina. `lefts` = borde izquierdo de cada columna;
// la columna actual es la de mayor borde que no pasa de `actual` (+1 px de holgura).
export function columnaVecina(lefts: number[], actual: number, dir: 1 | -1): number | null {
  const xs = [...lefts].sort((a, b) => a - b);
  let i = -1;
  xs.forEach((x, k) => { if (x <= actual + 1) i = k; });
  const j = i + dir;
  return j >= 0 && j < xs.length ? xs[j] : null;
}

// Solo espacio toma y suelta: Enter sobre la tarjeta abre la ficha (es un enlace).
export const KEYBOARD_CODES = { start: ["Space"], cancel: ["Escape"], end: ["Space"] };

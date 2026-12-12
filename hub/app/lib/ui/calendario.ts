// Lógica pura del calendario del hub. Fechas como 'YYYY-MM-DD'; la aritmética
// va en UTC para que el horario de verano o la zona del navegador no muevan días.

export const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
export const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"];

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDe(y: number, m0: number, d: number): string {
  const f = new Date(Date.UTC(y, m0, d));
  return `${f.getUTCFullYear()}-${pad(f.getUTCMonth() + 1)}-${pad(f.getUTCDate())}`;
}

function partes(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m0: m - 1, d };
}

export function mesDe(iso: string): { y: number; m0: number } {
  const { y, m0 } = partes(iso);
  return { y, m0 };
}

// Semanas del mes con el lunes primero; null = casilla de relleno.
export function mesMatriz(y: number, m0: number): (string | null)[][] {
  const primero = (new Date(Date.UTC(y, m0, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
  const celdas: (string | null)[] = [
    ...Array<null>(primero).fill(null),
    ...Array.from({ length: dias }, (_, i) => isoDe(y, m0, i + 1)),
  ];
  while (celdas.length % 7) celdas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

export function sumarDias(iso: string, n: number): string {
  const { y, m0, d } = partes(iso);
  return isoDe(y, m0, d + n);
}

export function sumarMeses(iso: string, n: number): string {
  const { y, m0, d } = partes(iso);
  const ultimo = new Date(Date.UTC(y, m0 + n + 1, 0)).getUTCDate();
  return isoDe(y, m0 + n, Math.min(d, ultimo));
}

// Día al que va el foco con cada tecla (patrón de grilla de fechas de WAI-ARIA).
export function moverFoco(iso: string, tecla: string): string | null {
  const { y, m0, d } = partes(iso);
  const dow = (new Date(Date.UTC(y, m0, d)).getUTCDay() + 6) % 7;
  switch (tecla) {
    case "ArrowLeft": return sumarDias(iso, -1);
    case "ArrowRight": return sumarDias(iso, 1);
    case "ArrowUp": return sumarDias(iso, -7);
    case "ArrowDown": return sumarDias(iso, 7);
    case "PageUp": return sumarMeses(iso, -1);
    case "PageDown": return sumarMeses(iso, 1);
    case "Home": return sumarDias(iso, -dow);
    case "End": return sumarDias(iso, 6 - dow);
    default: return null;
  }
}

export function fueraDeLimite(iso: string, min?: string, max?: string): boolean {
  return (!!min && iso < min) || (!!max && iso > max);
}

export function limitar(iso: string, min?: string, max?: string): string {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

// Estrictamente entre los extremos (los extremos se pintan como seleccionados).
export function enRango(iso: string, desde?: string, hasta?: string): boolean {
  return !!desde && !!hasta && iso > desde && iso < hasta;
}

export function formatFecha(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const { y, m0, d } = partes(iso);
  return `${d} ${MESES_CORTOS[m0]} ${y}`;
}

export function hoyLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

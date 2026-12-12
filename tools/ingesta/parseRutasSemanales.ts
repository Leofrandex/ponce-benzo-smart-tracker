// tools/ingesta/parseRutasSemanales.ts
//
// Parser del formato "Plan de visitas" (RUTAS CARACAS.xlsx, RUTA MARACAIBO - BARCELONA.xlsx):
// una hoja por mercaderista, con varios bloques semanales apilados. Cada bloque:
//   fila "Ruta N | | Ruta N+1 | ..."   (cabecera)
//   fila "Lunes | | Martes | ..."      (dias; a veces una celda viene vacia)
//   filas "1 | TIENDA | 1 | TIENDA ..." (pares numero/tienda por dia)
// El bloque i (0-based) es la semana i+1 del mes. La semana 5 repite el bloque 1.
import * as XLSX from "xlsx";

export interface PlanEntry {
  sheet: string;
  merch: string | null;   // texto despues de "NOMBRE:" (null si la hoja no lo trae)
  week: number;           // 1..4 (bloque)
  weekday: number;        // 1=Lunes .. 5=Viernes
  raw: string;            // nombre de tienda tal cual
}

const DAYS = ["LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES"];
const deaccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

export function parseRutasSemanales(file: string): PlanEntry[] {
  const wb = XLSX.readFile(file);
  const out: PlanEntry[] = [];
  for (const sheet of wb.SheetNames) {
    const rows: string[][] = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: "" })
      .map((r) => (r as unknown[]).map((v) => String(v ?? "").replace(/\s+/g, " ").trim()));
    let merch: string | null = null;
    for (const r of rows) for (const c of r) {
      const m = /^NOMBRE:\s*(.+)$/i.exec(c);
      if (m) merch = m[1].trim();
    }
    let block = -1;
    let inBlock = false;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      // Un bloque empieza en la fila de dias (la fila "Ruta N" a veces falta).
      if (deaccent(r[0] ?? "").toUpperCase() === "LUNES") {
        r.forEach((d, j) => {
          if (d && j % 2 === 0 && DAYS[j / 2] && deaccent(d).toUpperCase() !== DAYS[j / 2]) {
            throw new Error(`${sheet} fila ${i + 1}: dia inesperado "${d}" en columna ${j}`);
          }
        });
        block++; inBlock = true;
        continue;
      }
      if (/^Ruta \d+$/i.test(r[0] ?? "")) continue;
      if (!inBlock) continue;
      if (!/^\d+$/.test(r[0] ?? "")) { if (r.every((c) => !c)) continue; inBlock = false; continue; }
      for (let d = 0; d < 5; d++) {
        const raw = r[2 * d + 1];
        if (raw) out.push({ sheet, merch, week: block + 1, weekday: d + 1, raw });
      }
    }
  }
  return out;
}

// ---------- Cruce de nombres con la base ----------

// Normaliza grafias del Excel a las de la base (los typos del cliente se corrigen aqui, no en el Excel).
const PREFIX_FIXES: Array<[RegExp, string]> = [
  [/^(CETRAL|CENTRAL|CENTAL)\s+(MADEIRENSE|M)\b/, "CMD"],
  [/^(FTO|TDF|FARMATODO)\b/, "FTD"],
  [/^PLAZA( S|S)?\b/, "PLAZAS"],
  [/^AUTOMERCADO\s+LA\s+MURALLA\b/, "MURALLA"],
  [/^PLAN\s+SUARES\b/, "PLAN SUAREZ"],
  [/^RIO\s+SUPERMARKET\b/, "RIO"],
  [/^CMD\s+M\s+/, "CMD "],
];

export function normStore(s: string): string {
  let n = deaccent(s).toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  for (const [re, rep] of PREFIX_FIXES) n = n.replace(re, rep);
  n = n.replace(/\bSTA\b/g, "SANTA").replace(/\bAV\b/g, "AV").replace(/\bC C\b/g, "CC");
  return n.replace(/\s+/g, " ").trim();
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = s.replace(/ /g, "");
  for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) ?? 0) + 1);
  return m;
}
// Solo se comparan tiendas de la misma cadena (primera palabra normalizada).
export function similarity(a: string, b: string): number {
  if (a.split(" ")[0] !== b.split(" ")[0]) return 0;
  const A = bigrams(a), B = bigrams(b);
  let inter = 0, total = 0;
  for (const [k, v] of A) { inter += Math.min(v, B.get(k) ?? 0); total += v; }
  for (const v of B.values()) total += v;
  return total ? (2 * inter) / total : 0;
}

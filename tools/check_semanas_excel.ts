import * as xlsx from "xlsx";
import { parseWeeks } from "./ingesta/chains";

const wb = xlsx.readFile("datos/fuentes/tiendas.xlsx");
const rows = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 }) as unknown[][];

const semanaVals = new Set<string>();
const parsedWeeksSet = new Set<string>();

for (let i = 2; i < rows.length; i++) {
  const r = rows[i];
  if (!r) continue;
  const sem = r[19]; // col 19 is semana
  if (sem != null) {
    semanaVals.add(String(sem));
    parsedWeeksSet.add(JSON.stringify(parseWeeks(sem)));
  }
}

console.log("Valores crudos en columna 'semana':", [...semanaVals]);
console.log("Semanas parseadas distintas:", [...parsedWeeksSet]);

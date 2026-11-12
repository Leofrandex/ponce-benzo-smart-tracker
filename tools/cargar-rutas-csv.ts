// tools/cargar-rutas-csv.ts
//
// Carga el CSV "rutas_tracker" (formato plano: una fila por visita) a Supabase.
// Usa el mapeo PDV -> tienda revisado por tools/revisar-rutas-csv.ts, con las
// correcciones manuales de OVERRIDES. Por defecto es DRY-RUN; --commit escribe.
//
//   npx tsx tools/cargar-rutas-csv.ts <csv> <cruce-pdv.csv> [--commit]
//
// Qué hace:
//   - Tiendas existentes: solo se reactivan si estaban inactivas (nombre, GPS y
//     cliente de la base se respetan; el negocio decidió que la base manda en GPS).
//   - Tiendas nuevas: se crean con el GPS del CSV o sin GPS (null) si no lo trae.
//   - Cadenas nuevas: se crean en `clients`.
//   - Rutas: reemplaza las rutas normales (no especiales) de los mercaderistas
//     desde FROM hasta TO. Semana N del CSV = N-ésimo día de ese tipo en el mes;
//     la semana 5 repite la 1 (misma convención que la ingesta anterior).
//     Las rutas con sesión se actualizan en vez de borrarse (cascada a visitas).
import * as fs from "fs";
import { makeServiceClient } from "./ingesta/supabase";
import { generateRouteDates } from "./ingesta/routeDates";

const FROM = new Date(Date.UTC(2026, 9, 26)); // lunes 26-oct
const TO = new Date(Date.UTC(2026, 11, 31));

const MERC_EMAIL: Record<string, string> = {
  M01: "erondon@ponce-benzo.com", M02: "wfermin@ponce-benzo.com", M03: "emartinez@ponce-benzo.com",
  M04: "czurita@ponce-benzo.com", M05: "carlosalfonsofaria@gmail.com", M06: "eugeniointel@gmail.com",
  M07: "danielperazavillegas@gmail.com",
};
// El CSV trae el apellido que faltaba.
const RENAME: Record<string, string> = { "eugeniointel@gmail.com": "Eugenio Gallardo" };

// Correcciones al cruce automatico, revisadas a mano (2026-10-25).
// Valor = nombre exacto de la tienda en la base, "nueva" para crearla, o "pendiente" para no cargarla aun.
const OVERRIDES: Record<string, string> = {
  "PDV-0127": "HUMMY PETARE",              // Hummi Petare
  "PDV-0160": "DULCINEA LOS CHAGUARAMOS",  // la activa, no la copia vieja "DULCINEA"
  "PDV-0168": "MURALLA EL HATILLO",        // "La Muralla" sin sucursal: la otra es San Román
  "PDV-0172": "MURALLA SAN ROMAN",
  "PDV-0121": "RIO EL MARQUEZ",            // dos "Río El Marques" seguidos el mismo martes:
  "PDV-0122": "RIO VIDA EL MARQUEZ",       // la base tiene Río y Río Vida en El Márquez
  "PDV-0031": "GAMA LA INDIA",             // Gama Redoma la India, a 29 m
  "PDV-0061": "nueva",                     // Mundo Total Los Palos Grandes
  "PDV-0155": "nueva",                     // Redvital Bella Arte (no es La Candelaria)
  "PDV-0106": "pendiente",                 // "Paramo" sin sucursal (William)
  "PDV-0194": "pendiente",                 // "Excelsior Gama" sin sucursal (Carlos Zurita)
};

// Cadena del CSV -> [cliente en la base, prefijo del nombre de tienda].
const CHAIN: Record<string, [string, string]> = {
  "Farmatodo": ["FARMATODO,C.A.", "FTD"],
  "Locatel": ["LOCATEL", "LOCATEL"],
  "Excelsior Gama": ["GAMA", "GAMA"],
  "Plaza's": ["PLAZA'S", "PLAZA'S"],
  "Río Supermarket": ["RIO SUPERMARKET", "RIO"],
  "Redvital": ["RED VITAL", "RED VITAL"],
  "Maraplus": ["MARAPLUS", "MARAPLUS"],
  "Central Madeirense": ["CENTRAL MADEIRENSE", "CMD"],
  "El Tío Ammi": ["TIO AMMI", "TIO AMMI"],
  "Mundo Total": ["MUNDO TOTAL", "MUNDO TOTAL"],
  "Plan Suárez": ["PLAN SUAREZ", "PLAN SUAREZ"],
  "Emporium": ["EMPORIUM", "EMPORIUM"],
  "Fresco Market": ["FRESCO MARKET", "FRESCO"],
  "Pharmatención": ["PHARMATENCION", "PHARMATENCION"],
  "Farmacias SAAS": ["FARMACIAS SAAS", "SAAS"],
  "Alkosto": ["ALKOSTO", "ALKOSTO"],
  "Más x Menos": ["MAS X MENOS", "MAS X MENOS"],
  "Todo Hogar": ["TODO HOGAR", "TODO HOGAR"],
  "Víveres de Cándido": ["VIVERES DE CANDIDO", "VIVERES DE CANDIDO"],
  "Farma Venezuela": ["FARMA VENEZUELA", "FARMA VENEZUELA"],
  "Supertiendas Latino": ["SUPERTIENDAS LATINO", "LATINO"],
  "Aikoz": ["AIKOZ", "AIKOZ"],
  "Farmaya": ["FARMAYA", "FARMAYA"],
  "Familia Center": ["FAMILIA CENTER", "FAMILIA CENTER"],
  "Farmabien": ["FARMABIEN", "FARMABIEN"],
  "Contodo": ["CONTODO", "CONTODO"],
  "Vecinos": ["VECINOS", "VECINOS"],
};
// "Por clasificar": la cadena sale del nombre de la tienda.
const POR_CLASIFICAR: Array<[RegExp, string]> = [
  [/^paramo/i, "PARAMO"], [/^hummi/i, "HUMMY"], [/^gama360/i, "GAMA"],
  [/^automercado \(otros\) avila/i, "AUTOMERCADO AVILA"],
  [/^precios bajitos/i, "PRECIOS BAJITOS"], [/^crea desarrollo/i, "CREA DESARROLLO"], [/^total/i, "TOTAL"],
];
const CHANNEL: Record<string, string> = { Farmacia: "farmacia", Supermercado: "supermercado" };
const REGION: Record<string, { region: string; estado: string | null; ciudad: string | null }> = {
  "Gran Caracas": { region: "Region Capital", estado: null, ciudad: "Caracas" },
  "Zulia": { region: "Zulia", estado: "Zulia", ciudad: "Maracaibo" },
  "Anzoátegui": { region: "Anzoátegui", estado: "Anzoátegui", ciudad: null },
};
const DAY: Record<string, number> = { Lunes: 1, Martes: 2, "Miércoles": 3, Jueves: 4, Viernes: 5 };

const deaccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const up = (s: string) => deaccent(s).toUpperCase().replace(/\s+/g, " ").trim();

function readCsv(file: string): Record<string, string>[] {
  const lines = fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(";");
  return lines.slice(1).map((l) => { const c = l.split(";"); return Object.fromEntries(head.map((h, i) => [h, (c[i] ?? "").trim()])); });
}

function newStoreName(r: Record<string, string>): string {
  const chain = CHAIN[r.Cadena];
  if (!chain) return up(r.Tienda.replace(/^Automercado \(otros\)\s*/, ""));
  const rest = r.Tienda.startsWith(r.Cadena) ? r.Tienda.slice(r.Cadena.length) : r.Tienda;
  return up(`${chain[1]} ${rest}`);
}
function clientFor(r: Record<string, string>): string {
  if (CHAIN[r.Cadena]) return CHAIN[r.Cadena][0];
  const hit = POR_CLASIFICAR.find(([re]) => re.test(r.Tienda));
  if (!hit) throw new Error(`Sin cadena para ${r.ID_PDV} "${r.Tienda}" (${r.Cadena})`);
  return hit[1];
}
// "Libertador · Antímano" -> municipio Libertador, urbanización Antímano. "(por validar)" -> nada.
function zona(z: string): { municipio: string | null; urbanizacion: string | null } {
  if (/por validar/i.test(z) || !z.includes("·")) return { municipio: null, urbanizacion: null };
  const [m, u] = z.split("·").map((s) => s.trim());
  return { municipio: m || null, urbanizacion: u || null };
}

async function main() {
  const [csvFile, cruceFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const commit = process.argv.includes("--commit");
  if (!csvFile || !cruceFile) throw new Error("Uso: npx tsx tools/cargar-rutas-csv.ts <csv> <cruce-pdv.csv> [--commit]");
  console.log(`=== Carga de rutas CSV — ${commit ? "COMMIT (escribe en producción)" : "DRY-RUN (sin escrituras)"} ===`);

  const rows = readCsv(csvFile);
  const cruce = new Map(readCsv(cruceFile).map((r) => [r.ID_PDV, r]));
  const sb = makeServiceClient();

  const { data: stores, error: sErr } = await sb.from("stores").select("store_id,name,active");
  if (sErr) throw new Error(sErr.message);
  const storeById = new Map(stores!.map((s) => [s.store_id, s]));
  const storeByName = new Map(stores!.map((s) => [s.name, s]));
  const { data: users, error: uErr } = await sb.from("users").select("id,email,full_name,role");
  if (uErr) throw new Error(uErr.message);
  const userByEmail = new Map(users!.map((u) => [u.email.toLowerCase(), u]));
  const { data: clients, error: cErr } = await sb.from("clients").select("client_id,name");
  if (cErr) throw new Error(cErr.message);
  const clientId = new Map(clients!.map((c) => [c.name, c.client_id as string]));

  // ---- 1. Resolver cada PDV a una tienda existente, una nueva o pendiente.
  const firstRow = new Map<string, Record<string, string>>();
  for (const r of rows) if (!firstRow.has(r.ID_PDV)) firstRow.set(r.ID_PDV, r);
  type Plan = { kind: "existe"; store_id: string } | { kind: "nueva"; name: string } | { kind: "pendiente" };
  const plan = new Map<string, Plan>();
  for (const [pdv, r] of firstRow) {
    const ov = OVERRIDES[pdv];
    const c = cruce.get(pdv);
    if (!c) throw new Error(`${pdv} no está en el cruce`);
    if (ov === "pendiente") plan.set(pdv, { kind: "pendiente" });
    else if (ov === "nueva" || (!ov && c.Cruce === "nueva")) plan.set(pdv, { kind: "nueva", name: newStoreName(r) });
    else {
      const s = ov ? storeByName.get(ov) : storeById.get(c.store_id);
      if (!s) throw new Error(`${pdv}: tienda "${ov ?? c.store_id}" no existe en la base`);
      plan.set(pdv, { kind: "existe", store_id: s.store_id });
    }
  }
  // Si el nombre de una "nueva" ya existe (p. ej. re-corrida tras un fallo), se reutiliza esa tienda.
  for (const [pdv, p] of plan) {
    if (p.kind !== "nueva" || !storeByName.has(p.name)) continue;
    console.log(`  ℹ ${pdv} "${p.name}" ya existe en la base: se reutiliza.`);
    plan.set(pdv, { kind: "existe", store_id: storeByName.get(p.name)!.store_id });
  }
  const newNames = [...plan.values()].filter((p) => p.kind === "nueva").map((p) => (p as { name: string }).name);
  const clash = newNames.filter((n, i) => newNames.indexOf(n) !== i);
  if (clash.length) throw new Error(`Dos PDV nuevos con el mismo nombre: ${clash.join(", ")}`);

  const existing = [...plan.values()].filter((p) => p.kind === "existe") as { store_id: string }[];
  const reactivate = [...new Set(existing.map((p) => p.store_id))].filter((id) => !storeById.get(id)!.active);
  const pendientes = [...plan].filter(([, p]) => p.kind === "pendiente").map(([pdv]) => pdv);
  const newClients = [...new Set([...plan].filter(([, p]) => p.kind === "nueva").map(([pdv]) => clientFor(firstRow.get(pdv)!)))]
    .filter((n) => !clientId.has(n));

  console.log(`Tiendas: ${existing.length} PDV a tiendas existentes (${reactivate.length} a reactivar), ${newNames.length} nuevas (${[...plan].filter(([pdv, p]) => p.kind === "nueva" && !firstRow.get(pdv)!.Latitud).length} sin GPS), ${pendientes.length} pendientes.`);
  if (reactivate.length) console.log(`  Reactivar: ${reactivate.map((id) => storeById.get(id)!.name).join(", ")}`);
  console.log(`Cadenas nuevas (${newClients.length}): ${newClients.join(", ")}`);
  if (pendientes.length) console.log(`  ⚠ Pendientes (no se cargan): ${pendientes.map((p) => `${p} "${firstRow.get(p)!.Tienda}"`).join(", ")}`);

  // ---- 2. Rutas planificadas: (user, fecha) -> PDV ordenados por Orden.
  const routePlan = new Map<string, { pdv: string; orden: number }[]>();
  for (const r of rows) {
    if (plan.get(r.ID_PDV)!.kind === "pendiente") continue;
    const email = MERC_EMAIL[r.ID_MERC];
    const user = email && userByEmail.get(email);
    if (!user) throw new Error(`Sin usuario para ${r.ID_MERC} ${r.Mercaderista}`);
    const week = Number(r.Semana.replace(/\D/g, ""));
    const weekday = DAY[r.Dia];
    if (!week || !weekday) throw new Error(`Semana/día inválido en ${r.ID_PDV}: "${r.Semana}" "${r.Dia}"`);
    for (const d of generateRouteDates({ weekdays: [weekday], weeks: week === 1 ? [1, 5] : [week] }, FROM, TO)) {
      const k = `${user.id}|${d}`;
      routePlan.set(k, [...(routePlan.get(k) ?? []), { pdv: r.ID_PDV, orden: Number(r.Orden) }]);
    }
  }
  const byUser = new Map<string, { days: number; visits: number }>();
  for (const [k, v] of routePlan) {
    const u = k.split("|")[0];
    const t = byUser.get(u) ?? { days: 0, visits: 0 };
    t.days++; t.visits += new Set(v.map((x) => x.pdv)).size; byUser.set(u, t);
  }

  // Rutas actuales en el rango (de todos los mercaderistas: también se limpian las de quien no está en el CSV).
  const merchIds = users!.filter((u) => u.role === "merchandiser").map((u) => u.id);
  const fromISO = FROM.toISOString().slice(0, 10), toISO = TO.toISOString().slice(0, 10);
  const { data: cur, error: rErr } = await sb.from("routes").select("route_id,user_id,route_date,store_ids,is_special")
    .in("user_id", merchIds).gte("route_date", fromISO).lte("route_date", toISO);
  if (rErr) throw new Error(rErr.message);
  const normal = cur!.filter((r) => !r.is_special);
  const ids = normal.map((r) => r.route_id);
  const withSession = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await sb.from("sessions").select("route_id").in("route_id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const s of data!) withSession.add(s.route_id);
  }
  const toDelete = normal.filter((r) => !withSession.has(r.route_id) || !routePlan.has(`${r.user_id}|${r.route_date}`));
  const blocked = toDelete.filter((r) => withSession.has(r.route_id));
  if (blocked.length) throw new Error(`${blocked.length} ruta(s) con sesión quedarían sin plan; revisar a mano antes de cargar.`);
  const toUpdate = normal.filter((r) => withSession.has(r.route_id));

  console.log("Rutas por mercaderista (26-oct → 31-dic):");
  for (const u of users!.filter((u) => merchIds.includes(u.id))) {
    const nuevo = byUser.get(u.id) ?? { days: 0, visits: 0 };
    const hoy = normal.filter((r) => r.user_id === u.id);
    console.log(`  ${(RENAME[u.email] ?? u.full_name).padEnd(24)} hoy ${String(hoy.length).padStart(3)} días / ${String(hoy.reduce((n, r) => n + r.store_ids.length, 0)).padStart(4)} visitas → nuevo ${String(nuevo.days).padStart(3)} días / ${String(nuevo.visits).padStart(4)} visitas`);
  }
  console.log(`Rutas: ${toDelete.length} a borrar, ${toUpdate.length} con sesión a actualizar, ${routePlan.size - toUpdate.length} a insertar. Especiales intactas: ${cur!.length - normal.length}.`);
  const renames = Object.entries(RENAME).filter(([e, n]) => userByEmail.get(e)?.full_name !== n);
  if (renames.length) console.log(`Usuarios a renombrar: ${renames.map(([e, n]) => `${userByEmail.get(e)!.full_name} → ${n}`).join(", ")}`);

  if (!commit) { console.log("=== Dry-run completado (usa --commit para escribir) ==="); return; }

  // ---- 3. Escritura.
  for (const [email, full_name] of renames) {
    const { error } = await sb.from("users").update({ full_name }).eq("email", email);
    if (error) throw new Error(`rename ${email}: ${error.message}`);
  }
  for (const name of newClients) {
    const ch = [...plan].find(([pdv, p]) => p.kind === "nueva" && clientFor(firstRow.get(pdv)!) === name)!;
    const { data, error } = await sb.from("clients")
      .insert({ name, business_channel: CHANNEL[firstRow.get(ch[0])!.Tipo_PDV] ?? "otro", active: true })
      .select("client_id").single();
    if (error) throw new Error(`insert client ${name}: ${error.message}`);
    clientId.set(name, data.client_id);
  }
  if (reactivate.length) {
    const { error } = await sb.from("stores").update({ active: true }).in("store_id", reactivate);
    if (error) throw new Error(`reactivar: ${error.message}`);
  }
  const pdvStore = new Map<string, string>();
  for (const [pdv, p] of plan) {
    if (p.kind === "existe") pdvStore.set(pdv, p.store_id);
    if (p.kind !== "nueva") continue;
    const r = firstRow.get(pdv)!;
    const reg = REGION[r.Region];
    if (!reg) throw new Error(`Región desconocida: ${r.Region}`);
    const { data, error } = await sb.from("stores").insert({
      name: p.name, client_id: clientId.get(clientFor(r)) ?? null,
      business_channel: CHANNEL[r.Tipo_PDV] ?? "otro",
      master_lat: r.Latitud ? Number(r.Latitud) : null, master_lng: r.Longitud ? Number(r.Longitud) : null,
      region: reg.region, estado: reg.estado, ciudad: reg.ciudad, ...zona(r.Zona), active: true,
    }).select("store_id").single();
    if (error) throw new Error(`insert store ${p.name}: ${error.message}`);
    pdvStore.set(pdv, data.store_id);
  }

  const del = toDelete.map((r) => r.route_id);
  for (let i = 0; i < del.length; i += 200) {
    const { error } = await sb.from("routes").delete().in("route_id", del.slice(i, i + 200));
    if (error) throw new Error(`delete routes: ${error.message}`);
  }
  const storeIdsFor = (k: string) => {
    const seen = new Set<string>();
    return routePlan.get(k)!.sort((a, b) => a.orden - b.orden).map((x) => pdvStore.get(x.pdv)!)
      .filter((id) => !seen.has(id) && seen.add(id));
  };
  for (const r of toUpdate) {
    const { error } = await sb.from("routes").update({ store_ids: storeIdsFor(`${r.user_id}|${r.route_date}`) }).eq("route_id", r.route_id);
    if (error) throw new Error(`update route ${r.route_id}: ${error.message}`);
  }
  const kept = new Set(toUpdate.map((r) => `${r.user_id}|${r.route_date}`));
  const inserts = [...routePlan.keys()].filter((k) => !kept.has(k)).map((k) => {
    const [user_id, route_date] = k.split("|");
    return { user_id, route_date, store_ids: storeIdsFor(k), is_special: false };
  });
  for (let i = 0; i < inserts.length; i += 500) {
    const { error } = await sb.from("routes").insert(inserts.slice(i, i + 500));
    if (error) throw new Error(`insert routes: ${error.message}`);
  }
  console.log(`✓ Escrito: ${newClients.length} cadenas, ${newNames.length} tiendas nuevas, ${reactivate.length} reactivadas, ${del.length} rutas borradas, ${toUpdate.length} actualizadas, ${inserts.length} insertadas.`);
  console.log("=== Carga completada ===");
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });

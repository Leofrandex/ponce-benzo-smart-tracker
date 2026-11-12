// tools/revisar-rutas-csv.ts
//
// SOLO LECTURA. Cruza las tiendas (PDV) del CSV "rutas_tracker" contra `stores`:
//   - por nombre (normStore + similitud dentro de la misma cadena)
//   - por GPS (tienda de la base mas cercana) cuando el CSV trae coordenadas
// Escribe un informe .md y el mapeo ID_PDV -> store_id (.csv) en datos/revision/.
//
//   npx tsx tools/revisar-rutas-csv.ts datos/fuentes/rutas_tracker-2026-10-25.csv
import * as fs from "fs";
import * as path from "path";
import { makeServiceClient } from "./ingesta/supabase";
import { normStore, similarity } from "./ingesta/parseRutasSemanales";

// Prefijo de cadena del CSV -> prefijo con que la base nombra a la tienda.
const CHAIN_PREFIX: Record<string, string> = {
  "Farmatodo": "FTD",
  "Central Madeirense": "CMD",
  "Excelsior Gama": "GAMA",
  "Río Supermarket": "RIO",
  "El Tío Ammi": "TIO AMMI",
  "Redvital": "RED VITAL",
  "Fresco Market": "FRESCO",
  "Automercado (otros)": "",
  "Por clasificar": "",
};

// ID_MERC del CSV -> full_name en `users`.
const MERC_NAME: Record<string, string> = {
  M01: "Elvis Rondón", M02: "Willian Fermín", M03: "Eduward Martínez", M04: "Carlos Zurita",
  M05: "Carlos Alfonso Faria", M06: "Eugenio", M07: "Daniel Peraza Villegas",
};

interface Pdv { id: string; merc: string; mercName: string; tienda: string; cadena: string; region: string; zona: string; lat: number | null; lng: number | null; visitas: number }
interface Store { store_id: string; name: string; active: boolean; client: string | null; lat: number | null; lng: number | null }

function readCsv(file: string): Pdv[] {
  const lines = fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(";");
  const byId = new Map<string, Pdv>();
  for (const line of lines.slice(1)) {
    const c = line.split(";");
    const r = Object.fromEntries(head.map((h, i) => [h, (c[i] ?? "").trim()]));
    const prev = byId.get(r.ID_PDV);
    if (prev) { prev.visitas++; continue; }
    byId.set(r.ID_PDV, {
      id: r.ID_PDV, merc: r.ID_MERC, mercName: r.Mercaderista, tienda: r.Tienda, cadena: r.Cadena,
      region: r.Region, zona: r.Zona, visitas: 1,
      lat: r.Latitud ? Number(r.Latitud) : null, lng: r.Longitud ? Number(r.Longitud) : null,
    });
  }
  return [...byId.values()];
}

// "Farmatodo Madre Cabrini" -> "FTD MADRE CABRINI"
function dbStyleName(p: Pdv): string {
  const pre = CHAIN_PREFIX[p.cadena];
  if (pre === undefined) return normStore(p.tienda);
  const rest = p.tienda.startsWith(p.cadena) ? p.tienda.slice(p.cadena.length) : p.tienda;
  return normStore(`${pre} ${rest}`);
}

function meters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Uso: npx tsx tools/revisar-rutas-csv.ts <csv>");
  const pdvs = readCsv(file);
  const sb = makeServiceClient();

  const stores: Store[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("stores")
      .select("store_id,name,active,master_lat,master_lng,clients(name)").range(from, from + 999);
    if (error) throw new Error(`stores: ${error.message}`);
    for (const s of data as any[]) stores.push({
      store_id: s.store_id, name: s.name, active: s.active, client: s.clients?.name ?? null,
      lat: s.master_lat, lng: s.master_lng,
    });
    if (data.length < 1000) break;
  }

  // Rutas futuras cargadas: quien visita hoy cada tienda.
  const { data: users } = await sb.from("users").select("id,full_name");
  const userName = new Map(users!.map((u) => [u.id, u.full_name]));
  const { data: routes, error: rErr } = await sb.from("routes").select("user_id,store_ids").gte("route_date", "2026-10-26");
  if (rErr) throw new Error(rErr.message);
  const ownersOf = new Map<string, Set<string>>();
  for (const r of routes!) for (const s of r.store_ids as string[])
    ownersOf.set(s, (ownersOf.get(s) ?? new Set()).add(userName.get(r.user_id) ?? r.user_id));

  type Kind = "exacto" | "probable" | "dudoso" | "nueva";
  interface Res { p: Pdv; kind: Kind; store?: Store; score: number; dist: number | null; near?: { s: Store; d: number } }
  const res: Res[] = pdvs.map((p) => {
    const n = dbStyleName(p);
    const dist = (s: Store) => (p.lat != null && s.lat != null ? meters(p.lat, p.lng!, s.lat, s.lng!) : null);
    // Con GPS en ambos lados, una tienda a mas de 50 km no es candidata (evita cruzar Maracaibo con Caracas).
    const pool = stores.filter((s) => { const d = dist(s); return d == null || d < 50000; });
    const rank = (ss: Store[]) => ss.map((s) => ({ s, sc: similarity(n, normStore(s.name)) })).sort((a, b) => b.sc - a.sc);
    const near = p.lat == null ? undefined : stores.filter((s) => s.lat != null && s.active)
      .map((s) => ({ s, d: dist(s)! })).sort((a, b) => a.d - b.d)[0];
    // Las inactivas son en su mayoria copias viejas con otra grafia: se prefiere la activa parecida.
    const act = rank(pool.filter((s) => s.active))[0];
    if (act && act.sc >= 0.999) return { p, kind: "exacto", store: act.s, score: 1, dist: dist(act.s), near };
    if (act && act.sc >= 0.75) return { p, kind: act.sc >= 0.85 ? "probable" : "dudoso", store: act.s, score: act.sc, dist: dist(act.s), near };
    const ina = rank(pool.filter((s) => !s.active))[0];
    if (ina && ina.sc >= 0.85) return { p, kind: ina.sc >= 0.999 ? "exacto" : "probable", store: ina.s, score: ina.sc, dist: dist(ina.s), near };
    const best = [act, ina].filter(Boolean).sort((a, b) => b!.sc - a!.sc)[0];
    if (best && best.sc >= 0.6) return { p, kind: "dudoso", store: best.s, score: best.sc, dist: dist(best.s), near };
    return { p, kind: "nueva", score: best?.sc ?? 0, dist: null, near };
  });

  // Dos PDV distintos que caen en la misma tienda de la base.
  const byStore = new Map<string, Res[]>();
  for (const r of res) if (r.store) byStore.set(r.store.store_id, [...(byStore.get(r.store.store_id) ?? []), r]);
  const collisions = [...byStore.values()].filter((v) => v.length > 1);

  const fmtD = (d: number | null) => (d == null ? "—" : d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);
  const L: string[] = [];
  const today = new Date().toISOString().slice(0, 10);
  L.push(`# Cruce de tiendas del CSV de rutas — ${today}`, "", `Fuente: \`${path.basename(file)}\`. Solo lectura: nada se escribió en la base.`, "");
  const count = (rs: Res[], k: Kind) => rs.filter((r) => r.kind === k).length;
  L.push("| Región | PDV | Exactos | Probables | Dudosos | Nuevas | Sin GPS |", "| :--- | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const reg of [...new Set(pdvs.map((p) => p.region))]) {
    const rs = res.filter((r) => r.p.region === reg);
    L.push(`| ${reg} | ${rs.length} | ${count(rs, "exacto")} | ${count(rs, "probable")} | ${count(rs, "dudoso")} | ${count(rs, "nueva")} | ${rs.filter((r) => r.p.lat == null).length} |`);
  }
  L.push("");

  const inactive = res.filter((r) => r.store && !r.store.active);
  L.push(`Tiendas que hoy están **inactivas** en la base y se reactivarían: ${inactive.length}.`, "");

  const table = (title: string, rs: Res[]) => {
    if (!rs.length) return;
    L.push(`## ${title} (${rs.length})`, "", "| PDV | Mercaderista | CSV | Base | Activa | Similitud | Distancia | Hoy la visita |", "| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |");
    for (const r of rs.sort((a, b) => a.p.merc.localeCompare(b.p.merc) || a.score - b.score)) {
      const owners = r.store ? [...(ownersOf.get(r.store.store_id) ?? [])].join(", ") : "";
      L.push(`| ${r.p.id} | ${r.p.mercName} | ${r.p.tienda} | ${r.store?.name ?? "—"} | ${r.store ? (r.store.active ? "sí" : "**no**") : "—"} | ${r.score.toFixed(2)} | ${fmtD(r.dist)} | ${owners || "—"} |`);
    }
    L.push("");
  };
  table("Dudosos — confirmar", res.filter((r) => r.kind === "dudoso"));
  table("Probables", res.filter((r) => r.kind === "probable"));

  // Tiendas que hoy visita otra persona.
  const moved = res.filter((r) => r.store && ownersOf.has(r.store.store_id) && !ownersOf.get(r.store.store_id)!.has(MERC_NAME[r.p.merc]));
  table("Cambian de mercaderista", moved);

  // Mismo PDV, pero la coordenada del CSV y la de la base no coinciden.
  table("GPS del CSV a más de 500 m del de la base", res.filter((r) => r.store && r.dist != null && r.dist > 500));
  table("Se reactivarían (hoy inactivas en la base)", res.filter((r) => r.store && !r.store.active));

  const nuevas = res.filter((r) => r.kind === "nueva");
  if (nuevas.length) {
    L.push(`## Nuevas — no existen en la base (${nuevas.length})`, "", "| PDV | Mercaderista | Tienda | Cadena | Región / zona | GPS | Base más cercana |", "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |");
    for (const r of nuevas.sort((a, b) => a.p.region.localeCompare(b.p.region) || a.p.cadena.localeCompare(b.p.cadena)))
      L.push(`| ${r.p.id} | ${r.p.mercName} | ${r.p.tienda} | ${r.p.cadena} | ${r.p.region} · ${r.p.zona} | ${r.p.lat != null ? "sí" : "**no**"} | ${r.near && r.near.d < 1000 ? `${r.near.s.name} (${fmtD(r.near.d)})` : "—"} |`);
    L.push("");
  }

  if (collisions.length) {
    L.push(`## Dos PDV del CSV caen en la misma tienda de la base (${collisions.length})`, "");
    for (const c of collisions) L.push(`- **${c[0].store!.name}** ← ${c.map((r) => `${r.p.id} "${r.p.tienda}" (${r.p.mercName}, ${r.kind})`).join(" · ")}`);
    L.push("");
  }

  // Tiendas con ruta futura que el CSV no menciona.
  const matched = new Set(res.filter((r) => r.store).map((r) => r.store!.store_id));
  const dropped = [...ownersOf].filter(([s]) => !matched.has(s));
  if (dropped.length) {
    L.push(`## Con ruta cargada pero ausentes del CSV (${dropped.length})`, "");
    for (const [s, o] of dropped) L.push(`- ${stores.find((x) => x.store_id === s)?.name ?? s} — ${[...o].join(", ")}`);
    L.push("");
  }

  const outDir = path.join(__dirname, "../datos/revision");
  fs.mkdirSync(outDir, { recursive: true });
  const md = path.join(outDir, `revision-rutas-csv-${today}.md`);
  fs.writeFileSync(md, L.join("\n"));
  const csv = path.join(outDir, `cruce-pdv-${today}.csv`);
  fs.writeFileSync(csv, "﻿" + ["ID_PDV;Mercaderista;Tienda_CSV;Cadena;Region;Cruce;store_id;Tienda_base;Activa;Similitud;Distancia_m",
    ...res.map((r) => [r.p.id, r.p.mercName, r.p.tienda, r.p.cadena, r.p.region, r.kind, r.store?.store_id ?? "", r.store?.name ?? "",
      r.store ? (r.store.active ? "si" : "no") : "", r.score.toFixed(2), r.dist == null ? "" : Math.round(r.dist)].join(";"))].join("\r\n"));
  console.log(`Informe: ${md}\nMapeo:   ${csv}`);
  for (const reg of [...new Set(pdvs.map((p) => p.region))]) {
    const rs = res.filter((r) => r.p.region === reg);
    console.log(`${reg}: ${rs.length} PDV — exacto ${count(rs, "exacto")}, probable ${count(rs, "probable")}, dudoso ${count(rs, "dudoso")}, nueva ${count(rs, "nueva")}`);
  }
  console.log(`inactivas a reactivar ${inactive.length}, colisiones ${collisions.length}, con ruta y fuera del CSV ${dropped.length}, cambian de mercaderista ${moved.length}`);
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });

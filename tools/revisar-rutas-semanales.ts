// tools/revisar-rutas-semanales.ts
//
// SOLO LECTURA. Revisa Excel "Plan de visitas" contra la base antes de cargarlos:
//   - cruza cada nombre de tienda con `stores` (exacto / probable / dudoso / sin match)
//   - compara el plan del Excel con las rutas futuras ya cargadas por mercaderista
// Escribe un informe en datos/revision/.
//
//   npx tsx tools/revisar-rutas-semanales.ts "<excel1>" ["<excel2>" ...]
import * as fs from "fs";
import * as path from "path";
import { makeServiceClient } from "./ingesta/supabase";
import { parseRutasSemanales, normStore, similarity, PlanEntry } from "./ingesta/parseRutasSemanales";
import { generateRouteDates } from "./ingesta/routeDates";

// Nombre de la hoja/NOMBRE -> correo. Alias en mayusculas sin acentos.
const MERCH: Record<string, string> = {
  "ELVIS RONDON": "erondon@ponce-benzo.com",
  "WILLIAM FERMIN": "wfermin@ponce-benzo.com",
  "WILLIAN FERMIN": "wfermin@ponce-benzo.com",
  "EDUWARD MARTINEZ": "emartinez@ponce-benzo.com",
  "CARLOS ZURITA": "czurita@ponce-benzo.com",
  "EUGENIO GALLARDO": "eugeniointel@gmail.com",
  "DANIEL": "danielperazavillegas@gmail.com",
  "CARLOS FARIA": "carlosalfonsofaria@gmail.com",
};
const keyName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

interface Store { store_id: string; name: string; active: boolean; client: string | null; ciudad: string | null; estado: string | null }

async function main() {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error("Uso: npx tsx tools/revisar-rutas-semanales.ts <excel> [...]");
  const sb = makeServiceClient();

  const stores: Store[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("stores")
      .select("store_id,name,active,ciudad,estado,clients(name)").range(from, from + 999);
    if (error) throw new Error(`stores: ${error.message}`);
    for (const s of data as any[]) stores.push({ ...s, client: s.clients?.name ?? null });
    if (data.length < 1000) break;
  }
  const { data: users, error: uErr } = await sb.from("users").select("id,email,full_name");
  if (uErr) throw new Error(uErr.message);
  const userByEmail = new Map(users!.map((u) => [u.email.toLowerCase(), u]));
  const storeName = new Map(stores.map((s) => [s.store_id, s.name]));

  const normIdx = new Map<string, Store[]>();
  for (const s of stores) {
    const k = normStore(s.name);
    normIdx.set(k, [...(normIdx.get(k) ?? []), s]);
  }

  type Match = { kind: "exacto" | "probable" | "dudoso" | "sin match"; store?: Store; score: number; alt?: Store };
  const matchCache = new Map<string, Match>();
  function match(raw: string): Match {
    const n = normStore(raw);
    if (matchCache.has(n)) return matchCache.get(n)!;
    let m: Match;
    // Primero solo activas; las inactivas solo si ninguna activa se parece.
    const exact = normIdx.get(n)?.find((s) => s.active);
    const ranked = (pool: Store[]) => pool.map((s) => ({ s, sc: similarity(n, normStore(s.name)) })).sort((a, b) => b.sc - a.sc);
    const act = ranked(stores.filter((s) => s.active));
    if (exact) {
      m = { kind: "exacto", store: exact, score: 1 };
    } else if (act[0].sc >= 0.6) {
      const [b1, b2] = act;
      m = { kind: b1.sc >= 0.85 ? "probable" : "dudoso", store: b1.s, score: b1.sc, alt: b2?.s };
    } else {
      const exactInactive = normIdx.get(n)?.[0];
      const [b1, b2] = exactInactive ? [{ s: exactInactive, sc: 1 }] : ranked(stores);
      const kind = b1.sc >= 1 ? "exacto" : b1.sc >= 0.85 ? "probable" : b1.sc >= 0.6 ? "dudoso" : "sin match";
      m = { kind, store: kind === "sin match" ? undefined : b1.s, score: b1.sc, alt: b2?.s };
    }
    matchCache.set(n, m);
    return m;
  }

  const today = new Date(Date.UTC(2026, 9, 8)); // desde mañana: hoy ya puede haber jornada abierta
  const end = new Date(Date.UTC(2026, 11, 31));
  const L: string[] = [];
  L.push(`# Revisión de rutas — ${new Date().toISOString().slice(0, 10)}`, "");
  L.push("Solo lectura: nada se escribió en la base.", "");

  for (const file of files) {
    const entries = parseRutasSemanales(file);
    L.push(`## ${path.basename(file)}`, "");
    const bySheet = new Map<string, PlanEntry[]>();
    for (const e of entries) bySheet.set(e.sheet, [...(bySheet.get(e.sheet) ?? []), e]);

    for (const [sheet, es] of bySheet) {
      const merch = es[0].merch;
      const email = merch ? MERCH[keyName(merch)] : undefined;
      const user = email ? userByEmail.get(email) : undefined;
      const weeks = new Set(es.map((e) => e.week));
      L.push(`### Hoja "${sheet}" — ${merch ?? "(sin NOMBRE)"} → ${user ? `${user.full_name} <${email}>` : "**SIN USUARIO**"}`, "");
      L.push(`Bloques semanales: ${weeks.size}. Visitas por semana: ${[...weeks].map((w) => es.filter((e) => e.week === w).length).join(" / ")}.`, "");

      // Tiendas unicas de la hoja y su cruce.
      const uniq = new Map<string, string>();
      for (const e of es) uniq.set(normStore(e.raw), e.raw);
      const rows = [...uniq.values()].map((raw) => ({ raw, m: match(raw) }));
      const counts = { exacto: 0, probable: 0, dudoso: 0, "sin match": 0 } as Record<string, number>;
      rows.forEach((r) => counts[r.m.kind]++);
      const inactive = rows.filter((r) => r.m.store && !r.m.store.active);
      L.push(`Tiendas distintas: ${rows.length} — exactas ${counts.exacto}, probables ${counts.probable}, dudosas ${counts.dudoso}, sin match ${counts["sin match"]}. Inactivas en la base: ${inactive.length}.`, "");
      const flagged = rows.filter((r) => r.m.kind !== "exacto" || !r.m.store?.active);
      if (flagged.length) {
        L.push("| Excel | Cruce | Tienda en la base | Activa | Similitud |", "| :--- | :--- | :--- | :--- | ---: |");
        for (const r of flagged.sort((a, b) => a.m.score - b.m.score))
          L.push(`| ${r.raw} | ${r.m.kind} | ${r.m.store ? `${r.m.store.name} (${r.m.store.client ?? "sin cliente"})` : "—"} | ${r.m.store ? (r.m.store.active ? "sí" : "**no**") : "—"} | ${r.m.score.toFixed(2)} |`);
        L.push("");
      }
      // Duplicados dentro del mismo dia.
      const dupKey = new Map<string, number>();
      for (const e of es) { const k = `${e.week}|${e.weekday}|${normStore(e.raw)}`; dupKey.set(k, (dupKey.get(k) ?? 0) + 1); }
      const dups = [...dupKey].filter(([, n]) => n > 1);
      if (dups.length) L.push(`Repetidas en el mismo día: ${dups.map(([k]) => k.split("|")[2] + ` (sem ${k.split("|")[0]}, día ${k.split("|")[1]})`).join("; ")}.`, "");

      // Comparacion con rutas cargadas (solo si hay usuario).
      if (!user) continue;
      const plan = new Map<string, Set<string>>(); // fecha -> store_ids
      for (const e of es) {
        const st = match(e.raw).store;
        if (!st) continue;
        const wk = e.week === 1 ? [1, 5] : [e.week];
        for (const d of generateRouteDates({ weekdays: [e.weekday], weeks: wk }, today, end)) {
          plan.set(d, (plan.get(d) ?? new Set()).add(st.store_id));
        }
      }
      const { data: cur, error } = await sb.from("routes").select("route_date,store_ids,is_special")
        .eq("user_id", user.id).gte("route_date", today.toISOString().slice(0, 10)).lte("route_date", "2026-12-31");
      if (error) throw new Error(error.message);
      const curMap = new Map<string, Set<string>>();
      for (const r of cur!) curMap.set(r.route_date, new Set(r.store_ids));
      const curStores = new Set([...curMap.values()].flatMap((s) => [...s]));
      const newStores = new Set([...plan.values()].flatMap((s) => [...s]));
      const added = [...newStores].filter((s) => !curStores.has(s)).map((s) => storeName.get(s));
      const removed = [...curStores].filter((s) => !newStores.has(s)).map((s) => storeName.get(s));
      const dates = new Set([...plan.keys(), ...curMap.keys()]);
      let changed = 0;
      for (const d of dates) {
        const a = plan.get(d) ?? new Set(), b = curMap.get(d) ?? new Set();
        if (a.size !== b.size || [...a].some((x) => !b.has(x))) changed++;
      }
      const visits = (m: Map<string, Set<string>>) => [...m.values()].reduce((n, s) => n + s.size, 0);
      L.push(`**Contra lo cargado (8-oct → 31-dic):** hoy ${curMap.size} días / ${visits(curMap)} visitas; con el Excel ${plan.size} días / ${visits(plan)} visitas. Días que cambian: ${changed}.`, "");
      if (added.length) L.push(`- Tiendas que **entran** a su ruta: ${added.sort().join(", ")}`);
      if (removed.length) L.push(`- Tiendas que **salen** de su ruta: ${removed.sort().join(", ")}`);
      if (cur!.some((r) => r.is_special)) L.push(`- Ojo: tiene rutas especiales en ese rango (${cur!.filter((r) => r.is_special).length}).`);
      L.push("");
    }
  }
  const out = path.join(__dirname, "../datos/revision/revision-rutas-2026-10-07.md");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, L.join("\n"));
  console.log(`Informe: ${out}`);
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FILTRO_VACIO, filtrarLista, formatAtienden, formatCumplimiento, formatOportunidades, formatUltimaVisita,
  formatZonas, parseListaParams, serializeListaParams, type ClienteResumen,
} from "./lista";

const base: ClienteResumen = {
  client_id: "c1", name: "FARMATODO", rif: "J-00030744-1", business_channel: "farmacia", status: "activo",
  sucursales: 3, estados: ["Miranda", "Distrito Capital"], municipios: ["Baruta", "Chacao", "Libertador"],
  contacto_nombre: "María", contacto_cargo: "Compradora", atienden: ["Ana Pérez"], atienden_ids: ["u1"],
  ultima_visita: "2026-10-09", planificadas: 10, hechas: 9, opps_abiertas: 2, monto_abierto: 16700,
};
const prospecto: ClienteResumen = {
  ...base, client_id: "c2", name: "Farmacia Ñaña", rif: null, status: "prospecto", sucursales: 0, estados: [],
  municipios: [], contacto_nombre: null, contacto_cargo: null, atienden: [], atienden_ids: [],
  ultima_visita: null, planificadas: 0, hechas: 0, opps_abiertas: 0, monto_abierto: 0,
};
const geo = [
  { client_id: "c1", estado: "Miranda", municipio: "Baruta" },
  { client_id: "c1", estado: "Miranda", municipio: "Chacao" },
  { client_id: "c1", estado: "Distrito Capital", municipio: "Libertador" },
];

test("prospecto vacío: todo en guion, nada de NaN ni undefined", () => {
  assert.equal(formatZonas(prospecto.estados), "—");
  assert.equal(formatUltimaVisita(prospecto.ultima_visita, "2026-10-10"), "—");
  assert.equal(formatCumplimiento(prospecto.planificadas, prospecto.hechas), "—");
  assert.equal(formatOportunidades(prospecto.opps_abiertas, prospecto.monto_abierto), "—");
  assert.equal(formatAtienden(prospecto.atienden), "Sin asignar");
});

test("formatos con datos", () => {
  assert.equal(formatZonas(["Caracas", "Zulia", "Lara", "Falcón", "Mérida"]), "Caracas, Zulia, Lara +2");
  assert.equal(formatZonas(["Caracas", "Zulia"]), "Caracas, Zulia");
  assert.equal(formatUltimaVisita("2026-10-10", "2026-10-10"), "Hoy");
  assert.equal(formatUltimaVisita("2026-10-09", "2026-10-10"), "Ayer");
  assert.equal(formatUltimaVisita("2026-09-30", "2026-10-10"), "Hace 10 días");
  assert.equal(formatCumplimiento(10, 9), "90%");
  assert.equal(formatCumplimiento(3, 2), "67%");
  assert.equal(formatOportunidades(2, 16700), "2 · $16.700");
  assert.equal(formatAtienden(["Ana Pérez", "Luis Gómez"]), "Ana Pérez, Luis Gómez");
});

test("búsqueda por nombre sin acentos y por RIF con o sin guiones", () => {
  const rows = [base, prospecto];
  const f = (q: string) => filtrarLista(rows, geo, { ...FILTRO_VACIO, q }).map((r) => r.client_id);
  assert.deepEqual(f("nana"), ["c2"]);
  assert.deepEqual(f("farma"), ["c1", "c2"]);
  assert.deepEqual(f("j00030744"), ["c1"]);
  assert.deepEqual(f("J-00030744-1"), ["c1"]);
});

test("filtros de estado del cliente, vendedor y zona", () => {
  const rows = [base, prospecto];
  const ids = (f: Partial<typeof FILTRO_VACIO>) => filtrarLista(rows, geo, { ...FILTRO_VACIO, ...f }).map((r) => r.client_id);
  assert.deepEqual(ids({ estado: "prospecto" }), ["c2"]);
  assert.deepEqual(ids({ estado: "activo" }), ["c1"]);
  assert.deepEqual(ids({ vendedor: "u1" }), ["c1"]);
  // Con zona, un prospecto sin sucursales no entra y el conteo es el de la zona.
  const enMiranda = filtrarLista(rows, geo, { ...FILTRO_VACIO, geo: "Miranda" });
  assert.deepEqual(enMiranda.map((r) => [r.client_id, r.sucursales]), [["c1", 2]]);
  const enBaruta = filtrarLista(rows, geo, { ...FILTRO_VACIO, geo: "Miranda", municipio: "Baruta" });
  assert.deepEqual(enBaruta.map((r) => r.sucursales), [1]);
});

test("URL: ida y vuelta; estado inventado se ignora", () => {
  const f = { q: "farma", estado: "prospecto" as const, geo: "Miranda", municipio: "Baruta", vendedor: "u1" };
  assert.deepEqual(parseListaParams(new URLSearchParams(serializeListaParams(f))), f);
  assert.equal(serializeListaParams(FILTRO_VACIO), "");
  assert.equal(parseListaParams(new URLSearchParams("estado=borrado")).estado, "");
});

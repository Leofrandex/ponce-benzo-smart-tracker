import { test } from "node:test";
import assert from "node:assert/strict";
import {
  closeRequirement, dbErrorMessage, EMPTY_DEAL_FILTERS, filterDeals, formatUsd,
  canEditDeal, dealsQueCierran, groupDealsByStage, parseDealParams, serializeDealParams,
} from "./pipeline";
import type { DealRow, Stage } from "./types";

const stages: Stage[] = [
  { stage_id: "won", name: "Ganado", position: 5, kind: "won" },
  { stage_id: "s1", name: "Prospección", position: 1, kind: "open" },
  { stage_id: "s2", name: "Propuesta", position: 2, kind: "open" },
];
const deal = (id: string, stage: string, amount: number, close: string | null, extra: Partial<DealRow> = {}): DealRow => ({
  deal_id: id, title: `Negocio ${id}`, client_id: "c", client_name: "Farmacia Sol", owner_user_id: "u1", owner_name: "Juan",
  stage_id: stage, amount, expected_close_date: close, deal_type: "linea_nueva", closed_at: null, ...extra,
});

test("agrupa por etapa en orden de posición, suma y ordena por cierre (sin fecha al final)", () => {
  const cols = groupDealsByStage(stages, [deal("a", "s1", 100.5, null), deal("b", "s1", 200, "2026-11-01"), deal("c", "won", 50, "2026-10-01")]);
  assert.deepEqual(cols.map((c) => c.stage.stage_id), ["s1", "s2", "won"]);
  assert.deepEqual(cols[0].deals.map((d) => d.deal_id), ["b", "a"]);
  assert.equal(cols[0].total, 300.5);
  assert.equal(cols[1].total, 0);
  assert.deepEqual(cols[1].deals, []);
});

test("una oportunidad en una etapa que ya no existe no aparece en ninguna columna ni rompe", () => {
  const cols = groupDealsByStage(stages, [deal("x", "borrada", 10, null)]);
  assert.equal(cols.reduce((n, c) => n + c.deals.length, 0), 0);
});

test("closeRequirement según el tipo de etapa", () => {
  assert.equal(closeRequirement("open"), "none");
  assert.equal(closeRequirement("won"), "won_note");
  assert.equal(closeRequirement("lost"), "lost_reason");
});

test("filtros: ida y vuelta por la URL; tipo inválido se ignora", () => {
  const f = { owner: "u1", type: "linea_nueva" as const, q: "sol" };
  assert.deepEqual(parseDealParams(new URLSearchParams(serializeDealParams(f))), f);
  assert.deepEqual(parseDealParams(new URLSearchParams("tipo=inventado")), EMPTY_DEAL_FILTERS);
  assert.equal(serializeDealParams(EMPTY_DEAL_FILTERS), "");
});

test("filterDeals por dueño, tipo y texto (sin acentos ni mayúsculas)", () => {
  const ds = [deal("a", "s1", 1, null), deal("b", "s1", 1, null, { owner_user_id: "u2", client_name: "Gama Plus", deal_type: "cliente_nuevo" })];
  assert.deepEqual(filterDeals(ds, { ...EMPTY_DEAL_FILTERS, owner: "u2" }).map((d) => d.deal_id), ["b"]);
  assert.deepEqual(filterDeals(ds, { ...EMPTY_DEAL_FILTERS, type: "linea_nueva" }).map((d) => d.deal_id), ["a"]);
  assert.deepEqual(filterDeals(ds, { ...EMPTY_DEAL_FILTERS, q: "GAMA" }).map((d) => d.deal_id), ["b"]);
  assert.deepEqual(filterDeals(ds, { ...EMPTY_DEAL_FILTERS, q: "negócio a" }).map((d) => d.deal_id), ["a"]);
});

test("formatUsd: miles con punto, sin decimales", () => {
  assert.equal(formatUsd(0), "$0");
  assert.equal(formatUsd(1234.6), "$1.235");
  assert.equal(formatUsd(1500000), "$1.500.000");
});

test("dbErrorMessage traduce los códigos de la base", () => {
  assert.match(dbErrorMessage('ganado_requiere_nota'), /nota/);
  assert.match(dbErrorMessage("perdido_requiere_motivo"), /motivo/);
  assert.match(dbErrorMessage("cliente_existe"), /ya existe/);
  assert.match(dbErrorMessage('new row violates row-level security policy for table "deals"'), /permiso/);
  assert.equal(dbErrorMessage("otro error raro"), "otro error raro");
});

test("dbErrorMessage: dueño sin acceso al cliente y sucursal sin cliente", () => {
  assert.match(dbErrorMessage("dueno_sin_cliente"), /no atiende/);
  assert.match(dbErrorMessage("sucursal_sin_cliente"), /no tiene cliente/);
});

test("dealsQueCierran: propias, abiertas, con cierre entre hoy y hoy+días, en orden", () => {
  const d = (deal_id: string, owner_user_id: string, expected_close_date: string | null, closed_at: string | null = null): DealRow => ({
    deal_id, title: deal_id, client_id: "c", client_name: "C", owner_user_id, owner_name: "", stage_id: "s",
    amount: 1, expected_close_date, deal_type: "cliente_nuevo", closed_at,
  });
  const deals = [
    d("hoy", "yo", "2026-10-10"),
    d("limite", "yo", "2026-10-17"),
    d("despues", "yo", "2026-10-18"),
    d("vencida", "yo", "2026-10-09"),
    d("ajena", "otro", "2026-10-11"),
    d("cerrada", "yo", "2026-10-12", "2026-10-05T10:00:00Z"),
    d("sinfecha", "yo", null),
    d("manana", "yo", "2026-10-11"),
  ];
  assert.deepEqual(dealsQueCierran(deals, "yo", "2026-10-10", 7).map((x) => x.deal_id), ["hoy", "manana", "limite"]);
});

test("canEditDeal: dueno con Ventas en edicion, admin si; otro miembro o Ventas en lectura no", () => {
  const perms = (type: "administrador" | "miembro", ventas: "edicion" | "lectura") =>
    ({ type, cartera: "ninguno", ventas, trade: "ninguno", reporteSuelto: false }) as const;
  const deal = { owner_user_id: "u1" };
  assert.equal(canEditDeal(perms("miembro", "edicion"), "u1", deal), true);
  assert.equal(canEditDeal(perms("miembro", "edicion"), "u2", deal), false);
  assert.equal(canEditDeal(perms("administrador", "edicion"), "u2", deal), true);
  assert.equal(canEditDeal(perms("miembro", "lectura"), "u1", deal), false);
  assert.equal(canEditDeal(perms("miembro", "edicion"), undefined, deal), false);
});

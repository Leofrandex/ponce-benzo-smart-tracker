import test from "node:test";
import assert from "node:assert/strict";
import { normalizar, controles, hayCambios, type FichaState } from "./fichaRules";

const base: FichaState = {
  account_type: "miembro", cartera: "lectura", ventas: "edicion", trade: "ninguno",
  can_report_adhoc: false, active: true, client_ids: ["a", "b"],
};

test("normalizar mercaderista: areas en ninguno y client_ids vacio", () => {
  const r = normalizar({ ...base, account_type: "mercaderista", cartera: "edicion", can_report_adhoc: true });
  assert.deepEqual([r.cartera, r.ventas, r.trade], ["ninguno", "ninguno", "ninguno"]);
  assert.equal(r.can_report_adhoc, true);
  assert.deepEqual(r.client_ids, []);
});

test("normalizar administrador: areas en edicion, client_ids vacio", () => {
  const r = normalizar({ ...base, account_type: "administrador" });
  assert.deepEqual([r.cartera, r.ventas, r.trade], ["edicion", "edicion", "edicion"]);
  assert.deepEqual(r.client_ids, []);
});

test("normalizar miembro: suelto false, conserva areas y clientes", () => {
  const r = normalizar({ ...base, can_report_adhoc: true });
  assert.equal(r.can_report_adhoc, false);
  assert.equal(r.cartera, "lectura");
  assert.deepEqual(r.client_ids, ["a", "b"]);
});

test("normalizar no muta la entrada", () => {
  const s = { ...base, client_ids: ["x"] };
  const r = normalizar(s);
  assert.notEqual(r, s);
  assert.notEqual(r.client_ids, s.client_ids);
});

test("controles de un miembro", () => {
  assert.deepEqual(controles(base, false), { areas: true, suelto: false, clientes: true, tipo: true, activo: true });
});

test("controles de un mercaderista", () => {
  const c = controles({ ...base, account_type: "mercaderista" }, false);
  assert.equal(c.areas, false);
  assert.equal(c.clientes, false);
  assert.equal(c.suelto, true);
});

test("controles de un administrador: areas fijas, suelto permitido", () => {
  const c = controles({ ...base, account_type: "administrador" }, false);
  assert.deepEqual(c, { areas: false, suelto: true, clientes: false, tipo: true, activo: true });
});

test("controles con esYoMismo deshabilita tipo y activo", () => {
  const c = controles({ ...base, account_type: "administrador" }, true);
  assert.equal(c.tipo, false);
  assert.equal(c.activo, false);
});

test("hayCambios ignora el orden de client_ids", () => {
  assert.equal(hayCambios(base, { ...base, client_ids: ["b", "a"] }), false);
  assert.equal(hayCambios(base, { ...base, client_ids: ["a"] }), true);
  assert.equal(hayCambios(base, { ...base, ventas: "lectura" }), true);
  assert.equal(hayCambios(base, { ...base, active: false }), true);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  enRango, formatFecha, fueraDeLimite, hoyLocal, isoDe, limitar, mesDe, mesMatriz, moverFoco, sumarMeses,
} from "./calendario";

test("matriz del mes: lunes primero, relleno con null, semanas completas", () => {
  const m = mesMatriz(2026, 9); // octubre 2026: el 1 es jueves
  assert.equal(m.length, 5);
  assert.deepEqual(m[0], [null, null, null, "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04"]);
  assert.deepEqual(m[4], ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", null]);
  assert.ok(m.every((s) => s.length === 7));
});

test("isoDe normaliza desbordes y mesDe lo inverso", () => {
  assert.equal(isoDe(2026, 11, 32), "2027-01-01");
  assert.deepEqual(mesDe("2026-10-14"), { y: 2026, m0: 9 });
});

test("sumarMeses recorta al último día del mes destino", () => {
  assert.equal(sumarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(sumarMeses("2026-03-15", -3), "2025-12-15");
});

test("teclado: flechas, páginas, inicio y fin de semana; otra tecla no mueve", () => {
  assert.equal(moverFoco("2026-10-01", "ArrowLeft"), "2026-09-30");
  assert.equal(moverFoco("2026-10-01", "ArrowRight"), "2026-10-02");
  assert.equal(moverFoco("2026-10-01", "ArrowUp"), "2026-09-24");
  assert.equal(moverFoco("2026-10-01", "ArrowDown"), "2026-10-08");
  assert.equal(moverFoco("2026-10-31", "PageDown"), "2026-11-30");
  assert.equal(moverFoco("2026-10-01", "PageUp"), "2026-09-01");
  assert.equal(moverFoco("2026-10-01", "Home"), "2026-09-28");
  assert.equal(moverFoco("2026-10-01", "End"), "2026-10-04");
  assert.equal(moverFoco("2026-10-01", "a"), null);
});

test("límites: fuera, recorte y rango estricto", () => {
  assert.equal(fueraDeLimite("2026-10-12", undefined, "2026-10-11"), true);
  assert.equal(fueraDeLimite("2026-10-11", "2026-10-11", "2026-10-11"), false);
  assert.equal(limitar("2026-10-20", "2026-10-01", "2026-10-11"), "2026-10-11");
  assert.equal(limitar("2026-09-20", "2026-10-01", undefined), "2026-10-01");
  assert.equal(enRango("2026-10-05", "2026-10-01", "2026-10-10"), true);
  assert.equal(enRango("2026-10-01", "2026-10-01", "2026-10-10"), false);
  assert.equal(enRango("2026-10-05", "", ""), false);
});

test("formato corto y hoy local", () => {
  assert.equal(formatFecha("2026-10-14"), "14 oct 2026");
  assert.equal(formatFecha(""), "");
  assert.equal(formatFecha("basura"), "");
  assert.equal(hoyLocal(new Date(2026, 9, 11, 23, 30)), "2026-10-11");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoACheck, siguienteCheck } from "./checkbox";

test("al hacer clic: marcada se desmarca; vacía o a medias se marca", () => {
  assert.equal(siguienteCheck(true), false);
  assert.equal(siguienteCheck(false), true);
  assert.equal(siguienteCheck("mixed"), true);
});

test("estado de grupo del mapa a casilla", () => {
  assert.equal(estadoACheck("todas"), true);
  assert.equal(estadoACheck("algunas"), "mixed");
  assert.equal(estadoACheck("ninguna"), false);
});

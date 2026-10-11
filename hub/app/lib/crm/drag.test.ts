import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_TILT, decayTilt, dropTarget, tiltStep } from "./drag";

test("tiltStep: se acerca a la inclinación que pide la velocidad, acotada a ±8°", () => {
  assert.equal(tiltStep(0, 10), 1.5);           // objetivo 6°, avanza 25 %
  assert.equal(tiltStep(0, -10), -1.5);
  let r = 0;
  for (let i = 0; i < 100; i++) r = tiltStep(r, 1000);
  assert.ok(r <= MAX_TILT && r > MAX_TILT - 0.01);
  for (let i = 0; i < 100; i++) r = tiltStep(r, -1000);
  assert.ok(r >= -MAX_TILT && r < -MAX_TILT + 0.01);
});

test("decayTilt: quieta vuelve a 0 y se apaga del todo", () => {
  assert.equal(decayTilt(5), 4);
  assert.equal(decayTilt(0.1), 0);
  assert.equal(decayTilt(0), 0);
  let r = 8;
  for (let i = 0; i < 40; i++) r = decayTilt(r);
  assert.equal(r, 0);
});

test("dropTarget: misma columna o fuera de columnas no mueve nada", () => {
  assert.equal(dropTarget("s1", "s2"), "s2");
  assert.equal(dropTarget("s1", "s1"), null);
  assert.equal(dropTarget("s1", null), null);
  assert.equal(dropTarget("s1", undefined), null);
  assert.equal(dropTarget(undefined, "s2"), null);
});

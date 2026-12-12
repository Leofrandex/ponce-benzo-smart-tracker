import test from "node:test";
import assert from "node:assert/strict";
import { generarPassword, PALABRAS } from "./password";

test("formato Palabra-Palabra-Palabra-NN", () => {
  for (let i = 0; i < 50; i++) {
    assert.match(generarPassword(), /^[A-Z][a-z]+-[A-Z][a-z]+-[A-Z][a-z]+-\d{2}$/);
  }
});

test("con rand fijo es determinista", () => {
  const rand = () => 0;
  const p = generarPassword(rand);
  const w = PALABRAS[0][0].toUpperCase() + PALABRAS[0].slice(1);
  assert.equal(p, `${w}-${w}-${w}-00`);
  assert.equal(generarPassword(rand), p);
});

test("rand recibe el maximo y el numero queda en 00-99", () => {
  const maxes: number[] = [];
  generarPassword((m) => { maxes.push(m); return m - 1; });
  assert.deepEqual(maxes, [PALABRAS.length, PALABRAS.length, PALABRAS.length, 100]);
});

test("PALABRAS: 200+, ascii minuscula, 4-8 letras, sin duplicados", () => {
  assert.ok(PALABRAS.length >= 200);
  assert.ok(!PALABRAS.some((w) => /[áéíóúñü]/.test(w)));
  assert.ok(PALABRAS.every((w) => /^[a-z]{4,8}$/.test(w)));
  assert.equal(new Set(PALABRAS).size, PALABRAS.length);
});

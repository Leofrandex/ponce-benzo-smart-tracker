import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarOrden, idsAbiertas, nombreValido } from "./etapas";

const S = (stage_id: string, kind: string) => ({ stage_id, kind });
const lista = [S("a", "open"), S("b", "open"), S("c", "open"), S("w", "won"), S("l", "lost")];
const ids = (xs: { stage_id: string }[]) => xs.map((x) => x.stage_id);

test("mover la abierta 0 a la 2 reordena solo las abiertas", () => {
  assert.deepEqual(ids(aplicarOrden(lista, 0, 2)), ["b", "c", "a", "w", "l"]);
});

test("mover hacia la posición de Ganado deja Ganado y Perdido al final", () => {
  assert.deepEqual(ids(aplicarOrden(lista, 0, 3)), ["b", "c", "a", "w", "l"]);
  assert.deepEqual(ids(aplicarOrden(lista, 1, 4)), ["a", "c", "b", "w", "l"]);
});

test("mover una etapa fija o un índice inválido no cambia nada", () => {
  assert.deepEqual(ids(aplicarOrden(lista, 3, 0)), ["a", "b", "c", "w", "l"]);
  assert.deepEqual(ids(aplicarOrden(lista, 9, 0)), ["a", "b", "c", "w", "l"]);
});

test("idsAbiertas devuelve solo las abiertas en orden", () => {
  assert.deepEqual(idsAbiertas(lista), ["a", "b", "c"]);
});

test("nombreValido: vacío y repetido sin distinguir mayúsculas ni espacios", () => {
  assert.equal(nombreValido("   ", []), "vacio");
  assert.equal(nombreValido("  prospección ", ["Prospección"]), "repetido");
  assert.equal(nombreValido("Nueva", ["Prospección"]), null);
});

test("nombreValido: el nombre propio no cuenta como repetido", () => {
  assert.equal(nombreValido("prospección", ["Prospección", "Otra"], "Prospección"), null);
  assert.equal(nombreValido("otra", ["Prospección", "Otra"], "Prospección"), "repetido");
});

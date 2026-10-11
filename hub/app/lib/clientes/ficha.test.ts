import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCumple, parseFichaTab } from "./ficha";

test("pestaña: válida se respeta; ausente, vacía o inventada abre Sucursales", () => {
  assert.equal(parseFichaTab("contactos"), "contactos");
  assert.equal(parseFichaTab("oportunidades"), "oportunidades");
  assert.equal(parseFichaTab(null), "sucursales");
  assert.equal(parseFichaTab(""), "sucursales");
  assert.equal(parseFichaTab("historial"), "sucursales");
});

test("cumpleaños: día y mes cortos; sin dato, guion", () => {
  assert.equal(formatCumple("1990-10-14"), "14 oct");
  assert.equal(formatCumple("1985-01-02"), "2 ene");
  assert.equal(formatCumple(null), "—");
  assert.equal(formatCumple("basura"), "—");
});

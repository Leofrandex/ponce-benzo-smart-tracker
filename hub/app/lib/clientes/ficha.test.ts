import { test } from "node:test";
import assert from "node:assert/strict";
import { etapaDeOportunidad, formatCumple, parseFichaTab } from "./ficha";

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

test("etapa de la oportunidad: nombre y tipo; sin etapa conocida, guion abierto", () => {
  const stages = [
    { stage_id: "s1", name: "Contacto", position: 1, kind: "open" as const },
    { stage_id: "s9", name: "Ganado", position: 9, kind: "won" as const },
  ];
  assert.deepEqual(etapaDeOportunidad("s9", stages), { nombre: "Ganado", kind: "won" });
  assert.deepEqual(etapaDeOportunidad("zz", stages), { nombre: "—", kind: "open" });
  assert.deepEqual(etapaDeOportunidad("s1", []), { nombre: "—", kind: "open" });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG_ITEM, NAV_GROUPS, bottomNav, firstName, initials, isActive } from "./nav";

const item = (href: string) => NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === href)!;

test("grupos e ítems en el orden de la spec §3.1", () => {
  assert.deepEqual(NAV_GROUPS.map((g) => g.label), [null, "Cartera", "Ventas", "Trade"]);
  assert.deepEqual(
    NAV_GROUPS.flatMap((g) => g.items.map((i) => i.label)),
    ["Inicio", "Clientes", "Sucursales", "Pipeline", "Tareas", "Mercaderistas", "Mapa"],
  );
  assert.equal(item("/panel/tiendas").label, "Sucursales");
});

test("isActive: Inicio solo exacto; prefijos; Pipeline incluye oportunidades", () => {
  assert.equal(isActive(item("/panel"), "/panel"), true);
  assert.equal(isActive(item("/panel"), "/panel/clientes"), false);
  assert.equal(isActive(item("/panel/clientes"), "/panel/clientes/abc"), true);
  assert.equal(isActive(item("/panel/clientes"), "/panel/clientesx"), false);
  assert.equal(isActive(item("/panel/tiendas"), "/panel/tiendas/s1"), true);
  assert.equal(isActive(item("/panel/crm"), "/panel/crm"), true);
  assert.equal(isActive(item("/panel/crm"), "/panel/crm/oportunidades/d1"), true);
  assert.equal(isActive(item("/panel/crm"), "/panel/crmx"), false);
  assert.equal(isActive(CONFIG_ITEM, "/panel/configuracion/productos"), true);
});

test("barra inferior: 4 fijas; Configuración solo con permiso", () => {
  const sin = bottomNav(false);
  assert.deepEqual(sin.primary.map((i) => i.label), ["Inicio", "Clientes", "Pipeline", "Tareas"]);
  assert.deepEqual(sin.more.map((i) => i.label), ["Sucursales", "Mercaderistas", "Mapa"]);
  assert.deepEqual(bottomNav(true).more.map((i) => i.label), ["Sucursales", "Mercaderistas", "Mapa", "Configuración"]);
});

test("iniciales y primer nombre", () => {
  assert.equal(initials("Daniela Mori"), "DM");
  assert.equal(initials("  ana  "), "A");
  assert.equal(initials("María José Pérez Gómez"), "MG");
  assert.equal(initials(null), "?");
  assert.equal(firstName("Daniela Mori"), "Daniela");
  assert.equal(firstName(""), "");
  assert.equal(firstName(undefined), "");
});

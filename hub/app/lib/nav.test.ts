import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG_ITEM, NAV_GROUPS, bottomNav, firstName, initials, isActive, visibleNavGroups } from "./nav";
import { permsFromProfile, type Nivel } from "./permissions";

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

const perfil = (o: Partial<{ account_type: "administrador" | "miembro"; perm_cartera: Nivel; perm_ventas: Nivel; perm_trade: Nivel }>) =>
  permsFromProfile({ account_type: "miembro", perm_cartera: "ninguno", perm_ventas: "ninguno", perm_trade: "ninguno", can_report_adhoc: false, active: true, ...o });
const admin = perfil({ account_type: "administrador" });
const todoMiembro = perfil({ perm_cartera: "edicion", perm_ventas: "lectura", perm_trade: "lectura" });

test("barra inferior: 4 fijas; Configuración solo para administrador", () => {
  const sin = bottomNav(todoMiembro);
  assert.deepEqual(sin.primary.map((i) => i.label), ["Inicio", "Clientes", "Pipeline", "Tareas"]);
  assert.deepEqual(sin.more.map((i) => i.label), ["Sucursales", "Mercaderistas", "Mapa"]);
  assert.deepEqual(bottomNav(admin).more.map((i) => i.label), ["Sucursales", "Mercaderistas", "Mapa", "Configuración"]);
});

test("visibleNavGroups: un miembro sin Ventas no trae el grupo Ventas", () => {
  const p = perfil({ perm_cartera: "lectura", perm_trade: "edicion" });
  assert.deepEqual(visibleNavGroups(p).map((g) => g.label), [null, "Cartera", "Trade"]);
  assert.deepEqual(visibleNavGroups(admin).map((g) => g.label), [null, "Cartera", "Ventas", "Trade"]);
  assert.deepEqual(visibleNavGroups(permsFromProfile(null)).map((g) => g.label), [null]);
});

test("bottomNav no incluye ítems ocultos y rellena con los primeros visibles", () => {
  const soloCartera = bottomNav(perfil({ perm_cartera: "lectura" }));
  assert.deepEqual(soloCartera.primary.map((i) => i.label), ["Inicio", "Clientes", "Sucursales"]);
  assert.deepEqual(soloCartera.more, []);
  const sinCartera = bottomNav(perfil({ perm_ventas: "edicion", perm_trade: "lectura" }));
  assert.deepEqual(sinCartera.primary.map((i) => i.label), ["Inicio", "Pipeline", "Tareas", "Mercaderistas"]);
  assert.deepEqual(sinCartera.more.map((i) => i.label), ["Mapa"]);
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

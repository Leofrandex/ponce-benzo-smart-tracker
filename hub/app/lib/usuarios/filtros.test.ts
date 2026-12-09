import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrarUsuarios, contarPorTipo, parseTipo, type UsuarioFila } from "./filtros";

const u = (id: string, full_name: string, email: string, account_type: UsuarioFila["account_type"], active = true): UsuarioFila => ({
  id, full_name, email, active, account_type,
  perm_cartera: "ninguno", perm_ventas: "ninguno", perm_trade: "ninguno", can_report_adhoc: false, n_clientes: 0,
});
const L = [
  u("1", "Diego Morí", "diego@x.com", "administrador"),
  u("2", "Andreína Pérez", "andre@x.com", "miembro"),
  u("3", "Elvis Rondón", "elvis@x.com", "mercaderista"),
  u("4", "Baja Antigua", "baja@x.com", "miembro", false),
];

test("q busca por nombre o correo sin tildes ni mayusculas", () => {
  assert.deepEqual(filtrarUsuarios(L, "ANDREINA", "todos").map((x) => x.id), ["2"]);
  assert.deepEqual(filtrarUsuarios(L, "mori", "todos").map((x) => x.id), ["1"]);
  assert.deepEqual(filtrarUsuarios(L, "elvis@X", "todos").map((x) => x.id), ["3"]);
});

test("todos y tipos excluyen inactivos", () => {
  assert.deepEqual(filtrarUsuarios(L, "", "todos").map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(filtrarUsuarios(L, "", "miembros").map((x) => x.id), ["2"]);
  assert.deepEqual(filtrarUsuarios(L, "", "administradores").map((x) => x.id), ["1"]);
  assert.deepEqual(filtrarUsuarios(L, "", "mercaderistas").map((x) => x.id), ["3"]);
});

test("inactivos ignora el tipo", () => {
  assert.deepEqual(filtrarUsuarios(L, "", "inactivos").map((x) => x.id), ["4"]);
});

test("conteos por pestana", () => {
  assert.deepEqual(contarPorTipo(L), { todos: 3, administradores: 1, miembros: 1, mercaderistas: 1, inactivos: 1 });
});

test("parseTipo cae en todos ante valores raros", () => {
  assert.equal(parseTipo("miembros"), "miembros");
  assert.equal(parseTipo("xx"), "todos");
  assert.equal(parseTipo(null), "todos");
});

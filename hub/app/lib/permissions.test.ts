import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOfPath, canEdit, canOpenPath, canView, isAdmin, permsFromProfile, type Area } from "./permissions";

const AREAS: Area[] = ["cartera", "ventas", "trade"];
const fila = (o: Partial<Parameters<typeof permsFromProfile>[0] & object> = {}) => ({
  account_type: "miembro" as const, perm_cartera: "ninguno" as const, perm_ventas: "ninguno" as const,
  perm_trade: "ninguno" as const, can_report_adhoc: false, active: true, ...o,
});

test("permsFromProfile(null): todo ninguno", () => {
  const p = permsFromProfile(null);
  assert.deepEqual(p, { type: null, cartera: "ninguno", ventas: "ninguno", trade: "ninguno", reporteSuelto: false });
  for (const a of AREAS) assert.equal(canView(p, a), false);
  assert.equal(isAdmin(p), false);
});

test("usuario inactivo: todo ninguno, aunque sea administrador", () => {
  const p = permsFromProfile(fila({ account_type: "administrador", perm_cartera: "edicion", perm_ventas: "edicion", perm_trade: "edicion", active: false }));
  for (const a of AREAS) assert.equal(canView(p, a), false);
  assert.equal(isAdmin(p), false);
});

test("administrador: edita las 3 áreas aunque la fila traiga otra cosa", () => {
  const p = permsFromProfile(fila({ account_type: "administrador", perm_ventas: "lectura", can_report_adhoc: true }));
  for (const a of AREAS) assert.equal(canEdit(p, a), true, a);
  assert.equal(isAdmin(p), true);
  assert.equal(p.reporteSuelto, true);
});

test("miembro con Ventas en lectura: ve pero no edita", () => {
  const p = permsFromProfile(fila({ perm_ventas: "lectura", perm_cartera: "edicion", can_report_adhoc: true }));
  assert.equal(canView(p, "ventas"), true);
  assert.equal(canEdit(p, "ventas"), false);
  assert.equal(canEdit(p, "cartera"), true);
  assert.equal(canView(p, "trade"), false);
  assert.equal(isAdmin(p), false);
  assert.equal(p.reporteSuelto, false); // solo mercaderista o administrador
});

test("mercaderista: no ve ningún área", () => {
  const p = permsFromProfile(fila({ account_type: "mercaderista", perm_cartera: "edicion", can_report_adhoc: true }));
  for (const a of AREAS) assert.equal(canView(p, a), false, a);
  assert.equal(p.type, "mercaderista");
  assert.equal(p.reporteSuelto, true);
});

test("perfil sin las columnas nuevas (o con valores raros): ninguno", () => {
  assert.deepEqual(permsFromProfile({ active: true } as never), permsFromProfile(null));
  const p = permsFromProfile(fila({ perm_ventas: "total" as never }));
  assert.equal(canView(p, "ventas"), false);
});

test("areaOfPath", () => {
  assert.equal(areaOfPath("/panel/crm/oportunidades/x"), "ventas");
  assert.equal(areaOfPath("/panel/crm"), "ventas");
  assert.equal(areaOfPath("/panel/clientes/abc"), "cartera");
  assert.equal(areaOfPath("/panel/tiendas"), "cartera");
  assert.equal(areaOfPath("/panel/tareas"), "trade");
  assert.equal(areaOfPath("/panel/mercaderistas/u1/ruta"), "trade");
  assert.equal(areaOfPath("/panel/mapa"), "trade");
  assert.equal(areaOfPath("/panel/configuracion/productos"), "config");
  assert.equal(areaOfPath("/panel"), null);
  assert.equal(areaOfPath("/panel/crmx"), null);
});

test("canOpenPath: Inicio siempre; Configuración solo admin", () => {
  const miembro = permsFromProfile(fila({ perm_cartera: "lectura" }));
  assert.equal(canOpenPath(miembro, "/panel"), true);
  assert.equal(canOpenPath(miembro, "/panel/clientes"), true);
  assert.equal(canOpenPath(miembro, "/panel/crm"), false);
  assert.equal(canOpenPath(miembro, "/panel/configuracion"), false);
  assert.equal(canOpenPath(permsFromProfile(fila({ account_type: "administrador" })), "/panel/configuracion"), true);
});

// Base sin migrar: account_type indefinido (columna ausente) -> respaldo por rol viejo.
const sinMigrar = (role: "admin" | "vendedor" | "merchandiser" | "colaborador", active = true) =>
  ({ role, active, perm_cartera: "ninguno", perm_ventas: "ninguno", perm_trade: "ninguno", can_report_adhoc: false }) as unknown as Parameters<typeof permsFromProfile>[0];

test("sin migrar: role admin -> administrador con edicion en todo", () => {
  const p = permsFromProfile(sinMigrar("admin"));
  assert.equal(isAdmin(p), true);
  for (const a of AREAS) assert.equal(canEdit(p, a), true, a);
});

test("sin migrar: role vendedor -> miembro con edicion en las 3 areas", () => {
  const p = permsFromProfile(sinMigrar("vendedor"));
  assert.equal(p.type, "miembro");
  for (const a of AREAS) assert.equal(canEdit(p, a), true, a);
  assert.equal(isAdmin(p), false);
});

test("sin migrar: merchandiser y colaborador -> mercaderista sin areas", () => {
  for (const r of ["merchandiser", "colaborador"] as const) {
    const p = permsFromProfile(sinMigrar(r));
    assert.equal(p.type, "mercaderista", r);
    for (const a of AREAS) assert.equal(canView(p, a), false, r + a);
  }
});

test("sin migrar pero inactivo: sin acceso", () => {
  const p = permsFromProfile(sinMigrar("admin", false));
  assert.equal(p.type, null);
  for (const a of AREAS) assert.equal(canView(p, a), false);
});

test("account_type null (migrado, sin tipo): no usa el rol viejo", () => {
  const p = permsFromProfile({ ...fila(), account_type: null, role: "admin" });
  assert.equal(p.type, null);
  for (const a of AREAS) assert.equal(canView(p, a), false);
});

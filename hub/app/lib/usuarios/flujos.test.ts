import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { crearUsuario, actualizarUsuario, restablecerPassword, type Deps } from "./flujos";

const FORMATO = /^[A-Z][a-z]+-[A-Z][a-z]+-[A-Z][a-z]+-\d{2}$/;
const ID = "11111111-2222-4333-8444-555555555555";

// Deps falsas que registran cada llamada. Por defecto todo sale bien.
function fakes(over: Partial<Deps> = {}) {
  const calls: { fn: string; args: unknown[] }[] = [];
  const rec = <A extends unknown[], R>(fn: string, impl: (...a: A) => R) =>
    (...a: A): R => {
      calls.push({ fn, args: a });
      return impl(...a);
    };
  const base: Deps = {
    isAdmin: async () => true,
    createAuthUser: async () => ({ id: ID }),
    deleteAuthUser: async () => {},
    insertProfile: async () => {},
    setPermissions: async () => ({}),
    setBan: async () => ({}),
    setPassword: async () => ({}),
  };
  const merged = { ...base, ...over } as Deps;
  const d = Object.fromEntries(
    Object.entries(merged).map(([k, f]) => [k, rec(k, f as (...a: unknown[]) => unknown)]),
  ) as unknown as Deps;
  const of = (fn: string) => calls.filter((c) => c.fn === fn);
  return { d, calls, of };
}

const ALTA = {
  full_name: "  Ana Pérez ",
  email: "  Ana@Ejemplo.COM ",
  account_type: "miembro",
  perm_cartera: "edicion",
  perm_ventas: "lectura",
  perm_trade: "ninguno",
  can_report_adhoc: true,
  client_ids: ["aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"],
};

const FICHA = {
  account_type: "miembro",
  perm_cartera: "edicion",
  perm_ventas: "edicion",
  perm_trade: "lectura",
  can_report_adhoc: false,
  active: true,
  client_ids: [],
};

// ── crearUsuario ───────────────────────────────────────────

test("crear: quien no es admin recibe 403 y no se llama a nada mas", async () => {
  const f = fakes({ isAdmin: async () => false });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: "solo_admin" });
  assert.deepEqual(f.calls.map((c) => c.fn), ["isAdmin"]);
});

test("crear: correo repetido da 409 correo_existe y no inserta", async () => {
  const f = fakes({ createAuthUser: async () => ({ error: "correo_existe" }) });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { error: "correo_existe" });
  assert.equal(f.of("insertProfile").length, 0);
  assert.equal(f.of("deleteAuthUser").length, 0);
});

test("crear: datos invalidos dan 400 sin tocar Auth", async () => {
  const f = fakes();
  for (const body of [
    null,
    "x",
    { ...ALTA, email: "no-es-correo" },
    { ...ALTA, full_name: "   " },
    { ...ALTA, account_type: "jefe" },
    { ...ALTA, perm_ventas: "total" },
    { ...ALTA, client_ids: [1] },
  ]) {
    const r = await crearUsuario(f.d, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal((r.json as { error: string }).error, "datos_invalidos");
  }
  assert.equal(f.of("createAuthUser").length, 0);
});

test("crear: miembro sin areas da 400 miembro_sin_areas antes de crear", async () => {
  const f = fakes();
  const r = await crearUsuario(f.d, { ...ALTA, perm_cartera: "ninguno", perm_ventas: "ninguno", perm_trade: "ninguno" });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: "miembro_sin_areas" });
  assert.equal(f.of("createAuthUser").length, 0);
});

test("crear: si la RPC falla despues de crear, se borra el usuario de Auth y se traduce el error", async () => {
  const f = fakes({ setPermissions: async () => ({ error: 'P0001: permisos_incoherentes' }) });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: "permisos_incoherentes" });
  assert.deepEqual(f.of("deleteAuthUser").map((c) => c.args), [[ID]]);
});

test("crear: si la limpieza de Auth falla, 500 limpieza_fallo con la causa", async () => {
  const f = fakes({
    setPermissions: async () => ({ error: "ultimo_admin" }),
    deleteAuthUser: async () => { throw new Error("limpieza"); },
  });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "limpieza_fallo", causa: "ultimo_admin" });
  assert.ok(!JSON.stringify(r.json).includes("-"), "sin contrasena en el error");
});

test("crear: si insertProfile lanza, se borra el usuario de Auth y no se llama a la RPC", async () => {
  const f = fakes({ insertProfile: async () => { throw new Error('duplicate key value violates "users_pkey"'); } });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "error_interno" });
  assert.deepEqual(f.of("deleteAuthUser").map((c) => c.args), [[ID]]);
  assert.equal(f.of("setPermissions").length, 0);
});

test("crear: un error desconocido de la RPC nunca devuelve el mensaje crudo", async () => {
  const f = fakes({ setPermissions: async () => ({ error: "relation public.secretos does not exist" }) });
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "error_interno" });
});

test("crear: exito devuelve { user_id, password } con el formato de la Tarea 5 y normaliza la fila", async () => {
  const f = fakes();
  const r = await crearUsuario(f.d, ALTA);
  assert.equal(r.status, 200);
  const j = r.json as { user_id: string; password: string };
  assert.equal(j.user_id, ID);
  assert.match(j.password, FORMATO);

  const [email, pw] = f.of("createAuthUser")[0].args as [string, string];
  assert.equal(email, "ana@ejemplo.com");
  assert.equal(pw, j.password);

  assert.deepEqual(f.of("insertProfile")[0].args[0], {
    id: ID,
    full_name: "Ana Pérez",
    email: "ana@ejemplo.com",
    role: "vendedor",
    account_type: "miembro",
    perm_cartera: "edicion",
    perm_ventas: "lectura",
    perm_trade: "ninguno",
    can_report_adhoc: false,
    active: true,
    is_supervisor: false,
    supervisor_id: null,
  });
  assert.deepEqual(f.of("setPermissions")[0].args[0], {
    user_id: ID,
    account_type: "miembro",
    cartera: "edicion",
    ventas: "lectura",
    trade: "ninguno",
    can_report_adhoc: false,
    active: true,
    client_ids: ["aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"],
  });
  assert.equal(f.of("deleteAuthUser").length, 0);
});

test("crear: administrador y mercaderista se insertan ya coherentes", async () => {
  const f = fakes();
  await crearUsuario(f.d, { ...ALTA, account_type: "administrador", perm_trade: "ninguno", can_report_adhoc: true });
  await crearUsuario(f.d, { ...ALTA, account_type: "mercaderista", can_report_adhoc: true });
  const [adm, mer] = f.of("insertProfile").map((c) => c.args[0] as Record<string, unknown>);
  assert.equal(adm.role, "admin");
  assert.deepEqual([adm.perm_cartera, adm.perm_ventas, adm.perm_trade, adm.can_report_adhoc], ["edicion", "edicion", "edicion", true]);
  assert.equal(mer.role, "merchandiser");
  assert.deepEqual([mer.perm_cartera, mer.perm_ventas, mer.perm_trade, mer.can_report_adhoc], ["ninguno", "ninguno", "ninguno", true]);
});

// ── actualizarUsuario ──────────────────────────────────────

test("actualizar: quien no es admin recibe 403 y no se llama a nada mas", async () => {
  const f = fakes({ isAdmin: async () => false });
  const r = await actualizarUsuario(f.d, ID, FICHA, true);
  assert.equal(r.status, 403);
  assert.deepEqual(f.calls.map((c) => c.fn), ["isAdmin"]);
});

test("actualizar: id o cuerpo invalidos dan 400", async () => {
  const f = fakes();
  assert.equal((await actualizarUsuario(f.d, "no-uuid", FICHA, true)).status, 400);
  assert.equal((await actualizarUsuario(f.d, ID, { ...FICHA, active: "si" }, true)).status, 400);
  // Sin client_ids la RPC reemplazaria la cartera de un miembro por []: se exige explicito.
  const { client_ids: _omit, ...sinIds } = FICHA;
  void _omit;
  assert.equal((await actualizarUsuario(f.d, ID, sinIds, true)).status, 400);
  assert.equal(f.of("setPermissions").length, 0);
});

test("actualizar: el ban se aplica siempre, aunque active no cambie (repara Auth en un reintento)", async () => {
  const f = fakes();
  const r = await actualizarUsuario(f.d, ID, FICHA, true);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.deepEqual(f.of("setBan").map((c) => c.args), [[ID, false]]);
  // Reintento tras una caida entre la RPC y el ban: la base ya dice inactivo.
  const g = fakes();
  await actualizarUsuario(g.d, ID, { ...FICHA, active: false }, false);
  assert.deepEqual(g.of("setBan").map((c) => c.args), [[ID, true]]);
  assert.equal(f.of("setPermissions").length, 1);
});

test("actualizar: ban fallido sin cambio de active da ban_fallo y no revierte", async () => {
  const f = fakes({ setBan: async () => ({ error: "boom" }) });
  const r = await actualizarUsuario(f.d, ID, FICHA, true);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "ban_fallo" });
  assert.equal(f.of("setPermissions").length, 1);
});

test("actualizar: si tambien falla la reversion, 500 estado_inconsistente", async () => {
  let n = 0;
  const f = fakes({
    setBan: async () => ({ error: "boom" }),
    setPermissions: async () => (++n === 1 ? {} : { error: "timeout" }),
  });
  const r = await actualizarUsuario(f.d, ID, { ...FICHA, active: false }, true);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "estado_inconsistente" });
});

test("actualizar: desactivar banea y reactivar desbanea", async () => {
  const f = fakes();
  await actualizarUsuario(f.d, ID, { ...FICHA, active: false }, true);
  await actualizarUsuario(f.d, ID, { ...FICHA, active: true }, false);
  assert.deepEqual(f.of("setBan").map((c) => c.args), [[ID, true], [ID, false]]);
});

test("actualizar: si el ban falla se revierte active con la RPC y se responde 500 ban_fallo", async () => {
  const f = fakes({ setBan: async () => ({ error: "boom" }) });
  const r = await actualizarUsuario(f.d, ID, { ...FICHA, active: false }, true);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "ban_fallo" });
  const sp = f.of("setPermissions").map((c) => (c.args[0] as { active: boolean }).active);
  assert.deepEqual(sp, [false, true]);
});

test("actualizar: error de la RPC se traduce y no banea", async () => {
  for (const [msg, status, code] of [
    ["tiene_negocios_abiertos", 409, "tiene_negocios_abiertos"],
    ["P0001: ultimo_admin", 409, "ultimo_admin"],
    ["no_te_quites_admin", 400, "no_te_quites_admin"],
    ["solo_admin", 403, "solo_admin"],
    ["usuario_no_existe", 400, "usuario_no_existe"],
    ["timeout de red", 500, "error_interno"],
  ] as const) {
    const f = fakes({ setPermissions: async () => ({ error: msg }) });
    const r = await actualizarUsuario(f.d, ID, { ...FICHA, active: false }, true);
    assert.equal(r.status, status, msg);
    assert.deepEqual(r.json, { error: code });
    assert.equal(f.of("setBan").length, 0);
  }
});

test("actualizar: la ficha se normaliza antes de la RPC", async () => {
  const f = fakes();
  await actualizarUsuario(f.d, ID, { ...FICHA, account_type: "administrador", perm_trade: "ninguno" }, true);
  const a = f.of("setPermissions")[0].args[0] as Record<string, unknown>;
  assert.deepEqual([a.cartera, a.ventas, a.trade], ["edicion", "edicion", "edicion"]);
});

// ── restablecerPassword ────────────────────────────────────

test("restablecer: quien no es admin recibe 403 y no se llama a nada mas", async () => {
  const f = fakes({ isAdmin: async () => false });
  const r = await restablecerPassword(f.d, ID);
  assert.equal(r.status, 403);
  assert.deepEqual(f.calls.map((c) => c.fn), ["isAdmin"]);
});

test("restablecer: devuelve una contrasena nueva y la aplica", async () => {
  const f = fakes();
  const r = await restablecerPassword(f.d, ID);
  assert.equal(r.status, 200);
  const { password } = r.json as { password: string };
  assert.match(password, FORMATO);
  assert.deepEqual(f.of("setPassword")[0].args, [ID, password]);
});

test("restablecer: si Auth falla, 500 sin contrasena en la respuesta", async () => {
  const f = fakes({ setPassword: async () => ({ error: "x" }) });
  const r = await restablecerPassword(f.d, ID);
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { error: "error_interno" });
});

// ── console ────────────────────────────────────────────────

test("ningun flujo escribe en console (ni la contrasena)", async () => {
  const metodos = ["log", "info", "warn", "error", "debug"] as const;
  const espias = metodos.map((m) => mock.method(console, m, () => {}));
  try {
    await crearUsuario(fakes().d, ALTA);
    await crearUsuario(fakes({ setPermissions: async () => ({ error: "boom" }) }).d, ALTA);
    await actualizarUsuario(fakes({ setBan: async () => ({ error: "boom" }) }).d, ID, { ...FICHA, active: false }, true);
    await restablecerPassword(fakes().d, ID);
    for (const e of espias) assert.equal(e.mock.callCount(), 0);
  } finally {
    for (const e of espias) e.mock.restore();
  }
});

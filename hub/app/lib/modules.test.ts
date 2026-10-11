import { test } from "node:test";
import assert from "node:assert/strict";
import { hasCrmRole, hasModule, isCrmManager, moduleRole, type UserModule } from "./modules";

const tracker: UserModule = { module: "tracker", role: "vendedor" };
const crmVend: UserModule = { module: "crm", role: "vendedor" };
const crmGer: UserModule = { module: "crm", role: "gerencia" };

test("rol por módulo y gerencia", () => {
  assert.equal(hasModule([tracker], "crm"), false);
  assert.equal(moduleRole([tracker, crmGer], "crm"), "gerencia");
  assert.equal(moduleRole([tracker], "crm"), null);
  assert.equal(isCrmManager([crmGer]), true);
  assert.equal(isCrmManager([{ module: "crm", role: "admin" }]), true);
  assert.equal(isCrmManager([crmVend]), false);
  assert.equal(isCrmManager([{ module: "tracker", role: "admin" }]), false);
});

test("hasCrmRole: cualquier rol de Ventas", () => {
  assert.equal(hasCrmRole([crmVend]), true);
  assert.equal(hasCrmRole([tracker, crmGer]), true);
  assert.equal(hasCrmRole([tracker]), false);
  assert.equal(hasCrmRole([]), false);
});

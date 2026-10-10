import { test } from "node:test";
import assert from "node:assert/strict";
import { homeFor, hasModule, isCrmManager, moduleOfPath, moduleRole, type UserModule } from "./modules";

const tracker: UserModule = { module: "tracker", role: "vendedor" };
const crmVend: UserModule = { module: "crm", role: "vendedor" };
const crmGer: UserModule = { module: "crm", role: "gerencia" };

test("moduleOfPath: solo /panel/crm y lo de abajo es CRM", () => {
  assert.equal(moduleOfPath("/panel/crm"), "crm");
  assert.equal(moduleOfPath("/panel/crm/clientes/x"), "crm");
  assert.equal(moduleOfPath("/panel/crmx"), "tracker");
  assert.equal(moduleOfPath("/panel/clientes"), "tracker");
  assert.equal(moduleOfPath("/panel"), "tracker");
});

test("homeFor: tracker primero; solo CRM va al CRM; sin módulos al panel", () => {
  assert.equal(homeFor([tracker, crmVend]), "/panel");
  assert.equal(homeFor([crmVend]), "/panel/crm");
  assert.equal(homeFor([]), "/panel");
});

test("rol por módulo y gerencia", () => {
  assert.equal(hasModule([tracker], "crm"), false);
  assert.equal(moduleRole([tracker, crmGer], "crm"), "gerencia");
  assert.equal(moduleRole([tracker], "crm"), null);
  assert.equal(isCrmManager([crmGer]), true);
  assert.equal(isCrmManager([{ module: "crm", role: "admin" }]), true);
  assert.equal(isCrmManager([crmVend]), false);
  assert.equal(isCrmManager([{ module: "tracker", role: "admin" }]), false);
});

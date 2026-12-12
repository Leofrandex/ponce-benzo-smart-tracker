import { test } from "node:test";
import assert from "node:assert/strict";
import { SIDEBAR_KEY, readCollapsed, writeCollapsed } from "./sidebarPref";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const broken = {
  getItem: () => { throw new Error("SecurityError"); },
  setItem: () => { throw new Error("QuotaExceeded"); },
};

test("ida y vuelta", () => {
  const s = memory();
  assert.equal(readCollapsed(s), false);
  writeCollapsed(s, true);
  assert.equal(s.m.get(SIDEBAR_KEY), "collapsed");
  assert.equal(readCollapsed(s), true);
  writeCollapsed(s, false);
  assert.equal(readCollapsed(s), false);
});

test("sin storage o storage que lanza: expandido y sin error", () => {
  assert.equal(readCollapsed(null), false);
  assert.equal(readCollapsed(broken), false);
  assert.doesNotThrow(() => writeCollapsed(broken, true));
  assert.doesNotThrow(() => writeCollapsed(null, true));
});

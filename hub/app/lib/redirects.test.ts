import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../../next.config.mjs";

test("las rutas viejas de clientes del CRM van a la lista/ficha única", async () => {
  const r = await nextConfig.redirects!();
  assert.deepEqual(
    r.map(({ source, destination }) => [source, destination]),
    [
      ["/panel/crm/clientes", "/panel/clientes"],
      ["/panel/crm/clientes/:clientId", "/panel/clientes/:clientId"],
    ],
  );
  assert.ok(r.every((x) => x.permanent === false));
});

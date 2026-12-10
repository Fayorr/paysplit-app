import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { openApiDocument } from "../src/docs/openapi.js";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");

/** Every route the Express app registers, read from app.ts mounts and each *.routes.ts file. */
function registeredRoutes() {
  const app = readFileSync(path.join(src, "app.ts"), "utf8");
  const mounts = new Map([...app.matchAll(/app\.use\("([^"]+)", (\w+)\)/g)].map(([, prefix, router]) => [router!, prefix!]));
  const routes: string[] = [];
  const modules = path.join(src, "modules");
  for (const dir of readdirSync(modules)) {
    for (const file of readdirSync(path.join(modules, dir)).filter((name) => name.endsWith(".routes.ts"))) {
      const code = readFileSync(path.join(modules, dir, file), "utf8");
      for (const [, router, method, paths] of code.matchAll(/(\w+Router)\.(get|post|put|delete)\(\s*(\[[^\]]*\]|`[^`]+`|"[^"]+")/g)) {
        const prefix = mounts.get(router!);
        assert.ok(prefix, `${router} is not mounted in app.ts`);
        for (const [, route] of paths!.matchAll(/"([^"]+)"/g)) {
          const full = `${prefix}${route === "/" ? "" : route}`.replace(/:(\w+)/g, "{$1}");
          routes.push(`${method} ${full}`);
        }
      }
    }
  }
  // split-rules registers wallet and beneficiary routes through the same pattern.
  return routes;
}

test("every Express route is documented in the OpenAPI spec", () => {
  const documented = new Set(Object.entries(openApiDocument.paths)
    .flatMap(([route, operations]) => Object.keys(operations).map((method) => `${method} ${route}`)));
  const routes = registeredRoutes();
  assert.ok(routes.length > 60, `expected the full route table, found ${routes.length}`);
  const missing = routes.filter((route) => !documented.has(route));
  assert.deepEqual(missing, []);
});

test("the spec documents no route the app does not serve", () => {
  const routes = new Set(registeredRoutes());
  const extra = Object.entries(openApiDocument.paths)
    .flatMap(([route, operations]) => Object.keys(operations).map((method) => `${method} ${route}`))
    .filter((route) => !routes.has(route));
  assert.deepEqual(extra, []);
});

test("every $ref resolves to a component schema", () => {
  const json = JSON.stringify(openApiDocument);
  const schemas = openApiDocument.components.schemas as Record<string, unknown>;
  for (const [, name] of json.matchAll(/"#\/components\/schemas\/([^"]+)"/g)) {
    assert.ok(name! in schemas, `missing schema ${name}`);
  }
});

test("the committed docs/openapi.yaml matches the spec the API serves", async () => {
  const { readFileSync } = await import("node:fs");
  const { renderSpec, specPath } = await import("../scripts/export-openapi.js");
  assert.equal(readFileSync(specPath, "utf8"), renderSpec(),
    "docs/openapi.yaml is stale: run `pnpm --filter @paysplit/api openapi:export`");
});

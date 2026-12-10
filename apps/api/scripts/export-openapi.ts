import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { stringify } from "yaml";

import { openApiDocument } from "../src/docs/openapi.js";

export const specPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/openapi.yaml");

/** The committed docs/openapi.yaml, generated from apps/api/src/docs/openapi.ts. */
export function renderSpec() {
  return "# Generated from apps/api/src/docs/openapi.ts. Run `pnpm --filter @paysplit/api openapi:export` after changing routes.\n" +
    stringify(openApiDocument, { aliasDuplicateObjects: false, lineWidth: 0 });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = renderSpec();
  const current = (() => { try { return readFileSync(specPath, "utf8"); } catch { return ""; } })();
  if (current === next) {
    console.info("docs/openapi.yaml is up to date.");
  } else {
    writeFileSync(specPath, next);
    console.info("Wrote docs/openapi.yaml.");
  }
}

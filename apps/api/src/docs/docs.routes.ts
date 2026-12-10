import { createRequire } from "node:module";
import path from "node:path";

import express, { Router } from "express";

import { openApiDocument } from "./openapi.js";

const require = createRequire(import.meta.url);
const swaggerUiDir = path.dirname(require.resolve("swagger-ui-dist/package.json"));

const page = `<!doctype html>
<html lang="en" class="dark-mode">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PaySplit API reference</title>
  <link rel="stylesheet" href="/docs/assets/swagger-ui.css">
  <meta name="color-scheme" content="dark">
  <style>html, body { margin: 0; background: #1b1b1b; } .swagger-ui .topbar { display: none; }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/docs/assets/swagger-ui-bundle.js"></script>
  <script src="/docs/init.js"></script>
</body>
</html>`;

// Kept in a separate file so the page needs no inline script.
const init = `window.ui = SwaggerUIBundle({
  url: "/docs/openapi.json",
  dom_id: "#swagger-ui",
  deepLinking: true,
  docExpansion: "list",
  tryItOutEnabled: false,
  withCredentials: true,
  syntaxHighlight: { activated: true, theme: "monokai" },
});`;

export const docsRouter = Router();

docsRouter.use((_request, response, next) => {
  response.set("Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
  next();
});
docsRouter.get("/openapi.json", (_request, response) => {
  response.json(openApiDocument);
});
docsRouter.get("/init.js", (_request, response) => {
  response.type("application/javascript").send(init);
});
docsRouter.use("/assets", express.static(swaggerUiDir, { index: false, maxAge: "1d" }));
docsRouter.get("/", (_request, response) => {
  response.type("html").send(page);
});

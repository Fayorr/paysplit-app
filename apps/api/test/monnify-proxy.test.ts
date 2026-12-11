import assert from "node:assert/strict";
import { createServer, request as httpRequest, type Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { test } from "node:test";

import { monnifyFetch, monnifyProxyUrl } from "../src/integrations/monnify/proxy.js";

function listen(server: Server) {
  return new Promise<number>((resolve) => server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)));
}

test("Monnify calls go through MONNIFY_PROXY_URL when it is set, and direct when it is not", async () => {
  const target = createServer((_request, response) => response.end(JSON.stringify({ ok: true })));
  const targetPort = await listen(target);

  let proxied = 0;
  const proxy = createServer((request, response) => {
    proxied += 1;
    const upstream = httpRequest(request.url!, { method: request.method, headers: request.headers }, (answer) => {
      response.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(response);
    });
    request.pipe(upstream);
  });
  proxy.on("connect", (request, socket) => {
    proxied += 1;
    const [host, port] = request.url!.split(":");
    const upstream = connect(Number(port), host, () => {
      socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
  });
  const proxyPort = await listen(proxy);

  const saved = process.env.MONNIFY_PROXY_URL;
  try {
    const url = new URL(`http://127.0.0.1:${targetPort}/api/v1/auth/login`);
    delete process.env.MONNIFY_PROXY_URL;
    assert.equal(monnifyProxyUrl(), null);
    assert.deepEqual(await (await monnifyFetch(url, { method: "GET" })).json(), { ok: true });
    assert.equal(proxied, 0);

    process.env.MONNIFY_PROXY_URL = `http://user:pass@127.0.0.1:${proxyPort}`;
    assert.deepEqual(await (await monnifyFetch(url, { method: "GET" })).json(), { ok: true });
    assert.equal(proxied, 1);

    process.env.MONNIFY_PROXY_URL = "not a url";
    assert.equal(monnifyProxyUrl(), null);
  } finally {
    if (saved === undefined) delete process.env.MONNIFY_PROXY_URL; else process.env.MONNIFY_PROXY_URL = saved;
    target.close();
    proxy.close();
    proxy.closeAllConnections();
    target.closeAllConnections();
  }
});

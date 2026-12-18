import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import express from "express";
import { mountThreeUI } from "../src/interface.ts";
import { Factory } from "../src/factory.ts";
import { FactoryNode, Network } from "meta-factory";
import { progress } from "../src/atelier-plugin.ts";
import { loadManifest } from "../src/manifest.ts";
import type { TicketStore } from "../src/tickets.ts";

test("le plugin atelier peut être omis ou interrogé depuis une usine voisine", async () => {
  const network = new Network();
  const client = new FactoryNode("client", network);
  const m = loadManifest(fileURLToPath(new URL("../../template/usine.yaml", import.meta.url)));
  const plain = new Factory(m, {} as TicketStore, { network, address: "plain", atelier: false });
  assert.equal(plain.atelierNode, undefined);
  await assert.rejects(client.request("plain/atelier", progress, null, "list"), /introuvable/);
  const three = new Factory(m, {} as TicketStore, { network, address: "three" });
  assert.equal(await client.request(three.atelierNode!.address, progress, null, "list"), "Aucun atelier ouvert.");
});

test("l'interface combine le socle partagé et les modules Three.js", async t => {
  const app = express();
  mountThreeUI(app, fileURLToPath(new URL("../web", import.meta.url)));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const url = "http://127.0.0.1:" + addr.port;
  const html = await (await fetch(url)).text();
  for (const token of ["base.css", "style.css", "play-btn", "importmap", "app.js"]) assert.ok(html.includes(token));
  for (const path of ["providers.js", "provider-login.js", "providers.css", "client.js", "ui.js", "icons.js", "api.js", "app.js", "runs.js", "vendor/marked.esm.js", "base.css", "style.css", "fonts/fonts.css"]) {
    const response = await fetch(url + "/" + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type")!, /javascript|css/, path);
    await response.text();
  }
});

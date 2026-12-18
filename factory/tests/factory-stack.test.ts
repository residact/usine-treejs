import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hub } from "../src/hub.ts";
import { createServer } from "../src/server.ts";

test("three-factory ouvre un projet isolé avec ou sans atelier", async t => {
  const dir = mkdtempSync(join(tmpdir(), "factory-stack-"));
  const keys = ["FACTORY_REGISTRE", "USINE_TELEGRAM", "FACTORY_ATELIER"];
  const before = keys.map(k => process.env[k]);
  t.after(() => {
    keys.forEach((k, i) => { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; });
    rmSync(dir, { recursive: true, force: true });
  });
  process.env.FACTORY_REGISTRE = join(dir, "projects.json");
  process.env.USINE_TELEGRAM = join(dir, "telegram.json");
  const hub = new Hub({ paused: true });
  const project = await hub.create({ name: "Essai", dir: join(dir, "essai") });
  for (const enabled of [true, false]) {
    process.env.FACTORY_ATELIER = enabled ? "1" : "0";
    if (!enabled) renameSync(join(project.dir, "usine.yaml"), join(project.dir, "factory.yaml"));
    await hub.open(project.slug);
    const api = createServer(hub);
    const server = await api.listen(0);
    try {
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const get = async (path: string) => {
        const res = await fetch("http://127.0.0.1:" + address.port + path);
        assert.equal(res.status, 200, path);
        return res;
      };
      assert.equal((await (await get("/api/config")).json() as { plugins: { atelier: boolean } }).plugins.atelier, enabled);
      await get("/");
      await get("/providers.js");
      if (enabled) {
        await get("/api/assets");
        await get("/api/ateliers");
      }
    } finally {
      api.close();
      server.close();
      await hub.close();
    }
  }
});

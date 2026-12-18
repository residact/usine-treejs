// Tests unitaires des améliorations anti-régression et optimisation : Semaphore, needsPerfReview, searchUsagesInDir, worktreeFingerprint, manifest.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Git } from "../src/git.ts";
import { loadManifest, type Manifest } from "../src/manifest.ts";
import { needsPerfReview, searchUsagesInDir, Semaphore, sleep } from "../src/util.ts";

function sh(cmd: string, cwd: string) {
  execSync(cmd, { cwd, stdio: "pipe" });
}

test("Semaphore : respecte la concurrence maximale, libère après erreur et met à jour la limite", async () => {
  const sem = new Semaphore(2);
  let active = 0;
  let peak = 0;
  const order: number[] = [];

  await Promise.all([
    ...[1, 2, 3, 4].map((i) =>
      sem.run(async () => {
        active++;
        peak = Math.max(peak, active);
        order.push(i);
        await sleep(25);
        active--;
      }),
    ),
    sem
      .run(async () => {
        active++;
        peak = Math.max(peak, active);
        try {
          throw new Error("boom");
        } finally {
          active--;
        }
      })
      .catch(() => {}),
  ]);

  assert.equal(peak, 2);
  assert.equal(active, 0);
  assert.deepEqual(order, [1, 2, 3, 4]);

  sem.setLimit(3);
  let peak3 = 0;
  await Promise.all(
    [1, 2, 3].map((_) =>
      sem.run(async () => {
        active++;
        peak3 = Math.max(peak3, active);
        await sleep(20);
        active--;
      }),
    ),
  );
  assert.equal(peak3, 3);
});

test("needsPerfReview : détecte la boucle de rendu, shaders, instanciation et ignore les constantes", () => {
  assert.equal(needsPerfReview("+++ b/game/src/main.js\n+renderer.setAnimationLoop(loop);\n"), true);
  assert.equal(needsPerfReview("+++ b/game/src/fx/shaders/sky.glsl\n+uniform float height;\n"), true);
  assert.equal(needsPerfReview("+++ b/game/src/world/b.js\n+const im = new InstancedMesh(geo, mat, n);\n"), true);
  assert.equal(needsPerfReview("+++ b/game/src/fx/c.js\n+const pts = new Points(geo, mat);\n"), true);
  assert.equal(needsPerfReview("+++ b/game/src/core/cfg.js\n+export const SPEED = 12.0;\n"), false);
});

test("searchUsagesInDir : sépare tests et code et ignore les dossiers cachés/.cache", () => {
  const root = mkdtempSync(join(tmpdir(), "usine-usage-"));
  try {
    mkdirSync(join(root, "game/src/sim"), { recursive: true });
    mkdirSync(join(root, "game/tests/unit"), { recursive: true });
    mkdirSync(join(root, "game/src/.cache"), { recursive: true });
    writeFileSync(join(root, "game/src/sim/cfg.js"), "export const REVEAL_END = 2800.0\n");
    writeFileSync(join(root, "game/tests/unit/proxy.test.js"), "test('x', () => assert.equal(Cfg.REVEAL_END, 2800.0))\n");
    writeFileSync(join(root, "game/src/.cache/cache.txt"), "REVEAL_END\n");

    const res = searchUsagesInDir(root, "REVEAL_END");
    assert.equal(res.tests.length, 1);
    assert.match(res.tests[0]!, /^game\/tests\/unit\/proxy\.test\.js:1:/);
    assert.equal(res.code.length, 1);
    assert.match(res.code[0]!, /^game\/src\/sim\/cfg\.js:1:/);
    assert.equal(res.truncated, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Git.worktreeFingerprint : stable, sensible aux changements, ignore .cache/", async () => {
  const root = mkdtempSync(join(tmpdir(), "usine-fp-"));
  try {
    sh("git init -b main", root);
    sh("git config user.name Test && git config user.email test@localhost", root);
    mkdirSync(join(root, "game/src"), { recursive: true });
    mkdirSync(join(root, ".cache/check"), { recursive: true });
    writeFileSync(join(root, "game/src/a.js"), "const x = 1\n");
    sh("git add -A && git commit -m 'init'", root);

    const git = new Git({
      root,
      tickets: { dir: join(root, "tickets") },
      factory: { worktrees: join(root, ".usine/wt") },
      workspace: { prepare: [], reserved: [], reservedOverrideTypes: [] },
    } as unknown as Manifest);

    const fp1 = await git.worktreeFingerprint(root);
    writeFileSync(join(root, ".cache/check/test.log"), "noise\n");
    const fp2 = await git.worktreeFingerprint(root);
    assert.equal(fp1, fp2);

    writeFileSync(join(root, "game/src/a.js"), "const x = 2\n");
    const fp3 = await git.worktreeFingerprint(root);
    assert.notEqual(fp3, fp1);

    writeFileSync(join(root, "game/src/b.js"), "const y = 3\n");
    const fp4 = await git.worktreeFingerprint(root);
    assert.notEqual(fp4, fp3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("loadManifest : lit max_llm_concurrency, auto_snapshot_every et budgets sur template/usine.yaml", () => {
  const m = loadManifest(join(import.meta.dirname, "../../template/usine.yaml"));
  assert.equal(m.factory.maxLlmConcurrency, 3);
  assert.equal(m.factory.autoSnapshotEvery, 5);
  assert.equal(m.budgets.assets.maxTriangles, 25_000);
  assert.equal(m.budgets.assets.maxGlbKb, 1024);
  assert.equal(m.budgets.perf.maxPhysicsMs, 16.6);
  assert.equal(m.budgets.perf.maxOrphans, 0);
  const testsRev = m.agents.relecteurs.find((r) => r.id === "tests");
  assert.ok(testsRev?.types?.includes("integration"));
});

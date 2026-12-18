// Smoke test de rendu : charge le jeu dans Chromium headless, avance 60 images mesurées (temps de simulation,
// temps de rendu, appels de dessin, triangles, géométries, textures), puis appelle dispose() et vérifie que
// renderer.info.memory ne compte plus rien. Sortie : « SMOKE-JSON {…} » puis « SMOKE-OK » ou « SMOKE-KO ».
// Utilisé par tools/smoke.sh.
import { launch } from "./browser.mjs";
import { ROOT, startServer } from "./serve.mjs";

/** Attend que `expression` renvoie true (sonde la page toutes les 100 ms). */
async function waitFor(page, expression, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await page.evaluate(expression).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`attente trop longue : ${expression}`);
}

/**
 * @param {{ root?: string, frames?: number }} [opts]
 * @returns {Promise<{ code: number, metrics: object|null, failures: string[] }>}
 */
export async function runSmoke({ root = ROOT, frames = 60 } = {}) {
  const server = await startServer({ root });
  const browser = await launch({ root });
  try {
    const page = await browser.newPage();
    await page.goto(`${server.url}/index.html`);
    await waitFor(page, "globalThis.__game != null");
    // Le jeu tourne en boucle rAF ; on le fige pour que les mesures ne mêlent pas nos images aux siennes.
    await page.evaluate("globalThis.__game.stop()");
    const metrics = await page.evaluate(`(() => {
      const g = globalThis.__game;
      const info = g.renderer.info;
      const before = { geometries: info.memory.geometries, textures: info.memory.textures };
      info.reset();
      for (let i = 0; i < ${frames}; i++) g.step(${1 / 60});
      const p = g.state.perf;
      const measured = {
        frames: ${frames},
        sim_ms_avg: +(p.simTotal / ${frames}).toFixed(3),
        sim_ms_max: +p.simMax.toFixed(3),
        render_ms_avg: +(p.renderTotal / ${frames}).toFixed(3),
        render_ms_max: +p.renderMax.toFixed(3),
        draw_calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        before_dispose: before,
      };
      g.dispose();
      measured.left = {
        geometries: g.renderer.info.memory.geometries,
        textures: g.renderer.info.memory.textures,
      };
      return measured;
    })()`);
    const failures = [];
    if (metrics.left.geometries > 0 || metrics.left.textures > 0) {
      failures.push(`déchet après dispose() : ${metrics.left.geometries} géométrie(s), ${metrics.left.textures} texture(s)`);
    }
    const problems = page.problems();
    if (problems.length) failures.push(...problems.slice(0, 10));
    return { code: failures.length ? 1 : 0, metrics, failures };
  } finally {
    await browser.close();
    await server.close();
  }
}

async function main() {
  const r = await runSmoke().catch((e) => ({ code: 3, metrics: null, failures: [String(e.message ?? e)] }));
  for (const f of r.failures) console.log(`✘ ${f}`);
  if (r.metrics) console.log(`SMOKE-JSON ${JSON.stringify(r.metrics)}`);
  console.log(r.code === 0 ? "SMOKE-OK" : "SMOKE-KO");
  process.exit(r.code);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

// Diagnostic headless : lance le jeu dans Chromium (SwiftShader), attend, puis renvoie la console
// (erreurs et avertissements), renderer.info et la valeur d'une expression JavaScript.
// Utilisé par tools/console.sh et l'outil d'agent three_console.
// Usage : node tools/web/console.mjs [--eval "expression"] [--seconds N] [--scenario game/scenarios/f.json]
import { launch } from "./browser.mjs";
import { ROOT, startServer } from "./serve.mjs";

const DEFAULT_EVAL = "globalThis.__game ? { "
  + "drawCalls: globalThis.__game.renderer.info.render.calls, "
  + "triangles: globalThis.__game.renderer.info.render.triangles, "
  + "geometries: globalThis.__game.renderer.info.memory.geometries, "
  + "textures: globalThis.__game.renderer.info.memory.textures, "
  + "programs: globalThis.__game.renderer.info.programs?.length ?? 0 } : null";

/**
 * @param {{ root?: string, expression?: string, seconds?: number, scenario?: string|null, width?: number, height?: number }} o
 */
export async function diagnose({ root = ROOT, expression = DEFAULT_EVAL, seconds = 3, scenario = null, width = 1280, height = 720 }) {
  const rel = scenario ? scenario.replace(/^res:\/\//, "").replace(/^game\//, "") : null;
  const server = await startServer({ root });
  const browser = await launch({ root, width, height });
  try {
    const page = await browser.newPage({ width, height });
    let url = `${server.url}/index.html`;
    if (rel) url += `?scenario=/${rel}&max-seconds=${Math.max(seconds + 10, 30)}`;
    await page.goto(url);
    // Sans scénario : on attend que le jeu soit prêt. Avec scénario : on attend sa fin (window.__usine).
    const waited = rel ? "globalThis.__usine != null" : "globalThis.__game != null";
    const deadline = Date.now() + (seconds + 20) * 1000;
    while (Date.now() < deadline) {
      if (await page.evaluate(waited).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    await new Promise((r) => setTimeout(r, seconds * 1000));
    const info = await page.evaluate("globalThis.__game ? globalThis.__game.renderer.info : null").catch((e) => ({ erreur: String(e.message ?? e) }));
    const value = await page.evaluate(expression).catch((e) => ({ erreur: String(e.message ?? e) }));
    const usine = await page.evaluate("globalThis.__usine ?? null").catch(() => null);
    return { code: 0, problems: page.problems(), info, value, usine };
  } finally {
    await browser.close();
    await server.close();
  }
}

function parseArgs(argv) {
  let expression = DEFAULT_EVAL;
  let seconds = 3;
  let scenario = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--eval") expression = argv[++i];
    else if (argv[i] === "--seconds") seconds = Number(argv[++i]);
    else if (argv[i] === "--scenario") scenario = argv[++i];
    else { console.error(`option inconnue : ${argv[i]}`); process.exit(2); }
  }
  return { expression, seconds, scenario };
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const r = await diagnose(o).catch((e) => { console.error(`✘ ${e.message ?? e}`); process.exit(3); });
  console.log("console :");
  if (r.problems.length) for (const p of r.problems.slice(0, 30)) console.log(`  ${p}`);
  else console.log("  (aucune erreur ni avertissement)");
  console.log(`renderer.info : ${JSON.stringify(r.info)}`);
  if (r.usine) console.log(`scénario : ${JSON.stringify(r.usine)}`);
  console.log(`expression : ${JSON.stringify(r.value)}`);
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

// Charge TOUS les modules du jeu (game/src/**/*.js) dans Chromium headless (WebGL logiciel SwiftShader) :
// chaque fichier est importé dans la page, et toute erreur ou avertissement console fait échouer le contrôle
// (équivalent de l'import Godot + « avertissements = erreurs »). Utilisé par tools/check.sh, étape « modules ».
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { launch } from "./browser.mjs";
import { ROOT, startServer } from "./serve.mjs";

/** Tous les fichiers .js sous `dir`, chemins relatifs à `dir`. */
function walk(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir).sort()) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else if (entry.endsWith(".js")) out.push(relative(base, p));
  }
  return out;
}

/** Attend que `expression` renvoie true (sondes la page toutes les 100 ms). */
async function waitFor(page, expression, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await page.evaluate(expression).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`attente trop longue : ${expression}`);
}

/**
 * Contrôle le chargement des modules. Renvoie { code, files, problems }.
 * @param {{ root?: string }} [opts]
 */
export async function checkModules({ root = ROOT } = {}) {
  const srcDir = join(root, "game", "src");
  const files = walk(srcDir).map((f) => `src/${f.split(/[\\/]/).join("/")}`);
  const server = await startServer({ root });
  const browser = await launch({ root });
  try {
    const page = await browser.newPage();
    await page.goto(`${server.url}/index.html`);
    // Le jeu doit démarrer (main.js et son graphe d'import se sont chargés sans erreur).
    await waitFor(page, "globalThis.__game != null");
    // Puis chaque module isolément : une erreur d'import (syntaxe, dépendance manquante, effet de bord) remonte ici.
    const bad = await page.evaluate(`(async () => {
      const bad = [];
      for (const f of ${JSON.stringify(files)}) {
        try { await import("/" + f); } catch (e) { bad.push(f + " : " + String(e && e.message || e)); }
      }
      return bad;
    })()`);
    // Laisse la page vivre un instant : des avertissements (textures, shaders) peuvent arriver après le chargement.
    await new Promise((r) => setTimeout(r, 1000));
    const problems = [...(Array.isArray(bad) ? bad : []), ...page.problems()];
    return { code: problems.length ? 1 : 0, files: files.length, problems };
  } finally {
    await browser.close();
    await server.close();
  }
}

async function main() {
  const r = await checkModules().catch((e) => ({ code: 3, files: 0, problems: [String(e.message ?? e)] }));
  for (const p of r.problems.slice(0, 40)) console.log(p);
  if (r.code === 0) console.log(`✔ ${r.files} module(s) chargés, aucune erreur ni avertissement`);
  else console.log(`✘ ${r.files} module(s) vérifiés, ${r.problems.length} problème(s)`);
  process.exit(r.code);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

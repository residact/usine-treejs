// Joue des scénarios JSON dans Chromium headless (WebGL logiciel) et enregistre les captures.
// Usage : node tools/web/scenario.mjs [--out DOSSIER] [--max-seconds=N] game/scenarios/a.json [b.json…]
// Code 0 si chaque scénario se termine sans échec (voir src/debug/debug_hook.js pour le format).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { launch } from "./browser.mjs";
import { ROOT, startServer } from "./serve.mjs";

function findFfmpeg() {
  for (const c of [process.env.FFMPEG_BIN, join(homedir(), ".local", "bin", "ffmpeg"), "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"]) {
    if (c && existsSync(c)) return c;
  }
  const r = spawnSync("which", ["ffmpeg"], { encoding: "utf8" });
  const p = r.status === 0 ? r.stdout.trim().split("\n")[0]?.trim() : "";
  return p && existsSync(p) ? p : null;
}

/**
 * @param {{ root?: string, scenario: string, outDir: string, maxSeconds?: number, width?: number, height?: number }} o
 * @returns {Promise<{ code: number, shots: string[], failures: string[], log: string }>}
 */
export async function runScenario({ root = ROOT, scenario, outDir, maxSeconds = 120, width = 1280, height = 720 }) {
  const rel = scenario.replace(/^res:\/\//, "").replace(/^game\//, "");
  const name = basename(rel, ".json");
  if (!existsSync(join(root, "game", rel))) return { code: 1, shots: [], failures: [`scénario introuvable : ${scenario}`], log: "" };
  mkdirSync(outDir, { recursive: true });
  const server = await startServer({ root });
  const browser = await launch({ root, width, height });
  const shots = [];
  const recorders = new Map();
  try {
    const page = await browser.newPage({ width, height });
    await page.bind("usineShot", async (shot) => {
      const file = join(outDir, `${String(shot).replace(/[^\w.-]/g, "_")}.png`);
      await page.screenshot(file);
      shots.push(file);
      await page.evaluate(`globalThis.__usineShotDone(${JSON.stringify(String(shot))})`);
    });
    await page.bind("usineRecordStart", async (raw) => {
      let opts = { name: "video", fps: 10 };
      try { opts = { ...opts, ...JSON.parse(String(raw)) }; } catch { opts.name = String(raw || "video"); }
      const recName = String(opts.name || "video");
      const fps = Math.max(4, Math.min(15, Math.round(Number(opts.fps) || 10)));
      const dir = mkdtempSync(join(tmpdir(), "usine-scvid-"));
      const state = { active: true, frames: 0, fps, dir, loop: null };
      recorders.set(recName, state);
      state.loop = (async () => {
        const stepMs = Math.round(1000 / fps);
        while (state.active && state.frames < 100) {
          const t0 = Date.now();
          const res = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 80, fromSurface: true }).catch(() => null);
          if (!state.active) break;
          if (res?.data) {
            state.frames++;
            writeFileSync(join(dir, `frame_${String(state.frames).padStart(4, "0")}.jpg`), Buffer.from(res.data, "base64"));
          }
          const left = stepMs - (Date.now() - t0);
          if (left > 5) await new Promise((r) => setTimeout(r, left));
        }
      })();
    });
    await page.bind("usineRecordStop", async (rawName) => {
      const recName = String(rawName || "video");
      const state = recorders.get(recName);
      recorders.delete(recName);
      if (state) {
        state.active = false;
        await state.loop?.catch(() => {});
        const ffmpeg = findFfmpeg();
        if (ffmpeg && state.frames >= 2) {
          const outMp4 = join(outDir, `${recName.replace(/[^\w.-]/g, "_")}.mp4`);
          const enc = spawnSync(
            ffmpeg,
            [
              "-y", "-framerate", String(state.fps), "-i", join(state.dir, "frame_%04d.jpg"),
              "-vf", "scale='min(640,iw)':-2",
              "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "26", outMp4,
            ],
            { encoding: "utf8", timeout: 60_000 },
          );
          if (enc.status === 0 && existsSync(outMp4)) shots.push(outMp4);
        }
        rmSync(state.dir, { recursive: true, force: true });
      }
      await page.evaluate(`globalThis.__usineRecordDone(${JSON.stringify(recName)})`).catch(() => {});
    });
    await page.goto(`${server.url}/index.html?scenario=/${rel}&max-seconds=${maxSeconds}`);
    const deadline = Date.now() + (maxSeconds + 15) * 1000;
    let result = null;
    while (Date.now() < deadline) {
      result = await page.evaluate("globalThis.__usine ?? null").catch(() => null);
      if (result?.done) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const log = [...page.console.map((c) => `[${c.type}] ${c.text}`), ...page.errors.map((e) => `[exception] ${e}`)].join("\n");
    writeFileSync(join(outDir, `${name}.log`), `${log}\n`);
    const failures = [...(result?.failures ?? [])];
    let code = result?.done ? result.code : 2;
    if (!result?.done) failures.push("délai dépassé : le scénario ne s'est pas terminé");
    // Une exception non attrapée ou une erreur WebGL/shader pendant le scénario fait échouer le scénario.
    const problems = page.problems({ warnings: false }).filter((p) => !p.includes("[debug]"));
    if (code === 0 && problems.length) { code = 1; failures.push(...problems.slice(0, 10)); }
    return { code, shots, failures, log };
  } finally {
    for (const s of recorders.values()) {
      s.active = false;
      rmSync(s.dir, { recursive: true, force: true });
    }
    recorders.clear();
    await browser.close();
    await server.close();
  }
}

async function main() {
  const argv = process.argv.slice(2);
  let outDir = join(ROOT, ".cache", "shots");
  let maxSeconds = 120;
  const scenarios = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") outDir = resolve(argv[++i]);
    else if (argv[i].startsWith("--max-seconds=")) maxSeconds = Number(argv[i].split("=")[1]);
    else scenarios.push(argv[i]);
  }
  if (!scenarios.length) { console.error("usage : tools/screens.sh [--out DOSSIER] scenario.json…"); process.exit(2); }
  let fail = 0;
  for (const sc of scenarios) {
    const t = Date.now();
    const r = await runScenario({ scenario: sc, outDir, maxSeconds }).catch((e) => ({ code: 3, shots: [], failures: [String(e.message ?? e)], log: "" }));
    const secs = Math.round((Date.now() - t) / 1000);
    if (r.code === 0) console.log(`✔ ${sc} (${secs} s) ${r.shots.join(" ")}`);
    else {
      fail = 1;
      console.log(r.code === 2 ? `✘ ${sc} : délai dépassé` : `✘ ${sc} : échec (code ${r.code})`);
      for (const f of r.failures.slice(0, 10)) console.log(`  ${f}`);
    }
  }
  process.exit(fail);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

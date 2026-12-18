// Capture et encodage de vidéos courtes (.mp4 H.264) pour les relecteurs gameplay et les valideurs d'assets.
// Sans dépendance npm : utilise Chromium headless (CDP) + ffmpeg système (~/.local/bin ou PATH), avec repli automatique
// vers une planche contact PNG si le modèle actif ne déclare pas la modalité `video`.
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { USINE_ROOT } from "./manifest.ts";

import { findFfmpeg, encodeFramesToMp4 } from "meta-factory/video";
export * from "meta-factory/video";

const WEB_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".bin": "application/octet-stream",
  ".ktx2": "image/ktx2",
  ".hdr": "application/octet-stream",
  ".efkefc": "application/octet-stream",
};

function vendorDir(root: string, name: string): string | null {
  const aliases: Record<string, string> = { three: "three", rapier: "@dimforge/rapier3d-compat" };
  const target = aliases[name] ?? name;
  const candidates = [
    join(root, ".tooling", "node_modules", target),
    join(root, "vendor", name),
    join(root, ".tooling", "node_modules", name),
    join(USINE_ROOT, ".tooling", "node_modules", target),
    join(USINE_ROOT, ".tooling", "node_modules", name),
  ];
  return candidates.find((d) => existsSync(d)) ?? null;
}

async function startGameServerWithInlineScenario(root: string, inlineScenario: unknown) {
  const gameDir = join(root, "game");
  const inlineJson = inlineScenario ? JSON.stringify(inlineScenario) : null;
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://x");
      let path = normalize(decodeURIComponent(url.pathname));
      if (path.includes("..")) { res.writeHead(403).end("interdit"); return; }
      if (inlineJson && path === "/__usine_inline_scenario.json") {
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
        res.end(inlineJson);
        return;
      }
      let file: string | null = null;
      const v = /^\/vendor\/([^/]+)\/(.*)$/.exec(path);
      if (v) {
        const dir = vendorDir(root, v[1]!);
        file = dir ? join(dir, v[2]!) : null;
        if (file && !file.startsWith(dir + sep) && file !== dir) file = null;
      } else {
        if (path.endsWith("/")) path += "index.html";
        file = join(gameDir, path);
        if (!file.startsWith(gameDir)) file = null;
      }
      if (!file || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { "content-type": "text/plain" }).end(`introuvable : ${path}`);
        return;
      }
      res.writeHead(200, { "content-type": WEB_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
      createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  await new Promise<void>((ok, ko) => { server.once("error", ko); server.listen(0, "127.0.0.1", ok); });
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((ok) => { server.closeAllConnections?.(); server.close(() => ok()); }),
  };
}

/**
 * Enregistre une courte vidéo `.mp4` du jeu en cours d'exécution dans Chromium headless (WebGL + HUD DOM).
 * Accepte soit un scénario JSON existant (`scenario`), soit une liste d'étapes `DebugHook` en mémoire (`actions`,
 * sans jamais modifier le dépôt).
 */
export async function recordGameplayVideo(opts: {
  root: string;
  outMp4: string;
  scenario?: string;
  actions?: Array<Record<string, unknown>>;
  durationSec?: number;
  fps?: number;
  width?: number;
  maxSeconds?: number;
}): Promise<{ ok: boolean; mp4: string | null; frames: number; durationSec: number; bytes: number; failures: string[]; log: string; error?: string }> {
  if (!findFfmpeg()) {
    return { ok: false, mp4: null, frames: 0, durationSec: 0, bytes: 0, failures: [], log: "", error: "ffmpeg introuvable" };
  }
  const width = Math.max(320, Math.min(960, Math.round((opts.width ?? 640) / 2) * 2));
  const height = Math.max(240, Math.round((width * 9) / 16 / 2) * 2);
  const fps = Math.max(4, Math.min(15, Math.round(opts.fps ?? 8)));
  const durationSec = Math.max(1, Math.min(10, Number(opts.durationSec ?? 4)));
  const maxSeconds = Math.max(15, Math.min(120, Math.round(opts.maxSeconds ?? 35)));

  let scenarioPath: string | null = null;
  let inlineScenario: unknown = null;
  if (opts.scenario) {
    const rel = opts.scenario.replace(/^res:\/\//, "").replace(/^game\//, "");
    if (!existsSync(join(opts.root, "game", rel))) {
      return { ok: false, mp4: null, frames: 0, durationSec: 0, bytes: 0, failures: [`scénario introuvable : ${opts.scenario}`], log: "" };
    }
    scenarioPath = `/${rel}`;
  } else if (opts.actions?.length) {
    inlineScenario = { steps: opts.actions };
    scenarioPath = "/__usine_inline_scenario.json";
  }

  const framesDir = mkdtempSync(join(tmpdir(), "usine-gpvid-"));
  const server = await startGameServerWithInlineScenario(opts.root, inlineScenario);
  const mod = await import(pathToFileURL(join(USINE_ROOT, "template", "tools", "web", "browser.mjs")).href) as {
    launch: (o: { root: string; width: number; height: number }) => Promise<{
      newPage: (o: { width: number; height: number }) => Promise<{
        goto: (url: string, o?: { timeoutMs?: number }) => Promise<void>;
        evaluate: (expr: string) => Promise<unknown>;
        bind: (name: string, fn: (payload: string) => Promise<void>) => Promise<void>;
        send: (method: string, params?: Record<string, unknown>) => Promise<{ data?: string }>;
        problems: (o?: { warnings?: boolean }) => string[];
        console: { type: string; text: string }[];
        errors: string[];
      }>;
      close: () => Promise<void>;
    }>;
  };

  let browser: Awaited<ReturnType<typeof mod.launch>> | null = null;
  try {
    browser = await mod.launch({ root: opts.root, width, height });
    const page = await browser.newPage({ width, height });
    await page.bind("usineShot", async (shot) => {
      await page.evaluate(`globalThis.__usineShotDone?.(${JSON.stringify(String(shot))})`).catch(() => {});
    });
    const query = scenarioPath ? `?scenario=${encodeURIComponent(scenarioPath)}&max-seconds=${maxSeconds}` : "";
    await page.goto(`${server.url}/index.html${query}`, { timeoutMs: 30_000 });
    await new Promise((r) => setTimeout(r, 400));

    const maxFrames = Math.min(90, Math.max(8, Math.round(durationSec * fps)));
    const intervalMs = Math.round(1000 / fps);
    let captured = 0;
    type ScenarioStatus = { done?: boolean; code?: number; failures?: string[] };
    let scenarioResult: ScenarioStatus | null = null;

    for (let i = 0; i < maxFrames; i++) {
      const tFrame = Date.now();
      const shot = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 82, fromSurface: true }).catch(() => null);
      if (shot?.data) {
        captured++;
        writeFileSync(join(framesDir, `frame_${String(captured).padStart(4, "0")}.jpg`), Buffer.from(shot.data, "base64"));
      }
      if (scenarioPath) {
        scenarioResult = (await page.evaluate("globalThis.__usine ?? null").catch(() => null)) as ScenarioStatus | null;
        if (scenarioResult?.done && captured >= Math.min(8, maxFrames)) break;
      }
      const left = intervalMs - (Date.now() - tFrame);
      if (left > 5) await new Promise((r) => setTimeout(r, left));
    }

    const log = [...page.console.map((c) => `[${c.type}] ${c.text}`), ...page.errors.map((e) => `[exception] ${e}`)].join("\n");
    const failures = [...(scenarioResult?.failures ?? []), ...page.problems({ warnings: false }).filter((p) => !p.includes("[debug]"))];
    if (captured < 2) {
      return { ok: false, mp4: null, frames: captured, durationSec: 0, bytes: 0, failures, log, error: "aucune image capturée" };
    }
    const enc = await encodeFramesToMp4(framesDir, opts.outMp4, { fps });
    if (!enc.ok) {
      return { ok: false, mp4: null, frames: captured, durationSec: 0, bytes: 0, failures, log, error: enc.error };
    }
    return {
      ok: failures.length === 0,
      mp4: opts.outMp4,
      frames: captured,
      durationSec: Number((captured / fps).toFixed(2)),
      bytes: enc.bytes,
      failures,
      log,
    };
  } catch (e) {
    return {
      ok: false,
      mp4: null,
      frames: 0,
      durationSec: 0,
      bytes: 0,
      failures: [],
      log: "",
      error: e instanceof Error ? e.message : String(e),
    };
  } finally {
    await browser?.close().catch(() => {});
    await server.close().catch(() => {});
    rmSync(framesDir, { recursive: true, force: true });
  }
}

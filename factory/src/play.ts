// Sert le jeu du projet en HTTP local (tools/jouer.sh), détaché de l'usine, et attend que le serveur réponde.
// Renvoie l'URL que l'interface (« Jouer ») ouvre dans un nouvel onglet. Le serveur du jeu (tools/web/serve.mjs) répond
// /__usine.json avec sa racine : on ne dit « déjà servi » que si c'est BIEN le jeu de ce projet qui écoute, et un port
// occupé par un autre serveur fait choisir le port suivant — l'onglet ouvre toujours la dernière version du bon jeu.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const running = new Map<string, number>();

/** Port préféré du serveur de jeu (tools/jouer.sh accepte un argument port). */
export const JOUER_PORT = 8080;

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Fin du journal (pour un message d'échec utile). */
function tail(file: string, bytes = 400): string {
  try {
    return readFileSync(file, "utf8").slice(-bytes).trim();
  } catch {
    return "(journal illisible)";
  }
}

const urlOf = (port: number) => `http://127.0.0.1:${port}`;

/** Ce qui écoute sur le port : le jeu de `dir` (marqueur /__usine.json), un serveur étranger, ou rien. */
async function probePort(port: number, dir: string): Promise<"libre" | "etranger" | "jeu"> {
  try {
    const res = await fetch(`${urlOf(port)}/__usine.json`, { signal: AbortSignal.timeout(700) });
    const j = (await res.json().catch(() => null)) as { root?: unknown } | null;
    return j?.root === dir ? "jeu" : "etranger";
  } catch (e) {
    // Connection refusée = port libre ; timeout ou autre erreur = quelqu'un a accepté la connexion sans répondre.
    return (e as { cause?: { code?: string } }).cause?.code === "ECONNREFUSED" ? "libre" : "etranger";
  }
}

export type PlayResult =
  | { ok: true; pid: number; log: string; url: string; deja: boolean }
  | { ok: false; status: number; error: string };

/** Lance `<root>/tools/jouer.sh <port>` (sert le jeu en HTTP) et attend qu'il écoute. Si le jeu du projet est déjà
 * servi (même usine ou serveur orphelin), renvoie son URL sans relancer (deja: true) — l'interface se contente
 * d'ouvrir un nouvel onglet sur la dernière version servie en direct depuis le disque. */
export async function playGame(root: string, env: NodeJS.ProcessEnv = process.env, preferredPort = JOUER_PORT): Promise<PlayResult> {
  const script = join(root, "tools", "jouer.sh");
  const dir = resolve(root);
  const log = join(dir, ".usine", "logs", "jouer.log");
  if (!existsSync(script)) return { ok: false, status: 404, error: "tools/jouer.sh absent de ce projet" };
  const prev = running.get(dir);
  if (prev && alive(prev) && (await probePort(preferredPort, dir)) === "jeu") {
    return { ok: true, pid: prev, log, url: urlOf(preferredPort), deja: true };
  }
  // Port à utiliser : le préféré s'il est libre ou sert ce jeu ; sinon le premier libre (10 essais).
  let port = preferredPort;
  let libre = false;
  for (let i = 0; i < 10; i++) {
    const m = await probePort(port, dir);
    if (m === "jeu") return { ok: true, pid: prev ?? 0, log, url: urlOf(port), deja: true };
    if (m === "libre") { libre = true; break; }
    port++;
  }
  if (!libre) return { ok: false, status: 503, error: `aucun port libre entre ${preferredPort} et ${port - 1} pour servir le jeu` };
  mkdirSync(join(dir, ".usine", "logs"), { recursive: true });
  const fd = openSync(log, "w");
  const child = spawn("bash", [script, String(port)], { cwd: dir, env, detached: true, stdio: ["ignore", fd, fd] });
  child.unref();
  if (!child.pid) return { ok: false, status: 500, error: "Lancement impossible" };
  running.set(dir, child.pid);
  let exitCode: number | null = null;
  child.on("exit", (code) => { exitCode = code; running.delete(dir); });
  // Le serveur node met quelques centaines de ms à écouter ; un enfant mort tout de suite = port pris entre-temps
  // ou erreur du script. On laisse 200 ms avant chaque sonde pour voir les morts précoces (EADDRINUSE).
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200));
    if (exitCode !== null) return { ok: false, status: 500, error: `Le serveur du jeu s'est arrêté (code ${exitCode}) : ${tail(log)}` };
    if ((await probePort(port, dir)) === "jeu") return { ok: true, pid: child.pid, log, url: urlOf(port), deja: false };
  }
  return { ok: false, status: 504, error: `Le serveur du jeu ne répond pas sur ${urlOf(port)} — voir ${log}` };
}
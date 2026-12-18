// Serveur statique minimal (sans dépendance) : sert game/ ; /vendor/<nom>/ pointe sur les bibliothèques installées par
// tools/setup.sh dans .tooling/node_modules (three, rapier) puis dans <racine>/vendor/<nom>. Pas de bundler : le jeu
// charge three par une importmap (voir game/index.html).
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".wasm": "application/wasm", ".svg": "image/svg+xml",
  ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".txt": "text/plain", ".woff2": "font/woff2",
  ".bin": "application/octet-stream", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".efkefc": "application/octet-stream",
};

/** Racine du jeu = dossier au-dessus de tools/. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Dossier réel d'une bibliothèque /vendor/<nom>/. Le .tooling du dépôt du jeu, sinon celui de la racine de l'usine
 * (cas du gabarit validé sur place : template/ n'a pas de .tooling propre, lib.sh fait la même chute). */
export function vendorDir(root, name) {
  const aliases = { three: "three", rapier: "@dimforge/rapier3d-compat" };
  const candidates = [];
  if (aliases[name]) candidates.push(join(root, ".tooling", "node_modules", aliases[name]));
  candidates.push(join(root, "vendor", name), join(root, ".tooling", "node_modules", name));
  candidates.push(join(root, "..", ".tooling", "node_modules", aliases[name] ?? name));
  return candidates.find((d) => existsSync(d)) ?? null;
}

/**
 * Démarre le serveur. `port` 0 = un port libre. `gameDir` : dossier servi (défaut <racine>/game).
 * Renvoie { url, port, close() }.
 */
export async function startServer({ root = ROOT, gameDir = join(root, "game"), port = 0, host = "127.0.0.1" } = {}) {
  /** Port réellement écouté (0 = libre : connu après listen). */
  let bound = port;
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://x");
      let path = normalize(decodeURIComponent(url.pathname));
      if (path.includes("..")) { res.writeHead(403).end("interdit"); return; }
      // Marqueur d'identité pour l'usine (bouton « Jouer » : vérifier que le port sert BIEN ce jeu, pas un autre).
      if (path === "/__usine.json") {
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
        res.end(JSON.stringify({ root, port: bound, pid: process.pid }));
        return;
      }
      let file;
      const v = /^\/vendor\/([^/]+)\/(.*)$/.exec(path);
      if (v) {
        const dir = vendorDir(root, v[1]);
        file = dir ? join(dir, v[2]) : null;
        if (file && !file.startsWith(dir + sep) && file !== dir) file = null;
      } else {
        if (path.endsWith("/")) path += "index.html";
        file = join(gameDir, path);
        if (!file.startsWith(gameDir)) file = null;
      }
      if (!file || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { "content-type": "text/plain" }).end(`introuvable : ${path}`); return; }
      res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
      createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  await new Promise((ok, ko) => { server.once("error", ko); server.listen(port, host, ok); });
  const p = server.address().port;
  bound = p;
  return { url: `http://${host}:${p}`, port: p, close: () => new Promise((ok) => { server.closeAllConnections?.(); server.close(() => ok()); }) };
}

// Ligne de commande : node tools/web/serve.mjs [--port=8080]
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv.find((a) => a.startsWith("--port="));
  const s = await startServer({ port: Number(arg?.split("=")[1] ?? 8080), host: process.env.HOST ?? "127.0.0.1" });
  console.log(`Jeu servi sur ${s.url}  (Ctrl-C pour arrêter)`);
}

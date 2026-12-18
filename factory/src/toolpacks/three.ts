import { assetCompiler } from "asset-factory/compiler";
// Pack d'outils Three.js : référence de l'API r187 indexée depuis @types/three (index persistant dans .cache/three-api/,
// reconstruit si les .d.ts sont plus récents), tests node --test, captures de scénarios renvoyées en images au modèle
// (vision), diagnostic headless (console + renderer.info + expression), modèle 3D (sculta → .glb + aperçu).
// Activé par `toolpacks.three` dans usine.yaml. Pas de pont MCP : le navigateur CDP du jeu (tools/console.sh,
// tools/screens.sh) fait le travail interactif.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { defineTool } from "@earendil-works/pi-durable";
import { arr, int, map, num, obj, opt, str, unknown } from "@earendil-works/pi-schema";
import { type Manifest, USINE_ROOT } from "../manifest.ts";
import { cwdOf } from "../tools.ts";
import { run, tail } from "../util.ts";
import { buildVideoToolParts, recordGameplayVideo } from "../video.ts";

/** Noms supprimés ou obsolètes de three (docs/THREEJS.md §2) que les modèles écrivent encore, et leur équivalent r187. */
const OBSOLETE: Record<string, string> = {
  geometry: "BufferGeometry (Geometry est supprimée depuis r125)",
  face3: "les faces sont des triangles dans un BufferGeometry (Face3 est supprimée)",
  face4: "les faces sont des triangles/quads dans un BufferGeometry",
  srgbencoding: "texture.colorSpace = SRGBColorSpace (sRGBEncoding est supprimé)",
  linearsrgbencoding: "texture.colorSpace = SRGBColorSpace / NoColorSpace",
  outputencoding: "renderer.outputColorSpace = SRGBColorSpace (outputEncoding est supprimé)",
  encoding: "texture.colorSpace (SRGBColorSpace pour les couleurs, NoColorSpace pour les données ; encoding est supprimé)",
  math: "MathUtils (THREE.Math est supprimé)",
  clock: "THREE.Timer (Clock est déprécié)",
  uselegacylights: "supprimé : l'éclairage physiquement correct est le défaut depuis r155",
  physicallycorrectlights: "supprimé : c'est le défaut depuis r155",
  mergebuffergeometries: "mergeGeometries de three/addons/utils/BufferGeometryUtils.js",
  merge: "mergeGeometries de three/addons/utils/BufferGeometryUtils.js (BufferGeometryUtils.merge est supprimé)",
  webglmultiplerendertargets: "WebGLMultipleRenderTargets est supprimé : un WebGLRenderTarget par vue, ou un atlas",
  webgl1renderer: "WebGLRenderer (WebGL 2 par défaut) ; WebGL1Renderer est supprimé",
  gammafactor: "supprimé : ColorManagement gère les couleurs (outputColorSpace)",
  rgbencoding: "colorSpace (RGBEEncoding est supprimé)",
  vertexcolors: "material.vertexColors = true et un attribut « color » dans la géométrie",
  double_sided: "side = DoubleSide (FrontSide/BackSide/DoubleSide)",
};

/** Chaîne « examples/jsm/… » interdite : il faut écrire « three/addons/… » (importmap de game/index.html). */
const JSM_HINT = "importe depuis « three/addons/… » (pas « examples/jsm/… », ni « three/examples/jsm/… ») ; c'est ce que résout l'importmap de game/index.html.";

const clean = (s: string) =>
  s.replace(/\{\s*@link\s+([^}|]+)\|?([^}]*)\}/g, (_, a: string, b: string) => (b || a).trim())
    .replace(/\{\s*@link\s+([^}]+)\}/g, "$1")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
const firstSentence = (s: string) => {
  const c = clean(s);
  const m = /^(.{15,240}?[.!?])(\s|$)/.exec(c);
  return m ? m[1] : c.slice(0, 240);
};

type Prop = [name: string, type: string, doc: string];
type Method = [sig: string, doc: string];
type FileEntry = { n: string; k: "const" | "enum" | "function"; v: string; d: string };
type ClassDoc = { n: string; i: string; f: string; d: string; p: Prop[]; m: Method[]; s: Method[] };
type Index = { stamp: number; classes: Record<string, ClassDoc>; files: Record<string, FileEntry> };

/** Dossier @types/three : celui du jeu (lié en .tooling par le workspace prepare), sinon celui de l'usine. */
function typesRoots(root: string): string[] {
  const dirs = [join(root, ".tooling", "node_modules", "@types", "three"), join(USINE_ROOT, ".tooling", "node_modules", "@types", "three")];
  const found = dirs.filter((d) => existsSync(join(d, "src")));
  return found.length ? found : [];
}

/** Dernier mtime des .d.ts indexés : sert à reconstruire l'index quand @types/three change de révision. */
function newestMtime(roots: string[]): number {
  let newest = 0;
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { if (name !== "nodes") walk(p); }
      else if (name.endsWith(".d.ts")) newest = Math.max(newest, statSync(p).mtimeMs);
    }
  };
  for (const r of roots) { walk(join(r, "src")); walk(join(r, "examples", "jsm")); }
  return newest;
}

const isIndexable = (name: string) => !name.startsWith("Three.") && name.endsWith(".d.ts");

/** Extrait le bloc JSDoc précédent une déclaration (ou ""). */
function takeDoc(lines: string[], from: number): { doc: string; at: number } {
  let i = from - 1;
  while (i >= 0 && lines[i]!.trim() === "") i--;
  if (i < 0 || !lines[i]!.trim().endsWith("*/")) return { doc: "", at: from };
  let end = i;
  i--;
  while (i >= 0 && !lines[i]!.trim().startsWith("/**")) i--;
  if (i < 0) return { doc: "", at: from };
  const block = lines.slice(i + 1, end + 1).map((l) => l.replace(/^\s*\/?\*+\/?/, "").trim()).filter((l) => l && !l.startsWith("@")).join(" ");
  return { doc: block, at: i };
}

/** Parse un fichier .d.ts de @types/three : classes (propriétés, méthodes, statiques), énumérations, constantes, fonctions. */
function parseFile(src: string, file: string, out: { classes: Record<string, ClassDoc>; files: Record<string, FileEntry> }) {
  const lines = src.split("\n");
  // Classes : `export class Nom<…> extends Parent<…> {` (parfois `export declare class`).
  for (let i = 0; i < lines.length; i++) {
    // « export class » ou « declare class » suivi d'« export { Nom } » (format des addons three/addons/).
    const head = /^\s*(?:(export)\s+)?(declare\s+)?class\s+(\w+)/.exec(lines[i]!);
    if (!head) continue;
    const name = head[3]!;
    if (!head[1] && !new RegExp(`export\\s*\\{[^}]*\\b${name}\\b`).test(src)) continue;
    // L'en-tête peut s'étaler sur plusieurs lignes (génériques) : on l'accumule jusqu'à l'accolade du corps.
    let k = i, header = "";
    while (k < lines.length && !header.includes("{")) {
      header += (header ? " " : "") + lines[k]!.trim();
      k++;
    }
    if (k >= lines.length) continue;
    const cut = header.indexOf("{");
    // Le dernier « extends » est la vraie classe parente (pas la contrainte d'un paramètre générique).
    const inherits = [...header.slice(0, cut).matchAll(/extends\s+([\w.]+)/g)].pop()?.[1] ?? "";
    const { doc } = takeDoc(lines, i);
    const props: Prop[] = [], methods: Method[] = [], statics: Method[] = [];
    // Corps : jusqu'à l'accolade fermante ; une classe sur une ligne (« class Foo {} ») est vide.
    let depth = 1 - (header.match(/\}/g)?.length ?? 0);
    let j = k;
    while (j < lines.length && depth > 0) {
      const line = lines[j]!;
      depth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
      if (depth <= 0) break;
      const decl = /^\s{4}(?!(?:if|for|while|switch|try|catch)\b)(?:(static|readonly|abstract|override|get|set|private|protected|public)\s+)*([A-Za-z_$][\w$]*)/.exec(line);
      if (!decl || /^\s{4}(?:\/\/|\/\*)/.test(line)) { j++; continue; }
      const isStatic = !!decl[1] && /^\s{4}static\s/.test(line);
      // Rassemble la déclaration jusqu-au « ; » (signatures sur plusieurs lignes), en gardant le JSDoc précédent.
      // Les commentaires de fin de ligne (« // TODO … ») sont ôtés : ils avaleraient les membres suivants.
      let m = j, text = "", d = "";
      let parens = 0, braces = 0;
      const first = takeDoc(lines, j);
      if (first.at === j && first.doc) d = first.doc;
      for (; m < lines.length; m++) {
        const bare = lines[m]!.replace(/\s\/\/.*$/, "");
        text += (text ? " " : "") + bare.trim();
        parens += (bare.match(/\(/g)?.length ?? 0) - (bare.match(/\)/g)?.length ?? 0);
        braces += (bare.match(/\{/g)?.length ?? 0) - (bare.match(/\}/g)?.length ?? 0);
        if ((parens <= 0 && braces <= 0 && /;\s*$/.test(text)) || /^\s{4}\}/.test(lines[m]!)) break;
      }
      text = text.replace(/;\s*$/, "").replace(/\s+/g, " ").trim();
      const memberDoc = d || takeDoc(lines, j).doc;
      const memberName = decl[2];
      if (memberName && depth === 1 && !/^\s*$/.test(text)) {
        if (!["constructor", "prototype"].includes(memberName) && !memberName.startsWith("is")) {
          // Méthode (ou accesseur) : le nom est suivi d'une parenthèse ; sinon : propriété.
          if (/^(?:(?:get|set)\s+)?[A-Za-z_$][\w$]*\s*\(/.test(text)) (isStatic ? statics : methods).push([text, memberDoc]);
          else {
            const bare = text.replace(/^(?:static|readonly|abstract|override|private|protected|public)\s+/g, "");
            const t = /^[\w$]+\s*\??\s*:\s*(.+)$/.exec(bare);
            props.push([memberName, t ? clean(t[1]!) : "", memberDoc]);
          }
        }
      }
      j = m + 1;
    }
    out.classes[name] = { n: name, i: inherits, f: file, d: firstSentence(doc), p: props, m: methods, s: statics };
  }
  // Énumérations, constantes et fonctions de premier niveau.
  for (let i = 0; i < lines.length; i++) {
    const en = /^\s*export\s+(?:declare\s+)?enum\s+(\w+)\s*\{([^}]*)\}/.exec(lines[i]!);
    if (en) {
      const { doc } = takeDoc(lines, i);
      const values = en[2]!.split(",").map((x) => x.split("=")[0]!.trim()).filter(Boolean).join(", ");
      out.files[en[1]!] = { n: en[1]!, k: "enum", v: values, d: firstSentence(doc) };
      continue;
    }
    const co = /^\s*export\s+declare\s+const\s+(\w+)\s*:\s*([^;]+);/.exec(lines[i]!);
    if (co) {
      const { doc } = takeDoc(lines, i);
      out.files[co[1]!] = { n: co[1]!, k: "const", v: clean(co[2]!), d: firstSentence(doc) };
      continue;
    }
    const fn = /^\s*export\s+(?:declare\s+)?function\s+(\w+)\s*\(/.exec(lines[i]!);
    if (fn) {
      const { doc } = takeDoc(lines, i);
      let k = i, text = "";
      for (; k < lines.length && k < i + 8; k++) {
        text += (text ? " " : "") + lines[k]!.trim();
        if (/;\s*$/.test(text) || (/\)\s*:\s*[^;{]+\s*\{?\s*$/.test(text) && k > i)) break;
      }
      const sig = text.replace(/;\s*$/, "").replace(/^\s*export\s+(?:declare\s+)?function\s+/, "").replace(/\s*\{\s*$/, "");
      out.files[fn[1]!] = { n: fn[1]!, k: "function", v: clean(sig.slice(0, 300)), d: firstSentence(doc) };
    }
  }
}

/** Index de l'API three : construit depuis @types/three, persisté dans `dir` (.cache/three-api/), reconstruit si périmé. */
export class ThreeApi {
  private index: Index = { stamp: 0, classes: {}, files: {} };
  readonly size: number;

  constructor(apiDir: string, root: string) {
    const roots = typesRoots(root);
    if (!roots.length) {
      this.size = 0;
      return;
    }
    const cacheFile = join(apiDir, "index.json");
    const newest = newestMtime(roots);
    let loaded = false;
    if (existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(readFileSync(cacheFile, "utf8")) as Index;
        if (cached.stamp >= newest && cached.classes && Object.keys(cached.classes).length) {
          this.index = cached;
          loaded = true;
        }
      } catch { /* index illisible : reconstruit */ }
    }
    if (!loaded) {
      const out: { classes: Record<string, ClassDoc>; files: Record<string, FileEntry> } = { classes: {}, files: {} };
      for (const base of roots) for (const sub of [join(base, "src"), join(base, "examples", "jsm")]) {
        if (!existsSync(sub)) continue;
        const walk = (d: string) => {
          for (const name of readdirSync(d)) {
            const p = join(d, name);
            if (statSync(p).isDirectory()) { if (name !== "nodes") walk(p); }
            else if (isIndexable(name)) {
              try { parseFile(readFileSync(p, "utf8"), p.slice(base.length + 1), out); } catch { /* fichier atypique */ }
            }
          }
        };
        walk(sub);
      }
      this.index = { stamp: newest, classes: out.classes, files: out.files };
      mkdirSync(apiDir, { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(this.index));
    }
    this.size = Object.keys(this.index.classes).length;
  }

  /** Classe complète ou filtrée par membre ; sans classe : recherche d'un membre dans toutes les classes. */
  lookup(className: string | undefined, member: string | undefined): string {
    const { classes, files } = this.index;
    if (!Object.keys(classes).length) return "Index de l'API three indisponible : @types/three est absent de .tooling (lance tools/setup.sh).";
    if (!className) {
      if (!member) return "Donne `classe`, ou `membre` pour chercher dans toutes les classes.";
      const key = member.replace(/[^\w]/g, "").toLowerCase();
      const scored: { text: string; score: number }[] = [];
      for (const c of Object.values(classes)) {
        for (const [n] of c.p) if (n.toLowerCase().includes(key)) scored.push({ text: `${c.n}.${n} (propriété)`, score: n.toLowerCase() === key ? 0 : 2 });
        for (const [sig] of c.m) { const n = /^[\w$]+/.exec(sig)?.[0] ?? ""; if (n.toLowerCase().includes(key)) scored.push({ text: `${c.n}.${sig.slice(0, 90)} (méthode)`, score: n.toLowerCase() === key ? 0 : 2 }); }
      }
      for (const f of Object.values(files)) if (f.n.toLowerCase().includes(key)) scored.push({ text: `${f.n} (${f.k})`, score: f.n.toLowerCase() === key ? 0 : 1 });
      const hits = scored.sort((a, b) => a.score - b.score).map((h) => h.text);
      const obs = OBSOLETE[member.toLowerCase()];
      if (obs && !hits.length) return `« ${member} » est un nom supprimé ou obsolète de three. En r187 : ${obs}.`;
      if (member.includes("examples/jsm")) return `« ${member} » : ${JSM_HINT}`;
      return hits.length ? `Membres trouvés :\n${hits.slice(0, 60).join("\n")}` : `Aucun membre ne contient « ${member} ».`;
    }
    const name = className.replace(/^THREE\./, "");
    const obs = OBSOLETE[name.toLowerCase()];
    if (obs) return `« ${name} » est un nom supprimé ou obsolète de three (docs/THREEJS.md §2). En r187 : ${obs}.`;
    if (name.includes("examples/jsm") || name.startsWith("three/examples")) return `« ${name} » : ${JSM_HINT}`;
    const c = classes[name];
    if (!c) {
      const key = name.toLowerCase().slice(0, 5);
      const near = Object.keys(classes).filter((n) => n.toLowerCase().includes(key)).slice(0, 15);
      return `Classe « ${name} » introuvable dans three r187.${near.length ? ` Proches : ${near.join(", ")}` : ""}\nVérifie les noms obsolètes (Geometry→BufferGeometry, Face3, sRGBEncoding→colorSpace, Clock→Timer…).`;
    }
    const want = member?.toLowerCase();
    const lines: string[] = [`${c.n}${c.i ? ` (hérite de ${c.i})` : ""} — ${c.d}`];
    const pick = (s: string) => !want || s.toLowerCase().includes(want);
    if (c.p.length) {
      const sel = c.p.filter((p) => pick(p[0]));
      if (sel.length) {
        lines.push("", "Propriétés :");
        for (const [n, t, d] of sel.slice(0, want ? 40 : 150)) lines.push(`  ${n}: ${t}${want && d ? ` — ${firstSentence(d)}` : ""}`);
      }
    }
    if (c.m.length) {
      const sel = c.m.filter((m) => pick(m[0]));
      if (sel.length) {
        lines.push("", "Méthodes :");
        for (const [sig, d] of sel.slice(0, want ? 40 : 120)) lines.push(`  ${sig.length > 220 ? `${sig.slice(0, 220)}…` : sig}${want && d ? ` — ${firstSentence(d)}` : ""}`);
      }
    }
    if (c.s.length) {
      const sel = c.s.filter((m) => pick(m[0]));
      if (sel.length) {
        lines.push("", "Statiques :");
        for (const [sig, d] of sel.slice(0, want ? 30 : 80)) lines.push(`  static ${sig.length > 200 ? `${sig.slice(0, 200)}…` : sig}${want && d ? ` — ${firstSentence(d)}` : ""}`);
      }
    }
    if (lines.length === 1 && want) {
      for (let p = classes[c.i]; p; p = classes[p.i]) {
        const found = this.lookup(p.n, member);
        if (!found.includes("ne contient") && !found.includes("introuvable")) return `${c.n} hérite ce membre de ${p.n} :\n${found}`;
      }
      const elsewhere = this.lookup(undefined, member);
      lines.push(
        `Aucun membre de ${c.n} (ni de ses parents) ne contient « ${member} ».` +
          (elsewhere.startsWith("Membres trouvés") ? `\nIl existe ailleurs :\n${elsewhere.split("\n").slice(1, 16).join("\n")}` : ""),
      );
    } else if (lines.length === 1) lines.push("(classe sans membres propres)");
    if (!want && c.i) lines.push("", `Membres hérités : interroge ${c.i}.`);
    return lines.join("\n");
  }
}

export function threeTools(m: Manifest, opts?: { supportsVideo?: (conversationId: number) => boolean }) {
  const cfg = m.toolpacks.three ?? {};
  const api = new ThreeApi(resolve(m.root, cfg.api_docs ?? ".cache/three-api"), m.root);

  const threeApi = defineTool({
    name: "three_api",
    description:
      "Référence de l'API Three.js r187 (classes, propriétés, méthodes, signatures, descriptions, addons three/addons/). " +
      "Utilise-la AVANT d'appeler une méthode dont tu n'es pas sûr : les noms obsolètes (Geometry, Face3, sRGBEncoding, Clock…) t'y sont signalés.",
    parameters: obj({
      classe: opt(str({ description: "Nom exact de la classe, ex. Mesh, WebGLRenderer, GLTFLoader ; les addons : « three/addons/loaders/GLTFLoader » ou GLTFLoader" })),
      membre: opt(str({ description: "Filtre : une partie du nom de propriété/méthode, ou recherche dans toutes les classes" })),
    }),
    replay: "safe",
    execute: async (a) => ({ output: [{ type: "text", text: api.lookup(a.classe, a.membre) }] }),
  });

  const threeTest = defineTool({
    name: "three_test",
    description: "Lance les tests unitaires (node --test), tous ou un seul fichier (plus rapide que run_check pendant que tu itères).",
    parameters: obj({ fichier: opt(str({ description: "ex. game/tests/unit/vitesse.test.js" })) }),
    execute: async (a, toolApi, context) => {
      const cwd = await cwdOf(toolApi, context);
      const r = await run(`${cfg.test ?? "tools/test.sh"} ${a.fichier ? JSON.stringify(a.fichier) : ""}`, { cwd, timeoutMs: 300_000 });
      return { output: [{ type: "text", text: `${r.code === 0 ? "OK" : `ÉCHEC (code ${r.code})`}\n${tail(r.out, 60)}` }], isError: r.code !== 0 };
    },
  });

  const threeScreenshot = defineTool({
    name: "three_screenshot",
    description:
      "Joue un scénario de capture (fichier JSON de game/scenarios/) dans Chromium headless et te MONTRE les images obtenues " +
      "(HUD DOM compris). Sert à vérifier un rendu, une interface, une position.",
    parameters: obj({ scenario: str({ description: "ex. game/scenarios/planete-espace.json" }) }),
    execute: async (a, toolApi, context) => {
      const cwd = await cwdOf(toolApi, context);
      const outDir = resolve(cwd, ".cache/shots/agent");
      const r = await run(`${cfg.screens ?? "tools/screens.sh"} --out ${JSON.stringify(outDir)} ${JSON.stringify(a.scenario)}`, { cwd, timeoutMs: 600_000 });
      const pngs = existsSync(outDir) ? readdirSync(outDir).filter((f) => f.endsWith(".png")).map((f) => join(outDir, f)) : [];
      const fresh = pngs.filter((p) => statSync(p).mtimeMs > Date.now() - r.durationMs - 5000).slice(0, 4);
      const output: ({ type: "text"; text: string } | { type: "image"; data: string; mimeType: string })[] = [
        { type: "text", text: `${r.code === 0 ? "Captures" : `Scénario en échec (code ${r.code})`} :\n${tail(r.out, 25)}` },
      ];
      for (const p of fresh) {
        output.push({ type: "text", text: basename(p) });
        output.push({ type: "image", data: readFileSync(p).toString("base64"), mimeType: "image/png" });
      }
      return { output, isError: r.code !== 0 };
    },
  });

  const threeConsole = defineTool({
    name: "three_console",
    description:
      "Diagnostic headless : lance le jeu dans Chromium, renvoie la console (erreurs, avertissements), renderer.info " +
      "(mémoire GPU, appels de dessin) et la valeur d'une expression JavaScript évaluée dans la page.",
    parameters: obj({
      expr: opt(str({ description: "Expression évaluée dans la page après chargement (ex. window.__game?.score) ; défaut : résumé du renderer" })),
      secondes: opt(str({ description: "Durée d'observation après le chargement, en secondes (défaut 3)" })),
      scenario: opt(str({ description: "Joue ce scénario avant de diagnostiquer (game/scenarios/x.json) ; son window.__usine est affiché" })),
    }),
    execute: async (a, toolApi, context) => {
      const cwd = await cwdOf(toolApi, context);
      const args = [
        a.expr ? `--eval ${JSON.stringify(a.expr)}` : "",
        a.secondes ? `--seconds ${JSON.stringify(a.secondes)}` : "",
        a.scenario ? `--scenario ${JSON.stringify(a.scenario)}` : "",
      ].filter(Boolean).join(" ");
      const r = await run(`${cfg.console ?? "tools/console.sh"} ${args}`, { cwd, timeoutMs: 300_000 });
      return { output: [{ type: "text", text: `${r.code === 0 ? "Diagnostic" : `ÉCHEC (code ${r.code})`} :\n${tail(r.out, 80)}` }], isError: r.code !== 0 };
    },
  });

  const threeAsset = assetCompiler("three_asset", cfg.asset);

  const threeVideo = defineTool({
    name: "three_video",
    description:
      "Enregistre une courte vidéo MP4 (1 à 10 s, HUD DOM + WebGL) du jeu dans Chromium headless en jouant un scénario JSON " +
      "(game/scenarios/x.json) OU une séquence d'actions DebugHook ad hoc (`actions`). Idéal pour vérifier le gameplay, la fluidité, " +
      "les contrôles, la caméra, la physique, les animations glTF en jeu et les mises à jour HUD. Repli auto en planche contact si le modèle ne lit pas la vidéo.",
    parameters: obj({
      scenario: opt(str({ description: "Scénario JSON existant, ex. game/scenarios/vol-boost.json" })),
      actions: opt(arr(map(unknown()), { description: "Étapes DebugHook ad hoc (ex. [{\"call\":\"spawn\"},{\"press\":\"boost\",\"seconds\":2}]) sans modifier le dépôt" })),
      duree: opt(num({ minimum: 1, maximum: 10, description: "Durée d'enregistrement en secondes (défaut : 4)" })),
      fps: opt(int({ minimum: 4, maximum: 15, description: "Images par seconde (défaut : 8)" })),
      largeur: opt(int({ minimum: 320, maximum: 960, description: "Largeur vidéo en pixels (défaut : 640)" })),
    }),
    replay: "safe",
    execute: async (a, toolApi, context) => {
      const cwd = await cwdOf(toolApi, context);
      const outMp4 = resolve(cwd, ".cache/shots/agent", `gameplay_${Date.now()}.mp4`);
      const rec = await recordGameplayVideo({
        root: cwd,
        outMp4,
        scenario: a.scenario,
        actions: a.actions as Array<Record<string, unknown>> | undefined,
        durationSec: a.duree ?? 4,
        fps: a.fps ?? 8,
        width: a.largeur ?? 640,
      });
      if (!rec.mp4) {
        return {
          output: [{ type: "text", text: `ÉCHEC vidéo gameplay : ${rec.error || rec.failures.join(" ; ") || "inconnu"}\n${tail(rec.log, 40)}` }],
          isError: true,
        };
      }
      const cid = Number(toolApi.conversationId);
      const canVid = Boolean(opts?.supportsVideo?.(cid));
      const parts = await buildVideoToolParts(rec.mp4, {
        label: `Vidéo gameplay (${rec.durationSec}s · ${rec.frames} images${a.scenario ? ` · ${a.scenario}` : ""})`,
        supportsVideo: canVid,
      });
      const summary = [
        rec.failures.length ? `Problèmes détectés : ${rec.failures.join(" ; ")}` : "Aucune erreur JS/WebGL détectée.",
        rec.log ? `Console :\n${tail(rec.log, 25)}` : "",
      ].filter(Boolean).join("\n");
      return {
        output: [...parts, { type: "text" as const, text: summary }],
        isError: rec.failures.length > 0,
      };
    },
  });

  return { api, tools: [threeApi, threeTest, threeScreenshot, threeVideo, threeConsole, threeAsset] };
}
import { AssetFactory } from "asset-factory/runtime";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createAgentKit } from "./agents.ts";
import { PROVIDER } from "./llm.ts";
import { findFfmpeg, recordGameplayVideo } from "./video.ts";
import { type Manifest, type MilestoneDef } from "./manifest.ts";
import { type Ticket } from "./tickets.ts";
import { type AutoCheckReport, type AutoUnitReport, type AutoVideoReport } from "./fiche.ts";
import { renderBody } from "./tools.ts";
import { needsPerfReview, run, tail } from "./util.ts";
import { threeIntegration } from "./integration.ts";

export type { InsertMilestoneInput } from "meta-factory/production";
export class Factory extends AssetFactory<Manifest> {
  protected override readonly assetIntegration = threeIntegration;
  protected override get testTool() { return "three_test"; }
  protected override get videoTool() { return "three_video"; }
  protected performanceReview(t: Ticket, diff: string) {
    return needsPerfReview(diff) && ["code", "integration", "shader", "correctif"].includes(t.type);
  }
  protected override buildAgents() {
    return createAgentKit(this.m, this.toolHost(), this.conceptionHost(), !!this.atelierNode);
  }
  protected createArchitecture(note: string | null) {
    return this.cycle > 1 ? this.createUpdateArchitecture(note) : this.tickets.create(
      {
        title: "Architecture du jeu : fondations, contrats, plan",
        type: "architecture",
        status: "pret",
        priority: 1,
        milestone: null, // l'architecture précède les jalons : elle ne doit pas compter comme travail de M1
        files: ["game/", "docs/architecture.md", "docs/plan.md", "skills/"],
        thinking: "high",
        assignee: "ouvrier",
        body: renderBody({
          contexte:
            `La conception de « ${this.m.project.name} » est approuvée par l'humain : docs/conception/ (commence par 00-resume.md, puis chaque section et 11-jalons.md). ` +
            `Les fichiers fournis par l'humain sont dans assets_utilisateur/ ; ses documents de référence (parfois du code d'exemple réutilisable) dans docs/reference/. Ce ticket pose les fondations sur lesquelles les ouvriers suivants coderont, ticket par ticket (1 à 4 fichiers chacun).` +
            (note ? `\n\nNote de l'humain à l'approbation : ${note}` : ""),
          contrats:
            "Toi seul peux toucher game/src/core/ et game/index.html. Après toi, chaque ticket ne touche que ses fichiers : tout ce qui est partagé (typedefs JSDoc, événements, constantes de configuration, actions d'entrée, couches physiques) doit exister à la fin de ce ticket.",
          comportement: [
            "Lis toute la conception et les skills qui concernent les choix techniques (outil skill).",
            "Écris docs/architecture.md : modules (dossier, rôle, dépendances), couches (core ← sim ← world/entities/fx/ui/audio/ai), flux de données, événements du bus Events, configuration (Cfg), actions d'entrée, physique (Rapier si le jeu en a besoin) et pourquoi, conventions de nommage (snake_case.js).",
            "Crée les contrats dans game/src/core/ : cfg.js (Cfg.Bloc.CLE_EN_SNAKE, objets gelés), typedefs JSDoc avec les valeurs chiffrées de la conception, événements dans events.js, actions d'entrée. Chaque fonction publique documentée (JSDoc @param/@returns) ; les corps non triviaux peuvent rester des stubs qui renvoient une valeur neutre.",
            "Fais de game/index.html et game/src/main.js un démarrage minimal qui affiche le monde du premier jalon (même vide) sans erreur dans un navigateur (tools/check.sh le charge en headless).",
            "Écris les tests node --test des contrats (game/tests/unit/*.test.js) : types, valeurs de configuration, événements présents.",
            "Écris docs/plan.md : pour chaque jalon, la liste ordonnée des tickets à venir (titre, type, fichiers, dépendances), contrats d'abord. Le pilote s'en servira pour créer les tickets.",
            "Si un patron revient souvent dans ce jeu (ex. comment ajouter un ennemi), écris un skill de projet dans skills/<nom>.md (en-tête YAML titre, description, fichiers).",
          ],
          contraintes: [
            "Three.js r187, JavaScript ES2023 modules natifs, JSDoc typé vérifié par tsc --checkJs, avertissements = erreurs.",
            "Ne code pas le gameplay : seulement ce qui est partagé, plus le squelette qui démarre.",
            "Les chiffres viennent de la conception ; s'il en manque un, choisis et note-le dans docs/architecture.md « (choix de l'architecte) ».",
          ],
          criteres: [
            "tools/check.sh passe (modules chargés dans Chromium, types, tests, ESLint, noms obsolètes)",
            "docs/architecture.md et docs/plan.md existent et couvrent tous les jalons",
            "chaque événement, typedef et action d'entrée cité dans docs/architecture.md existe dans le code",
          ],
          tests: ["game/tests/unit/contrats.test.js (ou plusieurs fichiers *.test.js) : les contrats existent et ont les valeurs de la conception"],
          pieces_jointes: ["docs/conception/", "docs/reference/", "assets_utilisateur/"],
        }),
      },
      "usine",
    );
  }
  /** Cycle de suite : l'architecte met à jour l'architecture et le plan pour les jalons à venir, sans casser l'existant. */
  private createUpdateArchitecture(note: string | null): Ticket {
    const locked = new Set(this.project.lockedMilestones ?? []);
    const next = this.m.tickets.milestones.filter((x) => !locked.has(x.id));
    return this.tickets.create(
      {
        title: `Architecture, cycle ${this.cycle} : mise à jour pour ${next.map((x) => x.id).join(", ") || "la suite"}`,
        type: "architecture",
        status: "pret",
        priority: 1,
        milestone: null,
        files: ["game/", "docs/architecture.md", "docs/plan.md", "skills/"],
        thinking: "high",
        assignee: "ouvrier",
        body: renderBody({
          contexte:
            `Le jeu « ${this.m.project.name} » continue (cycle de conception ${this.cycle}, approuvé par l'humain). La conception mise à jour est dans docs/conception/ (00-resume.md dit ce que ce cycle change) ; ` +
            `jalons à venir : ${next.map((x) => `${x.id} ${x.title}`).join(" ; ") || "voir 11-jalons.md"}. Le code existant fonctionne et est testé : on l'étend, on ne le réécrit pas.` +
            (note ? `\n\nNote de l'humain à l'approbation : ${note}` : ""),
          contrats:
            "Toi seul peux toucher game/src/core/ et game/index.html. Ajoute ce qui est partagé pour les jalons à venir (typedefs, événements, constantes de configuration, actions d'entrée) ; ne renomme ni ne supprime un contrat utilisé sans mettre à jour tous ses appelants dans ce ticket.",
          comportement: [
            "Lis docs/conception/00-resume.md, les sections modifiées (git log -- docs/conception) et 11-jalons.md, puis docs/architecture.md et docs/plan.md.",
            "Mets à jour docs/architecture.md : nouveaux modules, couches, événements, actions, et ce qui change dans l'existant.",
            "Ajoute ou étends les contrats dans game/src/core/ (avec les valeurs chiffrées de la conception), événements dans events.js, actions d'entrée.",
            "Écris dans docs/plan.md, pour chaque jalon à venir, la liste ordonnée des tickets (titre, type, fichiers, dépendances), contrats d'abord. Ne réécris pas le plan des jalons figés.",
            "Écris les tests node --test des nouveaux contrats ; les tests existants doivent rester verts.",
          ],
          contraintes: [
            "Three.js r187, JavaScript ES2023 modules natifs, JSDoc typé vérifié par tsc --checkJs, avertissements = erreurs.",
            "Ne code pas le gameplay : seulement ce qui est partagé.",
            "Rien de ce qui marche ne doit casser : tools/check.sh complet vert.",
          ],
          criteres: [
            "tools/check.sh passe (modules, types, tous les tests, ESLint, noms obsolètes)",
            "docs/architecture.md et docs/plan.md couvrent les jalons à venir",
            "chaque nouvel événement, typedef et action d'entrée cité dans docs/architecture.md existe dans le code",
          ],
          tests: ["game/tests/unit/contrats_*.test.js : les nouveaux contrats existent et ont les valeurs de la conception"],
          pieces_jointes: ["docs/conception/", "docs/architecture.md", "docs/plan.md", "assets_utilisateur/"],
        }),
      },
      "usine",
    );
  }

  /** Exécute les vérifications automatiques possibles (tests unitaires + vidéos gameplay des scénarios) avant rédaction de la fiche. */
  protected async runMilestoneAutoChecks(ms: MilestoneDef): Promise<AutoCheckReport> {
    const now = Date.now();
    let unitTests: AutoUnitReport = { checked: false, ok: false, at: now };
    const checkGate = this.m.gates.find((g) => g.id === "check");
    if (checkGate?.run) {
      const r = await this.runCachedCheck(this.m.root, checkGate.run, (checkGate.timeout_s ?? 120) * 1000);
      unitTests = { checked: true, ok: r.code === 0, command: checkGate.run, detail: tail(r.out, 20), at: Date.now() };
    } else {
      const testsDir = join(this.m.root, "game", "tests");
      const testFiles = existsSync(testsDir)
        ? readdirSync(testsDir).filter((f) => /\.test\.(mjs|js|ts)$/.test(f))
        : [];
      if (testFiles.length) {
        const cmd = "node --test game/tests/*.test.*";
        const r = await run(cmd, { cwd: this.m.root, timeoutMs: 90_000 });
        unitTests = { checked: true, ok: r.code === 0, command: cmd, detail: tail(r.out, 20), at: Date.now() };
      }
    }

    const videos: AutoVideoReport[] = [];
    const scenDir = join(this.m.root, "game", "scenarios");
    if (findFfmpeg() && existsSync(scenDir)) {
      const words = `${ms.id} ${ms.title} ${ms.sortie?.join(" ") ?? ""}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3);
      const files = readdirSync(scenDir)
        .filter((f) => f.endsWith(".json"))
        .sort((a, b) => {
          const sa = words.reduce((n, w) => n + (a.toLowerCase().includes(w) ? 1 : 0), 0);
          const sb = words.reduce((n, w) => n + (b.toLowerCase().includes(w) ? 1 : 0), 0);
          return sb - sa || a.localeCompare(b, "fr");
        })
        .slice(0, 3);
      const vidDir = resolve(this.m.root, ".cache", "shots", "jalons", ms.id);
      mkdirSync(vidDir, { recursive: true });
      for (const f of files) {
        const outMp4 = join(vidDir, `${basename(f, ".json")}.mp4`);
        const rec = await recordGameplayVideo({
          root: this.m.root,
          outMp4,
          scenario: `game/scenarios/${f}`,
          durationSec: 4,
          fps: 8,
          width: 640,
        }).catch((e) => ({ ok: false, mp4: null, frames: 0, durationSec: 0, bytes: 0, failures: [String(e)], log: "" }));
        if (rec.mp4 && existsSync(rec.mp4)) {
          videos.push({
            scenario: `game/scenarios/${f}`,
            mp4: relative(this.m.root, rec.mp4),
            ok: rec.failures.length === 0,
            detail: rec.failures.length ? rec.failures.join(" ; ") : `${rec.durationSec}s · ${rec.frames} images`,
            at: Date.now(),
          });
        }
      }
    }
    return { at: Date.now(), unitTests, videos };
  }

  protected async runSmokeGate(cwd: string, ticketId: string, logPath?: string): Promise<{ ok: boolean; out: string; metrics?: { physics_ms_avg?: number; physics_ms_max?: number; process_ms_avg?: number; orphans?: number; memory_mb?: number; draw_calls?: number; primitives?: number } }> {
    const script = join(cwd, "tools/smoke.sh");
    if (!existsSync(script)) return { ok: true, out: "" };
    const outJson = join(this.m.factory.data, "logs", `smoke-${ticketId}-${Date.now()}.json`);
    const cmd = `bash tools/smoke.sh --out ${JSON.stringify(outJson)}`;
    const res = await run(cmd, {
      cwd,
      timeoutMs: 180_000,
      logFile: logPath,
      env: {
        MAX_PHYSICS_MS: String(this.m.budgets.perf.maxPhysicsMs),
        MAX_ORPHANS: String(this.m.budgets.perf.maxOrphans),
      },
    });
    let metrics;
    try {
      if (existsSync(outJson)) {
        metrics = JSON.parse(readFileSync(outJson, "utf8"));
        rmSync(outJson, { force: true });
      }
    } catch { /* ignore */ }
    return { ok: res.code === 0, out: res.out, metrics };
  }

  protected recordPerfSample(ticketId: string, sample: { physics_ms_avg?: number; physics_ms_max?: number; process_ms_avg?: number; orphans?: number; memory_mb?: number; draw_calls?: number; primitives?: number }) {
    const file = join(this.m.factory.data, "perf.json");
    let history: ({ ticketId: string; at: number } & typeof sample)[] = [];
    try { if (existsSync(file)) history = JSON.parse(readFileSync(file, "utf8")); } catch { history = []; }
    const prevVals = history.map((h) => h.physics_ms_avg).filter((v): v is number => typeof v === "number" && v > 0).sort((a, b) => a - b);
    const cur = sample.physics_ms_avg;
    if (prevVals.length >= 3 && typeof cur === "number" && cur > 2) {
      const med = prevVals[Math.floor(prevVals.length / 2)]!;
      const pct = ((cur - med) / med) * 100;
      if (pct > this.m.budgets.perf.regressionPct) {
        const msg = `Perf physique après ${ticketId} : ${cur.toFixed(2)} ms/frame (+${Math.round(pct)} % vs médiane ${med.toFixed(2)} ms)`;
        this.event(ticketId, "perf", "warn", msg);
        if (this.producing) {
          void this.tellPilot(`perf:${ticketId}`, `${msg}. Vérifie si ${ticketId} a introduit un calcul lourd dans _physics_process.`);
        }
      }
    }
    history.push({ ticketId, at: Date.now(), ...sample });
    if (history.length > 50) history = history.slice(-50);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(history, null, 2) + "\n");
  }

}
export { PROVIDER };

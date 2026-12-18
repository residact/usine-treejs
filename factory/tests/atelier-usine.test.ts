// Tests de la mini-usine par atelier (mini-tickets, pool d'ouvriers partagé, relecture, intégration + snapshot, délégation pilote).
import assert from "node:assert/strict";
import { execSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { atelierReadinessProblems, type Atelier } from "../src/atelier.ts";
import { createAgentKit } from "../src/agents.ts";
import { Factory } from "../src/factory.ts";
import { glbAnimationSummary, readGlb } from "../src/gltf.ts";
import { addModelToLibrary, listModelLibrary, listThreeExamples, readThreeExample } from "../src/library.ts";
import { toDto } from "../src/views.ts";
import { createLocalModels, setVideoModelsForTest } from "../src/llm.ts";
import { loadManifest } from "../src/manifest.ts";
import { buildPrimitiveGlb } from "../src/sculpt.ts";
import { TicketStore } from "../src/tickets.ts";
import { findFfmpeg } from "../src/video.ts";

const MINI_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

function sh(cmd: string, cwd: string) {
  execSync(cmd, { cwd, stdio: "pipe" });
}

async function startMockLlmServer(videoIds: string[] = []): Promise<{ url: string; close: () => Promise<void> }> {
  const srv = createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      data: [{
        id: "m",
        ...(videoIds.includes("m") ? { architecture: { input_modalities: ["text", "image", "video"] } } : {}),
      }],
    }));
  });
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", () => resolve()));
  const addr = srv.address() as { port: number };
  return {
    url: `http://127.0.0.1:${addr.port}/v1`,
    close: () => new Promise<void>((resolve) => srv.close(() => resolve())),
  };
}

function makeTempProject(endpoint = "http://127.0.0.1:9999/v1") {
  const root = mkdtempSync(join(tmpdir(), "usine-at-usine-"));
  sh("git init -b main", root);
  sh("git config user.name Test && git config user.email test@localhost", root);
  mkdirSync(join(root, "game/src"), { recursive: true });
  mkdirSync(join(root, "tickets"), { recursive: true });
  mkdirSync(join(root, ".usine"), { recursive: true });
  writeFileSync(join(root, ".gitignore"), ".usine/\n.cache/\n");
  writeFileSync(
    join(root, "usine.yaml"),
    [
      "version: 1",
      "project:",
      '  name: "Jeu Test"',
      '  description: "Test mini-usine atelier"',
      "  language: fr",
      "models:",
      `  endpoint: ${endpoint}`,
      "  context_window: 32768",
      "  max_tokens: 4096",
      "  roles:",
      "    pilote: { model: m, thinking: low }",
      "    concepteur: { model: m, thinking: low }",
      "    ouvrier: { model: m, thinking: low }",
      "    relecteur: { model: m, thinking: low }",
      "    atelier: { model: m, thinking: low }",
      "factory:",
      `  worktrees: ${join(root, ".usine/worktrees")}`,
      "  data: .usine",
      "  parallel: 2",
      "tickets:",
      "  dir: tickets",
      "  prefix: T",
      "  types:",
      "    - { id: code, label: Code, description: code }",
      "    - { id: correctif, label: Correctif, description: correctif }",
      "    - { id: test_humain, label: Test humain, description: test }",
      "    - { id: asset, label: Asset, description: asset }",
      "  milestones:",
      "    - { id: M1, title: Jalon 1, objectif: Test, sortie: [] }",
      "workspace:",
      "  prepare: []",
      "  reserved: [usine.yaml, tickets/]",
      "  reserved_override_types: []",
      "gates:",
      "  - id: check",
      "    label: Check",
      '    run: "true"',
      "    timeout_s: 30",
      "agents:",
      "  pilote: { prompt: prompts/pilote.md, tools: [tickets] }",
      "  concepteur: { prompt: prompts/concepteur.md, tools: [] }",
      "  ouvrier: { prompt: prompts/ouvrier.md, tools: [] }",
      "  specialites:",
      "    asset: { tools: [three_asset], skills: [] }",
      "  relecteurs: []",
      "",
    ].join("\n"),
  );
  sh("git add -A && git commit -m 'init'", root);
  return root;
}

type SubmitHandler = (cid: number, input: { content?: unknown; requestId?: string }) => Promise<void> | void;

function makeTestFactory(root: string, onSubmit?: SubmitHandler): { f: Factory; agents: Map<number, { conversationId: number; role: string; title: string; ticketId: string | null }>; ateliers: Map<string, Atelier> } {
  const m = loadManifest(join(root, "usine.yaml"));
  const store = new TicketStore(m);
  const f = new Factory(m, store);
  let cidSeq = 200;
  const agents = new Map<number, { conversationId: number; role: string; title: string; ticketId: string | null }>();
  const internal = f as unknown as {
    harness: {
      commit: (fn: (tx: unknown) => Promise<void>) => Promise<void>;
      conversation: (cid: number) => Promise<{
        submit: (input: { content?: unknown; requestId?: string }) => Promise<{ wait: () => Promise<{ status: string }> }>;
        abort: () => Promise<void>;
        configure: () => Promise<void>;
      }>;
    };
    git: { prepareWorktree: (id: string) => Promise<string>; head: () => Promise<string> };
    localModels: ReturnType<typeof createLocalModels>;
    settings: { paused: boolean; parallel: number | null; pilotConversationId: number | null; controlConversationId: number | null };
    project: { phase: string; cycle: number; lockedMilestones: string[]; conceptionConversationId: number | null };
    agents: typeof agents;
    ateliers: Map<string, Atelier>;
    newConversation: (o: { role: string; title: string; ticketId: string | null; cwd: string; attach: (cid: number) => void }) => Promise<number>;
  };
  internal.agents = agents;
  internal.localModels = createLocalModels(m);
  internal.settings = { paused: true, parallel: 2, pilotConversationId: null, controlConversationId: null };
  internal.project = { phase: "production", cycle: 1, lockedMilestones: [], conceptionConversationId: null };
  internal.git.head = async () => "HEAD";
  internal.git.prepareWorktree = async (id: string) => {
    const wt = join(root, ".usine/worktrees", id);
    mkdirSync(wt, { recursive: true });
    return wt;
  };
  internal.newConversation = async (o) => {
    const cid = cidSeq++;
    agents.set(cid, { conversationId: cid, role: o.role, title: o.title, ticketId: o.ticketId });
    o.attach(cid);
    return cid;
  };
  internal.harness = {
    commit: async () => {},
    conversation: async (cid: number) => ({
      submit: async (input) => {
        await onSubmit?.(cid, input);
        return { wait: async () => ({ status: "done" }) };
      },
      abort: async () => {},
      configure: async () => {},
    }),
  };
  return { f, agents, ateliers: internal.ateliers };
}

test("atelier mini-usine : délégation par le pilote et listage lister_ateliers", async () => {
  const root = makeTempProject();
  try {
    const { f } = makeTestFactory(root);
    f.tickets.create({ title: "Intégrer croiseur", type: "asset", status: "brouillon", files: ["game/assets/models/croiseur.glb"] }, "pilote");

    const msg = await f.delegateAtelierFromPilot({
      titre: "Croiseur lourd",
      description: "Vaisseau 12m en 2 pièces",
      kind: "modele",
      ticket_id: "T-0001",
      taches: [
        { titre: "Coque principale", piece: "coque", description: "Coque fuselée 12m", criteres: ["Symétrique"], priorite: 1 },
        { titre: "Tourelle dorsale", piece: "tourelle", description: "Tourelle double", dependances: ["AT-1"], priorite: 2 },
      ],
    });
    assert.match(msg, /Atelier A-1 ouvert/);
    assert.match(msg, /2 mini-ticket\(s\) prêt\(s\)/);

    const a = f.getAtelier("A-1");
    assert.equal(a.deleguePar, "pilote");
    assert.equal(a.sourceTicketId, "T-0001");
    assert.equal(a.usine?.tasks.length, 2);
    assert.equal(a.usine?.tasks[0]?.id, "AT-1");
    assert.equal(a.usine?.tasks[0]?.createdBy, "pilote");
    assert.deepEqual(a.usine?.tasks[1]?.depends, ["AT-1"]);

    const summary = f.listAteliersForPilot();
    assert.match(summary, /A-1 .* Croiseur lourd/);
    assert.match(summary, /délégué par pilote/);
    assert.match(summary, /2 tâche\(s\)/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier mini-usine : pool partagé, verrou par pièce, dépendances et pause", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f, ateliers } = makeTestFactory(root);
    const worktree = join(root, ".usine/worktrees/A-1");
    mkdirSync(worktree, { recursive: true });
    const a: Atelier = {
      id: "A-1", titre: "Vaisseau", description: "Test", kind: "modele", cible: null, usage: "",
      statut: "en_cours", conversationId: 10, worktree, versions: [],
      usine: { paused: true, autoSnapshot: true, autoReview: false, nextTask: 1, tasks: [] },
      ticketId: null, createdAt: 1, updatedAt: 1,
    };
    ateliers.set("A-1", a);

    // Empêche driveAtelierTask de tourner pendant ce test d'ordonnancement pur.
    const started: string[] = [];
    (f as unknown as { driveAtelierTask: (aid: string, tid: string) => Promise<void> }).driveAtelierTask = async (_aid, tid) => {
      started.push(tid);
    };

    const t1 = await f.createAtelierTask("A-1", { titre: "Coque 1", piece: "coque", description: "a", priorite: 1 });
    const t2 = await f.createAtelierTask("A-1", { titre: "Coque 2", piece: "coque", description: "b", priorite: 1 }); // même pièce
    const t3 = await f.createAtelierTask("A-1", { titre: "Aile sur coque", piece: "aile", description: "c", dependances: [t1.id], priorite: 1 }); // dépend de AT-1
    const t4 = await f.createAtelierTask("A-1", { titre: "Moteur", piece: "moteur", description: "d", priorite: 2 }); // pièce libre
    void t2; void t3; void t4;

    // En pause : rien ne part.
    await (f as unknown as { tick: () => Promise<void> }).tick();
    assert.deepEqual(started, []);

    // Reprise : AT-1 (coque) et AT-4 (moteur) partent en parallèle sur les 2 ouvriers libres, même si l'usine principale est en pause.
    await f.setAtelierUsine("A-1", { paused: false });
    const deadline = Date.now() + 2000;
    while (started.length < 2 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
    await (f as unknown as { tick: () => Promise<void> }).tick();
    assert.deepEqual(started.sort(), ["AT-1", "AT-4"]);

    const view = f.atelierView("A-1");
    assert.equal(view.workers.active, 2);
    assert.equal(view.workers.free, 0);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier mini-usine : cycle complet ouvrier → contrôles → relecture (correction puis accepte) → intégration + snapshot", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const worktree = join(root, ".usine/worktrees/A-1");
    mkdirSync(worktree, { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-1/v1"), { recursive: true });

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 1, ly: 1, lz: 2 }, materiau: "coque", couleur: "#4a6fa5" });
    const glbAileV1 = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 0.2, lz: 1 }, materiau: "aile", couleur: "#ff9933" });
    const glbAileV2 = await buildPrimitiveGlb({ forme: "box", params: { lx: 4, ly: 0.2, lz: 1 }, materiau: "aile", couleur: "#ff9933" });
    writeFileSync(join(root, ".usine/atelier/A-1/v1/coque.glb"), glbCoque);

    let factoryRef!: Factory;
    let workerSeenFeedback = "";
    let reviewCount = 0;

    const { f, agents, ateliers } = makeTestFactory(root, async (cid, input) => {
      const info = agents.get(cid);
      const internal = factoryRef as unknown as {
        recordReport: (cid: number, r: { fait: string; hypotheses: string[]; incertain: string[]; bloque: string | null }) => Promise<void>;
        recordVerdict: (cid: number, v: { verdict: "accepte" | "correction"; points: { ok: boolean; bloquant: boolean; texte: string }[]; resume: string }) => Promise<void>;
      };
      if (info?.role === "ouvrier") {
        const promptText = typeof input.content === "string" ? input.content : "";
        if (promptText.includes("Aile trop courte")) workerSeenFeedback = promptText;
        mkdirSync(join(worktree, "game/assets/models"), { recursive: true });
        mkdirSync(join(worktree, "game/assets/sculta/vaisseau"), { recursive: true });
        mkdirSync(join(worktree, ".cache/assets"), { recursive: true });
        writeFileSync(
          join(worktree, "game/assets/models/vaisseau_aile.glb"),
          reviewCount === 0 ? glbAileV1 : glbAileV2,
        );
        writeFileSync(
          join(worktree, "game/assets/sculta/vaisseau/aile.sculta"),
          `aile = box(${reviewCount === 0 ? 2 : 4}, 1, 0.2) | mat("aile", color=(1,0.6,0.2))\n`,
        );
        writeFileSync(join(worktree, ".cache/assets/vaisseau_aile.png"), MINI_PNG);
        await internal.recordReport(cid, { fait: "Aile générée", hypotheses: [], incertain: [], bloque: null });
      } else if (info?.role === "relecteur") {
        reviewCount++;
        if (reviewCount === 1) {
          await internal.recordVerdict(cid, {
            verdict: "correction",
            points: [{ ok: false, bloquant: true, texte: "Aile trop courte" }],
            resume: "Allonger l'aile à 4 m",
          });
        } else {
          await internal.recordVerdict(cid, {
            verdict: "accepte",
            points: [{ ok: true, bloquant: false, texte: "Aile 4 m conforme et sans morceau flottant" }],
            resume: "Validé",
          });
        }
      }
    });
    factoryRef = f;

    const a: Atelier = {
      id: "A-1", titre: "Vaisseau", description: "Test complet", kind: "modele", cible: null, usage: "",
      statut: "en_cours", conversationId: 10, worktree,
      versions: [{ n: 1, piece: "coque", fichier: ".usine/atelier/A-1/v1/coque.glb", source: null, apercu: null, note: "Coque initiale", at: 1000 }],
      ticketId: null, createdAt: 1000, updatedAt: 1000,
    };
    ateliers.set("A-1", a);
    const initialSnap = await f.createAtelierSnapshot("A-1", { label: "Avant aile", source: "manuel" });
    assert.ok(initialSnap);

    // Désactive renderGlb headless ici uniquement si l'aperçu existe déjà (notre PNG est écrit par l'ouvrier).
    const task = await f.createAtelierTask("A-1", {
      titre: "Ajouter aile 4m",
      piece: "aile",
      description: "Aile orange de 4 m",
      criteres: ["Envergure 4 m", "Couleur unie sans texture"],
    });

    const deadline = Date.now() + 8000;
    while (task.status !== "termine" && task.status !== "bloque" && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 40));
    }

    assert.equal(task.status, "termine", `statut final ${task.status} (${task.error})`);
    assert.equal(task.phase, "fini");
    assert.equal(task.attempts, 2);
    assert.ok(workerSeenFeedback.includes("Aile trop courte"));
    assert.equal(task.producedVersion, 2);
    assert.ok(task.snapshotId);
    assert.ok(task.apercu && existsSync(join(root, task.apercu)));
    assert.ok(task.gates?.some((g) => g.name === "Modèle .glb" && g.ok));
    assert.ok(task.gates?.some((g) => g.name === "Contacts .sculta" && g.ok));
    assert.ok(task.gates?.some((g) => g.name === "Aperçu PNG" && g.ok));
    assert.ok(task.gates?.some((g) => g.name === "Budget 3D" && g.ok));
    assert.equal(task.runs?.length, 2);
    assert.equal(task.runs?.[0]?.status, "ko");
    assert.equal(task.runs?.[0]?.failedPhase, "relecture");
    assert.equal(task.runs?.[1]?.status, "ok");
    assert.equal(task.runs?.[1]?.phase, "fini");
    assert.ok(task.runs?.[1]?.phaseTimes.travail);
    assert.ok(task.runs?.[1]?.phaseTimes.controles);
    assert.ok(task.runs?.[1]?.phaseTimes.relecture);
    assert.ok(task.runs?.[1]?.phaseTimes.integration);
    assert.ok((a.usine?.timeline?.length ?? 0) >= 3);
    assert.equal(a.assemblage?.placements.some((p) => p.piece === "aile"), true);
    assert.equal(a.versions.length, 2);
    assert.ok(existsSync(join(root, a.versions[1]!.fichier)));

    // Rollback vers l'état d'avant l'aile retire bien l'aile de l'assemblage et ne garde que coque v1.
    const rolled = await f.restoreAtelierSnapshot("A-1", initialSnap.id);
    assert.equal(rolled.assemblage?.placements.length, 1);
    assert.equal(rolled.assemblage?.placements[0]?.piece, "coque");
    assert.equal(rolled.assemblage?.versions.coque, 1);
    assert.equal(rolled.assemblage?.placements.some((p) => p.piece === "aile"), false);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier mini-usine : conception → soumission → rejet → approbation → génération de tickets avec dépendances", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const messagesSeen: string[] = [];
  try {
    const { f } = makeTestFactory(root, (_cid, input) => {
      if (typeof input.content === "string") messagesSeen.push(input.content);
    });
    const a = await f.createAtelier({
      titre: "Station orbitale",
      description: "Station modulaire en 3 pièces",
      kind: "modele",
    });
    // Pause tick scheduling by pausing mini-usine once approved or inspect tasks right away.
    const deadlinePrep = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadlinePrep) await new Promise((r) => setTimeout(r, 10));
    assert.equal(a.usine?.phase, "conception");
    assert.equal(a.usine?.conception?.statut, "brouillon");

    await f.updateAtelierConception("A-1", {
      dimensions: "20 × 20 × 8 m",
      style: "Low-poly propre",
      elements: [
        { piece: "moyeu", titre: "Modéliser le moyeu central", description: "Cylindre central 4m", dimensions: "4 × 4 × 8 m", couleur: "#557799", criteres: ["Symétrique"], priorite: 1 },
        { piece: "anneau", titre: "Modéliser l'anneau externe", description: "Tore relié au moyeu par 4 bras", dependances: ["moyeu"], priorite: 2 },
      ],
    }, "atelier");

    let view = await f.submitAtelierConception("A-1", "Découpage initial prêt", "atelier");
    assert.equal(view.usine.phase, "validation_conception");
    assert.equal(view.usine.conception?.statut, "soumise");

    view = await f.rejectAtelierConception("A-1", "Ajoute une coupole d'observation en haut");
    assert.equal(view.usine.phase, "conception");
    assert.equal(view.usine.conception?.statut, "brouillon");
    assert.ok(messagesSeen.some((m) => m.includes("coupole d'observation")));

    // Empêcher driveAtelierTask de tourner pour inspecter les tickets générés proprement.
    (f as unknown as { driveAtelierTask: () => Promise<void> }).driveAtelierTask = async () => {};

    view = await f.approveAtelierConception("A-1", "Validé");
    assert.equal(view.usine.phase, "production");
    assert.equal(view.usine.conception?.statut, "approuvee");
    assert.equal(view.usine.tasks.length, 2);
    assert.equal(view.usine.tasks[0]?.id, "AT-1");
    assert.equal(view.usine.tasks[0]?.piece, "moyeu");
    assert.equal(view.usine.tasks[1]?.id, "AT-2");
    assert.equal(view.usine.tasks[1]?.piece, "anneau");
    assert.deepEqual(view.usine.tasks[1]?.depends, ["AT-1"]);

    // Ajout d'un 3e élément et re-génération : idempotent sur les 2 premiers.
    await f.updateAtelierConception("A-1", {
      elements: [
        ...(view.usine.conception?.elements ?? []),
        { piece: "coupole", titre: "Coupole supérieure", description: "Verrière hémisphérique", dependances: ["moyeu"], criteres: ["Épouse le haut du moyeu"], priorite: 2 },
      ],
    }, "humain");
    view = await f.approveAtelierConception("A-1");
    assert.equal(view.usine.tasks.length, 3);
    assert.equal(view.usine.tasks[2]?.id, "AT-3");
    assert.equal(view.usine.tasks[2]?.piece, "coupole");
    assert.deepEqual(view.usine.tasks[2]?.depends, ["AT-1"]);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier mini-usine : atelierReadinessProblems (strict/souple), prompt ouvrier-atelier et outils Chef", async () => {
  const strictFail = atelierReadinessProblems(
    {
      id: "AT-1",
      type: "piece",
      piece: "",
      title: "AB",
      description: "Bref",
      criteres: [],
      depends: ["AT-99"],
    },
    [],
    { strict: true },
  );
  assert.ok(strictFail.some((p) => p.includes("Titre")));
  assert.ok(strictFail.some((p) => p.includes("piece")));
  assert.ok(strictFail.some((p) => p.includes("Description")));
  assert.ok(strictFail.some((p) => p.includes("critère")));
  assert.ok(strictFail.some((p) => p.includes("inconnue")));

  const validPiece = {
    id: "AT-1",
    type: "piece" as const,
    piece: "coque",
    title: "Modéliser la coque principale du chasseur",
    description: "Fuselage profilé gris acier 6m × 2m × 1.4m sans verrière",
    criteres: ["Symétrique sur X", "Propre sans artefact"],
    depends: [],
  };
  assert.deepEqual(atelierReadinessProblems(validPiece, [validPiece], { strict: true }), []);

  // Type test_humain accepté même sans criteres / longue description.
  assert.deepEqual(
    atelierReadinessProblems(
      { id: "AT-2", type: "test_humain", piece: "coque", title: "Validation humaine", description: "", criteres: [], depends: [] },
      [validPiece],
      { strict: true },
    ),
    [],
  );

  // Vérifie createAgentKit : outils Chef + prompt ouvrier-atelier.
  const root = makeTempProject();
  const m = loadManifest(join(root, "usine.yaml"));
  const kit = await createAgentKit(m, { m, event: () => {} } as never, { m } as never);
  try {
    const pilotToolNames = kit.toolsFor("atelier", { atelier: true, atelierDomain: "pilote" }).map((t) => t.name);
    for (const expected of ["creer_tache_atelier", "lister_taches_atelier", "lire_tache_atelier", "commenter_tache_atelier", "modifier_tache_atelier", "definir_conception_atelier", "soumettre_conception_atelier"]) {
      assert.ok(pilotToolNames.includes(expected), `outil manquant pour pilote atelier: ${expected}`);
    }
    const modeleChefTools = kit.toolsFor("atelier", { atelier: true, atelierDomain: "modele" }).map((t) => t.name);
    assert.ok(modeleChefTools.includes("transmettre_au_pilote_atelier"));
    assert.ok(!modeleChefTools.includes("creer_tache_atelier"));
    assert.ok(!modeleChefTools.includes("proposer_version"));

    const reviewTools = kit.toolsFor("relecteur", { atelierReview: true }).map((t) => t.name);
    assert.ok(reviewTools.includes("capturer_angle_atelier"));
    assert.ok(reviewTools.includes("verdict"));
    assert.ok(kit.instructions("relecteur", { atelierReview: true, atelierTaskType: "piece" }).includes("multi-angles"));
    assert.ok(kit.instructions("relecteur", { atelierReview: true, atelierTaskType: "texture" }).includes("TEXTURES"));
    assert.ok(kit.instructions("relecteur", { atelierReview: true, atelierTaskType: "animation" }).includes("planches séquentielles"));

    const workerPrompt = kit.instructions("ouvrier", { atelierWorker: true, atelierTaskType: "piece" });
    assert.ok(workerPrompt.includes("couleurs unies"), "ouvrier-atelier.md doit rappeler la règle couleurs unies");
    assert.ok(kit.instructions("ouvrier", { atelierWorker: true, atelierTaskType: "texture" }).includes("OUVRIER TEXTURES"));
    assert.ok(kit.instructions("ouvrier", { atelierWorker: true, atelierTaskType: "animation" }).includes("OUVRIER ANIMATIONS"));
    const animOnlyTools = kit.toolsFor("ouvrier", { atelierWorker: true, atelierTaskType: "animation" }).map((t) => t.name);
    assert.ok(!animOnlyTools.includes("three_asset") && !animOnlyTools.includes("write") && !animOnlyTools.includes("proposer_version"));
  } finally {
    await kit.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier mini-usine : atelierPilotBoardOf, commentaires et actions humaines sur ticket", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const messagesSeen: Array<{ cid: number; text: string }> = [];
  try {
    const { f } = makeTestFactory(root, (cid, input) => {
      if (typeof input.content === "string") messagesSeen.push({ cid, text: input.content });
    });
    (f as unknown as { driveAtelierTask: () => Promise<void> }).driveAtelierTask = async () => {};

    const a = await f.createAtelier({
      titre: "Drone éclaireur",
      description: "Petit drone bipale",
      kind: "modele",
    });
    const t = await f.createAtelierTask("A-1", {
      type: "piece",
      piece: "rotor",
      titre: "Modéliser le rotor principal",
      description: "Moyeu central + deux pales profilées noires",
      criteres: ["Pales symétriques"],
      statut: "pret",
    });

    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
    const board = (f as unknown as { atelierPilotBoardOf: (cid: number) => string | undefined }).atelierPilotBoardOf(a.pilotConversationId!);
    assert.ok(board && board.includes("PILOTE de la factory d'assets"));
    assert.ok(board.includes("Drone éclaireur"));

    // Commentaire humain + blocage puis remontée au pilote + relance
    let view = await f.commentAtelierTask("A-1", t.id, "Pense à biseauter le bord d'attaque", "humain");
    const afterComment = view.usine.tasks.find((x) => x.id === t.id);
    assert.ok(afterComment?.journal.some((c) => c.text.includes("biseauter")));

    await f.updateAtelierTask("A-1", t.id, { status: "bloque" });
    view = await f.actionAtelierTask("A-1", t.id, "chef", "Revoir l'épaisseur du moyeu");
    assert.ok(messagesSeen.some((m) => m.cid === a.pilotConversationId && m.text.includes("Revoir l'épaisseur du moyeu")));

    view = await f.actionAtelierTask("A-1", t.id, "relancer", "Relance après diagnostic");
    assert.equal(view.usine.tasks.find((x) => x.id === t.id)?.status, "pret");

    // Simulation d'un ticket en test_humain -> Refuser -> Valider -> Abandonner sur un autre
    const tHuman = await f.createAtelierTask("A-1", {
      type: "piece",
      piece: "patin",
      titre: "Modéliser les patins d'atterrissage",
      description: "Deux patins tubulaires sous la coque",
      criteres: ["Hauteur régulière"],
      statut: "pret",
    });
    await f.updateAtelierTask("A-1", tHuman.id, { status: "test_humain" });
    view = await f.actionAtelierTask("A-1", tHuman.id, "refuser", "Patins trop écartés");
    assert.equal(view.usine.tasks.find((x) => x.id === tHuman.id)?.status, "bloque");
    assert.ok(messagesSeen.some((m) => m.cid === a.pilotConversationId && m.text.includes("Patins trop écartés")));

    // Remise en test_humain puis validation
    await f.updateAtelierTask("A-1", tHuman.id, { status: "test_humain" });
    view = await f.actionAtelierTask("A-1", tHuman.id, "valider");
    assert.equal(view.usine.tasks.find((x) => x.id === tHuman.id)?.status, "termine");

    // Abandon d'un ticket prêt
    view = await f.actionAtelierTask("A-1", t.id, "abandonner", "Remplacé par une turbine carénée");
    assert.equal(view.usine.tasks.find((x) => x.id === t.id)?.status, "abandonne");
    assert.equal(view.metrics.done, 1);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier hiérarchie Pilote / 3 Chefs consultatifs / Ouvriers, Personnel indépendant et Bibliothèque locale", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const messagesSeen: Array<{ cid: number; text: string }> = [];
  let kit: Awaited<ReturnType<typeof createAgentKit>> | null = null;
  try {
    const m = loadManifest(join(root, "usine.yaml"));
    kit = await createAgentKit(m, { m, event: () => {} } as never, { m } as never);

    // 1. Prompts & outils par rôle
    const texTools = kit.toolsFor("atelier", { atelier: true, atelierDomain: "texture" }).map((t) => t.name);
    assert.ok(texTools.includes("transmettre_au_pilote_atelier"));
    assert.ok(texTools.includes("lister_bibliotheque_modeles"));
    assert.ok(!texTools.includes("creer_tache_atelier"));
    assert.ok(!texTools.includes("assembler"));
    assert.ok(!texTools.includes("proposer_version"));

    const animTools = kit.toolsFor("atelier", { atelier: true, atelierDomain: "animation" }).map((t) => t.name);
    assert.ok(animTools.includes("transmettre_au_pilote_atelier"));
    assert.ok(animTools.includes("lister_exemples_three"));
    assert.ok(animTools.includes("lire_exemple_three"));
    assert.ok(!animTools.includes("creer_tache_atelier"));
    assert.ok(!animTools.includes("assembler"));

    const animWorkerTools = kit.toolsFor("ouvrier", { atelierWorker: true, atelierTaskType: "animation" }).map((t) => t.name);
    assert.ok(animWorkerTools.includes("lister_exemples_three"));
    assert.ok(animWorkerTools.includes("lire_exemple_three"));
    assert.ok(animWorkerTools.includes("assembler"));
    assert.ok(!animWorkerTools.includes("creer_tache_atelier"));

    assert.ok(kit.instructions("atelier", { atelierDomain: "pilote" }).includes("PILOTE"));
    assert.ok(kit.instructions("atelier", { atelierDomain: "modele" }).includes("MODÈLE 3D"));
    assert.ok(kit.instructions("atelier", { atelierDomain: "texture" }).includes("TEXTURES"));
    assert.ok(kit.instructions("atelier", { atelierDomain: "animation" }).includes("ANIMATIONS"));

    // 2. Bibliothèque locale Three.js (catalogue + lecture de code réel)
    const examples = listThreeExamples(root);
    assert.ok(examples.length >= 6);
    const keyframeEx = examples.find((e) => e.id === "webgl_animation_keyframes");
    assert.ok(keyframeEx);
    const readEx = readThreeExample(root, "webgl_animation_keyframes");
    assert.ok(readEx.code.includes("AnimationMixer") || readEx.code.includes("KeyframeTrack"));

    // 3. Conversations séparées (Pilote + 3 Chefs consultatifs) + transmission de demandes
    const { f } = makeTestFactory(root, (cid, input) => {
      if (typeof input.content === "string") messagesSeen.push({ cid, text: input.content });
    });
    (f as unknown as { driveAtelierTask: () => Promise<void> }).driveAtelierTask = async () => {};

    const a = await f.createAtelier({ titre: "Chasseur structuré", description: "Test hiérarchie", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    await f.messageAtelier("A-1", "Parlons texture métallique", [], { chef: "texture" });
    await f.messageAtelier("A-1", "Parlons animation de vol", [], { chef: "animation" });
    await f.messageAtelier("A-1", "Orchestre le tout", [], { chef: "pilote" });

    const view = f.atelierView("A-1");
    assert.ok(view.chefs.pilote && view.chefs.pilote !== view.chefs.modele);
    assert.equal(view.chefs.modele, a.conversationId);
    assert.ok(view.chefs.texture && view.chefs.animation);
    const pilotCid = view.chefs.pilote!;
    const texCid = view.chefs.texture!;
    const animCid = view.chefs.animation!;

    // Transmission Chef Textures -> Pilote OK ; Pilote -> transmettre_au_pilote refusé
    const submitDemand = (cid: number, arg: Record<string, unknown>) =>
      (f as unknown as { submitAtelierDemandFromAgent: (c: number, a: unknown) => Promise<string> }).submitAtelierDemandFromAgent(cid, arg);
    const demandMsg = await submitDemand(texCid, {
      titre: "Peinture acier brossé sur coque",
      resume: "Appliquer une texture métallique 512x512 sur la coque avec rivets.",
      pieces: ["coque"],
      criteres: ["Rendu PBR métallique propre"],
      priorite: "haute",
    });
    assert.ok(demandMsg.includes("D-1"));
    assert.ok(messagesSeen.some((m) => m.cid === pilotCid && m.text.includes("D-1")));
    await assert.rejects(
      () => submitDemand(pilotCid, { titre: "Auto", resume: "Non autorisé" }),
      /Chefs? consultatifs?/,
    );

    // Création de ticket : Pilote autorisé uniquement dans le périmètre de la demande émettrice, Chefs refusés
    const createFromAgent = (cid: number, arg: Record<string, unknown>) =>
      (f as unknown as { createAtelierTaskFromAgent: (c: number, a: unknown) => Promise<string> }).createAtelierTaskFromAgent(cid, arg);
    await assert.rejects(
      () => createFromAgent(a.conversationId, { titre: "Piece chef", type: "piece", piece: "coque", description: "Coque 4m", criteres: ["Propre"] }),
      /Pilote/,
    );
    await assert.rejects(
      () => createFromAgent(texCid, { titre: "Tex chef", type: "texture", piece: "coque", description: "Peinture", criteres: ["Propre"] }),
      /Pilote/,
    );
    // D-1 vient de Chef Textures -> le Pilote ne peut PAS créer un ticket piece/animation dessus
    await assert.rejects(
      () => createFromAgent(pilotCid, { demande_id: "D-1", titre: "Coque illégale", type: "piece", piece: "coque", description: "Coque 4m", criteres: ["Propre"] }),
      /Chef Textures/,
    );
    const okTex = await createFromAgent(pilotCid, { demande_id: "D-1", titre: "Peinture acier coque", type: "texture", piece: "coque", description: "Texture métallique 512x512", criteres: ["Raccordable"] });
    assert.ok(okTex.includes("(texture)"));

    // Demande Chef Animations -> force type="animation" & piece="assemblage", interdit piece/retouche/texture
    const animDemandMsg = await submitDemand(animCid, {
      titre: "Oscillation ailes",
      resume: "Oscillation légère des deux ailes",
      details: "Clip ping_pong 2s sur aile-1 et aile-2",
      pieces: ["aile"],
      type_suggere: "retouche",
      criteres: ["Mouvement visible 0->100%"],
    });
    assert.ok(animDemandMsg.includes("D-2"));
    await assert.rejects(
      () => createFromAgent(pilotCid, { demande_id: "D-2", titre: "Retouche interdite", type: "retouche", piece: "aile", description: "Refaire aile", criteres: ["Propre"] }),
      /Chef Animations/,
    );
    await assert.rejects(
      () => createFromAgent(pilotCid, { demande_id: "D-2", titre: "Piece interdite", type: "piece", piece: "plasma", description: "Nouveau cone", criteres: ["Propre"] }),
      /Chef Animations/,
    );
    const okAnim = await createFromAgent(pilotCid, { demande_id: "D-2", titre: "Clip oscillation ailes", type: "animation", piece: "aile", description: "Clip ping_pong 2s sur aile-1 et aile-2", criteres: ["Mouvement visible 0->100%"] });
    assert.ok(okAnim.includes("(animation)"));
    assert.ok(okAnim.includes("assemblage"));

    // Demande sans contrainte (toutes demandes déjà prises en charge) -> pièce Modèle 3D autorisée
    const okPiece = await createFromAgent(pilotCid, { titre: "Ajouter coque principale", type: "piece", piece: "coque", description: "Coque 4m effilée", criteres: ["Symétrique"] });
    assert.ok(okPiece.includes("(piece)"));

    // 4. Personnel indépendant par atelier (10 rôles spécialisés + rétrocompatibilité ouvrier/valideur)
    const staffBefore = await f.atelierStaffView("A-1");
    assert.equal(staffBefore.parallelEffective, 2);
    assert.equal(staffBefore.roles.length, 10);
    const updated = await f.updateAtelierStaff("A-1", {
      parallel: 4,
      maxAttempts: 5,
      roles: {
        ouvrier: { model: "Inkling 2 Mini", thinking: "medium" },
        valideur: { thinking: "high" },
        ouvrier_animation: { model: "Qwen4-Anim", thinking: "high" },
        valideur_animation: { model: "Qwen4-Vision", thinking: "high" },
      },
    });
    assert.equal(updated.parallel, 4);
    assert.equal(updated.maxAttempts, 5);
    assert.equal(updated.roles.find((r) => r.role === "ouvrier_modele")?.model, "Inkling 2 Mini");
    assert.equal(updated.roles.find((r) => r.role === "ouvrier_animation")?.model, "Qwen4-Anim");
    assert.equal(updated.roles.find((r) => r.role === "valideur_modele")?.thinking, "high");
    assert.equal(updated.roles.find((r) => r.role === "valideur_animation")?.model, "Qwen4-Vision");
    assert.equal(f.atelierView("A-1").workers.free, 4);

    // 5. Cloisonnement strict ouvrier vs chefs/pilote sur proposer_version & assembler
    const glb = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    await assert.rejects(
      () => f.assembleAtelier(a.conversationId, { placements: [{ piece: "coque", position: [0, 0, 0] }] }, a.worktree),
      /ouvrier/i,
    );
    await assert.rejects(
      () => f.assembleAtelier(pilotCid, { placements: [{ piece: "coque", position: [0, 0, 0] }] }, a.worktree),
      /ouvrier/i,
    );

    // 6. Bibliothèque locale de modèles acceptés (publication manuelle + auto à la validation)
    const glbRel = "assets_utilisateur/modeles/chasseur_v1.glb";
    mkdirSync(join(root, "assets_utilisateur/modeles"), { recursive: true });
    writeFileSync(join(root, glbRel), glb);
    const { entry: libEntry } = addModelToLibrary(root, {
      atelierId: "A-1",
      titre: "Chasseur structuré",
      kind: "modele",
      note: "Chasseur validé",
      glbAbs: join(root, glbRel),
      pieces: ["coque"],
    });
    assert.equal(libEntry.atelierId, "A-1");
    assert.ok(existsSync(join(root, libEntry.fichier)));
    const lib = listModelLibrary(root);
    assert.equal(lib.length, 1);
    assert.equal(lib[0]?.titre, "Chasseur structuré");
    assert.equal(readFileSync(join(root, libEntry.fichier)).equals(glb), true);
  } finally {
    await kit?.close();
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier : exposition erreurs modèle (views.toDto), filtrage .sculta et relance auto sur panne moteur", async () => {
  // 1. toDto expose errorMessage / stopReason dans ConversationViewDto.messages
  const dto = toDto(1, { conversationId: 1, role: "atelier", title: "Chef Animations", ticketId: null }, {
    entries: [
      {
        id: 10,
        kind: "pi.assistant",
        model: [
          {
            role: "assistant",
            timestamp: 1000,
            stopReason: "error",
            errorMessage: "the engine exited (code 1)",
            content: [{ type: "thinking", thinking: "Analyse en cours..." }],
          },
        ],
      },
    ],
    docs: {},
  });
  assert.equal(dto.messages.length, 1);
  assert.equal(dto.messages[0]?.stopReason, "error");
  assert.equal(dto.messages[0]?.error, "the engine exited (code 1)");

  // 1b. toDto masque tout l'historique avant le dernier pi.reset (chat vidé à l'écran aussi)
  const resetEmpty = toDto(2, { conversationId: 2, role: "pilote", title: "Pilote", ticketId: null }, {
    entries: [
      { id: 1, kind: "pi.user", model: [{ role: "user", timestamp: 900, content: "Ancien message" }] },
      { id: 2, kind: "pi.assistant", model: [{ role: "assistant", timestamp: 910, content: [{ type: "text", text: "Ancienne réponse" }] }] },
      { id: 3, kind: "pi.reset", model: [{ role: "user", timestamp: 950, content: "L'humain vient de vider ton contexte" }] },
    ],
    docs: {},
  });
  assert.equal(resetEmpty.messages.length, 0);

  const afterReset = toDto(2, { conversationId: 2, role: "pilote", title: "Pilote", ticketId: null }, {
    entries: [
      { id: 1, kind: "pi.user", model: [{ role: "user", timestamp: 900, content: "Ancien message" }] },
      { id: 2, kind: "pi.reset", model: [{ role: "user", timestamp: 950, content: "L'humain vient de vider ton contexte" }] },
      { id: 3, kind: "pi.user", model: [{ role: "user", timestamp: 1000, content: "Nouveau message" }] },
      { id: 4, kind: "pi.assistant", model: [{ role: "assistant", timestamp: 1010, content: [{ type: "text", text: "Nouvelle réponse" }] }] },
    ],
    docs: {},
  });
  assert.equal(afterReset.messages.length, 2);
  assert.equal(afterReset.messages[0]?.text, "Nouveau message");
  assert.equal(afterReset.messages[1]?.text, "Nouvelle réponse");

  // 2. Relance automatique sur unanswered (model_error) + filtrage Sources .sculta hors Modèle 3D
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const submits: Array<{ cid: number; text: string; requestId?: string }> = [];
  try {
    const { f } = makeTestFactory(root);
    (f as unknown as { atelierRetryBaseMs: number }).atelierRetryBaseMs = 5;
    (f as unknown as { driveAtelierTask: () => Promise<void> }).driveAtelierTask = async () => {};

    let failNextAnim = true;
    let failNextPilot = true;
    const internal = f as unknown as {
      harness: {
        conversation: (cid: number) => Promise<{
          submit: (input: { content?: unknown; requestId?: string }) => Promise<{ wait: () => Promise<unknown> }>;
          abort: () => Promise<void>;
          configure: () => Promise<void>;
        }>;
      };
    };

    const a = await f.createAtelier({ titre: "Chasseur plasma", description: "Test relance", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    // Seed rollback pour vérifier que les Sources .sculta ne polluent pas Chef Animations
    a.lastRollback = { snapId: "S-14", label: "Avant demande", at: Date.now(), sources: [".cache/restored/coque-v17.sculta"] };

    const origConv = internal.harness.conversation;
    internal.harness.conversation = async (cid: number) => {
      const base = await origConv(cid);
      return {
        ...base,
        submit: async (input) => {
          const text = typeof input.content === "string" ? input.content : JSON.stringify(input.content);
          submits.push({ cid, text, requestId: input.requestId });
          if (cid === a.chefs?.animation && failNextAnim && !input.requestId?.includes(":moteur")) {
            failNextAnim = false;
            return { wait: async () => ({ status: "unanswered", reason: "model_error", detail: "engine exited" }) };
          }
          if (cid === a.pilotConversationId && failNextPilot && !input.requestId?.includes(":moteur")) {
            failNextPilot = false;
            return { wait: async () => ({ status: "unanswered", reason: "model_error", detail: "engine exited" }) };
          }
          return { wait: async () => ({ status: "done" }) };
        },
      };
    };

    await f.messageAtelier("A-1", "Ajoute une traînée plasma", [], { chef: "animation" });
    const animCid = a.chefs?.animation;
    assert.ok(animCid);

    const waitUntil = async (pred: () => boolean) => {
      const end = Date.now() + 2000;
      while (!pred() && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
      assert.ok(pred(), "délai dépassé en attente de la relance auto");
    };
    await waitUntil(() => submits.some((s) => s.cid === animCid && s.requestId?.endsWith(":moteur1")));

    const animInitial = submits.find((s) => s.cid === animCid && !s.requestId?.includes(":moteur"));
    assert.ok(animInitial && !animInitial.text.includes("Sources .sculta de l'état restauré"));
    assert.ok(a.usine?.timeline?.some((ev) => ev.level === "warn" && ev.message.includes("relance auto 1/2")));

    // Vérifie la relance auto côté Pilote lors de transmettre_au_pilote_atelier
    const submitDemand = (cid: number, arg: Record<string, unknown>) =>
      (f as unknown as { submitAtelierDemandFromAgent: (c: number, a: unknown) => Promise<string> }).submitAtelierDemandFromAgent(cid, arg);
    await submitDemand(animCid, {
      titre: "Plasma propulseur",
      resume: "Jet plasma 0-100",
      details: "Piste parametre sur plasma-1 et plasma-2",
      pieces: ["assemblage"],
      type_suggere: "animation",
      criteres: ["Poussée 0 -> 100 fluide"],
    });
    const pilotCid = a.pilotConversationId;
    assert.ok(pilotCid);
    await waitUntil(() => submits.some((s) => s.cid === pilotCid && s.requestId?.endsWith(":moteur1")));
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier : deleteAtelierPiece (snapshot sécurité + nettoyage complet + rollback) et masquage des pièces non placées en animation", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f } = makeTestFactory(root);
    const a = await f.createAtelier({ titre: "Chasseur nettoyage", description: "Test suppression pièce", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    const glbPlasma = await buildPrimitiveGlb({ forme: "cone", params: { r0: 0.3, r1: 0, h: 2 }, materiau: "plasma_mat", couleur: "#22c8ff" });
    const fIntern = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => unknown;
      describeAssemblage: (at: Atelier, opts?: { includeUnplaced?: boolean; includeMaterials?: boolean }) => string;
    };
    fIntern.addAtelierGlbVersion(a, "coque", glbCoque, "Coque");
    fIntern.addAtelierGlbVersion(a, "plasma", glbPlasma, "Plasma inutile");

    // Créer un placement pour coque-1 et plasma-1 + animations + points + matériaux via setAssemblage
    const baseAnims = [
      {
        id: "rot_coque",
        nom: "flottement",
        mode: "ping_pong" as const,
        duree: 2,
        lissage: "smooth" as const,
        pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] as [number, number, number] }, { t: 1, position: [0, 0.2, 0] as [number, number, number] }] }],
      },
      {
        id: "jet_plasma",
        nom: "jet",
        mode: "parametre" as const,
        duree: 1,
        lissage: "linear" as const,
        pistes: [{ cible: "plasma-1", cles: [{ t: 0, echelle: [1, 1, 0.01] as [number, number, number] }, { t: 1, echelle: [1, 1, 1.5] as [number, number, number] }] }],
      },
    ];
    const baseMats = {
      "coque/coque": { couleur: "#667788" },
      "plasma/plasma_mat": { couleur: "#22c8ff" },
    };
    const basePoints = [
      { id: "pt_coque", parent: "coque-1", position: [0, 1, 0] as [number, number, number], role: "cockpit" },
      { id: "pt_plasma", parent: "plasma-1", position: [0, 0, -1] as [number, number, number], role: "effet" },
    ];
    await f.setAssemblage("A-1", {
      placements: [
        { piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "plasma", position: [0, 0, -2], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: baseMats,
      points: basePoints,
      animations: baseAnims,
    });

    // Retirer plasma-1 de l'assemblage mais laisser la pièce exister non placée -> describeAssemblage(animation) doit la masquer
    await f.setAssemblage("A-1", {
      placements: [{ piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      versions: {},
      materiaux: baseMats,
    });
    const fullDesc = fIntern.describeAssemblage(a, { includeUnplaced: true, includeMaterials: true });
    const animDesc = fIntern.describeAssemblage(a, { includeUnplaced: false, includeMaterials: false });
    assert.ok(fullDesc.includes("Pièces non placées : plasma"));
    assert.ok(!animDesc.includes("Pièces non placées"));
    assert.ok(!animDesc.includes("plasma/plasma_mat"));
    assert.ok(!animDesc.includes("Matériaux de plasma"));

    // Remettre plasma-1 puis supprimer définitivement la pièce « plasma »
    await f.setAssemblage("A-1", {
      placements: [
        { piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "plasma", position: [0, 0, -2], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: baseMats,
      points: basePoints,
      animations: baseAnims,
    });

    const afterDelete = await f.deleteAtelierPiece("A-1", "plasma");
    assert.ok(!afterDelete.versions.some((v) => v.piece === "plasma"));
    assert.ok(!afterDelete.assemblage?.placements.some((p) => p.piece === "plasma"));
    assert.ok(!afterDelete.assemblage?.materiaux["plasma/plasma_mat"]);
    assert.ok(!afterDelete.assemblage?.points?.some((pt) => pt.id === "pt_plasma"));
    assert.equal(afterDelete.assemblage?.animations?.length, 1);
    assert.equal(afterDelete.assemblage?.animations?.[0]?.nom, "flottement");

    // Le snapshot de sécurité créé avant suppression permet de restaurer plasma proprement
    const safeSnap = [...(afterDelete.snapshots ?? [])].reverse().find((s) => s.label.includes("Avant suppression de plasma"));
    assert.ok(safeSnap);
    const restored = await f.restoreAtelierSnapshot("A-1", safeSnap.id);
    assert.ok(restored.versions.some((v) => v.piece === "plasma"));
    assert.ok(restored.assemblage?.placements.some((p) => p.piece === "plasma"));
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier : deleteAtelierAnimation (garde ticket actif + reconstruction .glb + dernière animation + rollback)", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f, ateliers } = makeTestFactory(root);
    const a = await f.createAtelier({ titre: "Chasseur animé", description: "Test suppression animation", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    const fIntern = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => unknown;
    };
    fIntern.addAtelierGlbVersion(a, "coque", glbCoque, "Coque");

    await f.setAssemblage("A-1", {
      placements: [{ piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      versions: {},
      materiaux: { "coque/coque": { couleur: "#667788" } },
      animations: [
        {
          id: "pivot_360",
          nom: "pivot_360",
          mode: "boucle",
          duree: 4,
          lissage: "linear",
          pistes: [{ cible: "coque-1", cles: [{ t: 0, rotation: [0, 0, 0] }, { t: 1, rotation: [180, 0, 0] }] }],
        },
        {
          id: "flottement",
          nom: "flottement",
          mode: "ping_pong",
          duree: 2,
          lissage: "smooth",
          pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0.3, 0] }] }],
        },
      ],
    });

    // Crée un ticket d'animation en cours : la suppression doit être refusée
    const animTask = await f.createAtelierTask("A-1", {
      titre: "Ajuster pivot_360",
      type: "animation",
      piece: "assemblage",
      description: "Test blocage",
      statut: "brouillon",
    });
    const storedTask = ateliers.get("A-1")?.usine?.tasks.find((t) => t.id === animTask.id);
    assert.ok(storedTask);
    storedTask.status = "en_cours";

    await assert.rejects(() => f.deleteAtelierAnimation("A-1", "pivot_360"), /ticket actif/i);
    storedTask.status = "termine";

    // Suppression de la première animation : il ne reste que « flottement » dans l'assemblage et le .glb
    const afterFirst = await f.deleteAtelierAnimation("A-1", "pivot_360");
    assert.equal(afterFirst.assemblage?.animations?.length, 1);
    assert.equal(afterFirst.assemblage?.animations?.[0]?.id, "flottement");
    assert.ok(afterFirst.assemblage?.fichier);
    const glb1 = glbAnimationSummary(readFileSync(join(root, afterFirst.assemblage.fichier)));
    assert.deepEqual(glb1.map((x) => x.name), ["flottement"]);

    const safeSnap = [...(afterFirst.snapshots ?? [])]
      .reverse()
      .find((s) => s.label.includes("Avant suppression de l'animation pivot_360"));
    assert.ok(safeSnap);

    // Suppression de la dernière animation : liste vide et 0 animation dans le .glb
    const afterLast = await f.deleteAtelierAnimation("A-1", "flottement");
    assert.deepEqual(afterLast.assemblage?.animations ?? [], []);
    assert.ok(afterLast.assemblage?.fichier);
    const glb2 = glbAnimationSummary(readFileSync(join(root, afterLast.assemblage.fichier)));
    assert.equal(glb2.length, 0);

    // Rollback via le snapshot auto restaure les deux animations
    const restored = await f.restoreAtelierSnapshot("A-1", safeSnap.id);
    assert.deepEqual(
      (restored.assemblage?.animations ?? []).map((c) => c.id),
      ["pivot_360", "flottement"],
    );
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier : inspecter_assemblage, definir_animation_atelier, deleteAtelierEffect et purge complète des contextes", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const resetCalls: { cid: number; msg: string }[] = [];
    const { f, ateliers } = makeTestFactory(root);
    const fInt = f as unknown as {
      harness: { conversation: (cid: number) => Promise<unknown> };
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => unknown;
      inspectAtelierAssembly: (cid: number) => string;
      defineAtelierAnimation: (cid: number, args: unknown) => Promise<{ type: string; text?: string }[]>;
      createAtelierTaskFromAgent: (cid: number, arg: unknown) => Promise<string>;
      submitAtelierDemandFromAgent: (cid: number, arg: unknown) => Promise<string>;
      renderAssemblage: (at: Atelier) => Promise<string | null>;
    };
    const origConv = fInt.harness.conversation;
    fInt.harness.conversation = async (cid: number) => {
      const base = (await origConv(cid)) as Record<string, unknown>;
      return {
        ...base,
        reset: async (msg: string) => { resetCalls.push({ cid, msg }); },
      };
    };
    // Évite le navigateur headless pendant le test unitaire
    fInt.renderAssemblage = async () => null;

    const a = await f.createAtelier({ titre: "Chasseur complet", description: "Test outils anim et purge", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    const glbPlasma = await buildPrimitiveGlb({ forme: "cone", params: { r0: 0.3, r1: 0, h: 1.5 }, materiau: "plasma_mat", couleur: "#22c8ff" });
    fInt.addAtelierGlbVersion(a, "coque", glbCoque, "Coque");
    fInt.addAtelierGlbVersion(a, "plasma", glbPlasma, "Plasma");

    await f.setAssemblage("A-1", {
      placements: [
        { piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "plasma", position: [0, 0, -2], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: { "coque/coque": { couleur: "#667788" }, "plasma/plasma_mat": { couleur: "#22c8ff" } },
      animations: [
        {
          id: "flottement",
          nom: "flottement",
          mode: "ping_pong",
          duree: 2,
          lissage: "smooth",
          pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0.2, 0] }] }],
        },
      ],
    });

    // Ouvrier animation simulé sur un ticket actif + Chef Animation + Pilote
    const pilotCid = a.pilotConversationId ?? a.conversationId;
    const tAnim = await f.createAtelierTask("A-1", {
      titre: "Effet poussée et boost",
      type: "animation",
      piece: "assemblage",
      description: "Point + cone plasma + boost",
      statut: "brouillon",
    });
    const storedTask = ateliers.get("A-1")?.usine?.tasks.find((t) => t.id === tAnim.id);
    assert.ok(storedTask);
    storedTask.workerConversationId = 9001;

    // 1) inspecter_assemblage_atelier retourne les boîtes monde exactes
    const insp = fInt.inspectAtelierAssembly(9001);
    assert.match(insp, /coque-1/);
    assert.match(insp, /boîte monde min=/);
    assert.match(insp, /flottement/);

    // 2) definir_animation_atelier rejette une cible inexistante et un clip statique
    await assert.rejects(
      () => fInt.defineAtelierAnimation(9001, {
        clip: { id: "bad", nom: "bad", mode: "boucle", duree: 1, lissage: "linear", pistes: [{ cible: "inexistant-1", cles: [{ t: 0, echelle: [1, 1, 1] }, { t: 1, echelle: [1, 1, 2] }] }] },
      }),
      /Cible\(s\) introuvable/,
    );
    await assert.rejects(
      () => fInt.defineAtelierAnimation(9001, {
        clip: { id: "statique", nom: "statique", mode: "boucle", duree: 1, lissage: "linear", pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0, 0] }] }] },
      }),
      /statique/,
    );

    // 3) definir_animation_atelier ajoute point + effet + clip sans écraser flottement
    const defOut = await fInt.defineAtelierAnimation(9001, {
      points: [{ id: "sortie_1", parent: "coque-1", position: [0, 0, -2], role: "propulsion" }],
      effets: [{
        id: "jet_1",
        forme: "cone",
        parent: "sortie_1",
        position: [0, 0, 0],
        dimensions: [0.6, 0.6, 2.0],
        ancre: "base_avant",
        couleur: "#ff8800",
        couleurFin: "#38d9ff",
        visibleAuRepos: false,
      }],
      clip: {
        id: "poussee",
        nom: "poussee",
        mode: "parametre",
        duree: 1,
        lissage: "smooth",
        pistes: [{
          cible: "jet_1",
          cles: [
            { t: 0, echelle: [0.2, 0.2, 0.05], visible: false },
            { t: 0.5, echelle: [1, 1, 1], visible: true },
            { t: 1, echelle: [1, 1, 2], visible: true },
          ],
        }],
      },
    });
    assert.ok(defOut[0]?.text?.includes("poussee"));
    assert.deepEqual((a.assemblage?.animations ?? []).map((c) => c.id), ["flottement", "poussee"]);
    assert.equal(a.assemblage?.effets?.length, 1);

    // 4) deleteAtelierEffect supprime jet_1 et sa piste tout en gardant flottement
    const afterDelEff = await f.deleteAtelierEffect("A-1", "jet_1");
    assert.equal(afterDelEff.assemblage?.effets?.length ?? 0, 0);
    assert.deepEqual((afterDelEff.assemblage?.animations ?? []).map((c) => c.id), ["flottement"]);
    assert.ok(resetCalls.some((r) => r.msg.includes("jet_1")));

    // 5) Purge complète lors de deleteAtelierPiece : conception, demandes, tickets ouverts, reset des chats & garde pilote
    resetCalls.length = 0;
    await f.updateAtelierConception("A-1", {
      elements: [
        { piece: "coque", titre: "Coque", description: "Base" },
        { piece: "plasma", titre: "Plasma", description: "Jet 3D" },
      ],
    });
    await f.createAtelierTask("A-1", { titre: "Poser plasma sur coque", type: "assemblage", piece: "assemblage", description: "Pose de plasma v2", statut: "brouillon" });
    await f.createAtelierTask("A-1", { titre: "Texture plasma", type: "texture", piece: "plasma", description: "Bleu", statut: "brouillon" });
    const uState = ateliers.get("A-1")!.usine!;
    uState.demandes = [
      { id: "D-1", from: "modele", titre: "Retoucher plasma", resume: "plasma", details: "Ajuster plasma", pieces: ["plasma"], criteres: [], images: [], status: "nouvelle", createdAt: Date.now() },
    ];

    const afterDelPiece = await f.deleteAtelierPiece("A-1", "plasma");
    assert.equal(afterDelPiece.usine?.conception?.elements.some((e) => e.piece === "plasma"), false);
    assert.equal(afterDelPiece.usine?.demandes?.length, 0);
    const abandoned = (afterDelPiece.usine?.tasks ?? []).filter((t) => t.status === "abandonne");
    assert.equal(abandoned.length, 2);
    assert.ok(resetCalls.some((r) => r.msg.includes("plasma")));

    // Le Pilote est bloqué s'il tente de recréer un ticket sur la pièce supprimée « plasma »
    await assert.rejects(
      () => fInt.createAtelierTaskFromAgent(pilotCid, { titre: "Texturer plasma", type: "texture", piece: "plasma", description: "Test", criteres: ["OK"] }),
      /supprimée par l'humain/,
    );
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier Modèle 3D : lire_source_piece_atelier, buildCandidateAssemblyGlb, mesurer_chevauchements_atelier et propagation images demande→ticket", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f, ateliers } = makeTestFactory(root);
    const fInt = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number; source: string | null };
      readAtelierPieceSource: (cid: number, args: { piece: string; version?: number }) => string;
      buildCandidateAssemblyGlb: (at: Atelier, piece: string, candAbs: string, outAbs: string) => string | null;
      measureAtelierOverlaps: (cid: number, args: { piece?: string; fichier?: string }, cwd: string) => string;
      submitAtelierDemandFromAgent: (cid: number, arg: unknown) => Promise<string>;
      createAtelierTaskFromAgent: (cid: number, arg: unknown) => Promise<string>;
    };

    const a = await f.createAtelier({ titre: "Chasseur test 3D", description: "Test outils 3D", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbAile = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 0.1, lz: 2 }, materiau: "aile", couleur: "#ff8822" });
    const glbBande = await buildPrimitiveGlb({ forme: "box", params: { lx: 6, ly: 0.04, lz: 0.3 }, materiau: "bande", couleur: "#f5f2e6" });
    fInt.addAtelierGlbVersion(a, "aile", glbAile, "Aile");
    const vBande = fInt.addAtelierGlbVersion(a, "bande", glbBande, "Bande");
    const srcDir = join(root, ".usine/atelier/A-1/v2");
    mkdirSync(srcDir, { recursive: true });
    const scultaPath = join(srcDir, "bande.sculta");
    writeFileSync(scultaPath, 'bande = box(6, 0.3, 0.04) | mat("bande", color=(0.96,0.95,0.90))\n');
    vBande.source = ".usine/atelier/A-1/v2/bande.sculta";

    await f.setAssemblage("A-1", {
      placements: [
        { piece: "aile", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "bande", position: [0, 0.07, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: { "aile/aile": { couleur: "#ff8822" }, "bande/bande": { couleur: "#f5f2e6" } },
    });

    const revBefore = a.assemblage!.rev;
    const chefModeleCid = a.conversationId;
    const pilotCid = a.pilotConversationId ?? a.conversationId;

    // 1) lire_source_piece_atelier retourne le vrai code .sculta et la boîte monde
    const srcOut = fInt.readAtelierPieceSource(chefModeleCid, { piece: "bande" });
    assert.match(srcOut, /box\(6, 0\.3, 0\.04\)/);
    assert.match(srcOut, /Placement bande-1 : boîte monde/);

    // 2) mesurer_chevauchements_atelier détecte le contact central sur aile-1 et le débordement dans le vide (|x|>1)
    const ovOut = fInt.measureAtelierOverlaps(chefModeleCid, { piece: "bande" }, a.worktree);
    assert.match(ovOut, /aile-1 : zone commune x\[-1\.\.1\]/);
    assert.match(ovOut, /sans contact surface/);

    // 3) buildCandidateAssemblyGlb assemble une pièce candidate sans modifier a.assemblage.rev
    const candPieceAbs = join(a.worktree, "game/assets/models/bande_cand.glb");
    mkdirSync(join(a.worktree, "game/assets/models"), { recursive: true });
    writeFileSync(candPieceAbs, await buildPrimitiveGlb({ forme: "box", params: { lx: 1.8, ly: 0.04, lz: 0.3 }, materiau: "bande", couleur: "#f5f2e6" }));
    const outCandAsm = join(root, ".usine/atelier/A-1/cand_asm.glb");
    const builtPath = fInt.buildCandidateAssemblyGlb(a, "bande", candPieceAbs, outCandAsm);
    assert.equal(builtPath, outCandAsm);
    assert.ok(existsSync(outCandAsm));
    assert.equal(a.assemblage!.rev, revBefore);
    const { json } = readGlb(readFileSync(outCandAsm));
    assert.ok(json.nodes.some((n: { name: string }) => n.name === "bande-1"));
    assert.ok(json.nodes.some((n: { name: string }) => n.name === "aile-1"));

    // 4) Les images de la demande sont propagées automatiquement dans task.images
    const imgRel = ".usine/pieces/cap-annotee.png";
    mkdirSync(join(root, ".usine/pieces"), { recursive: true });
    writeFileSync(join(root, imgRel), MINI_PNG);
    a.images = [imgRel];
    await fInt.submitAtelierDemandFromAgent(chefModeleCid, {
      titre: "Recouper bande",
      resume: "Garder uniquement la zone sur l'aile",
      details: "Couper |x|>0.9 m",
      pieces: ["bande"],
      type_suggere: "retouche",
      criteres: ["Aucun dépassement dans le vide"],
    });
    const dId = ateliers.get("A-1")!.usine!.demandes!.at(-1)!.id;
    await fInt.createAtelierTaskFromAgent(pilotCid, {
      titre: "Retoucher bande",
      type: "retouche",
      piece: "bande",
      description: "Couper |x|>0.9 m sur bande v2",
      criteres: ["Aucun dépassement"],
      demande_id: dId,
      statut: "brouillon",
    });
    const createdTask = ateliers.get("A-1")!.usine!.tasks.at(-1)!;
    assert.deepEqual(createdTask.images, [imgRel]);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier isolation textures : fichier (texturé) vs fichierBase (couleurs d'origine) et buildCandidateAssemblyGlb", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f } = makeTestFactory(root);
    const fInt = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number };
      buildCandidateAssemblyGlb: (at: Atelier, piece: string, candAbs: string, outAbs: string, opts?: { textured?: boolean }) => string | null;
    };
    const a = await f.createAtelier({ titre: "Chasseur dual GLB", description: "Test isolation textures", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    fInt.addAtelierGlbVersion(a, "coque", glbCoque, "Coque");

    const texRel = ".usine/pieces/metal.png";
    mkdirSync(join(root, ".usine/pieces"), { recursive: true });
    writeFileSync(join(root, texRel), MINI_PNG);

    await f.setAssemblage("A-1", {
      placements: [{ piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      versions: {},
      materiaux: { "coque/coque": { couleur: "#ffffff", texture: texRel, metal: 0.7 } },
      points: [{ id: "p1", parent: "coque-1", position: [0, 0, -2], role: "moteur" }],
      animations: [{
        id: "flottement",
        nom: "flottement",
        mode: "ping_pong",
        duree: 2,
        lissage: "smooth",
        pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0.2, 0] }] }],
      }],
    });

    assert.ok(a.assemblage?.fichier && existsSync(join(root, a.assemblage.fichier)));
    assert.ok(a.assemblage?.fichierBase && existsSync(join(root, a.assemblage.fichierBase)));

    const texJson = readGlb(readFileSync(join(root, a.assemblage.fichier!))).json;
    const baseJson = readGlb(readFileSync(join(root, a.assemblage.fichierBase!))).json;

    // La version texturée embarque la texture et l'image
    assert.ok((texJson.textures?.length ?? 0) > 0);
    assert.ok((texJson.images?.length ?? 0) > 0);
    // La version de base conserve les nœuds, points et animations sans aucune texture
    assert.equal(baseJson.textures?.length ?? 0, 0);
    assert.equal(baseJson.images?.length ?? 0, 0);
    assert.equal(baseJson.animations?.length ?? 0, 1);
    assert.ok(baseJson.nodes.some((n: { name: string }) => n.name === "p1"));

    // Candidat Modèle 3D sans texture par défaut vs texturé sur option explicite
    const candAbs = join(a.worktree, "game/assets/models/coque_cand.glb");
    mkdirSync(join(a.worktree, "game/assets/models"), { recursive: true });
    writeFileSync(candAbs, await buildPrimitiveGlb({ forme: "box", params: { lx: 2.2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" }));
    const outUntex = join(root, ".usine/atelier/A-1/cand_base.glb");
    const outTex = join(root, ".usine/atelier/A-1/cand_tex.glb");
    fInt.buildCandidateAssemblyGlb(a, "coque", candAbs, outUntex);
    fInt.buildCandidateAssemblyGlb(a, "coque", candAbs, outTex, { textured: true });
    assert.equal(readGlb(readFileSync(outUntex)).json.textures?.length ?? 0, 0);
    assert.ok((readGlb(readFileSync(outTex)).json.textures?.length ?? 0) > 0);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier validation : les 3 valideurs résolvent toujours un .glb d'assemblage complet (couleurs d'origine vs texturé)", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f, ateliers } = makeTestFactory(root);
    const fInt = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number };
      resolveValidationGlb: (at: Atelier, task: { id: string; type: string; piece: string; attempts: number }, valDir: string) => Promise<string | null>;
    };
    const a = await f.createAtelier({ titre: "Vaisseau validation", description: "Test assemblage validation", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 4 }, materiau: "coque", couleur: "#667788" });
    const glbAile = await buildPrimitiveGlb({ forme: "box", params: { lx: 4, ly: 0.2, lz: 1 }, materiau: "aile", couleur: "#ff8822" });
    fInt.addAtelierGlbVersion(a, "coque", glbCoque, "Coque");
    fInt.addAtelierGlbVersion(a, "aile", glbAile, "Aile");

    // 1) Même sans placements explicites, piece/retouche construit un assemblage candidat complet contenant les autres pièces
    const candAileAbs = join(a.worktree, "game/assets/models/aile.glb");
    mkdirSync(join(a.worktree, "game/assets/models"), { recursive: true });
    writeFileSync(candAileAbs, await buildPrimitiveGlb({ forme: "box", params: { lx: 3.5, ly: 0.2, lz: 1 }, materiau: "aile", couleur: "#ff8822" }));
    const valDir1 = join(root, ".usine/atelier/A-1/validation/AT-1-try1");
    const noPlaceGlb = await fInt.resolveValidationGlb(a, { id: "AT-1", type: "piece", piece: "aile", attempts: 1 }, valDir1);
    assert.ok(noPlaceGlb && existsSync(noPlaceGlb));
    const noPlaceNodes = readGlb(readFileSync(noPlaceGlb)).json.nodes.map((n: { name: string }) => n.name);
    assert.ok(noPlaceNodes.includes("coque-1"));
    assert.ok(noPlaceNodes.includes("aile-candidat"));

    // 2) Avec assemblage complet + texture + animation :
    const texRel = ".usine/pieces/metal.png";
    mkdirSync(join(root, ".usine/pieces"), { recursive: true });
    writeFileSync(join(root, texRel), MINI_PNG);
    await f.setAssemblage("A-1", {
      placements: [
        { piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "aile", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: { "coque/coque": { couleur: "#ffffff", texture: texRel, metal: 0.7 } },
      animations: [{
        id: "flottement",
        nom: "flottement",
        mode: "boucle",
        duree: 2,
        lissage: "smooth",
        pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0.2, 0] }] }],
      }],
    });
    const saved = ateliers.get("A-1")!;

    // Modèle 3D (piece / retouche) → assemblage candidat complet, SANS texture
    const modGlb = await fInt.resolveValidationGlb(saved, { id: "AT-2", type: "retouche", piece: "aile", attempts: 1 }, join(root, ".usine/atelier/A-1/validation/AT-2-try1"));
    assert.ok(modGlb && existsSync(modGlb));
    const modParsed = readGlb(readFileSync(modGlb)).json;
    assert.equal(modParsed.textures?.length ?? 0, 0);
    assert.ok(modParsed.nodes.some((n: { name: string }) => n.name === "coque-1"));
    assert.ok(modParsed.nodes.some((n: { name: string }) => n.name === "aile-1"));

    // Textures → assemblage complet TEXTURÉ
    const texGlb = await fInt.resolveValidationGlb(saved, { id: "AT-3", type: "texture", piece: "coque", attempts: 1 }, join(root, ".usine/atelier/A-1/validation/AT-3-try1"));
    assert.ok(texGlb && existsSync(texGlb));
    const texParsed = readGlb(readFileSync(texGlb)).json;
    assert.ok((texParsed.textures?.length ?? 0) > 0);
    assert.ok(texParsed.nodes.some((n: { name: string }) => n.name === "aile-1"));

    // Animations → assemblage complet couleurs d'origine (SANS texture, avec animation)
    const animGlb = await fInt.resolveValidationGlb(saved, { id: "AT-4", type: "animation", piece: "assemblage", attempts: 1 }, join(root, ".usine/atelier/A-1/validation/AT-4-try1"));
    assert.ok(animGlb && existsSync(animGlb));
    const animParsed = readGlb(readFileSync(animGlb)).json;
    assert.equal(animParsed.textures?.length ?? 0, 0);
    assert.equal(animParsed.animations?.length ?? 0, 1);
    assert.ok(animParsed.nodes.some((n: { name: string }) => n.name === "aile-1"));
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier doublon fantôme : pruneShadowAssemblagePiece nettoie assemblage-1 et garde les pièces + animations", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  try {
    const { f, ateliers } = makeTestFactory(root);
    const fInt = f as unknown as {
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number };
      pruneShadowAssemblagePiece: (at: Atelier) => boolean;
    };
    const a = await f.createAtelier({ titre: "Chasseur animé", description: "Test doublon assemblage", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    const glbProp = await buildPrimitiveGlb({ forme: "cyl", params: { r: 0.4, h: 1.2 }, materiau: "propulseur", couleur: "#facc15" });
    const glbShadow = await buildPrimitiveGlb({ forme: "box", params: { lx: 4, ly: 1, lz: 4 }, materiau: "assemblage", couleur: "#64748b" });
    fInt.addAtelierGlbVersion(a, "propulseur", glbProp, "Propulseur");
    fInt.addAtelierGlbVersion(a, "assemblage", glbShadow, "Copie figée");

    await f.setAssemblage("A-1", {
      placements: [
        { piece: "propulseur", position: [2, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { piece: "assemblage", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      versions: {},
      materiaux: { "propulseur/propulseur": { metal: 0.6 }, "assemblage/assemblage": { metal: 0.2 } },
      animations: [{
        id: "pivot_360",
        nom: "pivot_360",
        mode: "boucle",
        duree: 4,
        lissage: "linear",
        pistes: [{ cible: "propulseur-1", cles: [{ t: 0, rotation: [0, 0, 0] }, { t: 1, rotation: [360, 0, 0] }] }],
      }],
    });
    const saved = ateliers.get("A-1")!;
    // Le placement fantôme "assemblage" est nettoyé dès applyAssemblage (ou via pruneShadowAssemblagePiece)
    assert.deepEqual(saved.assemblage!.placements.map((p) => p.id), ["propulseur-1"]);
    assert.equal(saved.assemblage!.materiaux["assemblage/assemblage"], undefined);
    assert.equal(saved.assemblage!.animations?.length, 1);
    assert.equal(fInt.pruneShadowAssemblagePiece(saved), false);

    // Création de ticket piece/retouche avec piece="assemblage" refusée quand des pièces réelles existent
    await assert.rejects(
      () => f.createAtelierTask("A-1", { titre: "Fix", type: "piece", piece: "assemblage", statut: "brouillon" }),
      /réservé aux tickets de type 'assemblage' ou 'animation'/,
    );
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier nouveau cycle (continueAtelierCycle depuis production et depuis valide) + débrief validation vers Pilote principal", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const messagesSeen: Array<{ cid: number; text: string; requestId?: string }> = [];
  const mainPilotMsgs: Array<{ requestId: string; content: string }> = [];
  try {
    const { f, ateliers } = makeTestFactory(root, (cid, input) => {
      if (typeof input.content === "string") messagesSeen.push({ cid, text: input.content, requestId: input.requestId });
    });
    const fInt = f as unknown as {
      driveAtelierTask: () => Promise<void>;
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number };
      tellPilot: (requestId: string, content: string) => Promise<void>;
      settings: { pilotConversationId: number | null };
      git: { removeWorktree: (id: string, force?: boolean) => Promise<void> };
    };
    fInt.driveAtelierTask = async () => {};
    fInt.settings.pilotConversationId = 999;
    fInt.tellPilot = async (requestId: string, content: string) => {
      if (!mainPilotMsgs.some((m) => m.requestId === requestId)) {
        mainPilotMsgs.push({ requestId, content });
      }
    };
    fInt.git.removeWorktree = async (id: string) => {
      rmSync(join(root, ".usine/worktrees", id), { recursive: true, force: true });
    };

    const a = await f.createAtelier({
      titre: "Chasseur complet",
      description: "Vaisseau multi-pièces avec train et plasma",
      usage: "Vaisseau du joueur",
      kind: "modele",
    });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    // Cycle 1 : conception approuvée -> production
    await f.updateAtelierConception("A-1", {
      resume: "Chasseur v1",
      elements: [{ piece: "coque", titre: "Coque", description: "Coque 5m", criteres: ["Propre"], dependances: [], priorite: 1 }],
    }, "atelier");
    await f.approveAtelierConception("A-1");

    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 5 }, materiau: "coque", couleur: "#64748b" });
    fInt.addAtelierGlbVersion(a, "coque", glbCoque, "Coque v1");
    await f.setAssemblage("A-1", {
      placements: [{ piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      versions: {},
      materiaux: { "coque/coque": { metal: 0.4, rugosite: 0.5 } },
      points: [{ id: "socket_reacteur", parent: "coque-1", position: [0, 0, -2.5], role: "point de sortie plasma" }],
      effets: [{ id: "flamme_plasma", forme: "cone", parent: "socket_reacteur", position: [0, 0, 0], ancre: "base_arriere", dimensions: [0.3, 0.3, 1.5], couleur: "#38bdf8", visibleAuRepos: false }],
      animations: [
        {
          id: "flottement",
          nom: "flottement",
          mode: "boucle",
          duree: 3,
          lissage: "smooth",
          description: "Oscillation douce en vol",
          pistes: [{ cible: "coque-1", cles: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 0.15, 0] }] }],
        },
        {
          id: "poussee_plasma",
          nom: "poussee_plasma",
          mode: "parametre",
          duree: 1,
          lissage: "linear",
          description: "Intensité du jet plasma de 0 à 100%",
          pistes: [{ cible: "flamme_plasma", cles: [{ t: 0, echelle: [1, 1, 0.05], visible: false }, { t: 1, echelle: [1, 1, 1.6], visible: true }] }],
        },
      ],
    });

    // 1) Nouveau cycle depuis « production » -> cycle 2, snapshot auto, versions + assemblage + animations conservés
    const cycle2View = await f.continueAtelierCycle("A-1", "Ajouter des stabilisateurs latéraux");
    assert.equal(cycle2View.usine.cycle, 2);
    assert.equal(cycle2View.usine.cycles?.length, 2);
    assert.equal(cycle2View.usine.phase, "conception");
    assert.equal(cycle2View.usine.conception?.statut, "brouillon");
    assert.ok(cycle2View.snapshots?.some((s) => s.label.includes("Avant cycle 2")));
    assert.equal(cycle2View.assemblage?.animations?.length, 2);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(messagesSeen.some((m) => m.cid === a.pilotConversationId && m.requestId === "cycle:A-1:2" && m.text.includes("stabilisateurs latéraux")));

    // Conception cycle 2 : si l'élément existant « coque » reste inchangé et qu'on ajoute « aile », seule « aile » génère un nouveau ticket
    await f.updateAtelierConception("A-1", {
      elements: [
        { piece: "coque", titre: "Coque", description: "Coque 5m", criteres: ["Propre"], dependances: [], priorite: 1 },
        { piece: "aile", titre: "Stabilisateurs", description: "Ailes latérales", criteres: ["Symétriques"], dependances: ["coque"], priorite: 2 },
      ],
    }, "atelier");
    const approved2 = await f.approveAtelierConception("A-1");
    const cycle2Tasks = approved2.usine.tasks.filter((t) => (t.cycle ?? 1) === 2);
    assert.equal(cycle2Tasks.length, 1);
    assert.equal(cycle2Tasks[0]?.piece, "aile");
    assert.equal(cycle2Tasks[0]?.type, "piece");

    // 2) Validation finale -> crée ticket, renseigne a.debrief, puis débrief vers Pilote principal SANS ping doublon "nouveau:"
    await f.validerAtelier("A-1", null, "Parfait pour le vol");
    const validated = ateliers.get("A-1")!;
    assert.equal(validated.statut, "valide");
    assert.ok(validated.ticketId);
    assert.equal(existsSync(validated.worktree), false);
    assert.ok(validated.debrief);
    assert.equal(validated.debrief.animations.length, 2);
    assert.deepEqual(validated.debrief.animations.map((x) => x.nom), ["flottement", "poussee_plasma"]);
    assert.equal(validated.debrief.points[0]?.id, "socket_reacteur");
    assert.equal(validated.debrief.effets[0]?.id, "flamme_plasma");

    await f.debriefAtelierToMainPilot("A-1", validated.ticketId!);
    assert.equal(mainPilotMsgs.filter((m) => m.requestId.startsWith("nouveau:")).length, 0);
    assert.equal(mainPilotMsgs.length, 1);
    assert.ok(mainPilotMsgs[0]!.requestId.startsWith(`atelier-debrief:A-1:${validated.ticketId}`));
    assert.ok(mainPilotMsgs[0]!.content.includes("flottement"));
    assert.ok(mainPilotMsgs[0]!.content.includes("poussee_plasma"));
    assert.ok(mainPilotMsgs[0]!.content.includes("socket_reacteur"));
    assert.ok(mainPilotMsgs[0]!.content.includes("demander_humain"));
    assert.ok(validated.debrief.sentToMainPilotAt);

    // 3) Réouverture d'un atelier « valide » via continueAtelierCycle -> worktree recréé, statut repassé en_cours, cycle 3
    const reopened = await f.continueAtelierCycle("A-1", "Ajouter un mode boost sur le plasma");
    assert.equal(reopened.statut, "en_cours");
    assert.equal(reopened.usine.cycle, 3);
    assert.equal(reopened.usine.cycles?.length, 3);
    assert.equal(reopened.usine.phase, "conception");
    assert.ok(reopened.worktree && existsSync(reopened.worktree));
    assert.equal(reopened.assemblage?.animations?.length, 2);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier jalons : conception J1/J2, verrouillage tick(), validation/refus, insertion J3 et cycles enrichis", async () => {
  const llm = await startMockLlmServer();
  const root = makeTempProject(llm.url);
  const started: string[] = [];
  try {
    const { f } = makeTestFactory(root);
    const fInt = f as unknown as {
      driveAtelierTask: (aid: string, tid: string) => Promise<void>;
      addAtelierGlbVersion: (at: Atelier, piece: string, buf: Buffer, note: string) => { n: number };
      tick: () => Promise<void>;
      git: { removeWorktree: (id: string, force?: boolean) => Promise<void> };
    };
    fInt.driveAtelierTask = async (_aid, tid) => {
      started.push(tid);
    };
    fInt.git.removeWorktree = async (id: string) => {
      rmSync(join(root, ".usine/worktrees", id), { recursive: true, force: true });
    };

    const a = await f.createAtelier({
      titre: "Croiseur jalonné",
      description: "Vaisseau construit jalon par jalon",
      usage: "Ennemi boss",
      kind: "modele",
    });
    const deadline = Date.now() + 2000;
    while (a.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));

    // Plusieurs ouvriers libres pour vérifier que tick() ne lance PAS J2 tant que J1 n'est pas validé
    await f.updateAtelierStaff("A-1", { parallel: 3 });

    // 1) Conception avec J1 et J2 explicites
    await f.updateAtelierConception("A-1", {
      resume: "Croiseur en 2 jalons",
      jalons: [
        { id: "J1", title: "Coque centrale", objectif: "Coque modélisée et visible" },
        { id: "J2", title: "Ailes latérales", objectif: "Ailes symétriques fixées" },
      ],
      elements: [
        { piece: "coque", jalon: "J1", titre: "Coque", description: "Coque 6m", criteres: ["Propre"], dependances: [], priorite: 1 },
        { piece: "aile", jalon: "J2", titre: "Ailes", description: "Ailes 8m", criteres: ["Symétriques"], dependances: [], priorite: 1 },
      ],
    }, "atelier");

    const approved = await f.approveAtelierConception("A-1");
    assert.equal(approved.usine.milestones?.length, 2);
    assert.equal(approved.usine.milestones?.[0]?.id, "J1");
    assert.equal(approved.usine.milestones?.[0]?.status, "en_cours");
    assert.equal(approved.usine.milestones?.[1]?.id, "J2");
    assert.equal(approved.usine.milestones?.[1]?.status, "a_venir");

    const tCoque = approved.usine.tasks.find((t) => t.piece === "coque")!;
    const tAile = approved.usine.tasks.find((t) => t.piece === "aile")!;
    assert.equal(tCoque.milestone, "J1");
    assert.equal(tAile.milestone, "J2");

    const waitTick = async (expectedCount: number) => {
      const lim = Date.now() + 2000;
      while (started.length < expectedCount && Date.now() < lim) {
        await fInt.tick();
        await new Promise((r) => setTimeout(r, 10));
      }
      await new Promise((r) => setTimeout(r, 30));
    };

    // 2) tick() ne dispatche que la tâche du jalon en_cours (J1), pas J2
    await waitTick(1);
    assert.deepEqual(started, [tCoque.id]);

    // Finir la tâche de J1 -> J1 passe automatiquement en test_humain
    await f.actionAtelierTask("A-1", tCoque.id, "arreter");
    await f.updateAtelierTask("A-1", tCoque.id, { status: "test_humain" });
    const afterDone = await f.actionAtelierTask("A-1", tCoque.id, "valider", "Coque conforme");
    const j1Ready = afterDone.usine.milestones?.find((m) => m.id === "J1");
    assert.equal(j1Ready?.status, "test_humain");
    assert.equal(j1Ready?.canValidate, true);

    // tick() ne lance toujours pas J2 avant la validation humaine de J1
    await fInt.tick();
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(started, [tCoque.id]);

    // 3) Valider J1 -> snapshot créé, J1 valide+locked, J2 passe en_cours
    const glbCoque = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 1, lz: 6 }, materiau: "coque", couleur: "#64748b" });
    fInt.addAtelierGlbVersion(a, "coque", glbCoque, "Coque J1");
    const afterVal = await f.validateAtelierMilestone("A-1", "J1", "Coque approuvée !");
    const j1Done = afterVal.usine.milestones?.find((m) => m.id === "J1");
    const j2Now = afterVal.usine.milestones?.find((m) => m.id === "J2");
    assert.equal(j1Done?.status, "valide");
    assert.equal(j1Done?.locked, true);
    assert.equal(j2Now?.status, "en_cours");
    assert.ok(afterVal.snapshots?.some((s) => s.label.includes("Jalon J1")));

    // Désormais tick() lance J2
    await waitTick(2);
    assert.deepEqual(started, [tCoque.id, tAile.id]);

    // 4) Insertion avant J2 refusée car J2 est déjà en_cours, puis insertion J3 après J2 OK
    await assert.rejects(
      () => f.insertAtelierMilestone("A-1", { title: "Intercalé", afterId: "J1" }),
      /Impossible d'insérer avant J2/,
    );
    const inserted = await f.insertAtelierMilestone("A-1", {
      title: "Stabilisateur dorsal",
      objectif: "Aileron central aligné",
      afterId: "J2",
    });
    assert.deepEqual(
      inserted.usine.milestones.map((m) => m.id),
      ["J1", "J2", "J3"],
    );

    // 5) Nouveau cycle -> verrouille les jalons démarrés/validés et enrichit cycles[] / milestones[]
    await f.actionAtelierTask("A-1", tAile.id, "arreter");
    await f.updateAtelierTask("A-1", tAile.id, { status: "test_humain" });
    await f.actionAtelierTask("A-1", tAile.id, "valider", "OK");
    // J2 est maintenant test_humain ; un refus humain le repasse en_cours
    const rejectedJ2 = await f.rejectAtelierMilestone("A-1", "J2", "Ajuster l'angle des ailes");
    assert.equal(rejectedJ2.usine.milestones?.find((m) => m.id === "J2")?.status, "en_cours");
    const c2 = await f.continueAtelierCycle("A-1", "Ajouter le texturing final");
    assert.equal(c2.usine.cycle, 2);
    assert.ok(c2.usine.milestones?.find((m) => m.id === "J1")?.locked);
    assert.ok(c2.usine.milestones?.find((m) => m.id === "J2")?.locked);
    const view = f.atelierView("A-1")!;
    assert.equal(view.usine.cycles?.length, 2);
    assert.equal(view.usine.cycles?.[0]?.etat, "production");
    assert.equal(view.usine.cycles?.[1]?.courant, true);
    assert.equal(view.usine.cycles?.[1]?.etat, "conception");
    assert.equal(view.usine.milestones?.find((m) => m.id === "J1")?.total, 1);
    assert.equal(view.usine.milestones?.find((m) => m.id === "J1")?.done, 1);
  } finally {
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("chats & uploads vidéo : saveUpload transcode .webm->.mp4 et envoi dans pilote, conception, tickets et atelier", async (t) => {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    t.skip("ffmpeg non disponible");
    return;
  }
  const llm = await startMockLlmServer(["m"]);
  const root = makeTempProject(llm.url);
  const submitted: Array<{ cid: number; content: unknown; requestId?: string }> = [];
  try {
    const { f } = makeTestFactory(root, (cid, input) => {
      submitted.push({ cid, content: input.content, requestId: input.requestId });
    });
    const fInt = f as unknown as {
      driveAtelierTask: () => Promise<void>;
      ensureAtelierChef: (at: Atelier, d: "pilote" | "modele") => Promise<number>;
      project: { phase: string; conceptionConversationId: number | null };
      saveProject: (fn: (s: Record<string, unknown>) => void) => Promise<void>;
      tickets: TicketStore;
      git: { removeWorktree: (id: string, force?: boolean) => Promise<void> };
    };
    fInt.driveAtelierTask = async () => {};
    fInt.git.removeWorktree = async (id: string) => {
      rmSync(join(root, ".usine/worktrees", id), { recursive: true, force: true });
    };

    // Génère un vrai mini .mp4 et éventuellement un .webm (si libvpx dispo)
    const tmpClipDir = mkdtempSync(join(tmpdir(), "usine-vidchat-"));
    const mp4Src = join(tmpClipDir, "clip.mp4");
    const rMp4 = spawnSync(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=c=red:s=128x96:d=0.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", mp4Src], { encoding: "utf8", timeout: 15_000 });
    assert.equal(rMp4.status, 0, rMp4.stderr);
    const savedMp4 = await f.saveUpload("capture-3d.mp4", readFileSync(mp4Src), "piece");
    assert.ok(savedMp4.endsWith(".mp4"));

    const webmSrc = join(tmpClipDir, "clip.webm");
    const rWebm = spawnSync(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=c=green:s=128x96:d=0.5", "-c:v", "libvpx", webmSrc], { encoding: "utf8", timeout: 15_000 });
    if (rWebm.status === 0 && existsSync(webmSrc)) {
      const converted = await f.saveUpload("capture-ecran.webm", readFileSync(webmSrc), "piece");
      assert.ok(converted.endsWith(".mp4"), `Attendu .mp4 transcodé, reçu ${converted}`);
      assert.ok(existsSync(join(root, converted)));
    }
    rmSync(tmpClipDir, { recursive: true, force: true });

    // Active la modalité vidéo sur le modèle "m" pour vérifier la présence du bloc video/mp4
    setVideoModelsForTest(["m"]);

    // 1) Concepteur
    await fInt.saveProject((s) => { s.phase = "conception"; s.conceptionConversationId = 501; });
    await f.conceptionMessage("Regarde le bug sur cette vidéo", [savedMp4]);
    const concCall = submitted.find((x) => x.requestId?.startsWith("humain:") && Array.isArray(x.content));
    assert.ok(concCall && Array.isArray(concCall.content));
    assert.ok((concCall.content as Array<{ mimeType?: string }>).some((p) => p.mimeType === "video/mp4"));

    // 2) Pilote principal & commentaire ticket
    await fInt.saveProject((s) => { s.phase = "production"; });
    await f.humanMessage("Vois ce comportement en vol", [savedMp4]);
    const pilotCall = submitted.filter((x) => Array.isArray(x.content)).at(-1);
    assert.ok(pilotCall && (pilotCall.content as Array<{ mimeType?: string }>).some((p) => p.mimeType === "video/mp4"));

    const tick = fInt.tickets.create({ title: "Tester vol", body: "Tester vol", type: "code", status: "pret" }, "humain");
    await f.comment(tick.id, "Voici le ralenti du bug", [savedMp4]);
    const cmtCall = submitted.filter((x) => x.requestId?.startsWith(`commentaire:${tick.id}`)).at(-1);
    assert.ok(cmtCall && Array.isArray(cmtCall.content));
    assert.ok((cmtCall.content as Array<{ mimeType?: string }>).some((p) => p.mimeType === "video/mp4"));

    // 3) Atelier : message au Chef et commentaire ticket atelier
    const at = await f.createAtelier({ titre: "Sonde", description: "Sonde test", kind: "modele" });
    const deadline = Date.now() + 2000;
    while (at.statut !== "en_cours" && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
    await f.messageAtelier("A-1", "", [savedMp4], { chef: "animation" });
    const atMsg = submitted.filter((x) => x.requestId?.startsWith("atelier:A-1:animation:")).at(-1);
    assert.ok(atMsg && Array.isArray(atMsg.content));
    assert.ok((atMsg.content as Array<{ mimeType?: string }>).some((p) => p.mimeType === "video/mp4"));

    const createdAtTask = await f.createAtelierTask("A-1", { titre: "Pivot antenne", type: "animation", piece: "assemblage", statut: "brouillon" });
    const atTid = createdAtTask.id;
    await f.commentAtelierTask("A-1", atTid, "Capture vidéo du pivot", "humain", [savedMp4]);
    await new Promise((r) => setTimeout(r, 20));
    const atCmt = submitted.filter((x) => x.requestId?.startsWith(`comment:${atTid}:`)).at(-1);
    assert.ok(atCmt && Array.isArray(atCmt.content));
    assert.ok((atCmt.content as Array<{ mimeType?: string }>).some((p) => p.mimeType === "video/mp4"));
  } finally {
    setVideoModelsForTest([]);
    await llm.close();
    rmSync(root, { recursive: true, force: true });
  }
});

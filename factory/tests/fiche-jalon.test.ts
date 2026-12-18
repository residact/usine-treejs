// Tests de la génération à la demande des fiches de test de jalon, pré-vérifications auto et pré-remplissage.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Factory } from "../src/factory.ts";
import { buildAtelierPrefill, buildPrefillData, renderSheet, type MilestoneSheet, sheetKey } from "../src/fiche.ts";
import { loadManifest, type MilestoneDef } from "../src/manifest.ts";
import { TicketStore, type Ticket } from "../src/tickets.ts";

function sh(cmd: string, cwd: string) {
  return execSync(cmd, { cwd, stdio: "pipe" }).toString("utf8");
}

function makeTempProject() {
  const root = mkdtempSync(join(tmpdir(), "usine-fiche-"));
  sh("git init -b main", root);
  sh("git config user.name Test && git config user.email test@localhost", root);
  mkdirSync(join(root, "game/src"), { recursive: true });
  mkdirSync(join(root, "game/tests"), { recursive: true });
  mkdirSync(join(root, "tickets"), { recursive: true });
  mkdirSync(join(root, "docs/conception"), { recursive: true });
  mkdirSync(join(root, ".usine"), { recursive: true });
  writeFileSync(join(root, ".gitignore"), ".usine/\n.cache/\n");
  writeFileSync(join(root, "game/src/main.js"), "export const ok = true;\n");
  writeFileSync(join(root, "docs/conception/11-jalons.md"), "## M1 — Jalon 1\n- Critère A\n");
  writeFileSync(
    join(root, "usine.yaml"),
    [
      "version: 1",
      "project:",
      "  name: \"Jeu Fiche\"",
      "  description: \"Test fiche\"",
      "  language: fr",
      "models:",
      "  endpoint: http://127.0.0.1:9999/v1",
      "  context_window: 32768",
      "  max_tokens: 4096",
      "  roles:",
      "    pilote: { model: m, thinking: low }",
      "    concepteur: { model: m, thinking: low }",
      "    ouvrier: { model: m, thinking: low }",
      "    relecteur: { model: m, thinking: low }",
      "factory:",
      `  worktrees: ${join(root, ".usine/worktrees")}`,
      "  data: .usine",
      "  milestone_gate: true",
      "tickets:",
      "  dir: tickets",
      "  prefix: T",
      "  types:",
      "    - { id: code, label: Code, description: code }",
      "    - { id: correctif, label: Correctif, description: correctif }",
      "    - { id: test_humain, label: Test humain, description: test }",
      "  milestones:",
      "    - id: M1",
      "      title: Premier vol",
      "      objectif: Tester le vol",
      "      sortie:",
      "        - Les vitesses restent bornées",
      "        - Le ressenti de caméra est fluide",
      "workspace:",
      "  prepare: []",
      "  reserved: [usine.yaml, tickets/]",
      "  reserved_override_types: [correctif]",
      "gates:",
      "  - id: check",
      "    label: Check unitaire",
      "    run: \"node -e 'console.log(42)'\"",
      "    timeout_s: 15",
      "agents:",
      "  pilote: { prompt: prompts/pilote.md, tools: [tickets] }",
      "  concepteur: { prompt: prompts/concepteur.md, tools: [] }",
      "  ouvrier: { prompt: prompts/ouvrier.md, tools: [] }",
      "  specialites: {}",
      "  relecteurs: []",
      "",
    ].join("\n"),
  );
  sh("git add -A && git commit -m 'init'", root);
  return root;
}

function makeTestFactory(root: string) {
  const m = loadManifest(join(root, "usine.yaml"));
  const store = new TicketStore(m);
  const f = new Factory(m, store);
  const tellPilotCalls: { rid: string; content: unknown }[] = [];
  const chefCalls: { rid: string; body: string; domain?: string }[] = [];
  const internal = f as unknown as {
    harness: { commit: (fn: (tx: unknown) => Promise<void>) => Promise<void> };
    git: { prepareWorktree: (id: string) => Promise<string>; head: () => Promise<string> };
    settings: { paused: boolean; parallel: number | null; pilotConversationId: number | null; controlConversationId: number | null };
    project: { phase: string; cycle: number; lockedMilestones: string[] };
    model: { url: string; ok: boolean; models: string[]; error: string | null };
    tellPilot: (rid: string, content: unknown) => Promise<void>;
    autoSnapshotMilestone: (msId: string, why: string) => Promise<void>;
    tellAtelierChef: (a: unknown, rid: string, body: string, domain?: string) => Promise<void>;
    tick: () => Promise<void>;
    driveAtelierTask: () => Promise<void>;
    ensureAtelierWorktree: (a: { worktree: string }) => Promise<string>;
  };
  internal.harness = { commit: async () => {} };
  internal.git.head = async () => "HEAD";
  internal.git.prepareWorktree = async (id) => {
    const wt = join(root, ".usine/worktrees", id);
    mkdirSync(wt, { recursive: true });
    return wt;
  };
  internal.settings = { paused: false, parallel: 2, pilotConversationId: null, controlConversationId: null };
  internal.project = { phase: "production", cycle: 1, lockedMilestones: [] };
  internal.model = { url: "http://mock", ok: true, models: ["m"], error: null };
  internal.tellPilot = async (rid, content) => { tellPilotCalls.push({ rid, content }); };
  internal.autoSnapshotMilestone = async () => {};
  internal.tellAtelierChef = async (_a, rid, body, domain) => { chefCalls.push({ rid, body, domain }); };
  internal.tick = async () => {};
  internal.driveAtelierTask = async () => {};
  internal.ensureAtelierWorktree = async (a) => {
    mkdirSync(a.worktree, { recursive: true });
    return a.worktree;
  };
  return { f, store, m, tellPilotCalls, chefCalls };
}

test("buildPrefillData & renderSheet : clés exactes, agrégation et badges auto", () => {
  const ms: MilestoneDef = {
    id: "M1",
    title: "Vol",
    objectif: "Vol spatial",
    sortie: ["Vitesse bornée", "Caméra agréable"],
  };
  const tickets: Ticket[] = [
    {
      id: "T-0001",
      title: "Physique vol",
      type: "code",
      status: "termine",
      milestone: "M1",
      priority: 1,
      assignee: "ouvrier",
      depends: [],
      files: ["game/src/vol.js"],
      labels: [],
      captures: [],
      parent: null,
      thinking: null,
      attempts: 1,
      path: "tickets/T-0001.md",
      body: "## Objectif\nOK\n",
      created: "2026-01-01",
      updated: "2026-01-01",
    },
    {
      id: "T-0002",
      title: "HUD caméra",
      type: "code",
      status: "termine",
      milestone: "M1",
      priority: 1,
      assignee: "ouvrier",
      depends: [],
      files: ["game/src/hud.js"],
      labels: [],
      captures: [],
      parent: null,
      thinking: null,
      attempts: 1,
      path: "tickets/T-0002.md",
      body: "## Objectif\nOK\n",
      created: "2026-01-01",
      updated: "2026-01-01",
    },
  ];
  const sheet: MilestoneSheet = {
    at: "2026-01-01T00:00:00.000Z",
    scenarios: [
      {
        couvre: ["C1", "T-0001"],
        etapes: "Lancer test unitaire vol",
        attendu: "Vitesse <= maxSpeed",
        verification: "auto_test",
        verdict: "ok",
        preuve: "node --test OK (4/4)",
      },
      {
        couvre: ["C2", "T-0002"],
        etapes: "Piloter 3 secondes avec boost",
        attendu: "Caméra suit sans saccade",
        verification: "auto_video",
        verdict: "a_verifier",
        preuve: "Vidéo boost enregistrée",
        medias: [".cache/shots/jalons/M1/boost.mp4"],
      },
    ],
  };

  const prefill = buildPrefillData(ms, tickets, sheet, {
    at: Date.now(),
    unitTests: { checked: true, ok: true, command: "npm test", detail: "4/4 pass", at: Date.now() },
    videos: [{ scenario: "game/scenarios/boost.json", mp4: ".cache/shots/jalons/M1/boost.mp4", ok: true, at: Date.now() }],
  });

  assert.equal(prefill.byId.S1?.verification, "auto_test");
  assert.equal(prefill.byId.S1?.verdict, "ok");
  assert.equal(prefill.byId.C1?.verdict, "ok");
  assert.equal(prefill.byId["T-0001"]?.verdict, "ok");
  assert.equal(prefill.byId.S2?.verification, "auto_video");
  assert.equal(prefill.byId.C2?.verdict, "a_verifier");
  assert.deepEqual(prefill.byId.C2?.medias, [".cache/shots/jalons/M1/boost.mp4"]);

  const md = renderSheet(ms, tickets, [], sheet);
  assert.match(md, /^- \[x\] S1 \[C1, T-0001\]/m);
  assert.match(md, /^- \[x\] C1 · Vitesse bornée$/m);
  assert.match(md, /^- \[ \] C2 · Caméra agréable$/m);

  const expectedKey = sheetKey("Critères de sortie", "C1 · Vitesse bornée");
  assert.ok(prefill.items[expectedKey]);
  assert.equal(prefill.items[expectedKey].verdict, "ok");

  const atPrefill = buildAtelierPrefill(
    ["Triangles <= 5000", "Animation flottement fluide"],
    {
      at: Date.now(),
      unitTests: { checked: true, ok: true, command: "glbStats", detail: "1200 tris", at: Date.now() },
      videos: [{ scenario: "Animation flottement", mp4: ".usine/atelier/A-1/jalons/J1/anim_0.mp4", ok: true, detail: "2s", at: Date.now() }],
    },
  );
  assert.equal(atPrefill.summary.autoOk, 1);
  assert.equal(atPrefill.summary.autoVideo, 1);
});

test("Usine principale : checkMilestones ne génère ni ne consulte le pilote ; generateMilestoneSheet le fait à la demande", async () => {
  const root = makeTempProject();
  try {
    const { f, store, tellPilotCalls } = makeTestFactory(root);
    const t1 = store.create({ title: "Physique", type: "code", status: "termine", milestone: "M1" }, "pilote");

    const priv = f as unknown as {
      checkMilestones: () => Promise<void>;
      writeMilestoneSheet: (jalon: string, scenarios: MilestoneSheet["scenarios"]) => Promise<string>;
    };

    await priv.checkMilestones();
    assert.equal(tellPilotCalls.length, 0, "le pilote ne doit pas être consulté automatiquement");
    assert.equal(store.list().filter((x) => x.type === "test_humain").length, 0, "aucun ticket test_humain auto-créé");
    assert.equal(f.milestoneReadyForSheet("M1"), true);
    assert.equal(f.milestoneValidation("M1"), null);

    // Génération à la demande depuis l'Arbre.
    const gen = await f.generateMilestoneSheet("M1");
    assert.ok(gen.ticketId);
    assert.equal(gen.autoCheck?.unitTests?.checked, true);
    assert.equal(gen.autoCheck?.unitTests?.ok, true);
    assert.equal(tellPilotCalls.length, 1, "le pilote reçoit une demande explicite après pré-checks");

    const testTicket = store.get(gen.ticketId)!;
    assert.equal(testTicket.type, "test_humain");
    assert.equal(testTicket.status, "test_humain");

    // Le pilote publie la fiche avec métadonnées de pré-remplissage.
    await priv.writeMilestoneSheet("M1", [
      {
        couvre: ["C1", t1.id],
        etapes: "Exécuter node --test",
        attendu: "Vitesse maximale bornée et tests unitaires verts",
        verification: "auto_test",
        verdict: "ok",
        preuve: "check OK",
      },
      {
        couvre: ["C2"],
        etapes: "Observer caméra en vol",
        attendu: "Mouvement fluide sans saccade sur l'ATH",
        verification: "humain",
        verdict: "a_verifier",
        medias: [".cache/shots/cam.mp4"],
      },
    ]);

    const val = f.milestoneValidation("M1")!;
    assert.equal(val.canValidate, true);
    assert.equal(val.prefill.summary.autoTest, 3); // S1 + C1 + T-0001
    assert.equal(val.prefill.summary.autoOk, 3);
    assert.deepEqual(store.get(gen.ticketId)?.captures, [".cache/shots/cam.mp4"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Atelier : pas de consultation auto du pilote et generateAtelierMilestoneSheet pré-remplit la fiche", async () => {
  const root = makeTempProject();
  try {
    const { f, chefCalls } = makeTestFactory(root);
    const a = await f.createAtelier({ titre: "Chasseur", description: "Vaisseau test", kind: "glb" });
    await f.updateAtelierConception(a.id, {
      resume: "Chasseur compact",
      elements: [{ piece: "coque", titre: "Coque", description: "Principale", criteres: ["Symétrie OK"], dependances: [], priorite: 1, jalon: "J1" }],
      jalons: [{ id: "J1", title: "Base coque", objectif: "Volume propre", sortie: ["Sans chevauchement"] }],
    }, "humain");
    await f.approveAtelierConception(a.id);
    chefCalls.length = 0; // ignore la notification d'approbation de conception

    const viewBefore = f.atelierView(a.id);
    const taskId = viewBefore.usine.tasks[0]!.id;

    // Tant que le ticket n'est pas terminé, generateAtelierMilestoneSheet refuse.
    await assert.rejects(() => f.generateAtelierMilestoneSheet(a.id, "J1"), /non terminé/);

    // Termine la tâche : aucune consultation automatique du pilote d'atelier.
    const internal = f as unknown as {
      getAtelier: (id: string) => { usine: { tasks: { id: string; status: string }[] } };
      syncAtelierMilestones: (at: unknown) => { readyForHuman: unknown[] };
      notifyAtelierMilestonesReady: (at: unknown, ready: unknown[]) => void;
    };
    const at = internal.getAtelier(a.id);
    at.usine.tasks.find((t) => t.id === taskId)!.status = "termine";
    const syncRes = internal.syncAtelierMilestones(at);
    internal.notifyAtelierMilestonesReady(at, syncRes.readyForHuman);
    assert.equal(chefCalls.length, 0, "le pilote d'atelier ne doit pas être consulté automatiquement");

    // Génération à la demande : produit le ticket test_humain pré-rempli sans appeler le pilote.
    const out = await f.generateAtelierMilestoneSheet(a.id, "J1");
    assert.equal(chefCalls.length, 0);
    assert.equal(out.task.type, "test_humain");
    assert.equal(out.task.status, "test_humain");
    assert.equal(out.task.milestone, "J1");
    assert.ok(out.task.prefill);
    assert.equal(out.autoCheck.unitTests?.checked, true);
    assert.equal(out.atelier.usine.milestones.find((m) => m.id === "J1")?.testTicketId, out.task.id);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

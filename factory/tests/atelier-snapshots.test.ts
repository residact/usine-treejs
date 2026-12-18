// Tests des snapshots complets d'atelier, du rollback (versions, placements, textures, animations, points) et des captures annotées.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Atelier } from "../src/atelier.ts";
import { Factory } from "../src/factory.ts";
import { createLocalModels } from "../src/llm.ts";
import { loadManifest } from "../src/manifest.ts";
import { buildPrimitiveGlb } from "../src/sculpt.ts";
import { TicketStore } from "../src/tickets.ts";

// PNG 1×1 transparent valide (pour textures et aperçus factices).
const MINI_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

function sh(cmd: string, cwd: string) {
  execSync(cmd, { cwd, stdio: "pipe" });
}

function makeTempProject() {
  const root = mkdtempSync(join(tmpdir(), "usine-atsnap-"));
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
      '  description: "Test atelier snapshots"',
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
      "  pilote: { prompt: prompts/pilote.md, tools: [] }",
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

function makeFactory(root: string, submitted: unknown[] = []): Factory {
  const m = loadManifest(join(root, "usine.yaml"));
  const store = new TicketStore(m);
  const f = new Factory(m, store);
  const internal = f as unknown as {
    harness: {
      commit: (fn: (tx: unknown) => Promise<void>) => Promise<void>;
      conversation: () => Promise<{ submit: (input: unknown) => Promise<void> }>;
    };
    settings: { paused: boolean; parallel: number | null; pilotConversationId: number | null; controlConversationId: number | null };
    project: { phase: string; cycle: number; lockedMilestones: string[] };
    ateliers: Map<string, Atelier>;
  };
  internal.harness = {
    commit: async () => {},
    conversation: async () => ({ submit: async (input) => { submitted.push(input); } }),
  };
  internal.settings = { paused: true, parallel: 1, pilotConversationId: null, controlConversationId: null };
  internal.project = { phase: "production", cycle: 1, lockedMilestones: [] };
  return f;
}

test("atelier snapshots : création, dédoublonnage auto, rollback complet et suppression", async () => {
  const root = makeTempProject();
  try {
    const f = makeFactory(root);
    const worktree = join(root, ".usine/worktrees/A-1");
    mkdirSync(worktree, { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-1/v1"), { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-1/v2"), { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-1/v3"), { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-1/assemblage"), { recursive: true });
    mkdirSync(join(root, ".usine/pieces"), { recursive: true });

    const glb1 = await buildPrimitiveGlb({ forme: "box", params: { lx: 1, ly: 1, lz: 1 }, materiau: "coque", couleur: "#4a6fa5" });
    const glb2 = await buildPrimitiveGlb({ forme: "cyl", params: { r: 0.4, h: 1 }, materiau: "moteur", couleur: "#ffd166" });
    const glb3 = await buildPrimitiveGlb({ forme: "box", params: { lx: 2.5, ly: 2, lz: 2 }, materiau: "coque", couleur: "#ff0000" });

    writeFileSync(join(root, ".usine/atelier/A-1/v1/coque.glb"), glb1);
    writeFileSync(join(root, ".usine/atelier/A-1/v1/coque.sculta"), 'box(1,1,1) | mat("coque", color=(0.3,0.4,0.6))\n');
    writeFileSync(join(root, ".usine/atelier/A-1/v2/moteur.glb"), glb2);
    writeFileSync(join(root, ".usine/atelier/A-1/v2/moteur.sculta"), 'cyl(0.4,1) | mat("moteur", color=(1,0.8,0.4))\n');
    writeFileSync(join(root, ".usine/atelier/A-1/v3/coque.glb"), glb3);
    writeFileSync(join(root, ".usine/atelier/A-1/v3/coque.sculta"), 'box(2.5,2,2) | mat("coque", color=(1,0,0))\n');
    writeFileSync(join(root, ".usine/atelier/A-1/assemblage/apercu-r1.png"), MINI_PNG);
    writeFileSync(join(root, ".usine/pieces/metal.png"), MINI_PNG);
    writeFileSync(join(root, ".usine/pieces/autre.png"), MINI_PNG);

    const a: Atelier = {
      id: "A-1",
      titre: "Vaisseau",
      description: "Test",
      kind: "modele",
      cible: null,
      usage: "",
      statut: "en_cours",
      conversationId: 77,
      worktree,
      versions: [
        { n: 1, piece: "coque", fichier: ".usine/atelier/A-1/v1/coque.glb", source: ".usine/atelier/A-1/v1/coque.sculta", apercu: null, note: "Coque v1", at: 1000 },
        { n: 2, piece: "moteur", fichier: ".usine/atelier/A-1/v2/moteur.glb", source: ".usine/atelier/A-1/v2/moteur.sculta", apercu: null, note: "Moteur v2", at: 2000 },
      ],
      assemblage: {
        rev: 1,
        placements: [
          { id: "coque-1", piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
          { id: "moteur-1", piece: "moteur", position: [1, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        ],
        versions: {},
        materiaux: { "coque/coque": { texture: ".usine/pieces/metal.png", taille: 2 } },
        fichier: null,
        apercu: ".usine/atelier/A-1/assemblage/apercu-r1.png",
        apercuRev: 1,
        parHumain: false,
        animations: [
          {
            id: "spin",
            nom: "rotation_moteur",
            mode: "boucle",
            duree: 2,
            lissage: "linear",
            pistes: [{ cible: "moteur-1", cles: [{ t: 0, rotation: [0, 0, 0] }, { t: 1, rotation: [0, 360, 0] }] }],
          },
        ],
        points: [{ id: "buse_1", parent: "moteur-1", position: [1, 0, -0.5], role: "effet" }],
      },
      ticketId: null,
      createdAt: 1000,
      updatedAt: 2000,
    };
    (f as unknown as { ateliers: Map<string, Atelier> }).ateliers.set("A-1", a);

    // 1. Création snapshot manuel : épingle les versions + copie figée de l'aperçu + résumé exact.
    const s1 = await f.createAtelierSnapshot("A-1", { label: "État sain", source: "manuel" });
    assert.ok(s1);
    assert.equal(s1.id, "S-1");
    assert.equal(s1.source, "manuel");
    assert.equal(s1.assemblage?.versions.coque, 1);
    assert.equal(s1.assemblage?.versions.moteur, 2);
    assert.deepEqual(s1.resume, { pieces: 2, placements: 2, textures: 1, animations: 1, points: 1 });
    assert.ok(s1.apercu && existsSync(join(root, s1.apercu)));

    // 2. Dédoublonnage auto quand rien n'a changé.
    const dup = await f.createAtelierSnapshot("A-1", { source: "auto" });
    assert.equal(dup, null);

    // 3. Modifie profondément l'atelier (nouvelle version v3 + placements + texture + suppression anim/points).
    a.versions.push({
      n: 3, piece: "coque", fichier: ".usine/atelier/A-1/v3/coque.glb",
      source: ".usine/atelier/A-1/v3/coque.sculta", apercu: null, note: "Coque ratée v3", at: 3000,
    });
    await f.setAssemblage("A-1", {
      placements: [{ piece: "coque", position: [5, 0, 0], rotation: [0, 45, 0], echelle: [2, 1, 1] }],
      versions: { coque: 3 },
      materiaux: { "coque/coque": { texture: ".usine/pieces/autre.png", metal: 0.9 } },
      animations: [],
      points: [],
    });

    // 4. Rollback vers S-1 : sauvegarde auto préalable + restauration complète.
    const viewAfter = await f.restoreAtelierSnapshot("A-1", "S-1");
    assert.equal(viewAfter.snapshots?.length, 2);
    assert.equal(viewAfter.snapshots?.[1].source, "auto");
    assert.match(viewAfter.snapshots?.[1].label ?? "", /Avant restauration de S-1/);

    assert.equal(viewAfter.assemblage?.versions.coque, 1);
    assert.equal(viewAfter.assemblage?.versions.moteur, 2);
    assert.equal(viewAfter.assemblage?.placements.length, 2);
    assert.deepEqual(viewAfter.assemblage?.placements[1].position, [1, 0, 0]);
    assert.ok(viewAfter.assemblage?.materiaux["coque/coque"]?.texture?.includes("metal.png"));
    assert.equal(viewAfter.assemblage?.animations?.length, 1);
    assert.equal(viewAfter.assemblage?.points?.length, 1);
    assert.equal(viewAfter.assemblage?.parHumain, true);
    assert.ok(viewAfter.assemblage?.fichier && existsSync(join(root, viewAfter.assemblage.fichier)));
    assert.equal(viewAfter.currentFingerprint, s1.fingerprint);
    assert.equal(viewAfter.lastRollback?.snapId, "S-1");
    assert.ok(existsSync(join(worktree, ".cache/restored/coque-v1.sculta")));
    assert.match(readFileSync(join(worktree, ".cache/restored/coque-v1.sculta"), "utf8"), /box\(1,1,1\)/);

    // 5. Suppression du snapshot auto S-2.
    const afterDel = await f.deleteAtelierSnapshot("A-1", "S-2");
    assert.equal(afterDel.snapshots?.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("atelier message : boussole caméra + consignes visuelles + rappel rollback sans fausse note mesurer_references", async () => {
  const root = makeTempProject();
  const submitted: { content?: unknown }[] = [];
  try {
    const f = makeFactory(root, submitted);
    const worktree = join(root, ".usine/worktrees/A-2");
    mkdirSync(worktree, { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-2/v1"), { recursive: true });
    mkdirSync(join(root, ".usine/pieces"), { recursive: true });

    const glb1 = await buildPrimitiveGlb({ forme: "box", params: { lx: 1, ly: 1, lz: 1 }, materiau: "coque", couleur: "#4a6fa5" });
    writeFileSync(join(root, ".usine/atelier/A-2/v1/coque.glb"), glb1);
    writeFileSync(join(root, ".usine/pieces/annot-capture.png"), MINI_PNG);

    const a: Atelier = {
      id: "A-2",
      titre: "Vaisseau",
      description: "Test retouche",
      kind: "modele",
      cible: null,
      usage: "",
      statut: "en_cours",
      conversationId: 88,
      worktree,
      versions: [
        { n: 1, piece: "coque", fichier: ".usine/atelier/A-2/v1/coque.glb", source: null, apercu: null, note: "v1", at: 1000 },
      ],
      lastRollback: { snapId: "S-1", label: "État sain", at: 1500, sources: [".cache/restored/coque-v1.sculta"] },
      ticketId: null,
      createdAt: 1000,
      updatedAt: 1000,
    };
    (f as unknown as { ateliers: Map<string, Atelier> }).ateliers.set("A-2", a);

    await f.messageAtelier("A-2", "1. Allonge l'aile comme tracé en rouge", [".usine/pieces/annot-capture.png"], {
      cible: "assemblage",
      captureContexts: [{ image: ".usine/pieces/annot-capture.png", vue: "3/4 avant droit (droite écran ≈ +X/+Z glTF → +X/−Y sculta)" }],
    });

    assert.equal(submitted.length, 1);
    const parts = submitted[0]!.content as { type: string; text?: string }[];
    assert.equal(parts[0]!.type, "text");
    assert.equal(parts[1]!.type, "image");
    const txt = parts[0]!.text!;
    assert.match(txt, /a restauré le snapshot S-1/);
    assert.match(txt, /\.cache\/restored\/coque-v1\.sculta/);
    assert.match(txt, /ne les passe PAS dans mesurer_references/);
    assert.match(txt, /3\/4 avant droit/);
    assert.match(txt, /Consignes visuelles STRICTES/);
    // Snapshot auto préalable pris avant le message + lastRollback consommé
    assert.equal(a.snapshots?.length, 1);
    assert.equal(a.lastRollback, null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("assembleAtelier : un appel modifiant uniquement animations ou points est bien pris en compte", async () => {
  const root = makeTempProject();
  try {
    const f = makeFactory(root);
    const worktree = join(root, ".usine/worktrees/A-3");
    mkdirSync(worktree, { recursive: true });
    mkdirSync(join(root, ".usine/atelier/A-3/v1"), { recursive: true });
    const glb1 = await buildPrimitiveGlb({ forme: "box", params: { lx: 1, ly: 1, lz: 1 }, materiau: "coque", couleur: "#4a6fa5" });
    writeFileSync(join(root, ".usine/atelier/A-3/v1/coque.glb"), glb1);

    const a: Atelier = {
      id: "A-3",
      titre: "Anim test",
      description: "Test",
      kind: "modele",
      cible: null,
      usage: "",
      statut: "en_cours",
      conversationId: 99,
      worktree,
      versions: [
        { n: 1, piece: "coque", fichier: ".usine/atelier/A-3/v1/coque.glb", source: null, apercu: null, note: "v1", at: 1000 },
      ],
      assemblage: {
        rev: 1,
        placements: [{ id: "coque-1", piece: "coque", position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
        versions: {},
        materiaux: {},
        fichier: null,
        apercu: null,
        apercuRev: 0,
        parHumain: false,
      },
      usine: {
        paused: false,
        autoSnapshot: true,
        autoReview: true,
        nextTask: 2,
        tasks: [
          {
            id: "AT-1",
            type: "animation",
            title: "Animer coque",
            piece: "assemblage",
            description: "Oscillation coque",
            criteres: [],
            depends: [],
            priority: 2,
            status: "en_cours",
            phase: "travail",
            attempts: 1,
            maxAttempts: 3,
            workerConversationId: 199,
            review: null,
            producedVersion: null,
            snapshotId: null,
            feedback: null,
            error: null,
            images: [],
            journal: [],
            createdBy: "atelier",
            createdAt: 1000,
            updatedAt: 1000,
            startedAt: 1000,
            endedAt: null,
          },
        ],
      },
      ticketId: null,
      createdAt: 1000,
      updatedAt: 1000,
    };
    (f as unknown as { ateliers: Map<string, Atelier> }).ateliers.set("A-3", a);

    await f.assembleAtelier(199, {
      animations: [
        {
          id: "osc",
          nom: "osciller",
          mode: "ping_pong",
          duree: 1.5,
          lissage: "smooth",
          pistes: [{ cible: "coque-1", cles: [{ t: 0, rotation: [0, 0, 0] }, { t: 1, rotation: [0, 15, 0] }] }],
        },
      ],
      points: [{ id: "sock_1", parent: "coque-1", position: [0, 0.5, 0], role: "lumiere" }],
    }, worktree);

    assert.equal(a.assemblage?.animations?.length, 1);
    assert.equal(a.assemblage?.points?.length, 1);
    assert.equal(a.assemblage?.rev, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("personnel : rôle atelier paramétrable dans manifeste, staffView et updateStaff", async t => {
  // 1. template/usine.yaml expose models.roles.atelier ; un ancien manifeste sans atelier se replie sur ouvrier.
  const tpl = loadManifest(join(import.meta.dirname, "../../template/usine.yaml"));
  assert.equal(tpl.models.roles.atelier.model, "Qwen4-35B-A3B");
  assert.equal(tpl.models.roles.atelier.thinking, "medium");

  const root = makeTempProject();
  try {
    const legacy = loadManifest(join(root, "usine.yaml"));
    assert.equal(legacy.models.roles.atelier.model, legacy.models.roles.ouvrier.model);
    assert.equal(legacy.models.roles.atelier.thinking, legacy.models.roles.ouvrier.thinking);

    const m = loadManifest(join(root, "usine.yaml"));
    const store = new TicketStore(m);
    const f = new Factory(m, store);
    const reconfigured: { cid: number; cfg: unknown }[] = [];
    const internal = f as unknown as {
      harness: {
        commit: (fn: (tx: unknown) => Promise<void>) => Promise<void>;
        conversation: (cid: number) => Promise<{
          configure: (cfg: unknown) => Promise<void>;
          watch: () => Promise<{ value: { entries: unknown[] }; stop: () => Promise<void> }>;
        }>;
      };
      kit: { pilotCompaction: () => { reserveTokens: number; keepRecentTokens: number } };
      localModels: ReturnType<typeof createLocalModels>;
      settings: { paused: boolean; parallel: number | null; pilotConversationId: number | null; controlConversationId: number | null };
      project: { phase: string; cycle: number; lockedMilestones: string[]; conceptionConversationId: number | null };
      agents: Map<number, { conversationId: number; role: string; title: string; ticketId: string | null }>;
      ateliers: Map<string, Atelier>;
      roleOf: (cid: number) => string | undefined;
    };
    internal.localModels = createLocalModels(m);
    internal.kit = { pilotCompaction: () => ({ reserveTokens: 4096, keepRecentTokens: 2048 }) };
    internal.settings = { paused: true, parallel: 1, pilotConversationId: null, controlConversationId: null };
    internal.project = { phase: "production", cycle: 1, lockedMilestones: [], conceptionConversationId: null };
    internal.agents.set(123, { conversationId: 123, role: "atelier", title: "Atelier A-1", ticketId: null });
    internal.ateliers.set("A-1", {
      id: "A-1", titre: "Vaisseau", description: "Test", kind: "modele", cible: null, usage: "",
      statut: "en_cours", conversationId: 123, worktree: root, versions: [], ticketId: null, createdAt: 1, updatedAt: 1,
    });
    internal.harness = {
      commit: async () => {},
      conversation: async (cid: number) => ({
        configure: async (cfg: unknown) => { reconfigured.push({ cid, cfg }); },
        watch: async () => ({ value: { entries: [] }, stop: async () => {} }),
      }),
    };

    assert.equal(internal.roleOf(123), "atelier");
    const sv = await f.staffView();
    const atelierRole = sv.roles.find((r) => r.role === "atelier");
    assert.ok(atelierRole);
    assert.equal(atelierRole.conversations, 1);
    assert.deepEqual(sv.usage.atelier, { input: 0, output: 0 });
    assert.equal(sv.usage.ateliers, 1);

    const updated = await f.updateStaff({
      roles: { atelier: { model: "Inkling 2 Mini", thinking: "low", maxTokens: 8192 } },
    });
    const afterRole = updated.roles.find((r) => r.role === "atelier");
    assert.equal(afterRole?.model, "Inkling 2 Mini");
    assert.equal(afterRole?.thinking, "low");
    assert.equal(afterRole?.maxTokensOwn, 8192);
    assert.match(readFileSync(join(root, "usine.yaml"), "utf8"), /atelier:.*Inkling 2 Mini/s);
    assert.equal(reconfigured.length, 1);
    assert.equal(reconfigured[0]!.cid, 123);
    assert.deepEqual(reconfigured[0]!.cfg, {
      model: { provider: "local", modelId: "Inkling 2 Mini" },
      thinkingLevel: "low",
    });

    const original = readFileSync(m.file, "utf8");
    await assert.rejects(f.updateStaff({ roles: { ouvrier: { provider: "inconnu" } } }), /Provider inconnu/);
    assert.equal(readFileSync(m.file, "utf8"), original);
    t.mock.method(globalThis, "fetch", async () => Response.json({ data: [{ id: "m" }] }));
    const routed = await f.updateStaff({
      providers: { calcul: { endpoint: "http://localhost:9001/v1" } },
      roles: { ouvrier: { provider: "calcul" }, atelier: { provider: "calcul" } },
    });
    assert.equal(routed.roles.find(r => r.role === "pilote")?.provider, "local");
    assert.equal(routed.roles.find(r => r.role === "ouvrier")?.provider, "calcul");
    assert.equal(internal.localModels.getModel("calcul", "m")?.baseUrl, "http://localhost:9001/v1");
    assert.equal(internal.localModels.getModel("local", "m")?.baseUrl, m.models.endpoint);
    assert.equal(loadManifest(m.file).models.roles.ouvrier.provider, "calcul");
    assert.ok(!JSON.stringify(routed).includes("apiKey"));
    assert.deepEqual(reconfigured.at(-1)?.cfg, {
      model: { provider: "calcul", modelId: "Inkling 2 Mini" },
      thinkingLevel: "low",
    });
    await f.updateStaff({ roles: { ouvrier: { provider: "local" } } });
    assert.equal(loadManifest(m.file).models.roles.ouvrier.provider, "local");
    store.close();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

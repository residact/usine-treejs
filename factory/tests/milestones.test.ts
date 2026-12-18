// Tests unitaires de l'insertion d'un jalon dans la conception : suggestion d'ID, garde-fous, écriture usine.yaml + 11-jalons.md.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { insertMilestoneInList, suggestMilestoneId, writeMilestonesFiles } from "../src/conception.ts";
import { loadManifest, type MilestoneDef, USINE_ROOT } from "../src/manifest.ts";

test("suggestMilestoneId : liste vide, insertion au milieu, fin de liste et en tête", () => {
  assert.equal(suggestMilestoneId([], null), "M1");

  const list: MilestoneDef[] = [
    { id: "M1", title: "Premier" },
    { id: "M2", title: "Deuxième" },
    { id: "M8", title: "Huitième" },
  ];
  assert.equal(suggestMilestoneId(list, "M1"), "M1b");
  assert.equal(suggestMilestoneId(list, "M8"), "M9");
  assert.equal(suggestMilestoneId(list, null), "M0");

  const withB: MilestoneDef[] = [
    { id: "M1", title: "Premier" },
    { id: "M1b", title: "Complément" },
    { id: "M2", title: "Deuxième" },
  ];
  assert.equal(suggestMilestoneId(withB, "M1"), "M1c");
  assert.equal(suggestMilestoneId(withB, "M1b"), "M1c");
});

test("insertMilestoneInList : insère juste après le jalon courant et refuse les cas invalides", () => {
  const base: MilestoneDef[] = [
    { id: "M1", title: "Premier", objectif: "Obj 1", sortie: ["Critère 1"] },
    { id: "M2", title: "Deuxième", objectif: "Obj 2", sortie: ["Critère 2"] },
  ];
  const startedM1 = new Set(["M1"]);

  const next = insertMilestoneInList(
    base,
    { id: " M1b ", title: " Complément M1 ", objectif: "  Combler un oubli  ", sortie: ["  Critère A ", "", "Critère B"] },
    "M1",
    startedM1,
  );
  assert.deepEqual(
    next.map((x) => x.id),
    ["M1", "M1b", "M2"],
  );
  assert.deepEqual(next[1], {
    id: "M1b",
    title: "Complément M1",
    objectif: "Combler un oubli",
    sortie: ["Critère A", "Critère B"],
  });

  // Refus d'insérer avant un jalon déjà commencé/validé.
  assert.throws(
    () => insertMilestoneInList(base, { id: "M0", title: "Avant" }, null, startedM1),
    /Impossible d'insérer avant M1/,
  );
  const startedBoth = new Set(["M1", "M2"]);
  assert.throws(
    () => insertMilestoneInList(base, { id: "M1b", title: "Entre" }, "M1", startedBoth),
    /Impossible d'insérer avant M2/,
  );

  // Refus ID invalide, doublon (insensible à la casse), titre vide, afterId inconnu.
  assert.throws(() => insertMilestoneInList(base, { id: "1bad", title: "Ok" }, "M1", startedM1), /invalide/);
  assert.throws(() => insertMilestoneInList(base, { id: "m1", title: "Dup" }, "M1", startedM1), /déjà utilisé/);
  assert.throws(() => insertMilestoneInList(base, { id: "M3", title: "   " }, "M2", startedM1), /Titre/);
  assert.throws(() => insertMilestoneInList(base, { id: "M3", title: "Ok" }, "M99", startedM1), /introuvable/);
});

test("writeMilestonesFiles : préserve les commentaires usine.yaml, écrit 11-jalons.md et reste lisible par loadManifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "usine-ms-"));
  try {
    cpSync(join(USINE_ROOT, "template", "usine.yaml"), join(dir, "usine.yaml"));
    const m = loadManifest(join(dir, "usine.yaml"));
    const initial: MilestoneDef[] = [
      { id: "M1", title: "Base", objectif: "Vol", sortie: ["Check OK"] },
      { id: "M2", title: "Suite", objectif: "Combat", sortie: ["Tirs OK"] },
    ];
    writeMilestonesFiles(m, initial);

    const updated = insertMilestoneInList(
      m.tickets.milestones,
      { id: "M1b", title: "Oubli vol", objectif: "Atterrissage", sortie: ["Posé doux"] },
      "M1",
      new Set(["M1"]),
    );
    writeMilestonesFiles(m, updated);

    const yamlText = readFileSync(join(dir, "usine.yaml"), "utf8");
    assert.match(yamlText, /# Manifeste du projet/);
    const reloaded = loadManifest(join(dir, "usine.yaml"));
    assert.deepEqual(
      reloaded.tickets.milestones.map((x) => x.id),
      ["M1", "M1b", "M2"],
    );
    assert.equal(reloaded.tickets.milestones[1]?.title, "Oubli vol");

    const mdText = readFileSync(join(dir, "docs", "conception", "11-jalons.md"), "utf8");
    const posM1 = mdText.indexOf("## M1 — Base");
    const posM1b = mdText.indexOf("## M1b — Oubli vol");
    const posM2 = mdText.indexOf("## M2 — Suite");
    assert.ok(posM1 >= 0 && posM1b > posM1 && posM2 > posM1b, mdText);
    assert.match(mdText, /- Posé doux/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

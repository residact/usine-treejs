import assert from "node:assert/strict";
import { test } from "node:test";
import { Cfg } from "../../src/core/cfg.js";
import { Ids, nextEntityId, resetEntityIds } from "../../src/core/ids.js";

// Test de fumée : le socle (Cfg, Ids) se charge et les ids d'entités sont croissants.

test("les ids d'entités sont croissants", () => {
  resetEntityIds();
  const first = nextEntityId();
  const second = nextEntityId();
  assert.equal(first, Ids.PLAYER_ID + 1);
  assert.equal(second, first + 1);
});

test("Cfg a trois planètes", () => {
  assert.equal(Cfg.Planet.PLANETS.length, 3);
});

test("Cfg : blocs gelés, pas de réécriture possible", () => {
  assert.ok(Object.isFrozen(Cfg));
  assert.ok(Object.isFrozen(Cfg.Planet));
  assert.ok(Object.isFrozen(Cfg.Keys));
  assert.throws(() => {
    // @ts-expect-error écrit volontairement illégal : les blocs de Cfg sont gelés (THREEJS.md §2).
    Cfg.Sim.DT = 1;
  }, TypeError);
});

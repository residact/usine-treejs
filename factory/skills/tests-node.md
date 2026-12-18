---
titre: Tests node --test (logique pure, sans navigateur)
description: À lire avant d'écrire ou de corriger un fichier game/tests/unit/**/*.test.js — structure node:test, asserts node:assert/strict, tester src/sim/ (logique pure), doubles et mocks (t.mock), tests paramétrés, déterminisme, pièges.
fichiers: ["game/tests/**/*.test.js"]
mots: ["node --test", "node:test", "assert", "test(", "mock", "test plan", "describe", "it"]
---
Vérifié avec Node 22 (`node --test`, module `node:test`, `node:assert/strict`) et la pile de l'usine : les tests
chargent les VRAIS modules du jeu (`../../src/sim/flight_sim.js`) — pas de bundler, pas de transpilation, chemins
relatifs avec extension `.js`. Un test qui échoue fait échouer `tools/check.sh` (étape tests) et `tools/test.sh`.

## Disposition
- `game/tests/unit/<module>.test.js` : logique pure (`src/sim/`, `src/core/`, `src/ai/`), sans DOM ni WebGL.
- `game/tests/integration/` : réservé aux tests qui ont besoin du navigateur — en pratique on n'en écrit presque
  jamais : le rendu et l'intégration se prouvent par scénarios + captures (skill `scenarios-captures`).
- Fichier `<module>.test.js` (suffixe `.test.js`, sous `tests/unit/**`) : `node --test` ne collecte QUE ces fichiers.
- Lancer : `tools/test.sh game/tests/unit/flight_sim.test.js` (un fichier) ou `tools/test.sh` (tous). Code 0
  seulement si des tests ont tourné et passent. Outil ouvrier : `three_test`.
- Chaque test : `test("<ce qui est vérifié>", () => { … })`. Un cas par test ; `describe`/`it` pour regrouper si
  un fichier dépasse ~15 tests.

## Asserts disponibles (node:assert/strict)
`assert.equal(got, expected)` (strict : `===`), `assert.notEqual`, `assert.deepEqual(got, expected)` (structure),
`assert.notDeepEqual`, `assert.ok(valeur)` (truthy), `assert.strictEqual`, `assert.match(str, /regex/)`,
`assert.throws(fn, /message/)`, `assert.rejects(promise, /message/)`, `assert.fail("raison")`.
N'existent PAS : `assert.eq`, `assert.isTrue`, `assert.approximately`.
- Flottants : tolérance explicite, jamais `equal` sur un calcul :
  `assert.ok(Math.abs(got - expected) < 1e-3, "gravityAt(2000) ≈ 2.45")`.
- Vecteurs three : comparer la distance ou chaque composante :
  `assert.ok(v.distanceTo(w) < 1e-6)` — pas `deepEqual` sur un `Vector3` (méthodes et champs internes).
- Objet gelé (Cfg) : `deepEqual` compare la structure ; vérifier une clé : `assert.equal(Cfg.Ship.HULL_MAX, 100)`.

## Recette : logique pure (le cas normal)
```js
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FlightSim } from "../../src/sim/flight_sim.js";
import { Cfg } from "../../src/core/cfg.js";

/** Les exemples chiffrés du ticket deviennent les tests : valeurs du ticket, JAMAIS du code testé. */
test("gravité : 9,8 m/s² à la surface d'une planète de 1000 m", () => {
  const g = FlightSim.gravityAt(Cfg.Planet.RADIUS);
  assert.ok(Math.abs(g - 9.8) < 1e-9);
});

test("gravité : 2,45 m/s² à 2000 m (loi en 1/r²)", () => {
  const g = FlightSim.gravityAt(2 * Cfg.Planet.RADIUS);
  assert.ok(Math.abs(g - 2.45) < 1e-6);
});

test("gravité : 0 à distance nulle ou négative (cas limite)", () => {
  assert.equal(FlightSim.gravityAt(0), 0);
  assert.equal(FlightSim.gravityAt(-5), 0);
});

test("vol : la vitesse ne dépasse jamais MAX_SPEED_SPACE", () => {
  const state = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(1000, 0, 0),
    hull: 100,
    mode: "space",
  };
  FlightSim.step(state, new THREE.Vector3(0, 0, 0), 1 / 60);
  assert.ok(state.velocity.length() <= Cfg.Ship.MAX_SPEED_SPACE);
});
```
`sim/` importe three (classes mathématiques pures) : un test node les charge sans navigateur.

## Recette : événements, doubles, mocks
```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { EventBus } from "../../src/core/events.js";

test("ship_destroyed est émis une fois avec la bonne charge", () => {
  const bus = new EventBus();
  const recu = [];
  bus.on("ship_destroyed", (payload) => recu.push(payload));
  bus.emit("ship_destroyed", { shipId: 2 });
  bus.emit("ship_destroyed", { shipId: 3 });
  assert.equal(recu.length, 2);
  assert.equal(recu[0].shipId, 2);
});

test("un dé est truqué avec t.mock.method", (t) => {
  const dice = { roll: () => 6 };
  t.mock.method(dice, "roll", () => 3); // restauré automatiquement en fin de test
  const attack = { hit: (target) => target.takeDamage(dice.roll()) };
  const target = { hull: 10, takeDamage(n) { this.hull -= n; } };
  attack.hit(target);
  assert.equal(target.hull, 7);
});

test("test paramétré : une table de cas, un test par ligne", () => {
  const cas = [[1, 9], [4, 6], [99, 0]];
  for (const [degats, reste] of cas) {
    assert.equal(10 - degats, reste);
  }
});
```
- `t.mock.method(obj, "name", impl)` : remplace la méthode pour CE test only, restauration automatique.
  Compter les appels : `const m = t.mock.method(obj, "name"); … assert.equal(m.mock.callCount(), 1)`.
- Mock global (fonction importée) : `t.mock.module` n'existe pas en stable — préférer injecter la dépendance
  (passer le dé, le bus, le RNG en paramètre de constructeur) : c'est aussi ce que veut l'architecture.
- Aléatoire : un RNG SEMÉ injecté (`Math.random` interdit dans `sim/`) ; le test fixe la graine et attend des
  valeurs précises.

## Asynchrone
- `test("…", async () => { … })` ; `assert.rejects` pour une promesse qui doit échouer.
- Jamais de `setTimeout` de complaisance pour « attendre » : le pas fixe (`FixedStepper.advance(dt, update)`) se
  joue en boucle synchrone dans le test — c'est tout l'intérêt d'une simulation à pas fixe.
- Delai global d'un fichier : `test("…", { timeout: 5000 }, …)` (ms) ; par défaut un test qui dépasse 30 s échoue.

## Pièges
- Valeurs attendues = celles du ticket (exemples chiffrés), jamais recalculées avec le code testé ni recopiées de
  l'implémentation (test tautologique = relecteur tests KO bloquant).
- `assert.equal(1, true)` échoue (strict) : même type des deux côtés.
- Un import qui échoue (faux chemin, fichier absent) fait échouer le fichier entier : vérifier les chemins relatifs
  (`../../src/…`, avec `.js`).
- `src/sim/` importe three : OK en node (classes mathématiques pures). Importer un module qui touche `document`,
  `window` ou `WebGLRenderer` dans un test unitaire = échec (pas de DOM en node) : la logique doit rester en bas.
- Ne pas tester ce que une machine vérifie déjà (les types : tsc) ; tester le COMPORTEMENT.
- Un test sans assert ne prouve rien : le relecteur tests le signale.
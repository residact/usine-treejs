---
titre: Physique — simulation pure d'abord, Rapier (@dimforge/rapier3d-compat) pour les corps rigides
description: Pour tout besoin physique — gravité de planète, mouvement, collisions : la logique pure va dans src/sim/ (testable node --test) ; Rapier (WASM, init asynchrone) pour les corps rigides, empilements, joints et raycasts ; intégration au pas fixe 60 Hz ; groupes de collision ; rayons.
fichiers: ["game/src/sim/**", "game/src/entities/**", "game/src/world/**"]
mots: [Rapier, RAPIER, "rapier3d-compat", rigid body, collider, physique, castRay, gravité, pas fixe, interaction groups]
---
Vérifié avec `@dimforge/rapier3d-compat@0.21.0` (le `.tooling` de l'usine) : l'API citée existe dans ses typedefs
et les recettes ont tourné sous Node (le « compat » embarque le WASM en base64 : il marche en node ET en navigateur,
donc une simulation Rapier est testable avec `node --test`).

## Décider : pur ou Rapier ?
| Besoin | Réponse |
|---|---|
| Mouvement, orbites, gravité de planète, tir, rebond simple, temps de vol | **`src/sim/` en pur** (Euler/semi-implicite + `Vector3`) : testable, déterministe, pas d'asynchrone |
| Corps rigides avec collisions complexes, empilements, articulations, CCD, raycasts dans un décor | **Rapier** |
| Décor statique seul (sol, murs) + quelques objets | Rapier (trimesh pour le statique) |
| Une seule règle de jeu (« je touche le sol, je m'arrête ») | pur : une hauteur analytique ou un `castRay` maison |

La logique de JEUX (dégâts, but, scoring) n'est jamais dans Rapier : Rapier rend des positions et des vitesses,
le jeu décide. Tout ce qui est dans `src/sim/` reste pur : pas de DOM, pas de scène three.

## Initialiser Rapier (le piège n°1 : `init()` est ASYNCHRONE)
Import via l'importmap de `game/index.html` (`rapier` → `/vendor/rapier/dist/rapier.mjs`) ; jamais de chemin relatif.
```js
import RAPIER from "rapier";

/** @returns {Promise<RAPIER.World>} */
export async function createWorld(gravity = { x: 0, y: -9.81, z: 0 }) {
  await RAPIER.init(); // OBLIGATOIRE une fois, avant tout `new RAPIER.World` ; idempotent
  const world = new RAPIER.World(gravity);
  world.timestep = 1 / 60; // même pas que la simulation (FixedStepper)
  return world;
}
```
`main.js` attend la promesse avant de créer le monde (le module d'intégration expose `createWorld` et l'`await`
dans `boot()`). En node (tests), `import RAPIER from "rapier"` ne résout PAS : les tests de physique passent par
une factory injectée, ou testent la couche PURE au-dessus (recommandé).

## Recette vérifiée (a tourné sous node) — corps statique + balle dynamique
```js
import RAPIER from "@dimforge/rapier3d-compat"; // en jeu : import RAPIER from "rapier"
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 60;

// Sol : corps FIXE (masse infinie), boîte de demi-taille (20, 0.5, 20), surface à y = 0.5
const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 0));
world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20), ground);

// Balle dynamique de rayon 0.5 lâchée à y = 5
const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 5, 0));
world.createCollider(
  RAPIER.ColliderDesc.ball(0.5).setRestitution(0.5).setFriction(0.8),
  ball,
);

for (let i = 0; i < 180; i++) world.step(); // 3 s à 60 Hz
const t = ball.translation(); // { x, y, z } : la balle repose à y = 1 (rayon 0.5 + surface 0.5)
world.free(); // libère le WASM : TOUJOURS à la fin (dispose GPU-équivalent)
```
Constaté : après 180 pas, `y ≈ 1.000`. Un `RigidBodyDesc` se configure en chaînant
(`.setTranslation(x, y, z)`, `.setLinvel(x, y, z)`, `.setGravityScale(s)`, `.setLinearDamping(d)`,
`.setAngularDamping(d)`) ; un `ColliderDesc` aussi (`.setTranslation`, `.setRotation`, `.setDensity`,
`.setSensor(true)`, `.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)`).

## Intégration au pas fixe (contrat)
```js
// src/sim/physics.js — logique pure : on APPELLE world.step() dans le pas de simulation, jamais dans le rendu.
/**
 * @param {RAPIER.World} world
 * @param {number} step durée du pas (secondes), déjà fixée par FixedStepper
 */
export function physicsStep(world, step) {
  world.timestep = step;
  world.step();
  // puis : pour chaque corps, recopier translation()/rotation() dans l'état du jeu (sim/)
}
```
- Un `world.step()` par pas de simulation (`FixedStepper`) : la physique reste reproductible et testable.
- Corps KINÉMATIQUES pilotés par le jeu (`RigidBodyDesc.kinematicPositionBased()`) : écrire SA VITESSE
  (`setNextKinematicTranslation`/`setLinvel`) ou sa position, jamais les deux — et jamais la position d'un corps
  DYNAMIQUE chaque image (utiliser `applyImpulse(impulse, true)` / `applyTorqueImpulse` / des forces).
- Un corps immobile **s'endort** : une impulsion, une collision ou `wakeUp = true` le réveille. Corps « dans le
  vide » : `setLinearDamping(0)` et `setGravityScale(0)` (Rapier n'amortit PAS par défaut — contrairement à Godot).
- Objets rapides et fins (projectiles) : `body.enableCcd(true)` (anti-tunneling).
- Gravité de planète (pas de gravité ponctuelle intégrée) : force radiale à chaque pas, en pur :
  ```js
  const toCenter = center.clone().sub(bodyPos); // Vector3 three
  const force = toCenter.normalize().multiplyScalar((mu * body.mass) / Math.max(toCenter.lengthSq(), 1));
  body.applyImpulse({ x: force.x * step, y: force.y * step, z: force.z * step }, true);
  ```

## Groupes de collision (pas de « couches/masques » Godot)
Interaction groups = 32 bits : 16 bits d'appartenance (haut) + 16 bits de filtre (bas). Constantes dans `src/core/` :
```js
/** Couches de collision du jeu (bits d'appartenance). */
export const LAYER_WORLD = 0x0001;
export const LAYER_PLAYER = 0x0002;
export const LAYER_PROPS = 0x0004;

/** @param {number} membership @param {number} filter */
export const groups = (membership, filter) => ((membership << 16) | filter) >>> 0;

// La SOLIDE (joueur) collide avec le monde et les props :
desc.setCollisionGroups(groups(LAYER_PLAYER, LAYER_WORLD | LAYER_PROPS));
```
Détecter un type de collision : `RAPIER.ActiveEvents.COLLISION_EVENTS` sur le collider +
`new RAPIER.EventQueue()` passé à `world.step(eventQueue)`, puis
`eventQueue.drainCollisionEvents((h1, h2, started) => { … })` (les handles se résolvent par
`world.getRigidBody(handle)` / `world.getCollider(handle)`).

## Rayons (tirs, vue, « est-ce que je vois l'ennemi ? »)
```js
const ray = new RAPIER.Ray({ x: from.x, y: from.y, z: from.z }, { x: dir.x, y: dir.y, z: dir.z });
const hit = world.castRay(ray, maxToi, true /* solid */);
// null si rien ; sinon hit.timeOfImpact (distance le long du rayon), hit.collider, …
```
`world.castRay` s'appelle entre deux `step()` (le décor est à jour) ; pour filtrer par groupe :
`filterGroups` (5ᵉ paramètre, cf. `castRay(ray, maxToi, solid, filterFlags, filterGroups)` des typedefs).
Traversée de décor (trimesh) : OK pour du statique ; un trimesh sur un corps DYNAMIQUE est à éviter
(primitives ou convexe : `RAPIER.ColliderDesc.convexHull(Float32Array)`).

## Pièges
- `RAPIER.init()` oublié → « using uninitialized wasm memory » : toujours `await` avant de créer un World.
- `world.free()` : libère le WASM ; créer un SECOND world sans refaire `init()` marche (init est idempotent).
- Unités : mètres, kilogrammes, secondes — comme le reste du jeu. Une masse à 0 ou une densité à 0 donnent un
  corps immobile étrange ; `ColliderDesc` sans densité = 1.0.
- `translation()` rend un objet `{x, y, z}` NOUVEAU à chaque appel : le copier (`Vector3.copy`), pas le retenir.
- Grandes distances (> quelques km de l'origine) : précision float → origine flottante (recentrer le monde autour
  du joueur), comme dans tout moteur 32 bits.
- Pas de « physique de characterizeur » intégrée (pas de `move_and_slide`) : vitesse + `castRay`/shape-cast
  (`world.castShape(...)`) à la main dans `src/sim/`, ou corps kinématique + détection par groupes.
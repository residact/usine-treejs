---
titre: IA de jeu en JS pur — steering (seek/arrive/wander/flee), machines à états, arbres de comportement, A*
description: Pour toute IA d'ennemi ou de PNJ — comportements de déplacement PURS testables node --test (seek, arrive, fuite, errance), machine à états finie à événements, arbre de comportement minimal (séquence, sélecteur, condition), pathfinding A* sur grille ; intégration au pas fixe, évitement, déterminisme.
fichiers: ["game/src/ai/**", "game/tests/unit/**"]
mots: [IA, steering, seek, arrive, wander, flee, FSM, "machine à états", "arbre de comportement", "behavior tree", A*, pathfinding, navmesh, PNJ, ennemi]
---
Vérifié avec la pile de l'usine : TOUT le code de ce skill a tourné sous `node --test` (8 tests : déterminisme,
bornes de vitesse, reprise RUNNING, gardes de transitions, contour de mur) et passe `tsc --checkJs` strict.
Pas de Recast ni de LimboAI ici : il n'existe pas de navmesh moteur. L'IA est du JS PUR dans `src/ai/`
(mêmes règles que `src/sim/` : ni DOM, ni scène, testable), elle tourne dans le PAS FIXE, et la vue ne fait que
recopier position et orientation.

## Architecture imposée
1. **`src/ai/<domaine>.js` : la décision, PURE.** Steering, FSM, arbre, A* : des fonctions et classes sans DOM ni
   three rendu (elles peuvent importer `Vector3`). Testées `node --test` avec les exemples chiffrés du ticket.
2. **`src/ai/<agent>.js` : l'agent.** Un `AgentAI` par entité : lit son état (vie, distance à la cible), fait
   décider la FSM/l'arbre, applique un steering, émet des événements (`events.emit`) ; tourne dans le pas fixe.
3. **La vue (`entities/`) ne décide rien** : elle recopie la transform de l'agent, comme toute vue (skill `three-js`).

## 1. Steering : des vitesses désirées (vérifié)
Chaque fonction rend une VITESSE (m/s) ; l'agent l'applique (`velocity.lerp(desired, …)` ou directe) dans son pas.
```js
import * as THREE from "three";

/**
 * Vitesse désirée pour ALLER VERS `target` (seek) : direction normalisée × vitesse max.
 * @param {THREE.Vector3} position @param {THREE.Vector3} target
 * @param {number} speed m/s @param {THREE.Vector3} [out] réutilisé (aucune allocation par frame)
 * @returns {THREE.Vector3}
 */
export function seekVelocity(position, target, speed, out = new THREE.Vector3()) {
  out.copy(target).sub(position);
  if (out.lengthSq() === 0) return out.set(0, 0, 0);
  return out.setLength(speed);
}

/**
 * Vitesse pour ARRIVER sur `target` : plein speed loin, ralentissement linéaire sous `slowRadius`,
 * nulle sous `stopRadius`.
 */
export function arriveVelocity(position, target, speed, slowRadius, stopRadius, out = new THREE.Vector3()) {
  out.copy(target).sub(position);
  const distance = out.length();
  if (distance <= stopRadius) return out.set(0, 0, 0);
  const scaled = distance >= slowRadius ? speed : (speed * distance) / slowRadius;
  return out.setLength(scaled);
}

/** Vitesse de FUITES : seek inversé (loin de la menace), plein speed. */
export function fleeVelocity(position, threat, speed, out = new THREE.Vector3()) {
  out.copy(position).sub(threat);
  if (out.lengthSq() === 0) return out.set(0, 0, 0);
  return out.setLength(speed);
}

/**
 * Vitesse ERRATIQUE (wander) : un cercle virtuel placé DEVANT l'agent, un point tiré sur ce cercle dont
 * l'angle dérive lentement. `rng` injecté et semé (Math.random interdit) ; `angle` est rendu, pas muté.
 * @param {THREE.Vector3} position @param {THREE.Vector3} heading direction du déplacement (XZ)
 * @param {number} speed @param {number} circleRadius rayon du cercle (m) @param {number} circleDistance devant (m)
 * @param {number} angle angle courant (radians) @param {() => number} rng [0,1) déterministe
 * @param {number} drift rotation de l'angle (radians/s) @param {number} dt pas (s)
 * @param {THREE.Vector3} [out]
 * @returns {{ velocity: THREE.Vector3, angle: number }}
 */
export function wanderVelocity(position, heading, speed, circleRadius, circleDistance, angle, rng, drift, dt, out = new THREE.Vector3()) {
  const nextAngle = angle + (rng() * 2 - 1) * drift * dt;
  const length = Math.hypot(heading.x, heading.z) || 1;
  const forwardX = heading.x / length;
  const forwardZ = heading.z / length;
  const sideX = -forwardZ;
  const sideZ = forwardX;
  const along = circleDistance + Math.sin(nextAngle) * circleRadius;
  const lateral = Math.cos(nextAngle) * circleRadius;
  out.set(
    position.x + forwardX * along + sideX * lateral,
    position.y,
    position.z + forwardZ * along + sideZ * lateral,
  );
  return { velocity: seekVelocity(position, out, speed), angle: nextAngle };
}
```
Valeurs (speed, slowRadius, circleRadius, drift…) : `src/core/cfg.js`. Tests vérifiés : seek = direction × speed ;
arrive linéaire dans `slowRadius` et nul à `stopRadius` ; flee = −seek ; wander : la vitesse ne dépasse JAMAIS
speed sur 120 pas avec un rng semé, et deux agents même graine = mêmes valeurs.

## 2. Machine à états finie (vérifié)
Peu d'états nets (patrouille / poursuite / fuite), transitions par ÉVÉNEMENT avec garde optionnelle :
```js
/**
 * Machine à états finie : états nommés (chaînes), transitions par événement (dispatch), garde optionnelle.
 */
export class StateMachine {
  /** @param {string} initial */
  constructor(initial) {
    /** @type {Map<string, {enter?: (payload?: any) => void, update?: (dt: number, payload?: any) => void, exit?: () => void}>} */
    this._states = new Map();
    /** @type {Map<string, {from: string, to: string, guard?: (payload?: any) => boolean}[]>} */
    this._transitions = new Map();
    /** @type {string | null} */
    this.current = null;
    this._initial = initial;
  }

  /** @param {string} name @param {{enter?: (p?: any) => void, update?: (dt: number, p?: any) => void, exit?: () => void}} state */
  add(name, state) {
    this._states.set(name, state);
  }

  /** Transition déclenchée par un événement ; `from: "*"` = depuis n'importe quel état. */
  on(event, from, to, guard) {
    const list = this._transitions.get(event) ?? [];
    list.push({ from, to, guard });
    this._transitions.set(event, list);
  }

  /** Démarre l'état initial (enter de l'état). */
  start() {
    this.current = this._initial;
    this._states.get(this._initial)?.enter?.();
  }

  /** Déclenche un événement : première transition dont la garde passe (exit courant, enter cible). */
  dispatch(event, payload) {
    if (this.current === null) return false;
    for (const t of this._transitions.get(event) ?? []) {
      if (t.from !== "*" && t.from !== this.current) continue;
      if (t.guard && !t.guard(payload)) continue;
      this._states.get(this.current)?.exit?.();
      this.current = t.to;
      this._states.get(t.to)?.enter?.(payload);
      return true;
    }
    return false;
  }

  /** Appelle l'update de l'état courant (pas fixe). */
  update(dt, payload) {
    if (this.current === null) return;
    this._states.get(this.current)?.update?.(dt, payload);
  }
}
```
Usage : `fsm.on("see_enemy", "patrol", "chase")`, `fsm.on("lost", "*", "patrol", (p) => p.distance > 30)` ;
l'agent émet ses événements (`dispatch("see_enemy", { distance })`). Test vérifié : garde refusée → `false`,
état inchangé ; journal d'`enter`/`exit` dans l'ordre.

## 3. Arbre de comportement minimal (vérifié)
Décisions composées (patrouille → cherche → attaque → fuit). Une tâche est `(dt, ctx) => Status` ;
`RUNNING` = rejouée au prochain tick, à CETTE position dans l'arbre (reprise, pas recommencement) :
```js
/** Statuts d'une tâche. */
export const Status = Object.freeze({ SUCCESS: "success", FAILURE: "failure", RUNNING: "running" });

/**
 * Une tâche d'arbre : `(dt, ctx) => Status` (ctx = le « blackboard » : état de l'agent, cibles…).
 * @typedef {(dt: number, ctx: any) => string} Task
 */

/** Séquence : toutes les tâches à la suite ; premier FAILURE arrête, RUNNING reprend À CELLE-LÀ. */
export function sequence(...tasks) {
  /** @type {number} */
  let running = 0;
  return (dt, ctx) => {
    for (let i = running; i < tasks.length; i += 1) {
      const status = tasks[i](dt, ctx);
      if (status === Status.RUNNING) { running = i; return status; }
      if (status === Status.FAILURE) { running = 0; return status; }
    }
    running = 0;
    return Status.SUCCESS;
  };
}

/** Sélecteur : premier SUCCESS gagne ; FAILURE passe à la suivante ; RUNNING reprend À CELLE-LÀ. */
export function selector(...tasks) {
  /** @type {number} */
  let running = 0;
  return (dt, ctx) => {
    for (let i = running; i < tasks.length; i += 1) {
      const status = tasks[i](dt, ctx);
      if (status === Status.RUNNING) { running = i; return status; }
      if (status === Status.SUCCESS) { running = 0; return status; }
    }
    running = 0;
    return Status.FAILURE;
  };
}

/** Condition lue dans le contexte (blackboard). */
export function condition(predicate) {
  return (_dt, ctx) => (predicate(ctx) ? Status.SUCCESS : Status.FAILURE);
}
```
Arbre typique (patrouille errante, chase si ennemi à moins de 20 m, fuite si vie basse) :
```js
/** @type {Task} */
const brain = selector(
  sequence(condition((ctx) => ctx.hp < ctx.hpFlee), fleeTask),
  sequence(condition((ctx) => ctx.enemyDistance < ctx.sightRange), chaseTask),
  wanderTask,
);
// Chaque pas fixe : brain(Cfg.Sim.STEP_SECONDS, agent.ctx) ; les tâches appellent le steering (§1).
```
Tests vérifiés : séquence qui RUNNING deux fois puis SUCCESS → les tâches ont joué dans l'ordre, la reprise
continue à la BONNE tâche ; sélecteur : condition vraie → SUCCESS, fausse → passage à la suivante puis FAILURE.

## 4. Pathfinding : A* sur grille (vérifié)
Pas de navmesh : une grille (le terrain échantillonné, une carte), `walkable(ix, iz)`, 8 directions, heuristique
octile. `findPath` rend les cases du début à la fin (début inclus, fin exclue) ou `null` :
```js
/**
 * A* sur une grille : 8 directions, heuristique octile, garde-fou d'itérations.
 * @param {[number, number]} start [ix, iz] @param {[number, number]} goal [ix, iz]
 * @param {(ix: number, iz: number) => boolean} walkable
 * @param {number} [maxIterations]
 * @returns {[number, number][] | null}
 */
export function findPath(start, goal, walkable, maxIterations = 20000) {
  /** @param {number} ix @param {number} iz */
  const key = (ix, iz) => `${ix},${iz}`;
  /** @type {Map<string, [number, number]>} */
  const cameFrom = new Map();
  /** @type {Map<string, number>} */
  const costSoFar = new Map([[key(start[0], start[1]), 0]]);
  /** @type {{ix: number, iz: number, cost: number}[]} */
  const open = [{ ix: start[0], iz: start[1], cost: 0 }];
  /** @param {number} ax @param {number} az @param {number} bx @param {number} bz */
  const octile = (ax, az, bx, bz) => {
    const dx = Math.abs(ax - bx);
    const dz = Math.abs(az - bz);
    return Math.max(dx, dz) + 0.41421356 * Math.min(dx, dz);
  };
  const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let iterations = 0;
  while (open.length > 0 && iterations < maxIterations) {
    iterations += 1;
    let best = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].cost < open[best].cost) best = i;
    }
    const current = open.splice(best, 1)[0];
    if (!current) break;
    const { ix: cx, iz: cz } = current;
    if (cx === goal[0] && cz === goal[1]) {
      /** @type {[number, number][]} */
      const path = [[cx, cz]];
      let k = key(cx, cz);
      while (cameFrom.has(k)) {
        const parent = /** @type {[number, number]} */ (cameFrom.get(k));
        path.unshift(parent);
        k = key(parent[0], parent[1]);
      }
      return path;
    }
    for (const [dx, dz] of neighbors) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!walkable(nx, nz)) continue;
      const step = dx !== 0 && dz !== 0 ? 1.41421356 : 1;
      const next = costSoFar.get(key(cx, cz)) ?? Infinity;
      const tentative = next + step;
      const known = costSoFar.get(key(nx, nz));
      if (known !== undefined && tentative >= known) continue;
      costSoFar.set(key(nx, nz), tentative);
      cameFrom.set(key(nx, nz), [cx, cz]);
      open.push({ ix: nx, iz: nz, cost: tentative + octile(nx, nz, goal[0], goal[1]) });
    }
  }
  return null;
}
```
Test vérifié : avec un mur vertical troué en z > 8, le chemin de [0,0] à [10,0] le contourne ; grille
infranchissable → `null`. Règles : chemin calculé À LA DEMANDE (changement de cible, obstacle), jamais par frame ;
l'agent suit le chemin point par point avec `arriveVelocity` ; la grille vient de `src/sim/` (hauteur, obstacles)
ou d'un JSON de niveau — pas de la scène.

## 5. Intégration (patron, pas de code unique)
```js
// src/ai/patrol_agent.js — PUR côté décision ; l'agent est piloté dans le pas fixe par un module d'intégration.
// Chaque pas : fsm.update(step, ctx) → la tâche courante rend une vitesse desired (steering §1)
//   → state.velocity.lerp(desired, Cfg.Agent.STEER_RESPONSE * step) → state.position.addScaledVector(velocity, step)
// La vue (entities/) fait : mesh.position.copy(state.position) ; mesh.lookAt(state.position + velocity)
//   (lookAt pointe le +Z vers la cible : +Z = nez, repère du jeu — skill three-js §8).
```
- Évitement : le plus simple = séparation (vitesse opposée à la plus proche voisine sous ~2 m) ; avec Rapier,
  `castRay` avant l'agent et steering de contournement (skill `physique-rapier`).
- Déterminisme : un RNG semé PAR agent, injecté (skill `tests-node`) ; les scénarios vérifient des positions
  précises (commandes de debug, skill `scenarios-captures`).
- Vision (« est-ce que je vois la cible ? ») : distance + angle de champ dans `src/ai/` (pur) ; si le décor bloque,
  un `castRay` Rapier côté intégration, résultat injecté dans le contexte.

## Pièges
- `src/ai/` est PUR comme `src/sim/` : ni `document`, ni scène, ni `renderer` — un test unitaire qui en importe
  un échoue (skill `tests-node`).
- Aucune allocation par frame dans les boucles d'agents : les steering prennent un `out` réutilisé ; pas de
  `{ x, y, z }` littéraux dans l'update (relecteur perf KO bloquant).
- Reprise d'une séquence : le tick suivant reprend À LA MÊME tâche (vérifié) — ne pas reconstruire
  l'arbre à chaque tick, le construire une fois (constantes de module ou champ de l'agent).
- `StateMachine.dispatch` avec un événement sans transition ne fait RIEN (rend false) : vérifier les noms
  d'événements avec l'architecte (`docs/architecture.md`), pas avec la mémoire.
- A* : `maxIterations` garde-fou ; une grille de 10 000×10 000 sans but reachable sature — découper ou borner.
- `wanderVelocity` rend `{ velocity, angle }` : l'angle est L'ÉTAT de l'agent, à stocker et à rendre au prochain
  appel (deux agents sans angle stocké = même errance).
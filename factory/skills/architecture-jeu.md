---
titre: Architecture d'un jeu Three.js découpé en petits tickets
description: Pour l'architecte et les tickets contrat — couches de game/src, contrats dans core/ (Cfg, EventMap, Actions, types), sens des dépendances, nommage, rédaction de docs/architecture.md et docs/plan.md, tickets de 1 à 4 fichiers.
fichiers: ["game/src/core/**", "docs/architecture.md", "docs/plan.md"]
mots: [docs/plan.md, architecture, couches, "src/core/", cfg.js, events.js, actions.js, FixedStepper, découpage]
---
But : des dizaines d'ouvriers (petits modèles) travaillent en parallèle, chacun sur 1 à 4 fichiers, sans se marcher
dessus. Tout ce qui est PARTAGÉ est écrit d'abord, une fois, dans `game/src/core/`. Les contrats ci-dessous sont ceux
du gabarit (`template/game/src/core/`) : `tsc --checkJs` strict et ESLint 10 (configuration de l'usine) passent dessus.
Le contrat technique complet : `docs/THREEJS.md` ; les pièges de code : skill `three-js`.

## Couches et sens des dépendances
```
core/      contrats : Cfg (valeurs gelées), EventMap (événements typés), Actions (entrées), types, FixedStepper
  ↑
sim/       logique PURE : classes et fonctions, AUCUN DOM, AUCUN renderer, AUCUNE scène three → tests node --test
  ↑
world/ entities/ fx/ ui/ audio/ ai/    un domaine par dossier ; lisent core/, appellent sim/
  ↑
src/*.js   modules d'intégration : relient les domaines entre eux (events, API publiques)
  ↑
main.js    n'appelle que des modules d'intégration et createGame (≤ 300 lignes)
```
- Une flèche = « peut utiliser ». Jamais l'inverse : `sim/` n'utilise ni `events` ni le DOM ; `core/` n'utilise rien.
  `sim/` peut importer les classes mathématiques de three (`Vector3`, `Quaternion`…) : elles sont pures.
- Deux domaines (`ui/` et `entities/`) ne se lisent pas : ils communiquent par `events` ou via un module d'intégration.
- Remonter une information = émettre un événement ; descendre un ordre = appeler une méthode publique typée.

## Les contrats de `core/` (fournis par le gabarit, étendus par l'architecte)
```js
// src/core/cfg.js — TOUTES les valeurs de réglage, groupées par domaine. Aucune logique, objets gelés.
/** Toutes les valeurs de réglage du jeu, groupées par domaine. Aucune logique, objets gelés. */
export const Cfg = Object.freeze({
  /** Conception §4.2 */
  Ship: Object.freeze({ MAX_SPEED_SPACE: 300, ACCELERATION: 40, HULL_MAX: 100 }),
  /** Conception §5.1 */
  Planet: Object.freeze({ RADIUS: 1000, SURFACE_GRAVITY: 9.8 }),
});
```
Usage partout : `Cfg.Ship.MAX_SPEED_SPACE`. **Une clé qui manque = ticket `contrat`** qui l'ajoute (jamais une valeur
inventée dans le fichier de l'ouvrier). Plusieurs variantes (types d'ennemis, armes) : un objet gelé PAR variante
dans `cfg.js`, ou un `*Config` lu d'un JSON — pas de classe mutable partagée.

```js
// src/core/events.js — bus typé : la communication montante (sim → monde → interface) passe par lui.
// L'architecte déclare chaque événement dans EventMap (nom → charge utile), nommés au passé :
/**
 * @typedef {{
 *   ship_destroyed: { shipId: number, where: THREE.Vector3 },
 *   score_changed: { score: number }
 * }} EventMap
 */
```
Un événement par fait de jeu qui intéresse plus d'un domaine ; un événement local reste dans sa classe.
Lecture/écriture : `events.on("ship_destroyed", fn)` (rend le désabonnement), `events.emit(...)` — voir `three-js` §5.

```js
// src/core/actions.js — le jeu ne lit JAMAIS une touche, il lit une action (KeyboardEvent.code, AZERTY/QWERTY).
// L'architecte déclare les liaisons action → codes ; les scénarios (press/hold) et les tests passent par feed().
```
Enums partagés : `src/core/types.js`, objets gelés (`export const FlightMode = Object.freeze({ SPACE: "space", … })`)
ou unions de littéraux JSDoc — JSON-sécurisable, voir `three-js` §3.

## Logique pure testable
```js
// src/sim/flight_sim.js — aucune scène, aucun DOM : testable avec node --test (skill tests-node).
export class FlightSim {
  /** @param {ShipState} state @param {THREE.Vector3} thrust @param {number} step */
  static step(state, thrust, step) {
    state.velocity.addScaledVector(thrust, Cfg.Ship.ACCELERATION * step);
    const max = Cfg.Ship.MAX_SPEED_SPACE;
    if (state.velocity.length() > max) state.velocity.setLength(max);
    state.position.addScaledVector(state.velocity, step);
  }

  /**
   * Gravité en 1/r² : 9,8 m/s² à la surface d'une planète de RADIUS mètres.
   * @param {number} distance mètres depuis le centre @returns {number} m/s²
   */
  static gravityAt(distance) {
    if (distance <= 0) return 0;
    const r = Cfg.Planet.RADIUS;
    return (Cfg.Planet.SURFACE_GRAVITY * r * r) / (distance * distance);
  }
}
```
Test : `assert.ok(Math.abs(FlightSim.gravityAt(2000) - 2.45) < 1e-6)` — les exemples chiffrés du ticket deviennent
les tests. La vue (`entities/ship_view.js`) garde un `ShipState`, appelle `FlightSim.step` dans le pas fixe, et
recopie `state.position` sur son mesh : la physique de jeu est testée sans navigateur, la vue est fine.

## Nommage
- Fichiers `snake_case.js` ; classes `PascalCase` = nom du fichier (`flight_sim.js` → `FlightSim`).
- Suffixe de rôle : `*State` (données), `*Config` (réglages multi-variantes), `*Sim` (logique pure),
  `*View`/`*Hud`/`*Body` (rendu et interface), module d'intégration sans suffixe (`src/flight.js`).
  Pas de nom nu (`Ship`, `Planet`) : réservé aux blocs de `Cfg`.
- Commandes de debug et scénarios : `snake_case`, documentées dans l'architecture (skill `scenarios-captures`).
- Repère = glTF : **Y haut, +Z avant (nez), −X droite**, mètres, secondes, radians dans le code (degrés seulement
  dans `Cfg`, convertis par `THREE.MathUtils.degToRad`).
- ESLint du jeu : `eqeqeq`, `prefer-const`, `no-var`, 120 colonnes, 300 lignes par fichier ; paramètres inutilisés préfixés `_`.

## `docs/architecture.md` (plan à suivre, écrit AVANT le code)
```markdown
# Architecture de <jeu>
## Vue d'ensemble        (5 lignes : boucle de jeu, modules d'intégration, ce qui tourne à chaque pas)
## Couches et dossiers   (le schéma ci-dessus, adapté ; qui a le droit d'utiliser quoi)
## Contrats              (fichier → rôle → membres publics, signatures JSDoc complètes)
| Fichier | Contenu |
| game/src/core/cfg.js | Cfg.Ship (MAX_SPEED_SPACE…), Cfg.Planet (…) |
| game/src/core/events.js | ship_destroyed({ shipId, where }), score_changed({ score })… |
## Configuration         (chaque clé Cfg : valeur, unité, source dans la conception)
## Scènes et rendu       (qui instancie quoi : modules d'intégration, lumières, caméra, HUD DOM)
## Entrées               (actions déclarées et leurs codes KeyboardEvent)
## Debug et scénarios    (commandes de debug enregistrées, scénarios standard et ce qu'ils prouvent)
## Conventions propres au jeu, décisions « (choix de l'architecte) »
```

## `docs/plan.md` (découpage proposé au superviseur)
```markdown
## Jalon 1 — <nom> (critère de sortie : …)
| # | Titre | Type | Fichiers | Dépend de | Skill |
| 1 | Clés Cfg du vol | contrat | game/src/core/cfg.js, game/tests/unit/cfg.test.js | — | three-js |
| 2 | Vol pur | code | game/src/sim/flight_sim.js, game/tests/unit/flight_sim.test.js | 1 | tests-node |
| 3 | Vue du vaisseau | code | game/src/entities/ship_view.js | 1, 2 | three-js |
| 4 | Vol dans le jeu + scénario | integration | game/src/flight.js, game/scenarios/vol.json | 3 | scenarios-captures |
```
Règles du découpage :
1. Contrats d'abord : tout fichier lu par deux tickets est créé (même en stub typé) par un ticket `contrat` antérieur.
2. 1 à 4 fichiers par ticket, test compris ; deux tickets parallèles ne partagent AUCUN fichier.
   `cfg.js` et `events.js` sont des goulets : regrouper leurs ajouts dans un ticket `contrat` par jalon.
3. Un fichier ≤ 300 lignes : prévoir la découpe dès le plan (une `*Sim` par sous-problème).
4. Chaque ticket a des exemples chiffrés testables ; chaque ticket visuel a un scénario de capture.
5. L'intégration (main.js, index.html, hooks de debug) est faite par des tickets `integration`/`contrat` explicites.

## Stubs de contrat
Un contrat déclare la signature exacte (JSDoc complet) et renvoie une valeur neutre :
```js
/**
 * Gravité en 1/r².
 * @param {number} distance
 * @returns {number}
 */
export function gravityAt(distance) {
  return 0; // stub : le ticket code le implementera
}
```
Le paramètre inutilisé d'un stub : le nommer comme le contrat et le préfixer `_` (`@param` garde le nom du contrat) :
l'ESLint du jeu (`argsIgnorePattern: "^_"`) l'exige. Un test vérifie que le membre existe et rend la valeur neutre.

## Skills du jeu
Si un patron revient souvent (ajouter un ennemi, une arme, un lieu), l'architecte écrit un skill de projet
`skills/<nom>.md` (en-tête YAML `titre`, `description`, `fichiers`, `mots`) : recette complète et VÉRIFIÉE
(tsc, ESLint, `node --test`, capture headless). Un skill faux coûte plus cher qu'aucun skill.
---
titre: Three.js r187 en ES2023 + JSDoc typé (tsc et ESLint = erreurs)
description: À lire avant d'écrire ou de corriger tout fichier game/src/**/*.js — conventions du contrat (docs/THREEJS.md §2), JSDoc qui passe tsc --checkJs strict, pièges qui font échouer les contrôles, squelette de classe, cfg gelé, bus d'événements, boucle à pas fixe, noms interdits de r187.
fichiers: ["game/src/**/*.js", "game/tests/**/*.js"]
mots: [JSDoc, ES modules, tsc, checkJs, ESLint, "three/addons", Timer, dispose, ColorManagement, FixedStepper, cfg.js, events.js]
---
Toutes les règles ci-dessous ont été vérifiées avec la pile de l'usine : `tsc --checkJs` strict contre
`@types/three@0.187.0`, ESLint 10 (flat config du jeu), et exécution réelle (Node et Chromium headless).
`tools/check.sh` refuse un fichier dont les types ou le lint échouent : c'est l'équivalent du « avertissements = erreurs » Godot.

## 1. Ce qui fait échouer les contrôles (messages réels)
| Code fautif | Message | Correction |
|---|---|---|
| `function step(state, dt)` sans JSDoc | `Parameter 'state' implicitly has an 'any' type` (tsc) | `@param {ShipState} state` + `@param {number} dt` |
| `/** @returns {void} */` absent sur une méthode publique | idem sur le retour | documenter le type rendu (`{number}`, `{boolean}`, `{void}`…) |
| `new THREE.Clock()` | tsc signale `@deprecated Please use THREE.Timer instead` ; `tools/check.sh` (étape « noms obsolètes ») refuse | `new THREE.Timer()` (§6) |
| `import { X } from "three/examples/jsm/…"` | chemin interdit par le contrat | `"three/addons/…"` (importmap de `game/index.html`) |
| `tex.encoding = THREE.sRGBEncoding` | `Property 'encoding' does not exist` (supprimé en r152) | `tex.colorSpace = THREE.SRGBColorSpace` |
| `renderer.outputEncoding = …` | idem, supprimé | `renderer.outputColorSpace = THREE.SRGBColorSpace` (défaut, ne pas changer) |
| `mergeBufferGeometries([…])` | n'existe plus | `mergeGeometries` de `three/addons/utils/BufferGeometryUtils.js` |
| variable/paramètre jamais lu | ESLint `no-unused-vars` | le lire, le supprimer, ou le préfixer `_` |
| `const x = 1` réassigné | ESLint `no-const-assign` / `prefer-const` absent | `let x = …` ou `const` |
| `a == 1` | ESLint `eqeqeq` | `===` (ou `!==`) |
| fonction > 60 lignes, fichier > 300 lignes, ligne > 120 colonnes | ESLint du jeu | découper (le ticket est trop gros → le dire dans `rapport`) |
| `var` | ESLint `no-var` | `const` / `let` |
| nom court hors boucle (`i`, `x`), `p1`, `tmp2` | ESLint du jeu (noms) | nom parlant : `deltaSeconds`, `toTarget`, `index` |

Les erreurs de **logique à l'exécution** (mauvaise valeur, événement émis avec la mauvaise charge) ne sont PAS vues
par tsc ni ESLint : seuls les tests `node --test` et les scénarios les attrapent.

## 2. Conventions de module (contrat, docs/THREEJS.md §2)
- ES2023, **modules natifs**, pas de bundler : un fichier = un `export` nominal, imports en tête, chemins RELATIFS avec
  extension (`./core/cfg.js`, `three`, `three/addons/…`). `rapier` vient de l'importmap (skill `physique-rapier`).
- Fichiers `snake_case.js` ; classes `PascalCase` ; fonctions et variables `camelCase` ; constantes `UPPER_SNAKE_CASE` ;
  2 espaces, point-virgule, guillemets doubles.
- **Aucune valeur de réglage en dur** : tout vient de `src/core/cfg.js` (§4). Les constantes mathématiques (0, 1, 2,
  `Math.PI`, 0.5) sont permises.
- Couches (jamais l'inverse) : `core/` ← `sim/` ← `world/ entities/ fx/ ui/ audio/ ai/` ← modules d'intégration
  `src/*.js` ← `main.js`. `sim/` est PUR : ni DOM, ni `renderer`, ni scène three ; il peut importer les classes
  mathématiques de three (`Vector3`, `Quaternion`…) — skill `architecture-jeu`.
- Pas de variables globales, sauf `window.__game` (publié par `main.js` pour le pilotage de l'usine).
- Repère du jeu = glTF : **Y haut, +Z avant (nez), −X droite**, mètres, radians (degrés seulement dans la conception,
  convertis par `THREE.MathUtils.degToRad`).
- Un fichier ≤ 300 lignes ; commentaires en français, une ligne par idée, PAS de commentaire qui paraphrase le code.

## 3. JSDoc : le typage qui passe tsc
Chaque fonction et méthode PUBLIQUE est documentée ; les types des données partagées sont des `@typedef`.
```js
import * as THREE from "three";

/**
 * Données d'un vaisseau : partagées entre sim/ (logique) et entities/ (rendu). Aucune logique ici.
 * @typedef {{
 *   position: THREE.Vector3,
 *   velocity: THREE.Vector3,
 *   hull: number,
 *   mode: "space" | "atmosphere" | "landed"
 * }} ShipState
 */

/**
 * Logique pure du vol : aucun DOM, aucune scène, testable avec node --test.
 */
export class FlightSim {
  /**
   * @param {ShipState} state
   * @param {THREE.Vector3} thrust accélération en m/s²
   * @param {number} step durée du pas (secondes)
   */
  static step(state, thrust, step) {
    state.velocity.addScaledVector(thrust, step);
    const max = Cfg.Ship.MAX_SPEED_SPACE;
    if (state.velocity.length() > max) state.velocity.setLength(max);
    state.position.addScaledVector(state.velocity, step);
  }

  /**
   * Gravité en 1/r² (loi de Newton) : 9,8 m/s² à la surface d'une planète de RADIUS mètres.
   * @param {number} distance mètres depuis le centre
   * @returns {number} m/s²
   */
  static gravityAt(distance) {
    if (distance <= 0) return 0;
    const r = Cfg.Planet.RADIUS;
    return (Cfg.Planet.SURFACE_GRAVITY * r * r) / (distance * distance);
  }
}
```
- Types three exacts : `THREE.Vector3`, `THREE.Quaternion`, `THREE.Color`, `THREE.Mesh`, `THREE.Group`…
  Inventer un type = erreur tsc ; en doute, `three_api` fait foi.
- Union de littéraux pour les énumérations : `@typedef {"space" | "atmosphere"} FlightMode` (mieux qu'un `enum` :
  JSON-sécurisable). Les enums partagés du jeu vivent dans `src/core/types.js` sous forme d'objets gelés.
- Paramètre inutilisé d'un stub de contrat : le nommer exactement comme le contrat (ESLint peut l'exiger préfixé `_` :
  suivre la config du jeu, et le garder nommément dans la signature documentée).
- `@type {Map<string, Command>}` sur un champ de classe dans le constructeur ; `@template` pour le générique.

## 4. `src/core/cfg.js` : la source unique des réglages
```js
/** Toutes les valeurs de réglage du jeu, groupées par domaine. Aucune logique, objets gelés. */
export const Cfg = Object.freeze({
  /** Conception §4.2 */
  Ship: Object.freeze({ MAX_SPEED_SPACE: 300, ACCELERATION: 40, HULL_MAX: 100 }),
  /** Conception §5.1 */
  Planet: Object.freeze({ RADIUS: 1000, SURFACE_GRAVITY: 9.8 }),
});
```
Usage partout : `Cfg.Ship.MAX_SPEED_SPACE`. Une clé qui manque → ticket `contrat` qui l'ajoute (jamais une valeur
inventée dans son fichier). Plusieurs variantes (types d'ennemis, armes) : un objet gelé PAR variante dans `cfg.js`,
ou un `*Config` lu d'un JSON — pas de classe mutable partagée.

## 5. Bus d'événements, actions, boucle (fournis par le gabarit)
`src/core/events.js` fournit `events` (`EventBus`) : l'architecte déclare chaque événement dans le `@typedef EventMap`
(nom → charge utile), puis :
```js
const off = events.on("ship_destroyed", ({ shipId, where }) => hud.showExplosion(where));
off(); // se désabonner (fin de partie, tests)
events.emit("ship_destroyed", { shipId: 2, where: new THREE.Vector3(1, 0, 0) });
```
`src/core/actions.js` fournit `Actions` : le jeu ne lit JAMAIS une touche, il lit une action
(`actions.isDown("thrust")`, `actions.pressed("fire")`) ; les scénarios et le crochet de debug passent par
`actions.feed(action, pressed)` comme une vraie touche (`setActionSink`). Les liaisons touches → actions
(`KeyboardEvent.code`, physique AZERTY/QWERTY) sont déclarées par l'architecte.
`src/core/loop.js` fournit `FixedStepper` : la simulation avance par pas constants (§6).

## 6. Temps : pas fixe + rendu interpolé (vérifié)
```js
import * as THREE from "three";
import { FixedStepper } from "./core/loop.js";

const SIM_STEP = 1 / 60;

export function startLoop(game) {
  const timer = new THREE.Timer();
  timer.connect(document); // évite un énorme getDelta() après un onglet en arrière-plan
  const stepper = new FixedStepper(SIM_STEP);
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    const { alpha } = stepper.advance(timer.getDelta(), SIM_STEP => game.simStep(SIM_STEP));
    game.render(alpha); // alpha = fraction de pas restante, pour interpoler le rendu
  });
}
```
- `THREE.Timer` et JAMAIS `THREE.Clock` (déprécié, interdit par `tools/check.sh`). `update(timestamp)` une fois par
  image, AVANT `getDelta()` / `getElapsed()`. `timer.dispose()` à la fin.
- La logique de jeu va dans le pas fixe (`simStep`, testable), jamais dans le rendu ; le rendu n'interpole QUE
  l'affichage (positions), jamais la physique.

## 7. Squelette de classe de rendu (dispose GPU, vérifié)
```js
import * as THREE from "three";

/** Vue 3D d'un vaisseau : lit un ShipState (sim/), publie sa transform, se détruit proprement. */
export class ShipView {
  /** @param {ShipState} state @param {THREE.Scene} scene */
  constructor(state, scene) {
    this._state = state;
    /** @type {THREE.Mesh} */
    this._mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.5, 2, 8), // remplacé par le .glb du ticket asset
      new THREE.MeshStandardMaterial({ color: 0x4fa3ff, roughness: 0.5 }),
    );
    this._mesh.name = "ShipView";
    scene.add(this._mesh);
  }

  /** Recopie l'état simulé sur la scène (appelé par le module d'intégration, pas par la vue elle-même). */
  sync() {
    this._mesh.position.copy(this._state.position);
  }

  /** Libère TOUTES les ressources GPU créées (contrat : renderer.info.memory doit revenir à 0). */
  dispose() {
    this._mesh.removeFromParent();
    this._mesh.geometry.dispose();
    /** @type {THREE.MeshStandardMaterial} */ (this._mesh.material).dispose();
  }
}
```
Règles GPU : tout `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget` créé est `dispose()` à la fin ;
`tools/smoke.sh` vérifie qu'après déstruction il ne reste rien. Un matériau partagé entre plusieurs meshes ne se
détruit qu'UNE fois (le dernier) — préférer un matériau par vue, ou un registre partagé dans `world/`.

## 8. Pièges three r187 (constatés ou documentés)
- **Matériaux et géométries partagées** : `new THREE.Mesh(sharedGeometry, sharedMaterial)` est normal ; mais
  déduire le shared depuis UN mesh = fuite. Le smoke test le détecte (`renderer.info.memory.geometries`).
- **Attributs modifiés CPU** : après écriture dans `geometry.attributes.position.array`, poser
  `geometry.attributes.position.needsUpdate = true` (sinon le GPU garde l'ancienne donnée).
- **`Object3D.lookAt`** fait pointer le +Z de l'objet vers la cible (repère du jeu : +Z = nez). Pour un modèle
  orienté autre façon, tourner d'un quart de tour d'abord.
- **Espaces** : `position` est LOCALE au parent ; `getWorldPosition(target)` rend la monde. Ne jamais lire
  `position` d'un enfant pour une distance monde.
- **Scène** : `scene.add(a, b)` accepte plusieurs ; `removeFromParent()` retire ; un objet retiré n'est pas détruit
  (dispose GPU séparé, §7).
- **Couleurs** : `ColorManagement` actif par défaut. Une couleur « visuelle » s'écrit en hexa sRGB
  (`0x4fa3ff`) ; texture de couleur → `SRGBColorSpace`, texture de données (normal, rugosité) → `NoColorSpace`
  (défaut). Skill `material-maker`.
- **Noms interdits** (étape « noms obsolètes » de `tools/check.sh`, liste du contrat) : `Geometry`, `Face3`,
  `sRGBEncoding`, `outputEncoding`, `texture.encoding`, `THREE.Math`, `Clock`, `useLegacyLights`,
  `mergeBufferGeometries`, `WebGLMultipleRenderTargets`, `THREE.LinearEncoding`, `physicallyCorrectLights`,
  `renderer.gammaFactor`, import `three/examples/jsm/…`.
- Avant tout nom douteux : `three_api` (indexé depuis `@types/three` 0.187.0), jamais la mémoire. Les skills Godot
  (Recast, LimboAI, Voxel, Jolt, Terrain3D, Effekseer, .tscn) N'EXISTENT PAS ici : ce sont des concepts équivalents
  (skills `terrain-procedural`, `ia-navigation`, `physique-rapier`, `particules-three`).

## 9. Écrire un module d'intégration (`src/<domaine>.js`)
Il relie les domaines entre eux (jamais l'inverse) : instancie les vues, branche `sim/` sur le pas fixe, abonne les
événements, enregistre les commandes de debug (skill `scenarios-captures`). Reste ≤ 300 lignes ; `main.js`
n'appelle que des modules d'intégration et `createGame`.
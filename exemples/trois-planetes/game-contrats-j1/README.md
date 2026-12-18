# Contrats J1 — « Trois Planètes » version Three.js

Ce dossier est un **document de référence pour l'architecte**, pas du code de production : ce sont les signatures,
les JSDoc et les valeurs par défaut posés par le ticket `contrat` J1-01, transposés des contrats Godot du même jalon
(`docs/reference/game-contrats-j1/` du dépôt du jeu Godot, lecture seule). Les stubs sont des contrats : signature +
JSDoc + `console.error("non implémenté : ticket J1-NN")` puis une valeur de retour neutre. L'ouvrier remplace le
corps, jamais la signature.

Où ces fichiers vivent dans le jeu : `game/` du dépôt du jeu (mêmes chemins relatifs). Le ticket J1-01 les pose dans
le jeu ; les tickets J1-02 → J1-17 implémentent les stubs un par un.

## Fournis par le gabarit (usine), non recopiés ici

| Fichier du gabarit | Rôle | Dans les contrats |
|---|---|---|
| `src/core/actions.js` | actions d'entrée (codes physiques, fronts, `feed`) | `ShipInput` le reçoit (interface structurelle `ActionsLike`) ; `InputSetup.buildBindings()` construit sa table |
| `src/core/loop.js` | `FixedStepper` (pas fixe 1/60, 5 pas max, alpha d'interpolation) | utilisé par `main.js` |
| `src/core/events.js` (bus) | `EventBus` + singleton `events` | recopié tel quel dans `src/core/events.js` du jeu, avec l'`EventMap` du jeu |
| `src/debug/debug_hook.js` | scénarios JSON, captures, commandes | fichier réservé de l'usine ; les scénarios ci-dessous respectent son format |
| `index.html`, `tsconfig.json`, `eslint.config.mjs`, `tools/` | page, types, lint, vérification | inchangés (gabarit) |

## Transposition depuis les contrats Godot (.gd → .js)

| Godot (référence) | Ici (Three.js) | Note |
|---|---|---|
| `core/cfg.gd` (`class_name Cfg`) | `src/core/cfg.js` (`Cfg`, objets gelés) | blocs imbriqués en UPPER_SNAKE_CASE : `Cfg.Ship.ENGINES.FLAME_MAX` ; `Keys` = codes `KeyboardEvent.code` |
| `core/events.gd` (autoload, signaux) | `src/core/events.js` (`EventMap` + bus du gabarit) | un signal à N paramètres → un événement à une charge utile objet |
| `core/ids.gd` (enums) | `src/core/ids.js` (objets gelés + `nextEntityId`) | `Ids.Biome` indexe les stats de `ReliefRawSim` |
| `core/types/*.gd` (RefCounted) | `src/core/types/*.js` (classes de données) | implémentées (valeurs par défaut réelles), testées par `tests/unit/test_types.test.js` |
| `core/ship_input.gd` (`feed_event(InputEvent)`) | `src/core/ship_input.js` (Actions du gabarit + souris) | pas d'InputMap : `Actions.feed` remplace les `InputEvent` synthétiques |
| `core/input_setup.gd` (InputMap) | `src/core/input_setup.js` (`buildBindings()` depuis `Cfg.Keys`) | idempotent par construction |
| `core/assets.gd` (`res://assets/models/`) | `src/core/assets.js` (`assets/models/`, `GLTFLoader`) | modèles nez vers +Z (repère glTF) |
| `sim/math_sim.gd`, `sim/flight_sim.gd`, `sim/relief_raw_sim.gd` | idsentiques, méthodes statiques | repère glTF : avant +Z, haut +Y, droite −X ; fonctions Vector3/Quaternion avec `out` (aucune allocation par frame) |
| `world/planet.gd` (`PlanetBody`, VoxelLodTerrain) | `src/world/planet.js` (`PlanetBody`, Group) + `planet_renderer.js`, `chunk_mesh.js`, `quadtree.js`, `worker_pool.js` | cube-sphère maison d'après la spec S1 (D-03) : le graphe voxel n'existe pas |
| `world/planet_generator.gd` (`VoxelGeneratorGraph`) | — non transposé | le maillage échantillonne directement le relief pur : concordance structurelle (D-03) |
| `world/{world_env,sun,stars,universe,planet_materials}.gd` | idsentiques en .js | `WorldEnv` règle renderer/scene ; `SunLight` = `DirectionalLight` ; `Stars` = `THREE.Points` |
| `entities/{chase_camera,player}.gd` | idsentiques en .js | `Player` : pas de corps rigide — la sim intègre la position (D-02) |
| `main.gd` + `main.tscn` | `src/main.js` (squelette) | pas de fichier de scène : la scène three est construite en code (D-12) |
| `debug/debug_hook.gd` | — (gabarit, réservé) | format du scénario : en-tête de `src/debug/debug_hook.js` |
| `debug/world_preview.gd` + `.tscn` | `src/debug/world_preview.js` (stub) | ouvert par la commande `open_preview` ; complet à partir du J1-12 |
| `tests/unit/test_smoke.gd`, `test_types.gd` (GUT) | `tests/unit/*.test.js` (`node --test`) | mêmes cas, mêmes valeurs |
| `scenarios/*.json` (`"scene": "res://…"`) | `scenarios/*.json` (format du gabarit) | pas de clé `"scene"` ; la prévisualisation passe par `open_preview` |
| `project.godot`, `.gutconfig.json` | — | remplacés par `index.html`, `tsconfig.json`, `eslint.config.mjs`, `tools/check.sh` (gabarit) |

## Repère

La spec d'origine dit « +Z avant (nez), −X droite, +Y haut » : c'est **exactement** le repère glTF/three.js du jeu.
Aucune conversion de cotes n'est nécessaire (contrairement à la version Godot, qui inversait x et z).
Signes de la vitesse angulaire locale (S2 § 0.1, repère local du vaisseau) : cible FA ON
**x = −pitch × pitchRate, y = −yaw × yawRate, z = +roll × rollRate** ; FA OFF : `ω.x −= pitch × accel × dt`,
`ω.y −= yaw × accel × dt`, `ω.z += roll × accel × dt`. `strafe > 0` = vers la droite = **−X** local ; poussée avant = **+Z** local.

## Tester ce dossier

Les stubs ne passent pas les tests (ils sont des contrats) ; les types, `Ids` et `Cfg` sont réels. Pour vérifier le
dossier lui-même, sous `game/` du jeu (liaison `.tooling` présente) :

```bash
node --test tests/unit/            # test_smoke, test_types
node <racine>/.tooling/node_modules/typescript/bin/tsc -p game/tsconfig.json
```

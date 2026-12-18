# 03 — Architecture Three.js

Chemins : tous relatifs à `game/`. Exemple : `src/sim/flight_sim.js`.
Transposition fidèle de l'architecture du jeu (version Godot, reference) et des modules du jeu d'origine
(Three.js) : mêmes couches, mêmes noms de modules, même découpage. Seule la technique change (DECISIONS.md).

---

## 1. Couches

```
src/core/      CONTRATS et socle : cfg.js (Cfg), events.js (EventBus + EventMap), ids.js (Ids), types/ (données
               partagées), ship_input.js, input_setup.js, assets.js, save_game.js
               + fichiers du gabarit (usine) : loop.js (FixedStepper), actions.js (actions d'entrée),
               debug/debug_hook.js (scénarios, captures)
src/sim/       LOGIQUE PURE : aucune DOM, aucune scène, aucun renderer. Relief, vol, gravité, combat, règles
               d'IA, économie… Testée avec node --test, sans navigateur.
src/world/     Modules du monde : planètes (cube-sphère maison), océan, atmosphère, nuages, ciel lointain,
               soleil, géante, astéroïdes
src/entities/  Modules d'objets du jeu : joueur, caméra, ennemis, tourelles, gisements, butin, base
src/ai/        machines à états (chasseur, récolteur, convoi, tourelle) + pilotage partagé (steering).
               Les règles chiffrées restent dans src/sim/ (testées)
src/fx/        Effets : traits de laser (InstancedMesh), pools d'impacts/explosions (particules + shaders),
               plasma de coque, dôme, rayon extracteur
src/ui/        DOM/CSS en surimpression : ATH, menus, marqueurs, minicarte (canvas 2D), scanner (2ᵉ scène,
               viewport/scissor), messages, pause, victoire
src/audio/     Synthèse procédurale (WebAudio, aucun fichier)
src/debug/     debugHook (gabarit, réservé), commandes de debug, aperçu du monde
src/testbed/   Banc d'essai plat : vol, atterrissage, IA, effets hors planète
src/*.js       Racine : modules d'INTÉGRATION (relient les systèmes). main.js
tests/unit/    node --test, sim pure et formatteurs      tests/integration/  node --test, structure des scènes
scenarios/     Scénarios JSON joués par debugHook (captures)
assets/        models/ (.glb), materials/ (PNG Material Maker), sculta/ (sources .sculta), textures/,
               audio/, effects/
```

### 1.1 Dépendances autorisées

| Couche | Peut utiliser |
|---|---|
| `core/` | `core/` seulement (et les classes math de three) |
| `sim/` | `core/` (Cfg, Ids, types), `sim/`, classes mathématiques de three. Rien d'autre |
| `world/`, `entities/`, `fx/`, `ui/`, `audio/`, `ai/` | `core/`, `sim/`, et leur propre couche. `ai/` peut utiliser `entities/` |
| Racine `src/*.js` (intégration) | Tout |
| `main.js` | Seulement les modules d'intégration et `core/` |

Une couche basse n'appelle jamais une couche haute. Elle émet un événement (`events`) ou expose une méthode.

### 1.2 Modules d'intégration (racine `src/`)

`main.js` reste ≤ 300 lignes. Chaque domaine a un module d'intégration avec une interface uniforme.

| Module | Rôle | Interface |
|---|---|---|
| `universe.js` (dans `src/world/`) | Soleil, étoiles, ciel lointain, 3 planètes, atmosphères, nuages, géante, astéroïdes | `step(dt)`, `updateView(camPos, time)`, `readyCount()` |
| `gameplay.js` | Gisements, minage, soute, menu de base, améliorations, soute vidée à la mort | `step(dt)`, `updateView(dt)`, `fillHud(d)`, `menuOpen()` |
| `warfare.js` | Combat (`combat_system.js`), ennemis (`enemies.js`), convois, tourelles, base (`base_manager.js`) | `step(dt)`, `updateView(dt)`, `markers(out)`, `fillHud(d)` |
| `extras.js` | Missiles du joueur, minicarte, scanner, astéroïdes et extracteur, rentrée, géante, victoire | `step(dt)`, `updateView(dt)`, `fillHud(d)` |
| `bases.js` | Construit les deux bases et les cibles de marqueurs | `build(parent)` |
| `game_messages.js`, `game_audio.js` | Messages du vaisseau ; pont audio ↔ événements | `bind(...)` |
| `debug/debug_commands.js` | Enregistre les commandes de `debugHook` | `registerAll(game)` |

Quand `main.js` approche 300 lignes : nouveau module d'intégration. Jamais gonfler `main.js`.

---

## 2. Arène de la scène (construite en code, aucun fichier de scène)

`main.js` crée le renderer, la scène et la caméra ; chaque module d'intégration crée ses groupes dans son
constructeur/`build`. Pas de `.tscn` ni d'équivalent : la scène three EST du code (D-12). Noms exacts ci-dessous.

```
Scene (fond noir ; world_env.js règle renderer et scène : ACES, lumière ambiante Cfg.Sun.AMBIENT)
├─ AmbientLight (world_env.js)
├─ SunLight (DirectionalLight, world/sun.js)
├─ Universe (Group, world/universe.js)
│  ├─ Stars (THREE.Points, world/stars.js, suit la caméra)
│  ├─ Planet_A / Planet_B / Planet_C (Group, world/planet.js PlanetBody, position lue dans Cfg.Planet.PLANETS[i])
│  │  ├─ Terrain (Group : chunks cube-sphère du PlanetRenderer — quadtree, jupes, budget d'uploads)
│  │  └─ Ocean (Mesh : sphère provisoire r = 1000 au J1 ; J3 : océan enfant des chunks, S1 § 9.4)
│  ├─ GasGiant (Group, world/gas_giant.js : corps + brume)
│  └─ Asteroids (4 InstancedMesh, world/asteroid_field.js)
├─ Bases (Group) → PlayerBase, EnemyBase (entities/base.js)
├─ Player (Group, entities/player.js : ShipState appliqué, interpolé entre deux pas)
│  └─ Model (.glb via core/assets.js), LandingGear, WingPods, EngineFx, HullPlasma
├─ Camera (PerspectiveCamera fov 70, near 0,5, far 60000 — pilotée par entities/chase_camera.js)
├─ Gameplay (intégration) · Warfare (intégration) · Extras (intégration)
├─ Fx (Group) → LaserBolts (InstancedMesh 512), BlastPool, MissileTrails, ExtractorBeam, ShieldDome
├─ Audio (intégration, WebAudio — pas de nœud scène)
└─ UI (surimpression DOM, div#hud de index.html)
   ├─ Hud, Markers, Messages, Minimap (canvas 2D), Scanner (2ᵉ scène : même renderer, viewport/scissor), Credit
   └─ BaseMenu (au-dessus du Hud), Pause, Victory
```

Règles : un groupe est créé par son module d'intégration. Les noms ci-dessus sont les noms exacts.
Ordre de tri (renderOrder, S1 § 14) : ciel lointain −100 → atmosphère 0 (transparent) → océan 1 → nuages et
brume de géante 5 → vaisseau et effets 10.

---

## 3. Singletons

| Nom | Module | Rôle |
|---|---|---|
| `events` | `src/core/events.js` | bus de la communication montante (§ 5). Aucune logique, aucun état |
| `debugHook` | `src/debug/debug_hook.js` (gabarit, réservé) | joue un scénario JSON, captures, `registerCommand(nom, fn)`, `setActionSink` |

Pas d'autre singleton. `Cfg` et `Ids` sont des objets gelés (pas des instances). `window.__game` : pilotage de
l'usine (smoke, captures, `three_console`), posé par `main.js`.

---

## 4. Flux d'une frame

### 4.1 Pas de simulation (`FixedStepper`, pas `Cfg.Sim.DT` = 1/60, 5 pas max par image)

Seul `main.js` pilote le `FixedStepper` (callback `update(step)`). Les autres modules exposent `step(dt)` et
n'ont pas de traitement propre. Ordre exact :

1. **Lire les fronts montants AVANT tout le reste** : `gear`, `flight_assist`, `base_menu`, `pause`, `minimap`
   (`shipInput.pressed(action)`). Piège réel (05-lecons § 2) : lus après le vidage des entrées
   (`actions.endFrame()` en fin de pas), ils étaient perdus (la touche G n'a jamais marché).
2. Lire les commandes continues : `shipInput.poll(dt)` (actions du gabarit, manche virtuel de la souris).
3. Pause : drapeau d'état (le rendu continue, le monde ne simule plus) puis retour immédiat.
   Perte du focus de la fenêtre (`blur`) ou perte du pointer lock = pause, sauf si `debugHook.isActive()`.
4. Avancer le temps du monde. Joueur mort : compte à rebours (`Cfg.Death.RESPAWN_DELAY`), puis réapparition sur
   le pad (`events.emit("player_spawned", …)`).
5. Bascules (train, assistance), puis `gameplay.step(dt)`. Menu ouvert : commandes de pilotage à zéro.
6. **Joueur** : `player.step(dt)` = vol (`FlightSim`) → contact sol/eau (`LandingSim` + relief pur) → dégâts.
   La sim intègre la position (pas de corps rigide, § 4.3).
7. `warfare.step(dt)` : IA (machines à états de `src/ai/`, règles pures de `sim/`), tirs, projectiles, dégâts,
   menace, raids, tourelles, base.
8. `extras.step(dt)` : missiles du joueur, astéroïdes, minicarte.
9. `universe.step(dt)` : cycle du soleil (à partir du J3 ; J1 : rien).

### 4.2 Image (requestAnimationFrame, delta de `THREE.Timer`)

1. `stepper.advance(delta, update)` renvoie `{ steps, alpha }` : le rendu interpole entre le pas précédent et le
   pas courant (lerp position, slerp orientation). Après une téléportation : snap (pas d'interpolation).
2. Retour visuel de la caméra (vitesse, turbo, freinage), puis `chaseCamera.updateView(…)` (retard de rotation
   seulement, aucune dérive de position).
3. `universe.updateView(camPos, time)` : drain du pool de maillage (budget `Cfg.Lod.MAX_UPLOADS_PER_FRAME`),
   uniforms des shaders, luminosité du ciel, opacité des étoiles et du ciel lointain.
4. Marqueurs : collecte, projection écran (`vector.project(camera)` + test « derrière »), pool de nœuds DOM.
5. Train, flammes, nacelles (pilotées par la `PodDemand` calculée par la sim, jamais les touches), audio.
6. `gameplay.updateView`, `warfare.updateView`, `extras.updateView` (rentrée et géante ajoutent un tremblement de
   caméra en DÉCALAGE remis à zéro chaque image — 05-lecons, README § 4.1).
7. Scanner : la 2ᵉ scène se rend avec `renderer.setViewport`/`setScissor` (autoClear false), comme le jeu
   d'origine.
8. ATH : remplir un seul `HudData` (`fillHud` de chaque module), puis écrire le DOM au plus 15 fois/s
   (`Cfg.Hud.REFRESH_RATE`), seulement si la valeur change (cache de chaînes).

### 4.3 Joueur et physique (contrat)

- `ShipState` (sim) porte la position, la vitesse, l'orientation. **La sim intègre la position**
  (`position += velocity × dt`) : pas de corps rigide, pas de moteur physique au J1 (D-02 ; Rapier réservé).
- Le contact sol/eau est calculé par la SIM (`LandingSim` + relief pur : hauteur et normale fournies par
  l'appelant) : c'est l'autorité (seuils 6 m/s, 25°, 10 m/s testables sans scène).
- Ennemis, missiles, projectiles : PAS de corps physique. Simulés par la sim (sphères, relief pur), posés sur
  des `Object3D` déplacés au pas.
- Téléportation (`placeAt`, commandes de debug) : drapeau « snap » lu par la caméra et le player ; l'interpolation
  est reprise à l'image suivante.

---

## 5. Bus d'événements (`events`, EventMap typé)

Un signal de la version Godot (N paramètres) devient un événement à une charge utile objet (camelCase).
`duration` absente → `Cfg.Messages.DEFAULT_DURATION` (3 s). `missile:locked` n'est pas recréé (jamais émis à
l'origine).

| Événement | Charge utile | Émis par | Écouté par |
|---|---|---|---|
| `player_spawned` | `{ position: Vector3 }` | main | caméra, messages, briefing |
| `player_destroyed` | `{ cause: Ids.DamageCause }` | joueur | messages, explosion, missiles, gameplay, audio |
| `player_landed` | `{ planet: Ids.Planet, onPad: bool }` | joueur | messages, gameplay |
| `player_took_off` | `{ planet: Ids.Planet }` | joueur | gameplay |
| `player_damaged` | `{ amount, hp, cause }` | joueur | messages, audio, ATH |
| `entity_destroyed` | `{ id, team: Ids.Team, position: Vector3 }` | entités | combat (butin), stats, victoire |
| `credits_changed` | `{ credits }` | économie | sauvegarde |
| `upgrade_bought` | `{ key: Ids.Upgrade, level }` | menu | vaisseau, base, sauvegarde |
| `defense_bought` | `{ key: Ids.Defense, level }` | menu | base, sauvegarde |
| `base_repaired` | `{ hp, cost }` | base | sauvegarde |
| `base_attacked` | `{ kind: Ids.Structure }` | base | ATH, messages |
| `threat_changed` | `{ level }` | économie ennemie | ATH, messages |
| `raid_warning` | `{ eta }` | raids | messages, audio |
| `raid_started` | `{ size }` | raids | messages, audio |
| `message` | `{ text, kind: Ids.MessageKind, duration }` | tous | file des messages |
| `missile_fired` | `{ targetId, ammo }` | missiles du joueur | audio, réticule |
| `victory` | `{ time }` | warfare | écran de victoire |

`cargo_changed` arrive avec le contrat du J5 (type `Cargo` pas encore créé).

---

## 6. Contrats

### 6.1 Fichiers réservés

**Réservés par l'usine** (`workspace.reserved` de `usine.yaml`, chemins depuis la racine du dépôt) : `usine.yaml`,
`tools/`, `tickets/`, `docs/`, `game/index.html`, `game/src/core/`, `game/src/debug/debug_hook.js`, `.gitignore`,
`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`. Un ticket `code`, `shader` ou `asset` qui y touche
est rejeté. Un ticket `contrat` ou `integration` peut les toucher seulement s'ils sont listés dans ses fichiers
(`reserved_override_types`).

**Réservés par convention** (pas par l'usine) : `game/src/core/ids.js` et `game/src/core/types/`. Seuls les
tickets `contrat` les modifient. Le relecteur rejette un autre ticket qui y touche.

### 6.2 `src/core/ids.js`

Enums = objets gelés (valeur → nombre, valeurs stables — sérialisées dans les sauvegardes et les scénarios) :
`Planet { A: 0, B: 1, C: 2 }`, `Team { PLAYER, ENEMY, NEUTRAL }`, `Ore { IRON, CRYSTAL, PLASMA }`,
`Upgrade { HULL, ENGINE, CARGO, WEAPON, SHIELD, DRILL }`,
`Defense { TURRET, TURRET_LEVEL, MISSILE_BATTERY, BASE_SHIELD, RADAR, REPAIR_DRONES, REFINERY }`,
`DamageCause { CRASH, WATER, COMBAT, HEAT, PRESSURE }`,
`ContactKind { NONE, LANDED, BOUNCE, DESTROYED, WATER, DROWNED }`,
`MessageKind { INFO, WARN, DANGER }`,
`Structure { HQ, PAD, HANGAR, HQ_ENEMY, TURRET, MISSILE_BATTERY, SHIELD_GENERATOR, RADAR, REFINERY, DRONE_BAY }`,
`MarkerKind { BASE, ENEMY_BASE, PLANET, ENEMY }`,
`Biome { SEABED, SAND, GRASS, ROCK, SNOW }` (index des statistiques de `ReliefRawSim.biomeFractions`).
Fonctions : `nextEntityId()` (le joueur a l'id 1), `resetEntityIds()` (tests).

### 6.3 `src/core/types/` (un fichier = une classe de données, champs JSDoc, pas de logique)

| Classe | Champs (voir la spec citée) |
|---|---|
| `ShipControls` | thrust, strafe, lift, pitch, yaw, roll (float −1..1) ; boost, fire, missile, interact (bool) — S2 § 0.3 |
| `ShipState` | position, velocity (Vector3), quaternion, angularVelocity (local), boostRemaining, boostDepleted, gearDown, landed, flightAssist — S2 § 0.3 |
| `FlightParams` | les 19 champs de S2 § 0.3 |
| `FlightEnv` | ex `Environment` de S2 : planet (int, −1 = aucune), gravity, airDensity, altitude (Infinity si aucune), gasDensity |
| `PodDemand` | forward, up, roll, main |
| `ContactResult` | kind (Ids.ContactKind), damage (Infinity = mort), impactSpeed |
| `Hittable`, `Projectile`, `ShipCommand`, `AiBody` | S3 § 0.3 |
| `Cargo`, `EconomyState`, `DefenseState`, `DepositState`, `ShipStats`, `BaseShieldState` | S4 § 0.3 |
| `HudData`, `HudMarker` | S4 § 6.2 ; S4 § 7.2 |
| `AsteroidState`, `BaseSiteData` | S1 § 17.1 ; S1 § 5 |

Règle : les champs initialisés depuis `Cfg` portent `@type {number}` (sans lui, tsc infère le littéral gelé et
interdit la réassignation). Les types de vol du J1 sont écrits : `game-contrats-j1/src/core/types/`.

### 6.4 `src/core/cfg.js` (`Cfg`)

**Ce fichier EXISTE déjà** (écrit dans `game-contrats-j1/` de ce dossier, posé au J1-01) : il contient les
valeurs des specs S1 à S5 (traduites de `src/config.ts` de l'original). Les docs s'alignent sur lui.
Un bloc = un objet gelé, clé en `UPPER_SNAKE_CASE` ; blocs imbriqués aussi en UPPER_SNAKE_CASE
(`Cfg.Ship.ENGINES.FLAME_MAX`) ; `Keys` = codes `KeyboardEvent.code` / `"Mouse0"`.."Mouse2" ; vecteurs et
couleurs en `THREE.Vector3`/`THREE.Color` (immables par convention, jamais réassignés).

| Groupe | Blocs réels |
|---|---|
| Moteur | `Sim`, `Render` (dont `LOGARITHMIC_DEPTH_BUFFER`), `Lod` (clés du quadtree d'origine + `WORKER_COUNT`), `Keys` |
| Monde | `Planet` (`PLANETS`), `Terrain`, `Gravity`, `Air`, `Atmosphere`, `Sun`, `StarField`, `Clouds`, `DeepSky`, `GasGiant`, `Asteroids` (`.Belt`, `.Field`, `.Mining`), `Ocean` (sphère provisoire J1) |
| Vol | `Ship` (`.ENGINES`, `.WING_PODS`, `.GEAR`, `.LASER`), `Landing`, `Reentry`, `Camera`, `Aim`, `Death` |
| Combat | `Combat`, `PlayerMissiles`, `Turret`, `Enemy` (`THREAT`, `.Harvester`, `.Fighter` (`.Laser`), `.Convoy`) |
| Économie | `Resources`, `Mining`, `Extractor`, `Upgrades`, `Shield`, `Base`, `EnemyBase`, `Defenses` (`.Turret`, `.TurretLevel`, `.MissileBattery`, `.BaseShield`, `.Radar`, `.RepairDrones`, `.Refinery`) |
| Interface | `Hud`, `Messages`, `Minimap`, `Scanner` |
| Outillage | `Spawn`, `Testbed` |

Règles :
1. Les planètes restent un tableau constant gelé `Cfg.Planet.PLANETS`, indexé par `Ids.Planet`
   (ex. `Cfg.Planet.PLANETS[Ids.Planet.B]`). Les champs se lisent directement (objets, pas de dictionnaire).
2. Toute NOUVELLE liste par planète = tableau gelé indexé par `Ids.Planet`. Pas de nouvel objet libre.
3. Pas de bloc `Fx` ni `Drones` aujourd'hui. Un ticket `contrat` les ajoute s'il en a besoin (`Cfg.Fx` pour les
   pools d'effets, J6), en recopiant les noms de clés dans le ticket.
4. Seul un ticket `contrat` modifie `cfg.js`. Il n'enlève ni ne renomme une clé existante sans entrée dans
   `DECISIONS.md`.

---

## 7. Carte des modules (source → ce jeu)

Type : **R** = pur (test unitaire `node --test`) ; **N** = module de scène three ; **I** = intégration ;
**—** = n'existe pas dans ce jeu. La colonne « source » donne les noms du jeu d'origine (Three.js) ; la version
Godot (reference) les avait rebaptisés — les deux colonnes se lisent croisées avec `07-correspondances.md`.

### 7.1 core/ et sim/

| Source (Three.js d'origine) | Ce jeu | Type |
|---|---|---|
| `core/loop` | `src/core/loop.js` (gabarit : `FixedStepper`, pas 1/60, 5 pas max, alpha) | R |
| `core/input` | `src/core/ship_input.js` `ShipInput` : `feedMouseMove(dx, dy)`, `poll(dt) -> ShipControls`, `pressed(action)`, `isDown(action)`, `setCaptured`, `releaseAll` + `src/core/input_setup.js` `buildBindings()` | R |
| `core/events` | `src/core/events.js` (bus gabarit + `EventMap` du jeu) | R |
| `core/assets`, `models` | `src/core/assets.js` `Assets` : liste des modèles, préchargement `GLTFLoader`, `instantiateModel(name) -> Group` | R |
| `core/ids`, `types`, `config` | `src/core/ids.js`, `src/core/types/*.js`, `src/core/cfg.js` | R |
| `save` | `src/core/save_game.js` `SaveGame` (`localStorage "trois-planetes/save"`, chemin/clef injectable pour les tests, version 1 validée) | R |
| `sim/mathUtils` | `src/sim/math_sim.js` `MathSim` (+ `mulberry32`, réimplanté de la spec S1 § 3) | R |
| `sim/terrainRaw`, `terrain` | `src/sim/relief_raw_sim.js` `ReliefRawSim`, `src/sim/relief_sim.js` `ReliefSim` (aplanissement des bases, J4) + `src/sim/noise.js` `createNoise3D` (simplex seeded maison, D-21) | R |
| `sim/quadtree` | `src/sim/quadtree.js` `PlanetQuadtree` + conventions du cube-sphère (`chunkId`, `chunkSize`, `faceUvToDir`, `chunkCenterDir`) — RESTAURÉ (la version Godot l'avait supprimé pour Voxel Tools, D-03) | R |
| `sim/baseSite` | `src/sim/base_site_sim.js` `BaseSiteSim` | R |
| `sim/sky`, `sunPath` | `src/sim/sky_sim.js` `SkySim`, `src/sim/sun_path_sim.js` `SunPathSim` | R |
| `sim/gravity` | `src/sim/gravity_sim.js` `GravitySim` | R |
| `sim/flight`, `assist` | `src/sim/flight_sim.js` `FlightSim`, `src/sim/assist_sim.js` `AssistSim` | R |
| `sim/landing` | `src/sim/landing_sim.js` `LandingSim` | R |
| `sim/reentry`, `gasGiant` | `src/sim/reentry_sim.js` `ReentrySim`, `src/sim/gas_giant_sim.js` `GasGiantSim` | R |
| `sim/combat`, `aim`, `lockOn`, `missile` | `src/sim/combat_sim.js`, `aim_sim.js`, `lock_on_sim.js`, `missile_sim.js` | R |
| `sim/aiFlight` | `src/sim/ai_flight_sim.js` `AiFlightSim` | R |
| `sim/fighterAI`, `harvesterAI`, `convoyAI`, `turretAI` | `src/sim/fighter_ai_sim.js`… : RÈGLES et calculs (prédicats, points de visée). Les états vont dans `src/ai/` | R |
| `sim/raid`, `enemyEconomy` | `src/sim/raid_sim.js`, `src/sim/enemy_economy_sim.js` | R |
| `sim/economy`, `mining`, `baseDefense`, `asteroids` | `src/sim/economy_sim.js`, `mining_sim.js`, `base_defense_sim.js`, `asteroids_sim.js` | R |

### 7.2 world/, entities/, ai/, fx/

| Source | Ce jeu | Type |
|---|---|---|
| `render/scene` | `main.js` + `src/world/world_env.js` (renderer ACES + logarithmicDepthBuffer, caméra 70° / 0,5 / 60000, fond noir) | N |
| `render/planet/*` (worker, pool, chunkMesh, PlanetRenderer) | `src/world/planet.js` `PlanetBody` (Group), `planet_renderer.js` `PlanetRenderer`, `chunk_mesh.js` (`buildChunkData` pur + `buildChunkGeometry`), `worker_pool.js` `TerrainWorkerPool` (J1 : fil principal, fabrique injectable, D-03) | N + R |
| `terrainMaterial`, `oceanMaterial` | `src/world/shaders/terrain.js`, `ocean.js` (GLSL en gabarits de chaîne) + `src/world/planet_materials.js` | shader |
| `render/sun`, `stars` | `src/world/sun.js` `SunLight` (DirectionalLight), `src/world/stars.js` `Stars` (THREE.Points) | N |
| `render/deepSky` | `src/world/shaders/deep_sky.js` (dôme `side: BackSide`, renderOrder −100) + `src/world/deep_sky.js` | shader + N |
| `render/atmosphere`, `clouds` | `src/world/atmosphere.js`, `clouds.js` + shaders (`shaders/atmosphere_common.js` partagé) | N + shader |
| `render/gasGiant`, `asteroidField` | `src/world/gas_giant.js`, `asteroid_field.js` (4 `InstancedMesh`) | N |
| `render/environment` | `src/world/universe.js` `Universe` | I |
| `render/camera` | `src/entities/chase_camera.js` `ChaseCamera` | N |
| `entities/player` | `src/entities/player.js` `Player` (Group — pas de corps rigide, D-02) | N |
| `wingPods`, `engineFx`, `landingGear` | `src/entities/wing_pods.js`, `engine_fx.js`, `landing_gear.js` | N |
| `playerMissiles`, `missileBattery` | `src/entities/player_missiles.js`, `missile_battery.js` | N |
| `base`, `structure` | `src/entities/base.js`, `structure.js` | N |
| `turret`, `repairDrone`, `deposit`, `loot` | `src/entities/turret.js`, `repair_drone.js`, `deposit.js`, `loot.js` | N |
| `enemyShip` | `src/entities/enemy_ship.js` (Group + machine à états enfant de `src/ai/`) | N |
| (machines à états de l'original) | `src/ai/fighter_states.js`, `harvester_states.js`, `convoy_states.js`, `turret_states.js` — RESTAURÉES (pas de LimboAI dans la pile tree, D-05) | R |
| (pilotage partagé) | `src/ai/steering.js` : `steerShip`, approche, évitement, ligne de vue sur le relief pur. Pas de navmesh : les drones évitent les bâtiments par cercles sur le plateau plat (D-06) | R |
| `render/effects`, `blasts` | `src/fx/blast_pool.js` (pools : impacts 64, explosions 24 — particules `Points`/`InstancedMesh` + shaders, D-07), `src/fx/blasts.js` (grosses explosions 12 + 4 `PointLight`) | N |
| `render/laserBolts` | `src/fx/laser_bolts.js` (`InstancedMesh` 512) + `src/fx/shaders/laser.js` (billboard axial) | N + shader |
| `render/missileTrail`, `extractorBeam` | `src/fx/missile_trails.js`, `extractor_beam.js` + shaders | N |
| `render/hullPlasma`, `shieldDome` | `src/fx/hull_plasma.js`, `shield_dome.js` + `src/fx/shaders/*.js` | N |

### 7.3 ui/, audio/, intégration

| Source | Ce jeu | Type |
|---|---|---|
| `ui/hud` + `hudParts` + `hudStyle` + `hudData` | `src/ui/hud.js` (DOM), `src/ui/hud_format.js` (R, formatteurs purs), thème holographique en CSS (`src/ui/hud_theme.js` + styles : verre teinté, lueur cyan, lignes de balayage, coins biseautés) | N + R |
| `ui/floatingReticle`, `leadIndicator`, `lockReticle` | `src/ui/floating_reticle.js`, `lead_indicator.js`, `lock_reticle.js` (DOM/SVG) | N |
| `ui/markers` + `markerTargets` | `src/ui/markers.js` (pool de nœuds DOM) + `src/ui/marker_math.js` (R, `edgePlacement`) | N + R |
| `ui/minimap` + `minimapProject` | `src/ui/minimap.js` (canvas 2D) + `src/ui/minimap_project.js` (R) | N + R |
| `ui/messages` | `src/ui/messages.js` (DOM) + `src/ui/message_queue.js` (R) | N + R |
| `ui/pause`, `victory` | `src/ui/pause.js`, `victory.js` (+ `victory_format.js` R) | N |
| `ui/baseMenu/*` | `src/ui/base_menu/base_menu.js`, `market.js`, `shipyard.js`, `defenses.js`, `economy.js`, `status.js` (DOM) | N |
| `render/scanner3d` | `src/ui/scanner_3d.js` (2ᵉ scène : même renderer, viewport/scissor — technique de l'original) + `src/ui/scanner_math.js` (R, `scannerPoint`) | N + R |
| `audio/sfx` | `src/audio/sfx.js` (`AudioContext` : oscillateurs, filtres, bruit) + `src/audio/synth_voices.js` (R) | N + R |
| Intégration | `src/main.js`, `gameplay.js`, `extraction.js`, `warfare.js`, `combat_system.js`, `enemies.js`, `convoys.js`, `turrets.js`, `bases.js`, `base_manager.js`, `base_buildings.js`, `extras.js`, `aiming.js`, `asteroid_targets.js`, `missile_pylons.js`, `scanner_feed.js`, `atmos_entry.js`, `gas_giant_zone.js`, `game_messages.js`, `game_audio.js` | I |
| `debug` | `src/debug/debug_hook.js` (gabarit, fait), `src/debug/debug_commands.js`, `src/debug/world_preview.js` | I |
| (nouveau) | `src/testbed/testbed.js` : terrain plat 2 km × 2 km (`PlaneGeometry` subdivisée + hauteurs d'un bruit simplex maison, `Cfg.Testbed`), piste, vaisseau, caméra, gravité uniforme | N |

---

## 8. Commandes de debug (enregistrées par `debug_commands.js`, `registerAll(game)`)

Paramètres numériques en nombre (JSON ne donne que des flottants), convertis dans la commande
(`Math.floor(planet)`). Planète : 0 = A, 1 = B, 2 = C. **Noms de commandes en snake_case** (ce sont des clés de
JSON, comme la référence Godot et les scénarios std de `06-verification.md`) ; les méthodes JS restent en
camelCase.

| Commande | Effet / retour |
|---|---|
| `teleport(planet, altitude, lat_deg, lon_deg, pitch_deg)` | Place le vaisseau EN VOL, vitesse nulle, snap (pas d'interpolation) |
| `set_sun_phase(phase)`, `set_speed(v)`, `look_dir(x, y, z)` | Soleil ; vitesse le long du nez ; orientation du nez |
| `goto_deposit(i, d)`, `goto_asteroid(zone, d)`, `goto_gas_giant(alt)` | Téléportations utilitaires |
| `goto_enemy_base()`, `goto_player_base()`, `face_nearest_enemy()`, `force_fire(seconds)` | Combat |
| `start_raid(size)`, `damage_enemy_hq(n)`, `spawn_convoy()`, `goto_convoy(d)` | Raids, victoire, convois |
| `give_credits(n)`, `drop_loot(d)` | Économie, butin |
| `hold(action, seconds)` | INTÉGRÉE au gabarit (debug_hook.js) : appuie sur une action SANS bloquer le scénario |
| `open_testbed()` | Ouvre le banc d'essai plat (`src/testbed/testbed.js`) — scénarios `testbed_*.json` (J1-16) |
| `terrain_ready()` → bool | Vrai si le terrain autour du joueur est maillé (chunks construits, § 4.2) |
| `stats()` → objet | `renderer.info` : appels de dessin, triangles, géométries, textures + `game.state` (images, pas de sim, ms sim/rendu) |
| `player_alive()`, `player_hp()`, `player_speed()`, `player_landed()`, `heat()`, `cargo_total()`, `credits()`, `threat()`, `last_message()` | Lecture d'état pour `expect` |
| `enemies()`, `turrets()`, `player_base()`, `missiles()`, `convoy()`, `asteroid(id)` | Lecture d'état (nombres ou objet) |
| `open_preview()`, `preview_view(alt, lat_deg, lon_deg, pitch_deg)`, `preview_ready()` | Aperçu du monde (outil de l'architecte, J1 ; complété au J1-12) |

Chaque jalon ajoute les commandes nécessaires à ses scénarios (ticket `integration`, listées ici par un ticket
`contrat`).

---

## 9. Règles d'intégration

1. Un module d'intégration ne contient pas de logique de calcul : il appelle la sim, puis applique le résultat
   aux nœuds.
2. L'ordre d'appel du § 4 est un contrat. Le changer = entrée dans `DECISIONS.md`.
3. Les groupes sont créés dans le constructeur/`build` du module, ajoutés avec `add`, nommés comme au § 2.
4. Les connexions d'événements se font dans `bind(...)` ou au `build`, jamais dans une boucle de simulation.
5. Toute nouvelle commande de debug est listée au § 8 par un ticket `contrat`.
6. Un ticket `integration` donne l'ordre exact des appels, les noms des nœuds et les événements à connecter.

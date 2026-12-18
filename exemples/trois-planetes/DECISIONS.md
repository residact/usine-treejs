# DECISIONS — journal

Une entrée par décision : date, décision, raison, alternative écartée. On ajoute en bas. On ne réécrit pas une entrée :
on écrit une nouvelle entrée qui la remplace (« remplace D-NN »).
Y noter aussi : chaque retour de l'humain, chaque ticket réécrit par le pilote après 3 échecs, chaque écart aux specs.

Ces décisions ouvrent la version Three.js de « Trois Planètes » (usine Tree.js). Les décisions de la version
Godot 4.8 ne sont pas recopiées ici : quand une décision godot se transpose, l'entrée le dit (« transpose de
D-NN godot ») ; sinon, elle est écartée et la raison donnée. Le jeu Godot reste une reference de comportement,
en lecture seule, dans son propre dépôt.

---

## Décisions de la pile et de l'architecture

## D-01 — 2026-12-17 — Pile Three.js de l'usine : r187, WebGL 2, navigateur, ES2023 + JSDoc, pas de bundler

- **Décision** : three 0.187.0 (`WebGLRenderer`, WebGL 2), navigateur servi en HTTP local, JavaScript ES2023 en
  modules natifs avec JSDoc typé vérifié par `tsc --checkJs` strict, importmap de `game/index.html`, ESLint 10,
  Node 22. Ni WebGPU ni TSL ni bundler.
- **Raison** : c'est le contrat de l'usine (`docs/THREEJS.md`) : WebGL tourne en headless (SwiftShader), TSL change
  à chaque révision, `tsc` attrape les API inventées ou supprimées, les agents lisent ce qui s'exécute sans outil
  de build à faire échouer.
- **Écarté** : la version Godot 4.8 du jeu (existe en reference, lecture seule — ce jeu-ci est construit avec le
  pack Three.js) ; WebGPU/TSL (headless fragile, API instables).

## D-02 — 2026-12-17 — Physique : simulation maison pure, `FixedStepper` 60 Hz, rendu interpolé ; Rapier réservé

- **Décision** : pas de moteur physique. Vol, gravité, rentrée restent des classes pures de `src/sim/` ; la sim
  intègre la position (`position += velocity × dt`), comme le jeu d'origine. Boucle : `FixedStepper` du gabarit
  (pas `Cfg.Sim.DT` = 1/60 s, 5 pas max par image, anti-spirale), rendu interpolé avec l'`alpha` renvoyé.
  **Rapier** (`@dimforge/rapier3d-compat`, déjà dans `.tooling`) est réservé : aucun corps rigide au J1 ; un
  ticket futur ne l'importe que sur décision ci-dessus.
- **Raison** : garder les 748 tests de comportement de l'original (sim testable sans scène) ; l'interpolation du
  `FixedStepper` remplace l'interpolation maison qui faisait trembler le décor (05-lecons § 3) ; le ressenti réglé
  par l'humain (freinage intelligent, assistance) vit dans la sim, pas dans un moteur.
- **Écarté** : Rapier pour le joueur (le ressenti réglé serait perdu, les collisions du jeu sont sphères et
  relief pur) ; `requestAnimationFrame` avec `dt` variable (irreproductible à 60 Hz contre un écran).

## D-03 — 2026-12-17 — Planètes : cube-sphère maison d'après la spec S1 (quadtree, chunks, jupes, LOD)

- **Décision** : les tickets cube-sphère de S1 (S1-02 géométrie, S1-11 quadtree, S1-16 chunkMesh, S1-17 worker,
  S1-18 pool, S1-22 PlanetRenderer) sont RESTAURÉS (la version Godot les avait supprimés pour Voxel Tools).
  `PlanetQuadtree` (pur) + `chunk_mesh.js` (`buildChunkData` pur, `buildChunkGeometry`) + `PlanetRenderer` +
  `TerrainWorkerPool`. Maillage : J1 sur le fil principal avec la file de priorité et le budget
  `Cfg.Lod.MAX_UPLOADS_PER_FRAME` (6 par image) ; la fabrique du pool est injectable (contrat de la spec).
  De vrais Web Workers possible ensuite : imports RELATIFS uniquement (pas de bundler, l'importmap ne s'y applique
  pas ; three par l'URL servie `/vendor/three/build/three.module.js`).
- **Raison** : la spec décrit cette architecture en détail (jupes, hystérésis, dédoublonnage, `drain` borné) ;
  aucun addon voxel n'existe dans la pile tree ; le budget par image tient la frame sans worker. Le piège
  historique (pool créé avec 0 worker par défaut) est couvert : valeur par défaut exacte + test (05-lecons § 2).
- **Écarté** : Voxel Tools (Godot uniquement) ; workers dès le J1 (résolution de modules à sécuriser d'abord,
  gain non mesuré — ticket ultérieur si le budget ne suffit pas) ; heightmap plate (ne fait pas de sphère).

## D-04 — 2026-12-17 — Banc d'essai : terrain plat en code (`Cfg.Testbed`)

- **Décision** : `src/testbed/testbed.js` : terrain carré centré sur l'origine (`PlaneGeometry` subdivisée +
  hauteurs d'un bruit simplex maison, `Cfg.Testbed` : côté 2048 m, piste 600 × 40 m, zone plate, gravité
  uniforme 9 m/s²). Sert à régler et tester vol, atterrissage, IA, effets, et aux captures reproductibles.
- **Raison** : transpose de D-04 godot (Terrain3D → maison) : itérer hors planète, sans attendre la génération
  des chunks ; un simple plan ne donne pas le relief pour tester la garde au sol de l'assistance.
- **Écarté** : un `PlaneGeometry` perfect plat (pas de relief pour l'assistance).

## D-05 — 2026-12-17 — IA : machines à états maison (original), règles chiffrées pures dans `sim/`

- **Décision** : pas de bibliothèque d'IA. Les comportements (chasseur, récolteur, convoi, tourelle) sont des
  machines à états écrites en JS (`src/ai/*_states.js`, d'après le `thinkFighter`/`switch` de l'original) ; les
  décisions chiffrées (interception, menace, choix de gisement, prédicats de visée) restent pures et testées dans
  `src/sim/*_ai_sim.js`. Le pilotage partagé (steerShip, approche, évitement, ligne de vue sur le relief pur) vit
  dans `src/ai/steering.js`.
- **Raison** : c'est ce qui a fait les 748 tests de l'original ; les états restent lisibles, les nombres testables
  sans scène. La version Godot avait ajouté LimboAI (D-05 godot) : la pile tree n'embarque pas d'addon d'IA.
- **Écarté** : LimboAI ou équivalent (Godot uniquement) ; logique chiffrée noyée dans les états (non testable).

## D-06 — 2026-12-17 — Drones : évitement simple sur le plateau, pas de navmesh

- **Décision** : les drones de réparation se déplacent en hauteur de vol fixe au-dessus du plateau aplati de la
  base ; les bâtiments sont des cercles d'évitement (`src/ai/steering.js`). Pas de navmesh cuit.
- **Raison** : transpose de D-06 godot (Recast/NavigationServer → maison) : le plateau est plat, peu d'unités,
  aucune bibliothèque de navigation dans la pile tree.
- **Écarté** : navmesh cuit au runtime (coût, outillage inexistants ici) ; drones sans évitement (traversent les
  bâtiments — critère de sortie du J9).

## D-07 — 2026-12-17 — Effets : pools maison (particules + shaders GLSL), d'après la spec

- **Décision** : impacts (64, 0,25 s), explosions (24, 1,5 s), grosses explosions (12 + 4 `PointLight`) : pools à
  capacité fixe en `src/fx/` (particules `Points`/`InstancedMesh` + shaders GLSL), comme le jeu d'origine.
  Traits de laser : `InstancedMesh` 512 + shader billboard axial (S3 § 13.1). `three.quarks` (option de l'usine)
  n'est pas repris.
- **Raison** : la spec S3 décrit ces shaders et leurs tests (étincelles, fumée, recyclage du pool) ; aucune
  éditeur d'effets n'existe dans la pile tree ; un pool à capacité fixe est testable sans GPU.
- **Écarté** : `three.quarks` (dépendance de plus, API qui bouge) ; Effekseer (Godot uniquement).

## D-08 — 2026-12-17 — Matériaux : Material Maker (optionnel), PNG dans `game/assets/materials/`

- **Décision** : roche, herbe, neige, sable, métal → PNG 1024² raccordables (J3-08), produits par Material Maker
  (`.bin/material_maker/`, ligne de commande) ou par code ; sources versionnées. Le détail multi-échelle
  procédural de S1 § 9.3 (bruit de valeur en GLSL) reste, lui, dans le shader.
- **Raison** : transpose de D-08 godot ; textures procédurales raccordables, pas de téléchargement (licences,
  cohérence).
- **Écarté** : textures téléchargées ; tout en shader (le triplanal J3-09 a besoin des PNG).

## D-09 — 2026-12-17 — Modèles : sculta → gltfpack → `GLTFLoader`, écrits dans le repère glTF (nez +Z)

- **Décision** : pipeline `tools/asset.sh` : `.sculta` → `.glb` (gltfpack) → `game/assets/models/` + aperçus PNG.
  Modèles écrits directement dans le repère du jeu : **nez vers +Z** (repère glTF ; sculta : nez = −Y sculta,
  haut = +Z sculta). Aucune rotation au chargement. Les cotes des specs S5 sont déjà dans ce repère (« +Z avant,
  −X droite ») : AUCUNE conversion de cotes (la version Godot inversait x et z — non transposé).
- **Raison** : transpose de D-09 godot avec le repère de THREEJS.md ; tourner les modèles au chargement causait
  une erreur par modèle (05-lecons § 4).
- **Écarté** : Blender en script (pas de boucle preview pour l'agent) ; conversion de repère au chargement.

## D-10 — 2026-12-17 — Shaders : `ShaderMaterial` + GLSL en gabarits de chaîne ; logarithmicDepthBuffer restauré

- **Décision** : GLSL exporté en gabarits de chaîne depuis `src/**/shaders/*.js` (pas de bundler, donc pas
  d'import `?raw`) ; chunks partagés (logdepthbuf, diffusion atmosphérique) réimportés. Le renderer garde
  `logarithmicDepthBuffer: true` (`Cfg.Render.LOGARITHMIC_DEPTH_BUFFER`, near 0,5 / far 60000) et TOUS les
  `ShaderMaterial` incluent les 4 chunks `logdepthbuf_*` (S1 § 1, § 14.1). Tone mapping ACES Filmic.
- **Raison** : la spec l'exige (scintillement de profondeur sinon, 0,5 m à 60 km) ; la profondeur inversée de
  Godot (D-10 godot) n'a pas d'équivalent ni n'a de raison d'être ici.
- **Écarté** : fichiers `.glsl` chargés au runtime (asynchrone, casse les tests de source) ; profondeur
  logarithmique « maison » (three la fournit).

## D-11 — 2026-12-17 — Interface DOM/CSS, audio WebAudio procédural, sauvegarde `localStorage`

- **Décision** : ATH et menus en DOM/CSS en surimpression du canvas (`div#hud`), thème holographique en CSS
  (verre teinté, lueur cyan, lignes de balayage, coins biseautés — `backdrop-filter` etc.) ; minicarte en canvas
  2D ; scanner en 2ᵉ scène (même renderer, viewport/scissor) ; audio 100 % procédural (`AudioContext` :
  oscillateurs, filtres, bruit) ; sauvegarde JSON version 1 dans `localStorage` ("trois-planetes/save"), clef et
  stockage injectables pour les tests.
- **Raison** : ce sont les techniques décrites par les specs S4 (le jeu d'origine les utilisait) ; equivalents
  directs, capturables avec le rendu.
- **Écarté** : ATH en 3D dans la scène (l'humain avait refusé l'inclinaison 3D) ; fichiers audio.

## D-12 — 2026-12-17 — Scène et aperçu construits en code ; `open_preview` comme la « scène » de prévisualisation

- **Décision** : la scène three est assemblée en JS (modules d'intégration, `main.js`) ; aucun fichier de scène.
  L'aperçu du monde des captures J1 (`world_preview.js`, outil de l'architecte) est ouvert par la commande de
  debug `open_preview` : le crochet de debug ne connaît qu'une scène (celle de `main.js`), contrairement à la
  clé `"scene"` des scénarios Godot.
- **Raison** : transpose de D-12 godot (godot-mcp → rien à remplacer : la scène EST du code) ; le format de
  scénario du gabarit (`src/debug/debug_hook.js`) ne porte pas de scène.
- **Écarté** : pages HTML multiples (le pilote ne lance qu'`index.html?scenario=…`).

## D-13 — 2026-12-17 — Tests `node --test`, porte `tools/check.sh`, captures `tools/screens.sh`

- **Décision** : `node --test` (`node:test`, `node:assert/strict`) : `game/tests/unit/` (sim pure, formatteurs),
  `game/tests/integration/` (structure des scènes three SANS `WebGLRenderer` — three s'importe en Node). Porte de
  chaque ticket : `tools/check.sh` (types tsc → tests → ESLint → noms obsolètes → chargement des modules dans
  Chromium headless, avertissements = erreurs). Captures : scénarios JSON joués par `debugHook`
  (Chromium headless, SwiftShader, 1280 × 720), `tools/screens.sh`.
- **Raison** : même méthode que l'original (tests + captures), outils natifs de la pile ; le gabarit les fournit.
- **Écarté** : vitest/jest (dépendances) ; Playwright en direct (le navigateur pilote de l'usine, sans
  dépendance, fait le même travail) ; captures dans un éditeur (non reproductibles).

## D-14 — 2026-12-17 — Arborescence du jeu (gabarit)

- **Décision** : `game/index.html`, `game/src/main.js`, `src/core/` (`cfg.js`, `events.js`, `ids.js`, `types/`,
  `ship_input.js`, `input_setup.js`, `assets.js`, `save_game.js` + `loop.js`, `actions.js` du gabarit), `sim/`,
  `world/`, `entities/`, `ai/`, `fx/`, `ui/`, `audio/`, `debug/`, `testbed/`, `tests/{unit,integration}/`,
  `scenarios/`, `assets/{models,materials,sculta,textures,audio,effects}/`. Détail : `03-architecture-threejs.md`.
- **Raison** : couches du jeu d'origine conservées ; `render/` éclaté en `world/` et `fx/` (transpose de D-14
  godot) ; arborescence du gabarit de l'usine.
- **Écarté** : arborescence par scène (mélange logique pure et scène).

## D-15 — 2026-12-17 — Unités, touches physiques, doubles

- **Décision** : mètres, secondes, radians. Touches physiques (`KeyboardEvent.code` : AZERTY = QWERTY), table de
  liaisons construite depuis `Cfg.Keys` (`src/core/input_setup.js`) — pas d'InputMap. Les nombres JavaScript sont
  des doubles : la précaution « flottants simples » du projet d'origine ne s'impose plus.
- **Raison** : module `Actions` du gabarit ; le système fait moins de 25 km, largement sous la précision d'un
  double.
- **Écarté** : touches logiques (AZERTY/QWERTY divergent) ; conversion en flottants simples (aucun besoin).

## D-16 — 2026-12-17 — Rôles : pilote, ouvriers, relecteurs, code de l'usine

- **Décision** : le pilote découpe en tickets, écrit les tickets `contrat`, relit les fins de jalon (vision sur
  captures) ; les ouvriers codent un ticket chacun dans un worktree ; des relecteurs spécialisés relisent ; le
  code de l'usine fait worktrees, vérifications, contrôle de périmètre, fusion. Les contrats passent AVANT les
  tickets qui en dépendent. J0 fait par l'usine à la création du jeu (gabarit, `.tooling`, `tools/`).
  Détail : doc de l'usine (`docs/README.md`).
- **Raison** : méthode qui a réussi 88 tickets sur l'original ; l'intégration, faite avant par un grand modèle,
  devient des tickets `integration` très détaillés.
- **Écarté** : un seul agent qui fait tout (contexte saturé, pas de parallélisme).

---

## Décisions tranchées à la rédaction de ces documents

## D-17 — 2026-12-17 — Noms de classes sans collision ni ambiguïté

- **Décision** : classes pures de `sim/` suffixées `Sim` (`FlightSim`, `GravitySim`…). `Environment` de S2 →
  `FlightEnv` ; `input` → `ShipInput` ; `sky` → `SkySim` ; la planète → `PlanetBody` (confusion évitée avec le
  bloc `Cfg.Planet`) ; le soleil → `SunLight`. En JavaScript il n'y a pas de collision de noms globaux, mais les
  noms de la référence Godot sont conservés pour la relecture croisée ; sont en revanche évités les noms de
  classes three et les globales DOM (liste : `02-stack-threejs.md` § 3.2).
- **Raison** : transpose de D-17 godot ; un nom équivoque coûte cher en relecture.
- **Écarté** : garder `Environment`, `Input`, `Planet`, `Sun` tels quels.

## D-18 — 2026-12-17 — Le contact sol/eau reste décidé par la sim

- **Décision** : `LandingSim` + relief pur décident posé/rebond/crash/eau (hauteur et normale du sol fournies par
  l'appelant : relief pur sur une planète, terrain du banc d'essai au testbed). Il n'y a PAS de filet de
  sécurité physique : les collisions du jeu (vaisseau contre bâtiments, astéroïdes) sont des sphères calculées
  par la sim, comme dans l'original.
- **Raison** : seuils chiffrés (6 m/s, 25°, 10 m/s) testables sans scène ; le maillage des chunks approche le
  relief à ~0,5 m près, la sim reste l'autorité. Transpose de D-18 godot (Jolt → rien).
- **Écarté** : contact par Rapier (non testable unitairement, seuils dépendants du maillage).

## D-19 — 2026-12-17 — Ennemis, missiles, projectiles sans corps physique

- **Décision** : ils sont simulés par la sim (sphères, relief pur) et posés sur des `Object3D`. Seuls le joueur
  et le relief (hauteur/normalle fournies par la sim) comptent pour les contacts.
- **Raison** : comportement identique à l'original et à la référence Godot (D-19 godot) ; un corps par ennemi
  coûterait cher pour une IA loin du joueur.
- **Écarté** : un corps Rapier par ennemi.

## D-20 — 2026-12-17 — Océan : sphère provisoire au J1, océan de la spec (chunks + `aHeight`) au J3

- **Décision** : J1 : sphère au niveau de la mer par planète (`Cfg.Ocean`), provisoire. J3 : l'océan de la spec
  S1 § 9.4 — mesh ENFANT du mesh de terrain, partageant la même géométrie, profondeur par `aHeight`, projection
  sur la sphère de niveau de la mer, écume, Fresnel. La décision godot D-20 (sphère séparée définitive) n'est
  PAS transposée : elle compensait l'absence de géométrie de chunks sous Voxel Tools ; ici les chunks existent.
- **Raison** : fidélité à la spec (le jeu d'origine dessinait l'océan sur la géométrie des chunks).
- **Écarté** : sphère définitive (perd l'écume de la côte et la profondeur par chunk).

## D-21 — 2026-12-17 — Bruit : simplex maison seedé (`src/sim/noise.js`), stats de biomes à vérifier

- **Décision** : `createNoise3D(seed)` dans `src/sim/noise.js` : port de l'algorithme `simplex-noise` v4 du jeu
  d'origine (permutation seedée, même algorithme → mêmes valeurs attendues). Les DEUX bruits par planète
  (continent, crêtes) sont créés paresseusement puis toujours les MÊMES objets (`ReliefRawSim`). Les paramètres
  de `Cfg.Terrain` sont vérifiés jusqu'aux stats cibles (fonds 38 %, herbe 32 %, roche 13 %, neige 9 %, sable
  8 %, ±5) ; re-réglage seulement si le test s'écarte.
- **Raison** : aucun addon de bruit dans la pile tree (la version Godot avait dû passer par `FastNoiseLite`,
  D-21 godot, et re-régler) ; le même module sert au relief pur et (le jour où ils existeraient) aux workers.
- **Écarté** : `simplex-noise` en npm (dépendance de plus) ; `SimplexNoise` des examples de three (supprimé de
  three).

## D-22 — 2026-12-17 — Seuils de durée : appliqués tels quels (JavaScript)

- **Décision** : les seuils de durée des tests écrits pour JavaScript (ex. 100 000 `heightAt` < 400 ms, un pas de
  `CombatSim` 200 projectiles < 2 ms) s'appliquENT TELS QUELS. La valeur mesurée est notée ici au premier
  passage. (La version Godot les multipliait par 10 : GDScript est plus lent. Ici, c'est du JavaScript.)
- **Raison** : même plateforme que le jeu d'origine ; garder la garantie anti-régression.
- **Écarté** : supprimer les tests de performance.

## D-23 — 2026-12-17 — Contrats J1 : `game-contrats-j1/` de ce dossier ; documents Godot supprimés

- **Décision** : les contrats du jalon 1 (J1-01) sont écrits dans `game-contrats-j1/` : `cfg.js` complet (traduit
  de `src/config.ts` de l'original, clés restaurées : `Cfg.Lod.WORKER_COUNT`), `ids.js`, `events.js` (EventMap),
  5 types de vol, stubs (`math_sim`, `flight_sim`, `relief_raw_sim`, `noise`, `quadtree`, `chunk_mesh`,
  `worker_pool`, `planet`, `planet_renderer`, `planet_materials`, `world_env`, `sun`, `stars`, `universe`,
  `chase_camera`, `player`, `main`, `world_preview`, `assets`, `ship_input`, `input_setup`), 3 scénarios, 2
  fichiers de test. Le ticket J1-01 les pose tels quels dans `game/`. Les documents Godot historiques de ce
  dossier (`02-stack-godot.md`, `03-architecture-godot.md`, contrats en `.gd`, `pilote-ancien.md`,
  `usine.ancien.yaml`) sont supprimés : la version Godot du jeu vit dans son propre dépôt, en reference.
- **Raison** : un dossier d'entrée doit décrire UNE stack ; la référence godot reste lisible dans son dépôt.
- **Écarté** : garder les documents Godot « pour mémoire » (duplication désynchronisée).

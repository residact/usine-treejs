# 06 — Vérification

Trois niveaux : la vérification automatique (chaque ticket), les scénarios avec captures (chaque changement
visible), le test humain (chaque fin de jalon). Le lancement par l'usine est décrit dans sa doc
(`docs/README.md`).

---

## 1. Vérification automatique : `tools/check.sh` (porte de chaque ticket)

Elle doit passer à 100 %. Elle est lancée par l'ouvrier (outil `run_check`), puis par l'usine dans le worktree du
ticket (contrôle `check`, délai 600 s), puis sur `main` après fusion. Chaque étape est bornée en interne.

| Étape | Ce qui échoue |
|---|---|
| 1. Types : `tsc --checkJs` strict sur `game/src` et `game/tests` | Erreur de type, JSDoc manquant ou faux, API three inventée ou supprimée (`@types/three` 0.187) |
| 2. Tests : `node --test` (`game/tests/`) | Un test rouge, un test qui dépasse son délai |
| 3. ESLint | Règle de style violée, fichier > 300 lignes (sauf `cfg.js`), > 120 colonnes |
| 4. Noms obsolètes de three | Un motif du tableau de `02-stack-threejs.md` § 4 |
| 5. Chargement de TOUS les modules dans Chromium headless (WebGL logiciel SwiftShader) | Toute erreur OU avertissement console pendant l'import |

Toujours lancer avec un délai : `timeout 600 tools/check.sh`. Tests seuls : `tools/test.sh [fichier]` (code 0
seulement si des tests ont tourné et passent).

### 1.1 Couverture attendue (état final : environ 70 fichiers de tests)

`three` s'importe en Node (math, `Object3D`, graphe de scène) : les tests d'intégration construisent les groupes
**sans `WebGLRenderer`** (structure, noms, hiérarchie, événements, `dispose`). Les modules qui touchent le DOM
(`ui/`, `audio/`) ne s'importent pas en Node : leur partie pure se teste en unitaire, leur partie DOM par
scénarios de capture et test humain.

| Domaine | Fichiers `tests/unit/test_*.test.js` (sim pure, formatteurs) | `tests/integration/test_*.test.js` (scène three sans GPU) |
|---|---|---|
| Socle | math_sim, noise, ship_input, save_game, events (EventMap déclaré), ids | assets (préchargement, modèle absent = erreur), main (structure) |
| Monde | relief_raw_sim (stats de biomes, déterminisme), relief_sim (normale, aplanissement), base_site_sim, sky_sim, sun_path_sim, asteroids_sim, quadtree (split/merge/hystérésis), chunk_mesh (concordance) | planet_renderer (ready, drain), planet (groupes créés), asteroid_field, sun, stars |
| Vol | flight_sim (assistance on/off, freinage, turbo, deux physiques), assist_sim, gravity_sim (fronde), landing_sim, reentry_sim, gas_giant_sim | player (step, événements), chase_camera, landing_gear, wing_pods, engine_fx |
| Combat | combat_sim (dont repère du tireur), aim_sim, lock_on_sim, missile_sim | laser_bolts (compte d'instances), blast_pool (recyclage), loot, turret, player_missiles |
| IA, économie | ai_flight_sim, fighter_ai_sim, harvester_ai_sim, convoy_ai_sim, turret_ai_sim, raid_sim, enemy_economy_sim, economy_sim, mining_sim, base_defense_sim | fighter_states, harvester_states, turret_states (transitions), repair_drone |
| Interface | hud_format, message_queue, marker_math, minimap_project, scanner_math, victory_format | hud (structure libellé + valeur), messages, base_menu (onglets), minimap |

### 1.2 Règles pour les tests (`node --test`)

1. Un fichier de test : `tests/unit/<module>.test.js` (ou `tests/integration/`). Imports : `node:test`
   (`test`), `node:assert/strict` (`assert`). Cas : `test("<cas>", () => { … })`.
2. Flottants : `assert.ok(Math.abs(obtenu - attendu) < tolérance)` (ou `assert_approx_equal` maison). Jamais
   `assert.equal` sur un `float` calculé.
3. **Valeurs** : comparer à une clé `Cfg`, pas à un littéral recopié. Sinon le moindre réglage casse les tests.
4. **Exemples chiffrés du ticket** : chaque exemple du ticket devient un test.
5. **Tests de régression** pour chaque bug connu : interception dans le repère du tireur, valeur par défaut d'un
   paramètre optionnel (le pool !), fronde, freinage qui ne recule pas, fronts montants lus avant le vidage,
   libellés de l'ATH.
6. Scène : pas de GPU — on construit les groupes en Node (jamais de `WebGLRenderer`), on teste la structure, les
   valeurs, les événements (`events.on`), le `dispose`. Le rendu se vérifie par capture.
7. IA : les machines à états se testent en pilotant leurs transitions directement (pas de navigateur).
8. Aucune allocation par frame : un test appelle deux fois la fonction et vérifie que l'objet renvoyé est le même
   (`assert.strictEqual` sur l'identité) ou que le tableau fourni est réutilisé.
9. Délai : un test ne dépasse pas 10 s. Les seuils de durée des specs (écrits pour JavaScript) s'appliquent tels
   quels (DECISIONS D-22) ; la valeur mesurée est notée au premier passage.
10. **Interdits** : assertion triviale, test affaibli, `test.skip`/`t.skip` pour cacher un échec, test supprimé.

---

## 2. Scénarios et captures

**Outil** : le crochet de debug du gabarit (`src/debug/debug_hook.js`, fichier réservé) joue un fichier
`scenarios/<nom>.json` dans Chromium headless (SwiftShader, 1280 × 720), via `tools/screens.sh`. Le résultat est
publié dans `window.__usine` (`{ done, code, failures }`) ; les captures PNG sont enregistrées par le navigateur
pilote (HUD DOM compris).

Format (rappel, en-tête de `debug_hook.js`) : `{"steps": [ … ]}` — PAS de clé `"scene"` (le hook ne connaît qu'une
scène : celle de `main.js`). Étapes : `wait_frames`, `wait_seconds`, `call` (+ `args`), `expect` (+ `equals`,
`min`, `max`), `wait_until` (+ `timeout`), `press` (action, `seconds`), `screenshot` (nom). Commande intégrée :
`hold` [action, secondes] (appui sans bloquer le scénario). Code de sortie : 0 = OK ; 1 = étape fausse, commande
inconnue ou erreur ; 2 = délai dépassé (`?max-seconds=N`, défaut 120).

**Règles** :
1. Toute erreur console pendant un scénario (exception non attrapée, erreur WebGL/shader) fait échouer le
   scénario (`tools/web/scenario.mjs`).
2. Le pilote **regarde chaque capture** (vision) avant de valider. Il décrit en une phrase ce qu'il voit et le
   compare au critère.
3. Après une téléportation : attendre (large) puis `expect terrain_ready = true`, AVANT la capture.
4. Les arguments JSON sont des flottants. Planète : 0 = A (Terra), 1 = B (Kharon), 2 = C (Mineria).
5. Nom de capture : `<jalon>-<point>` (ex. `j1-space-8km`).

### 2.1 Points de capture standard (`scenarios/std_*.json`)

| Fichier | Étapes (après `wait_seconds` 3 au démarrage) | Vérifie |
|---|---|---|
| `std_space.json` | `call teleport [0, 8000, 20, 0, -90]` · attente · `expect terrain_ready true` · `screenshot std-space` | Planète entière, halo, aucun trou |
| `std_approach.json` | `call teleport [0, 1000, 20, 0, -50]` · attente · `screenshot std-approach` | Relief, LOD sans saut |
| `std_low.json` | `call teleport [0, 50, 20, 0, 0]` · attente · `screenshot std-low` | Détail du sol, biomes |
| `std_sea.json` | `call teleport [0, 2, 0, 0, 0]` · attente · `screenshot std-sea` | Écume, reflets, Fresnel |
| `std_sunset.json` | `call teleport [0, 50, 20, 0, 0]` · `call set_sun_phase [0.25]` · attente · `screenshot std-sunset` | Ciel orangé, ombres longues |

Exemple complet (`scenarios/std_space.json`) :

```json
{"steps": [{"wait_seconds": 3},
  {"call": "teleport", "args": [0, 8000, 20, 0, -90]},
  {"wait_seconds": 15}, {"expect": "terrain_ready", "equals": true},
  {"expect": "player_alive", "equals": true}, {"screenshot": "std-space"}]}
```

### 2.2 Scénarios de jalon (à écrire par le ticket `integration` du jalon)

| Fichier | Étapes clés | Attendu |
|---|---|---|
| `j2_crash_60.json` | `teleport [0, 200, 20, 0, -60]`, `press flight_assist` (assistance coupée), `set_speed [60]`, `wait_seconds 8` | `player_alive` = false ; capture : débris, explosion, message de destruction |
| `j2_land_soft.json` | `goto_player_base`, `press lift_up 0.5`, attente, laisser redescendre | `player_landed` = true, `player_hp` = max |
| `j2_takeoff_z.json` | Sur le pad, `press thrust_forward 4` | `player_hp` inchangé, `player_landed` = false |
| `j3_dive_1400.json` | `teleport [0, 1500, 20, 0, -30]`, `set_speed [1400]` | Message « COQUE EN FUSION », puis `player_alive` = false |
| `j3_graze_1000.json` | `teleport [0, 1400, 20, 0, -10]`, `set_speed [1000]` | `heat` < 1, plasma visible, `player_alive` = true |
| `j3_air_turbo.json` | `teleport [0, 100, 20, 0, 0]`, `call hold ["boost", 10]`, `press thrust_forward 10` | `player_speed` ≤ 82 ; message « turbo indisponible » |
| `j5_mine.json` | `goto_deposit [0, 20]`, `press interact 5` | `cargo_total` > 0 ; capture du rayon extracteur |
| `j6_loot.json` | `drop_loot [300]`, `wait_seconds 10` | `credits` ou `cargo_total` augmente |
| `j6_fire.json` | `face_nearest_enemy`, `force_fire [3]` | Captures : traits rouges, impacts, explosion (pools de particules/shaders) |
| `j11_convoy.json` | `spawn_convoy`, `goto_convoy [600]`, `wait_seconds 10` | `convoy` renvoie un état ; escortes qui engagent |
| `j12_gas_giant.json` | `goto_gas_giant [6000]`, puis `[300]`, puis `[-1200]`, une capture à chaque | Bandes, brume, voile intérieur, pression qui monte |
| `j12_deep_sky.json` | `teleport [0, 8000, 20, 0, 0]`, `set_sun_phase [0.75]`, `look_dir` vers le trou noir | Nébuleuse, trou noir, vide d'étoiles |
| `testbed_*.json` | première étape : `call open_testbed` (commande enregistrée par le jeu) | Vol, atterrissage, IA, effets sur terrain plat |

### 2.3 Limites connues

- SwiftShader est **très lent** : FPS et durées ne sont pas représentatifs. Pour une durée : lire l'état
  (`expect`) ou `game.state.perf` (ms de sim/rendu, mesurés par `tools/smoke.sh`).
- La souris n'est pas capturée en headless : passer par `press`, `look_dir` et les commandes de debug.
- Les chunks se maillent avec un budget par image : toujours `terrain_ready` (`wait_until`) avant une capture.
- Pour attendre : `wait_until` (commande, `equals`/`min`/`max`, `timeout`) — le hook du gabarit a cette étape.
- `press` bloque le scénario pendant l'appui. Pour tenir deux actions en même temps : `call hold` puis `press`.

---

## 3. Simulation hors jeu (réglages)

Pour la physique et l'équilibrage, le pilote écrit un script jetable hors du dépôt (dans le dossier de travail de
l'usine) qui enchaîne les classes pures (`FlightEnv` → `AssistSim` → `FlightSim` → `AssistSim` → `ReentrySim`)
sur une grille de cas. Lancement : `node <script.mjs>` (imports relatifs de `game/src/sim/` ; la sim est pure,
`three` se résout via `.tooling`).
Exemple réel : rentrée sur une grille vitesse (300 à 1600 m/s) × angle (5° à 80°) × assistance (oui/non) ;
mesurer la charge maximale, le temps avant la première alerte, l'issue (survie, sol, désintégration).

---

## 4. Relecture de fin de jalon par le pilote (vision)

1. `tools/check.sh` vert sur `main`.
2. Tous les scénarios `std_*` et ceux du jalon passent (code 0).
3. Pour chaque capture : une phrase « je vois … ». Comparer au critère de sortie du jalon (`04-plan-jalons.md`).
4. Défaut visible → ticket de correction précis (capture jointe, ce qui est attendu, valeur Cfg concernée).
5. Puis message à l'humain : 5 lignes de résumé et la liste du § 5.

---

## 5. Test humain de fin de jalon

Lancement pour l'humain : `tools/jouer.sh [port]` (sert le jeu et indique l'URL à ouvrir dans un navigateur).

| Jalon | À essayer |
|---|---|
| J1 | Descendre de 8 km au sol : trous ou sauts de LOD ? La souris est-elle naturelle ? Le décor tremble-t-il à pleine vitesse ? Le banc d'essai répond-il ? |
| J2 | Décoller avec Z, survoler, se poser sur le pad, s'écraser exprès, toucher l'eau |
| J3 | Entrée dans l'atmosphère de jour, coucher de soleil, vue de l'espace, entrée trop rapide |
| J4 | Voyager entre les trois planètes, se poser sur sa base, réapparaître |
| J5 | Un cycle complet : miner 10 unités, vendre, acheter une amélioration |
| J6 | Tirer, lisibilité des lasers de loin, explosions |
| J7–J9 | Intercepter un récolteur, survivre à un raid de menace 2, puis de menace 4 avec des défenses |
| J10 | Partie de 30 minutes, quitter, relancer (sauvegarde) |
| J11–J12 | Fronde autour de Terra, minage d'astéroïde, abattre un convoi, plonger dans la géante |

---

## 6. Budget de performance (sur un vrai GPU, jamais sous SwiftShader)

Mesure par `stats()` (commande de debug), qui lit `renderer.info` (appels de dessin, triangles, géométries,
textures) et `game.state.perf` (ms de simulation et de rendu, lissés et cumulés) ; `tools/smoke.sh` mesure le même
correspondant en headless et vérifie qu'après `dispose()` il ne reste rien.

| Mesure | Cible | Moniteur |
|---|---|---|
| FPS | 60 sur un PC correct | `stats()` (images par seconde mesurées) |
| Appels de dessin | < 300 | `renderer.info.render.calls` |
| Triangles | noté à chaque jalon (pas de cible fixée par l'original) ; ≤ 25000 par modèle | `renderer.info.render.triangles` ; `tools/asset.sh` |
| Objets GPU | stable sur 10 s de vol (aucune création par image) ; rien après `dispose()` | `renderer.info.memory` (géométries, textures) |
| Allocations | aucune dans `update`, `frame`, `step_*` | Relecture + test d'identité (§ 1.2, règle 8) |
| Projectiles simultanés | 200 à 60 FPS | Scénario `force_fire` + `stats()` |
| Terrain | aucun trou à 150–1000 m/s | Capture + `stats()` (chunks visibles, file du pool) |
| Démarrage | un seul écran de chargement : modèles préchargés, terrain prêt autour du pad | `terrain_ready` |
| Modèles | ≤ 25000 triangles, ≤ 1024 Ko par `.glb`, textures ≤ 2048 px | budgets `usine.yaml` |

Si les appels de dessin dépassent 300 : regrouper les chunks (`Cfg.Lod.MERGE_FACTOR`), réduire la profondeur
maximale (`Cfg.Lod.MAX_DEPTH`) ou la distance de découpage, couper les ombres des petits objets. Chaque réglage =
ticket `contrat` + mesure avant/après dans `DECISIONS.md`.

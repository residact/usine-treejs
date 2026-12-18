# 02 — Stack Three.js, réglages, règles de code

Ce fichier est la loi pour tout code du jeu. Un relecteur rejette un ticket qui viole une règle du § 3, § 4 ou § 5.
Il transpose, pour ce jeu, le pack Three.js de l'usine (`docs/THREEJS.md` de l'usine Tree.js) et la stack que le jeu
d'origine (Three.js, navigateur) et sa version Godot (reference, lecture seule) avaient retenue.

---

## 1. Stack et versions épinglées

| Domaine | Outil | Version | Où | Remarque |
|---|---|---|---|---|
| Moteur | **Three.js** | 0.187.0 (r187) | `.tooling/node_modules/three` | `WebGLRenderer` (WebGL 2). Ni WebGPU ni TSL |
| Plateforme | Navigateur (Chromium, Firefox) | — | servi en HTTP local | **Pas de bundler** : modules natifs + importmap de `game/index.html` |
| Langage | **JavaScript ES2023, modules natifs, JSDoc typé** | Node 22 | `game/src/` | vérifié par `tsc --checkJs` (TypeScript 5.9 dans `.tooling`) |
| Types | `@types/three` | 0.187.0 (même révision) | `.tooling/node_modules/@types` | `tsc` attrape les API inventées ou supprimées |
| Lint | **ESLint** (flat config, `game/eslint.config.mjs`) | 10.17 | `.tooling/node_modules/eslint` | 120 colonnes, 300 lignes par fichier, `eqeqeq`, `prefer-const`… |
| Tests | **`node --test`** (`node:test`, `node:assert/strict`) | Node 22 | `game/tests/unit/`, `game/tests/integration/` | simulation pure, sans navigateur |
| Contrôles navigateur | Chromium headless (`chrome-headless-shell`, WebGL logiciel ANGLE + SwiftShader) | `.bin/chrome` | piloté par DevTools (`tools/web/browser.mjs`) | équivalent de Xvfb + lavapipe côté Godot |
| Physique | **Simulation maison pure** dans `src/sim/` | — | `src/sim/` | équivalent de Jolt côté Godot ; **Rapier** (`@dimforge/rapier3d-compat` 0.21, WASM) réservé, non utilisé au J1 (DECISIONS D-02) |
| Modèles 3D | **sculta** (script → `.glb`) puis **gltfpack** (meshoptimizer) | `.bin/gltfpack` | `tools/asset.sh` | chargés par `GLTFLoader` (`three/addons/`) |
| Matériaux | **Material Maker** (optionnel) | `.bin/material_maker/` | `game/assets/materials/` | textures procédurales PNG ; sinon textures procédurales en code/GLSL |
| Effets | particules `Points`/`InstancedMesh` maison + shaders GLSL | — | `src/fx/` | `three.quarks` est une option de l'usine mais n'est pas reprise (D-07) |
| Audio | **WebAudio procédural** (aucun fichier) | — | `src/audio/` | oscillateurs, filtres, bruit |
| Interface | **DOM/CSS** en surimpression du canvas | — | `src/ui/`, `game/index.html` | capturé avec le rendu par `tools/screens.sh` |

**Dépendances autorisées : seulement celles de ce tableau** (elles viennent de `.tooling`, lié par le workspace
prepare de l'usine ; import via l'importmap : `three`, `three/addons/`, `rapier`). Ajouter une dépendance = décision
humaine + entrée dans `DECISIONS.md`. Changer une version = `tools/setup.sh` + entrée dans `DECISIONS.md`.

---

## 2. Fichiers du projet (réservés) et réglages

Fichiers réservés de l'usine (`workspace.reserved` de `usine.yaml`, chemins depuis la racine du dépôt) :
`usine.yaml`, `tools/`, `tickets/`, `docs/`, `game/index.html`, `game/src/core/`, `game/src/debug/debug_hook.js`,
`.gitignore`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`. Un ticket `code`, `shader` ou `asset`
qui y touche est rejeté ; seuls `architecture`, `contrat` et `integration` peuvent les toucher s'ils les listent.

| Réglage | Où | Valeur | Pourquoi |
|---|---|---|---|
| Importmap | `game/index.html` | `three` → `/vendor/three/build/three.module.js`, `three/addons/` → `/vendor/three/examples/jsm/`, `rapier` → `/vendor/rapier/dist/rapier.mjs` | pas de bundler ; `/vendor/*` servi depuis `.tooling` par `tools/web/serve.mjs` |
| Canvas + HUD | `game/index.html` | `<canvas id="game">`, `<div id="hud">` (pointer-events none) | le HUD DOM est capturé avec le rendu |
| Renderer | `src/main.js` | `antialias: true`, `logarithmicDepthBuffer: Cfg.Render.LOGARITHMIC_DEPTH_BUFFER`, pixel ratio ≤ `Cfg.Render.MAX_PIXEL_RATIO` (2) | S1 § 1 : pas de scintillement de 0,5 m à 60 km |
| Caméra | `src/main.js` | perspective fov `Cfg.Render.FOV` (70), near `Cfg.Render.NEAR` (0,5), far `Cfg.Render.FAR` (60000) | — |
| Tone mapping | `src/world/world_env.js` (J1-12) | ACES Filmic (`renderer.toneMapping`) | comme l'original |
| Fond | scène | noir | S1 § 1 |
| Gravité par défaut | — | **aucune** : la gravité est sommée par la sim (`GravitySim`, J2) | les planètes attirent le vaisseau, pas le moteur |
| Boucle | `src/core/loop.js` (gabarit) | `FixedStepper` : pas `Cfg.Sim.DT` (1/60 s), `Cfg.Sim.MAX_STEPS_PER_FRAME` (5) pas max, alpha d'interpolation | spec S2 § 2 ; anti-spirale |
| Horloge | `src/main.js` | `THREE.Timer` (et non `Clock`, déprécié) | THREEJS.md § 2 |
| Fenêtre des scénarios | `tools/web/scenario.mjs` | 1280 × 720 | captures reproductibles |
| Types | `game/tsconfig.json` | `strict: true`, `checkJs: true`, target ES2023, paths three/rapier → `.tooling` | — |
| Lint | `game/eslint.config.mjs` | voir § 1 | — |

### 2.1 Actions (noms exacts — ce sont les clés de `Cfg.Keys` et les actions de `src/core/actions.js`)

Il n'y a pas d'InputMap : `src/core/input_setup.js` construit une table de liaisons (action → codes
`KeyboardEvent.code`, ou `"Mouse0"`..`"Mouse2"` pour les boutons de la souris) depuis `Cfg.Keys`, que le module
`Actions` du gabarit consomme. Touches **physiques** : AZERTY = QWERTY (le code `ControlLeft`/`ShiftLeft` distingue
déjà la moitié gauche du clavier).

| Action | Touche physique (QWERTY) | AZERTY | Action | Touche physique | AZERTY |
|---|---|---|---|---|---|
| `thrust_forward` | W | Z | `boost` | Shift gauche (`ShiftLeft`) | Maj |
| `thrust_back` | S | S | `interact` | F | F |
| `roll_left` | A | Q | `gear` | G | G |
| `roll_right` | D | D | `flight_assist` | V | V |
| `yaw_left` | Q | A | `base_menu` | B | B |
| `yaw_right` | E | E | `missile` | R + clic droit (`Mouse2`) | R |
| `strafe_left` | Flèche gauche | idem | `minimap` | M (position QWERTY) | , |
| `strafe_right` | Flèche droite | idem | `pause` | Échap (`Escape`) | Échap |
| `lift_up` | Espace (`Space`) | idem | `fire` | clic gauche (`Mouse0`) | — |
| `lift_down` | Ctrl gauche (`ControlLeft`) | idem | | | |

La souris est capturée par le pointer lock du canvas (`requestPointerLock`) ; `movementX/Y` alimentent le manche
virtuel de `ShipInput` (S2 § 1).

---

## 3. Règles de code JavaScript (non négociables)

1. **Typage JSDoc partout.** Chaque membre public a ses `@param`/`@returns` ; `tsc --checkJs` strict passe.
   `@ts-expect-error` seulement pour les liaisons voulues de l'usine (`window.__game`, `window.__usine`, écriture
   volontairement illégale d'un test) ; **`@ts-ignore` interdit**.
2. **Aucun nombre magique de gameplay.** Toute valeur vient de `Cfg` : `Cfg.Ship.MAX_SPEED_SPACE`.
   Seul un ticket `contrat` modifie `game/src/core/cfg.js` (fichier réservé). Tolérés en dur : 0, 1, 2, 0.5, PI,
   TAU, et les constantes purement visuelles listées par la spec (annexe A de S3) déclarées en `const` en tête du
   fichier. `antialias: true` du renderer est listé par S1 § 1.
3. **`src/sim/` est pur.** Classes et fonctions exportées, sans DOM ni `window` ni renderer ni scène ni Mesh
   (S1 § 0). Autorisé : classes mathématiques de three (`Vector3`, `Quaternion`, `Matrix4`, `Color`, `MathUtils`),
   `Cfg`, `Ids`, `src/core/types/`, autres modules de `sim/`. Testé avec `node --test`, sans navigateur.
4. **Aucune allocation par frame dans les boucles chaudes** (`update`, `frame`, fonctions `step_*` de `sim/`).
   Pas d'objets neufs (contrairement à Godot, `THREE.Vector3` et `Quaternion` sont des OBJETS en JavaScript) :
   temporaires au niveau du module, membres réutilisés, pools à capacité fixe (projectiles, impacts, explosions),
   et fonctions qui écrivent dans un `out` fourni (les contrats de `game-contrats-j1/` le font déjà).
5. **`dt` partout.** Tout mouvement est multiplié par le pas (`FixedStepper` donne un pas constant ; le rendu
   interpole avec l'`alpha` renvoyé par `advance`). Jamais de valeur par frame.
6. **300 lignes au maximum par fichier.** Exception : `game/src/core/cfg.js` (source unique des valeurs de
   réglage ; `eslint-disable max-lines` en tête, comme `cfg.gd` avait son `gdlint: disable`). Au-delà : découper.
7. **Événements typés.** Un événement se déclare dans l'`EventMap` de `src/core/events.js` par un ticket
   `contrat` AVANT d'être émis. Émission : `events.emit("message", { text, kind, duration })` — une charge utile
   objet (camelCase). Écoute : `events.on("message", handler)` (renvoie le désabonnement).
8. **Pas de globales**, sauf `window.__game` (pilotage de l'usine : smoke, captures, `three_console`). Tout le
   reste s'exporte par modules.
9. **Noms** : identifiants en anglais ; fichiers `snake_case.js`, classes `PascalCase`, fonctions et variables
   `camelCase`, constantes `UPPER_SNAKE_CASE`, 2 espaces. Un fichier `foo_bar.js` exporte la classe `FooBar`.
10. **Commentaires en français**, courts. Commentaire de doc sur chaque membre public (JSDoc).
11. **Cas limites protégés** : normaliser un vecteur nul (tester `lengthSq() > 1e-12` avant),
    `acos` borné à [−1, 1], divisions par zéro, quaternion renormalisé après intégration, `smoothstep` dégénéré
    (edge0 == edge1), modulo négatif (phase du soleil : `((v % 1) + 1) % 1`).
12. **Stubs** : `console.error("non implémenté : ticket J1-NN")` puis une valeur de retour neutre typée
    (0, false, "", objet neutre) ; `throw new Error(...)` seulement s'il n'existe pas de valeur neutre
    (ex. `buildChunkData`). L'ouvrier remplace le corps, jamais la signature.
13. **Interdits pour faire passer la vérification** : `@ts-ignore`, désactiver ou affaiblir un test, assertion
    triviale, toucher un fichier réservé (§ 2), `eslint-disable` sans décision dans `DECISIONS.md`.
14. **Scène et shaders construits en code.** Pas de fichier de scène : la scène three est assemblée en JS
    (modules d'intégration, `main.js`). GLSL en gabarits de chaîne dans `src/**/shaders/*.js` (pas de bundler,
    donc pas d'import `?raw`) ; les chunks partagés (logdepthbuf, diffusion) sont des chaînes exportées et
    réimportées.
15. **Ressources** : les `.glb` ne sont chargés que par `src/core/assets.js` (`GLTFLoader`, préchargement) ;
    toute `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget` créé est `dispose()` à la fin — le smoke
    test vérifie qu'il ne reste rien (`renderer.info.memory`).
16. **Unités** : mètres, secondes, radians. Degrés seulement dans `Cfg` quand la clé finit par `_DEG` (ex.
    `Cfg.Spawn.LAT_DEG`), convertis par `deg()` (= `THREE.MathUtils.degToRad`) à l'usage. Les clés héritées de la
    config d'origine gardent leur nom : une clé sans `_DEG` est en radians (déjà convertie par `deg()` dans
    `cfg.js`, ex. `Cfg.Landing.MAX_TILT`).
17. **Précision** : les nombres JavaScript sont des doubles — la précaution « flottants simples » du projet
    d'origine (système < 25 km) ne s'impose plus ; rester quand même dans les échelles du jeu (km, pas 10⁶ m).

### 3.1 Ce qui est traité comme erreur

`tools/check.sh` échoue si : une erreur `tsc` (strict + checkJs) ; un test `node --test` rouge ou qui dépasse son
délai ; une erreur ESLint ; un nom obsoléte du § 4 ; une erreur OU un avertissement console pendant le chargement
des modules dans Chromium (`tools/web/check_modules.mjs`). `no-unused-vars` ignore les paramètres préfixés `_`
(les stubs ont des paramètres inutilisés).

### 3.2 Noms évités (classes three, globales DOM)

En JavaScript les modules n'ont pas de collision de noms globaux, mais un nom équivoque coûte cher en relecture.
Ne jamais nommer une classe exportée : ni une classe de three (`Scene`, `Camera`, `Mesh`, `Material`, `Light`,
`Clock`, `Timer`, `Texture`, `Group`, `Vector3`…), ni une globale DOM (`name`, `length`, `status`, `top`, `closed`,
`open`, `focus`, `blur`, `history`, `location`, `screen`, `performance`, `event`…).
Équivalents utilisés dans ce projet : `FlightEnv` (ex `Environment` de S2), `ShipInput`, `ChaseCamera`,
`Universe`, `PlanetBody`, `SunLight`, `SkySim` (ex `sky.ts`). Doute → outil `three_api`.

---

## 4. API three supprimées ou obsolètes (interdites)

`tools/check.sh` (étape « noms obsolètes ») cherche ces motifs. Un seul trouvé = échec. La liste vient de
`docs/THREEJS.md` § 2 (mémoire des versions précédentes de three) :

| Interdit | Equivalent current |
|---|---|
| `Geometry`, `Face3` | `BufferGeometry` |
| `sRGBEncoding`, `outputEncoding`, `texture.encoding`, `.encoding =` | `SRGBColorSpace` / `NoColorSpace` (`colorSpace`) |
| `THREE.Math` | `THREE.MathUtils` |
| `Clock` | `THREE.Timer` |
| `useLegacyLights` | (supprimé : intensités physiques par défaut) |
| `mergeBufferGeometries` | `BufferGeometryUtils.mergeGeometries` (`three/addons/`) |
| `examples/jsm/…` (chemin d'import) | `three/addons/…` (importmap) |
| `WebGLMultipleRenderTargets` | supprimé de three (check.sh le cherche) ; le scanner (2ᵉ scène, viewport/scissor) n'en a pas besoin |

**Règle** : en cas de doute sur une classe, une méthode, une propriété ou une constante, utiliser l'outil
`three_api` (référence de l'API r187 indexée depuis `@types/three`, `.cache/three-api/`). Ne jamais deviner.
`ColorManagement` actif : textures de couleur en `SRGBColorSpace`, textures de données en `NoColorSpace`.

---

## 5. Repères et conventions 3D

| Sujet | Convention |
|---|---|
| Repère du jeu | **repère glTF : +Y haut, +Z avant (nez), −X droite** (donc +X gauche). C'est EXACTEMENT le repère que disent les specs : aucune conversion de cotes |
| Modèles `.glb` | Écrits directement dans ce repère : nez, canon, entrée de bâtiment vers **+Z**. Aucune rotation au chargement (05-lecons § 4) |
| Repère sculta | `tools/asset.sh` : nez = **−Y sculta**, haut = **+Z sculta** ; l'export glTF envoie (x, y, z)sculta vers (x, z, −y) (THREEJS.md § 2) |
| Roulis | Positif = aile droite qui descend (= aile gauche qui monte), comme l'original (S2 § 0.1) |
| Vitesse angulaire locale | Cible FA ON : x = −pitch × pitchRate, y = −yaw × yawRate, z = +roll × rollRate ; poussée avant = +Z local ; `strafe > 0` = droite = −X local (S2 § 0.1, § 3.4) |
| Pivots | Vaisseaux au centre de masse ; bâtiments posés à y = 0 ; pièces mobiles : pivot à l'origine |
| Pièces mobiles | Modèles séparés : tête de tourelle, parabole radar, jambes de train, nacelles (S5) |
| Planètes | Coordonnées locales au centre de la planète, sans rotation ; position monde = `Cfg.Planet.PLANETS[i].position` |
| Repère tangent local | nord = projection de (0, 1, 0) sur le plan tangent, repli (0, 0, −1) aux pôles ; est = cross(up, nord) normalisé (S1 § 5) — pour placer les bâtiments |
| Budget | 25000 triangles par modèle, 1024 Ko par `.glb`, 2048 px par texture (`usine.yaml` budgets) |

---

## 6. Licences

- **Vaisseau du joueur** : œuvre dérivée du S-32 Kite de madashstudio (CC BY 4.0). Le texte « Vaisseau d'après le
  S-32 Kite de madashstudio (CC BY 4.0) » est affiché en permanence en bas de l'écran et dans le menu pause.
- **sculta** (GPL-3.0) : outil de build seulement. Le jeu n'embarque que les `.glb` produits.
- **three, @types/three** : MIT. **Rapier** : voir sa licence dans `.tooling/node_modules/@dimforge/rapier3d-compat/`.
- **Ne pas recréer les assets d'un jeu existant.** Les inspirations (No Man's Sky, Elite, Star Citizen) concernent
  les mécaniques.

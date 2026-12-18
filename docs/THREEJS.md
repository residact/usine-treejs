# Le pack Three.js de l'usine

Ce document fixe la pile technique que l'usine impose à un jeu Three.js, les conventions, et l'outillage. Il remplace, pour
Three.js, ce que l'usine Godot disait de Godot 4.8 (API, GUT, gdlint, godot-mcp, Xvfb/lavapipe…). Le fonctionnement général
de l'usine (phases, tickets, agents) est inchangé : `docs/README.md`.

## 1. Pile imposée
| Sujet | Choix | Pourquoi |
|---|---|---|
| Moteur | **Three.js r187 (0.187.0)**, `WebGLRenderer` (WebGL 2). Ni WebGPU ni TSL | WebGL tourne en headless (SwiftShader) ; TSL change à chaque révision |
| Plateforme | Navigateur (Chromium, Firefox) servi en HTTP local ; pas de bundler | Aucun outil de build à faire échouer ; les agents lisent ce qui s'exécute |
| Langage | **JavaScript ES2023, modules natifs, JSDoc typé**, vérifié par `tsc --checkJs` | Équivalent du « GDScript typé, avertissements = erreurs » |
| Import de three | importmap de `game/index.html` : `three` → `/vendor/three/build/three.module.js`, `three/addons/` → `/vendor/three/examples/jsm/`, `rapier` → `/vendor/rapier/dist/rapier.mjs` | `tools/web/serve.mjs` sert `/vendor/*` depuis `.tooling/node_modules` |
| Types | `@types/three@0.187.0` (même révision que three) | `tsc` attrape les API inventées ou supprimées |
| Lint | ESLint 10 (flat config, `eslint.config.mjs` du jeu) : 120 colonnes, 300 lignes par fichier, `eqeqeq`, `prefer-const`, noms… | Équivalent de gdlint |
| Tests | `node --test` (module `node:test`) : `game/tests/unit/**/*.test.js` (simulation pure, sans navigateur) | Équivalent de GUT |
| Contrôles dans le navigateur | Chromium headless (`chrome-headless-shell`, WebGL logiciel ANGLE + SwiftShader) piloté par DevTools (`tools/web/browser.mjs`, sans dépendance) | Équivalent de Xvfb + lavapipe |
| Physique | Simulation maison pure dans `src/sim/` ; **Rapier** (`@dimforge/rapier3d-compat`, WASM) pour les corps rigides si le jeu en a besoin | Équivalent de Jolt |
| Modèles 3D | **sculta** (script → `.glb`) puis **gltfpack** (meshoptimizer) ; chargés par `GLTFLoader` | Inchangé (agnostique du moteur) |
| Matériaux, effets | textures procédurales (Material Maker en ligne de commande, ou code), particules `Points`/`InstancedMesh` maison ou three.quarks | Équivalents de Material Maker / Effekseer |
| Audio | WebAudio procédural (aucun fichier) | Équivalent d'`AudioStreamGenerator` |
| Interface | DOM/CSS en surimpression du canvas (capturé avec le rendu) | Équivalent des `Control` |

## 2. Conventions de code
- **Repère = glTF** : Y haut, **+Z avant (nez)**, **−X droite**, mètres, radians. Les `.glb` ont leur nez vers +Z (sculta :
  nez = −Y sculta, haut = +Z sculta ; l'export glTF envoie (x, y, z)sculta vers (x, z, −y)).
- Fichiers `snake_case.js`, classes `PascalCase`, fonctions et variables `camelCase`, constantes `UPPER_SNAKE_CASE`, 2 espaces.
- **Aucune valeur de réglage en dur** : une seule source, `src/core/cfg.js` (`Cfg.Bloc.CLE_EN_SNAKE`, objets gelés).
- Couches : `src/core/` (contrats : cfg, types, événements, actions) ← `src/sim/` (logique **pure** : ni DOM, ni `renderer`, ni
  scène ; peut importer les classes mathématiques de three ; testable avec `node --test`) ← `src/world/`, `src/entities/`,
  `src/fx/`, `src/ui/`, `src/audio/`, `src/ai/` ← modules d'intégration `src/*.js` ← `main.js`.
- Communication montante par `events` (`src/core/events.js`). Pas de globales, sauf `window.__game` (pilotage de l'usine).
- Temps : pas de simulation fixe à 60 Hz (`FixedStepper`), rendu interpolé ; `THREE.Timer` (et non `Clock`, déprécié).
- Couleurs : `ColorManagement` actif ; textures de couleur en `SRGBColorSpace`, textures de données en `NoColorSpace` ;
  `renderer.outputColorSpace = SRGBColorSpace` (défaut).
- Ressources GPU : tout `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget` créé est `dispose()` à la fin. Le smoke test
  vérifie qu'il ne reste rien (`renderer.info.memory`).
- API supprimées ou obsolètes interdites (`tools/check.sh`, étape « noms obsolètes ») : `Geometry`, `Face3`, `sRGBEncoding`,
  `outputEncoding`, `texture.encoding`, `THREE.Math`, `Clock`, `useLegacyLights`, `mergeBufferGeometries`, `examples/jsm/…`
  (écrire `three/addons/…`), `WebGLMultipleRenderTargets`…

## 3. Outils d'un jeu (`tools/`)
| Commande | Rôle |
|---|---|
| `tools/check.sh` | Contrôle complet : modules (chargés dans Chromium, avertissements = erreurs) → types (`tsc`) → tests (`node --test`) → ESLint → noms obsolètes. `CHECK OK` ou échec |
| `tools/test.sh [fichier]` | Tests seuls (`node --test`) ; code 0 seulement si des tests ont tourné et passent |
| `tools/screens.sh --out DIR scénario.json…` | Joue des scénarios dans Chromium headless, enregistre des captures PNG (HUD compris) |
| `tools/smoke.sh [--out m.json]` | Charge le jeu, simule 60 images, mesure (ms de simulation, ms de rendu, appels de dessin, triangles, géométries, textures) et vérifie qu'après `dispose()` il ne reste rien |
| `tools/console.sh [--eval expr] [--seconds n] [--scenario f]` | Lance le jeu headless, renvoie la console (erreurs, avertissements), `renderer.info` et l'évaluation d'une expression |
| `tools/jouer.sh [port]` | Pour l'humain : sert le jeu et indique l'URL à ouvrir |
| `tools/asset.sh fichier.sculta [nom]` | Modèle 3D : sculta → `game/assets/models/<nom>.glb` + aperçu PNG |
| `tools/assist.sh …` | Assistance IA externe (identique à la version Godot) |

Scénarios et crochet de debug : `game/src/debug/debug_hook.js` (format dans son en-tête). Le navigateur pilote (`tools/web/`)
publie les captures par une liaison DevTools (`window.usineShot`), lit `window.__usine` pour le résultat.

## 4. Outils des agents (pack `toolpacks.three`)
| Outil | Rôle |
|---|---|
| `three_api` | Référence de l'API Three.js r187, indexée depuis `@types/three` (classes, propriétés, méthodes, signatures, descriptions) ; signale les noms obsolètes |
| `three_test` | Tests `node --test`, tous ou un fichier |
| `three_screenshot` | Joue un scénario, renvoie les captures en images (vision) |
| `three_console` | Lance le jeu headless, renvoie console + `renderer.info` + valeur d'une expression JS |
| `three_asset` | Modèle 3D : sculta → `.glb`, renvoie l'aperçu 4 vues |
| `skill` | Guides vérifiés (`factory/skills/`) |

## 5. Installation (`tools/setup.sh`, sans sudo)
`.tooling/` (npm : three, @types/three, rapier, eslint, typescript), `.bin/chrome` (chrome-headless-shell du cache Playwright, ou
téléchargé), `.bin/gltfpack`, `.bin/material_maker/` (optionnel), `.bin/effekseer/` (optionnel), `.cache/three-api/` (index
de l'API), `factory/node_modules`.

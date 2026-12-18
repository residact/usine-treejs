# 07 — Correspondances

Deux tables. La § 1 à § 7 : **spec d'origine (Three.js, navigateur) → ce jeu (usine Tree.js)** — les specs S1 à S5
sont celles du jeu d'origine, leur texte s'applique presque tel quel ; cette table ne dit que les conventions du
jeu (chemins, noms, outils) et les quelques adaptations de la pile. La règle : **les valeurs, formules,
comportements et critères des specs restent la référence**. Seul le « comment » change. L'annexe : **Godot →
Three.js**, pour lire le jeu Godot (reference, lecture seule).

Doute sur un nom three → outil `three_api`. Chemins du jeu : `03-architecture-threejs.md` § 7 (carte des modules).

---

## 1. Langage, outils, tests

| Spec (origine) | Ce jeu | Note |
|---|---|---|
| TypeScript strict (Bun, Vite) | JavaScript ES2023 + JSDoc typé, `tsc --checkJs` strict | `02-stack-threejs.md` § 3 |
| `src/config.ts`, `CONFIG.ship.maxSpeedSpace` | `src/core/cfg.js`, `Cfg.Ship.MAX_SPEED_SPACE` | camelCase → UPPER_SNAKE_CASE ; blocs imbriqués aussi en UPPER_SNAKE (`Cfg.Ship.ENGINES.FLAME_MAX`) |
| `src/types.ts` | `src/core/types/*.js` (une classe de données par type, champs JSDoc), enums en `src/core/ids.js` (objets gelés) | |
| `export function f()` d'un module `sim/` | classe `XxxSim` à méthodes statiques (les stubs de `game-contrats-j1/` le sont) ou fonctions exportées | aucune allocation par frame : les fonctions Vector3/Quaternion écrivent dans un `out` fourni |
| `Vector3` mutable passé en `out` | inchangé : `THREE.Vector3` est mutable — la sim le remplit sur place (`ShipState`, `FlightEnv` réutilisés) | |
| `Quaternion.multiply`, `slerp` | API three inchangée (`multiplyQuaternions`, `slerp`) — doute → `three_api` | post-multiplication = rotation locale |
| `MathUtils.clamp`, `lerp` | inchangés (`THREE.MathUtils`) + `MathSim.clampRange` (bornes échangées, spec S2 § 0.2) | |
| `Math.random()` | `MathSim.mulberry32(seed)` (PRNG de la spec S1 § 3) | toujours une graine : déterminisme |
| `simplex-noise` v4 `createNoise3D` | `src/sim/noise.js` `createNoise3D(seed)` : port de l'algorithme (D-21) | même algorithme → mêmes valeurs attendues ; vérifier les stats de biomes (38/32/13/9/8 %, ±5) |
| `bun test`, `bun:test` | `node --test` (`node:test`, `node:assert/strict`) | `tests/unit/`, `tests/integration/` |
| happy-dom (faux DOM) | DOM : scénarios de capture (`tools/screens.sh`) + test humain ; parties pures en unitaire | pas de faux DOM dans la pile |
| `bun run check` | `tools/check.sh` | |
| Biome (lint, format) | ESLint 10 (flat config du jeu) | 120 colonnes, 300 lignes (`cfg.js` excepté) |
| `any`, `@ts-ignore` | interdits ; `@ts-expect-error` seulement pour les liaisons voulues (`__game`, `__usine`, écriture volontairement illégale d'un test) | |
| `dispose()` | `dispose()` de géométries/matériaux/textures + retrait de la scène ; le smoke vérifie `renderer.info.memory` | |
| `import.meta.env.DEV` | — (pas de bundler) : supprimé | |
| `window.__debug` | `debugHook.registerCommand(nom, fn)` + scénarios JSON | `src/debug/debug_commands.js` ; pilotage usine : `window.__game` |

## 2. Boucle, entrées, temps

| Spec (origine) | Ce jeu |
|---|---|
| `requestAnimationFrame`, `FixedLoop` (pas fixe 1/60, 5 pas max) | `FixedStepper` du gabarit (`core/loop.js`) : mêmes valeurs (`Cfg.Sim.DT`, `Cfg.Sim.MAX_STEPS_PER_FRAME`), renvoie `{ steps, alpha }` |
| Interpolation du rendu (`lerp` position, `slerp` orientation, `alpha`) | inchangée : `alpha` du `FixedStepper`, interpolation entre le pas précédent et le pas courant |
| `snapView()` / `resetInterpolation()` | drapeau « snap » (téléportation) : caméra et player sans interpolation |
| `world.time += dt` | membre `time` dans `main.js`, avancé au pas de simulation |
| `KeyboardEvent.code` (`KeyW`) | inchangé : module `Actions` du gabarit, liaisons depuis `Cfg.Keys` (`src/core/input_setup.js`) — codes physiques, AZERTY = QWERTY |
| `keydown` / `pressed(code)` (front) | `actions.justPressed(action)` — lu AVANT `actions.endFrame()` (05-lecons § 2) |
| `isDown(code)` | `actions.isDown(action)` / `shipInput.isDown(action)` |
| Pointer lock, `requestPointerLock()` | inchangé (canvas) ; `shipInput.setCaptured(...)` |
| `movementX/Y` de la souris | événements `mousemove` → `shipInput.feedMouseMove(dx, dy)` (manche virtuel) |
| Perte du pointer lock → pause | `pointerlockchange` / `blur` → pause (sauf scénario de debug en cours) |
| `blur` de la fenêtre → tout à zéro | `blur` → `actions.releaseAll()` + `shipInput.releaseAll()` + pause |
| `preventDefault`, `contextmenu` | inchangés (c'est un jeu de navigateur) |

## 3. Rendu

| Spec (origine) | Ce jeu |
|---|---|
| `WebGLRenderer`, ACES, pixel ratio ≤ 2 | inchangés : `toneMapping` ACES Filmic (`world_env.js`), `setPixelRatio(min(dpr, Cfg.Render.MAX_PIXEL_RATIO))` |
| `logarithmicDepthBuffer`, chunks `logdepthbuf_*` | inchangés : option du renderer (`Cfg.Render.LOGARITHMIC_DEPTH_BUFFER`), les 4 chunks dans CHAQUE `ShaderMaterial` (S1 § 1, § 14.1). La version Godot les avait supprimés (profondeur inversée) ; ils sont restaurés ici (D-10) |
| `PerspectiveCamera(70, near 0.5, far 60000)` | inchangée (`Cfg.Render.FOV/NEAR/FAR`) |
| `Scene`, `Group`, `Object3D` | inchangés |
| `Mesh`, `BufferGeometry` | inchangés |
| `InstancedMesh` | inchangé (`setMatrixAt`, `instanceMatrix.needsUpdate`) : lasers 512, astéroïdes |
| Attribut d'instance (direction, graine) | `InstancedBufferAttribute` / `instanceColor` |
| `ShaderMaterial` + GLSL `?raw` | `ShaderMaterial` + GLSL en gabarits de chaîne (`src/**/shaders/*.js`) — pas de bundler, donc pas d'import `?raw` (D-10) |
| `uniform` mis à jour (`material.uniforms.uX.value`) | inchangé |
| `#include <common>`, GLSL partagé | chaînes partagées exportées/réimportées (ex. `shaders/atmosphere_common.js`) |
| `transparent`, `depthWrite: false`, `AdditiveBlending` | inchangés (paramètres du matériau) |
| `DoubleSide`, `BackSide` | inchangés (`side`) ; ciel lointain : dôme `BackSide` |
| `renderOrder` | inchangé ; ordre de tri S1 § 14 : ciel lointain −100 → atmosphère 0 → océan 1 → nuages/brume 5 → vaisseau et effets 10 |
| `frustumCulled = false` | inchangé |
| `tonemapping_fragment`, `colorspace_fragment` | inchangés (chunks GLSL de three) |
| `vertexColors` | inchangé : couleur de sommet par biome (`buildChunkData`, S1 § 9 étape 2) |
| `MeshStandardMaterial` | inchangé (modèles S5, couleurs unies) |
| `DirectionalLight` (couleur du soleil) | inchangé (`world/sun.js`) |
| `PointLight` | inchangé (pool de 4 pour les grosses explosions) |
| Lumière ambiante | `AmbientLight` (`Cfg.Sun.AMBIENT`) + uniform `uAmbient` dans les shaders |
| Dôme du ciel lointain (additif, test de profondeur) | mesh dôme (`SphereGeometry`, `side: BackSide`, renderOrder −100, `depthWrite: false`) |
| Points (étoiles) | inchangés : `THREE.Points` + `PointsMaterial` (`Cfg.StarField.POINT_SIZE`) |
| Texture de profondeur (absente dans l'original) | disponible : `WebGLRenderTarget` + `DepthTexture` — atmosphère, océan, perspective aérienne (J3, ticket neuf) |
| 2ᵉ scène + `viewport`/`scissor` (scanner) | inchangé : même renderer, `setViewport`/`setScissor`, `autoClear` false |
| `GLTFLoader`, cache `assets.ts`, clones | `src/core/assets.js` (`GLTFLoader` de `three/addons/`, préchargement, `instantiateModel`) |
| Rotation des modèles au chargement | interdite : modèles écrits nez vers +Z (D-09) |
| Couleurs HSL (`setHSL`) | inchangé : `Color.setHSL` (three donne HSL — la version Godot avait dû écrire `hsl_to_rgb`) |

## 4. Terrain et planètes (S1)

| Spec (origine) | Ce jeu |
|---|---|
| Cube-sphère, quadtree, `splitTo`, hystérésis | RESTAURÉS d'après la spec : `src/sim/quadtree.js` (`PlanetQuadtree`, `chunkId`, `chunkSize`, `faceUvToDir`, `chunkCenterDir`) ; clés `Cfg.Lod` (`MAX_DEPTH` 6, `CHUNK_RESOLUTION` 33, `SPLIT_FACTOR` 2, `MERGE_FACTOR` 2,6, `SKIRT_DEPTH_FACTOR` 0,05, `STARTUP_DEPTH` 2) |
| Web Worker de terrain, pool de 4 workers, priorité | J1 : maillage sur le fil principal, même contrat `TerrainWorkerPool` (fabrique injectable) ; vrais workers possibles ensuite : imports RELATIFS + three par l'URL servie `/vendor/three/build/three.module.js` (D-03) ; `Cfg.Lod.WORKER_COUNT` = 4 |
| Chunks 33 × 33, jupes, « jamais de trou » | inchangés d'après la spec : `src/world/chunk_mesh.js` (`buildChunkData` pur, jupes 4 × N) |
| `heightAt` utilisé par le worker | les chunks échantillonnent `ReliefRawSim`/`ReliefSim` (pur) : concordance maillage/relief structurelle |
| `heightAt`, `surfaceRadius`, `normalAt` (sim) | inchangés : `ReliefSim`/`ReliefRawSim` (pur) : collisions de la sim, placement, ligne de vue |
| Couleur de sommet par biome | inchangée : `biomeColor` dans `buildChunkData` (palette de la planète, `Ids.Biome`) |
| 6 uploads de chunks par image max | inchangé : `Cfg.Lod.MAX_UPLOADS_PER_FRAME`, drain par `universe.updateView` |
| Collisions terrain (sim) | inchangé : `ReliefSim`. Pas de filet de sécurité physique (D-18) |
| Océan = enfant de chaque chunk, `aHeight` | inchangé d'après la spec S1 § 9.4 (J3) ; sphère provisoire au J1 (`Cfg.Ocean`) — la sphère définitive de la version Godot n'est pas transposée (D-20) |
| `PlanetRenderer.ready`, `readyCount` | inchangés + commande `terrain_ready` (chunks construits autour du point, profondeur du quadtree) |

## 5. Physique, IA, navigation, effets

| Spec (origine) | Ce jeu |
|---|---|
| Intégration du vol maison (`position += v dt`) | inchangée : la sim intègre la position ; pas de corps rigide (D-02 ; Rapier réservé) |
| Contact sol/eau maison | inchangé (`LandingSim` + relief pur : hauteur et normale fournies par l'appelant) |
| Machine à états des IA (`thinkFighter`, `switch(state)`) | RESTAURÉE : `src/ai/*_states.js` ; règles chiffrées pures dans `src/sim/*_ai_sim.js` (D-05) |
| Séquence d'actions (passe de mitraillage, cycle de minage) | machines à états maison (pas de bibliothèque d'arbres) |
| Déplacement des drones | évitement simple sur le plateau plat (bâtiments = cercles, D-06) — pas de navmesh |
| Effets d'impact, d'explosion (shaders, pools) | RESTAURÉS d'après la spec : pools `src/fx/` (particules `Points`/`InstancedMesh` + GLSL) ; `three.quarks` non repris (D-07) |
| Traits de laser (InstancedMesh + shader) | inchangés : `src/fx/laser_bolts.js` + `shaders/laser.js` (billboard axial) |
| `PointLight` pour les explosions | pool de 4 `PointLight` |

## 6. Interface, audio, sauvegarde

| Spec (origine) | Ce jeu |
|---|---|
| DOM, `div`, CSS | inchangés : surimpression `div#hud` de `index.html`, modules `src/ui/` |
| Feuille de style (`hudStyle`) | CSS (`src/ui/hud_theme.js` + styles) |
| `backdrop-filter`, lignes de balayage, lueur | inchangés (CSS) |
| `perspective`, `translateZ` (recul de l'ATH) | inchangés (transform CSS) |
| `z-index` (menu au-dessus de l'ATH) | inchangé (ordre DOM / `z-index`) |
| Canvas 2D (minicarte), indicateurs SVG | inchangés : canvas 2D (`minimap.js`), DOM/SVG (réticules, indicateurs) |
| Projection écran des marqueurs | inchangé : `vector.project(camera)` + test « derrière » |
| `pointer-events: none` | inchangé (CSS) |
| Écriture du DOM seulement si la valeur change | inchangé (cache de chaînes, 15 Hz : `Cfg.Hud.REFRESH_RATE`) |
| WebAudio (oscillateurs, filtres, bruit) | inchangé : `AudioContext` ; voix synthétisées dans `src/audio/synth_voices.js` |
| `AudioContext` absent → no-op | inchangé (tests) |
| `DynamicsCompressor` (limiteur) | inchangé (`DynamicsCompressorNode` sur le bus maître) |
| `localStorage` (`trois-planetes/save`) | inchangé : `src/core/save_game.js` (clef/stockage injectables pour les tests) |
| `JSON.parse` / `JSON.stringify` | inchangés |
| Recharger la page (nouvelle partie) | inchangé : `location.reload()` |
| `index.html` (crédit en bas de page) | inchangé : DOM (crédit en surimpression + menu pause) |

## 7. Captures et outils

| Spec (origine) | Ce jeu |
|---|---|
| Playwright + Chromium + SwiftShader | `chrome-headless-shell` de l'usine (`.bin/chrome`) + `tools/web/browser.mjs` (DevTools, sans dépendance) |
| `tools/screens.ts`, port dédié | `tools/screens.sh` + scénarios `scenarios/*.json` (usine) |
| Erreur de console = échec | erreur console (exception, WebGL/shader) = scénario échoué ; avertissements au chargement des modules = `check.sh` échoué |
| Lecture du DOM dans un scénario | `expect` sur une commande de debug (`last_message`, `cargo_total`…) |
| `bun run assets` (sculta → `public/models/`) | `tools/asset.sh` : sculta → `game/assets/models/<nom>.glb` + aperçu 4 vues |
| `public/models/previews/*.png` | `game/assets/models/previews/` |

---

## Annexe — Godot → Three.js (pour lire le jeu Godot, reference)

La version Godot 4.8 du même jeu vit dans son propre dépôt (lecture seule). Quand on la consulte, ces
correspondances évitent les faux amis :

| Godot (reference) | Ce jeu (Three.js) |
|---|---|
| Godot 4.8, Forward+, GDScript typé, GUT, gdlint | three r187, ES2023 + JSDoc (`tsc`), `node --test`, ESLint 10 |
| `project.godot` (InputMap, physique, autoloads) | `index.html` (importmap), `Cfg.Keys` + `input_setup.js`, `main.js` |
| Nœuds (`Node3D`, `Control`), scènes `.tscn` | groupes `Object3D` construits en code, DOM/CSS |
| Classes `RefCounted` pures (`sim/`) | modules purs (aucun DOM, aucune scène) |
| Signaux (autoload `Events`) | `events.js` (`EventMap`, charge utile objet) |
| Voxel Tools (`VoxelLodTerrain`, Transvoxel, graphe) | cube-sphère maison d'après la spec S1 : `quadtree.js`, `chunk_mesh.js`, `planet_renderer.js` (D-03) |
| Jolt, `RigidBody3D` en `custom_integrator` | la sim intègre la position (D-02) ; Rapier réservé |
| LimboAI (`LimboHSM`, `BehaviorTree`) | machines à états maison (D-05) |
| Effekseer | pools maison (particules + shaders GLSL) (D-07) |
| `.gdshader` (`shader_type spatial/sky/canvas_item`) | `ShaderMaterial` + GLSL en gabarits de chaîne ; ciel lointain = dôme `BackSide` |
| `hint_depth_texture` | `DepthTexture` d'une `WebGLRenderTarget` |
| Profondeur inversée (near 0,5 / far 60000, pas de logdepthbuf) | `logarithmicDepthBuffer: true` + chunks `logdepthbuf_*` (D-10) |
| `AudioStreamGenerator` | WebAudio (`AudioContext`) |
| `user://save.json` | `localStorage` (`trois-planetes/save`) |
| Xvfb + Vulkan logiciel (lavapipe) | Chromium headless (SwiftShader), `tools/screens.sh` |
| Godot-mcp, `.tscn` créées par l'outil | rien à équiper : la scène EST du code |
| Modèles nez vers −Z (repère Godot), +Y sculta | modèles nez vers +Z (repère glTF), −Y sculta (D-09) |
| Seuils de durée des tests × 10 | seuils tels quels (c'est du JavaScript, D-22) |
| `FastNoiseLite` | `src/sim/noise.js` (simplex seeded maison, D-21) |
| Terrain3D (banc d'essai) | `PlaneGeometry` subdivisée + bruit maison (`Cfg.Testbed`, D-04) |
| `SubViewport` (scanner) | viewport/scissor sur le même renderer |
| `MultiMeshInstance3D` | `InstancedMesh` |
| `DirectionalLight3D`, `OmniLight3D` | `DirectionalLight`, `PointLight` |
| `physics_interpolation`, `get_global_transform_interpolated()` | `alpha` du `FixedStepper`, interpolation entre pas |
| Scénarios avec clé `"scene"` | pas de clé `"scene"` ; `open_preview` / `open_testbed` (commandes de debug) |
| Commandes de debug snake_case | identiques (clé JSON snake_case), enregistrées par `debug_commands.js` |

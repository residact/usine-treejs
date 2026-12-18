# Veille outils — candidats pour améliorer l'usine et le monde Three.js

> Document de veille (17/12/2026). Pool de candidats **pour choix humain** : chaque entrée dit ce que l'outil est,
> son état, ce qu'il apporterait au jeu (« Trois Planètes » et au gabarit) et **où il s'intégrerait dans l'usine**
> (skill, outil d'agent, budget/gate, dépendance `.tooling`, module du gabarit). Rien n'est imposé : l'usine garde
> `docs/THREEJS.md` pour la pile actuelle ; ce document ne liste que des pistes.
> Règle du dépôt : toute entrée retenue devient un skill vérifié (`factory/skills/`, APIs contrôlées dans
> `@types/three`, extraits exécutés) ou un outil/testé dans `factory/src/` — « un skill faux coûte plus cher qu'aucun
> skill » (AGENTS.md).

---

## 1. Des agents qui JOUENT à un jeu Three.js (harnais « playtest agent »)

Ce que l'usine a déjà : `game/src/debug/debug_hook.js` + scénarios JSON + `tools/screens.sh` / `tools/console.sh` +
`window.__game` / `window.__usine` — un agent pilote le jeu headless par pas déterministes. Les projets ci-dessous
réinventent le même pattern par CDP/Playwright/MCP ; ils servent de comparaison et de source d'idées.

| Projet | Ce qu'il fait | Ce que ça nous apporterait |
|---|---|---|
| [Keeno-Corp/paprika3d](https://github.com/Keeno-Corp/paprika3d) (skill `threejs-play`) | Un agent de code joue un jeu Three.js/WebGL : clavier, souris, scroll « sur des frames exactes d'une **horloge en pause et seedée** », état relu en JSON | L'idée d'**horloge seedée + pas d'images reproductibles** pour nos scénarios ; pattern de skill réutilisable tel quel pour nos ouvriers |
| [ahnminjae08043-glitch/gameprobe](https://github.com/ahnminjae08043-glitch/gameprobe) | Serveur **MCP** : yeux (screenshots), mains (inputs), pause pour n'importe quel jeu navigateur (three.js inclus), **sans toucher au code du jeu** | Branchable en toolpack MCP pour ouvriers/relecteurs ; mais `three_console`/`three_screenshot` couvrent déjà l'essentiel |
| [parsewave/runwave](https://github.com/parsewave/runwave) | Harnais agentique : un VLM joue des jeux (Chromium + natif), stress-tests en masse | Idée d'un « playtester en masse » pour pré-valider des jalons |
| [darrencroton/game-r](https://github.com/darrencroton/game-r) | Des LLM **jouent et testent des jeux web depuis une URL pendant des heures**, prennent des notes, écrivent des rapports, apprennent de leurs runs | Modèle de « rapport de playtest » alimentant les tickets `test_humain` / correctifs |
| [vtrivedy/playtest-forge](https://github.com/vtrivedy/playtest-forge) | Jeu Three.js playtesté par agents au vrai clavier (Playwright MCP), captures + webm headless | Validation du « feeling » des contrôles (souris, caméra) avant test humain |
| [vineethsaivs/gameagent-ai](https://github.com/vineethsaivs/gameagent-ai), [sugeesh/gm-autoplayer](https://github.com/sugeesh/gm-autoplayer) | Agent vision (screenshots → modèle) qui joue en live, mémorise dans SQLite | Approche computer-vision ; moins fiable que notre hook JSON, utile pour l'ambiance/le feel |
| [prometheion/draum](https://github.com/prometheion/draum) | Moteur de jeu **sur Three.js, « AI-agent first », façonné comme Godot** : jeu = fichiers JS plats, CLI headless Chromium, screenshots, inputs scriptés, playtests | Voisin spirituel de notre usine ; bon miroir pour comparer nos choix (scénarios, hook, captures) |

**Idées volables pour l'usine** : (1) horloge seedée/pas d'images pour des scénarios 100 % reproductibles ;
(2) lecture d'état JSON structurée par étape (notre hook le fait déjà partiellement via `window.__usine`) ;
(3) un agent playtester « heures » en pré-validation des jalons M1/M2 avant les `test_humain`.

---

## 2. Graphisme

| Outil / technique | État | Apport au jeu / à l'usine | Intégration usine |
|---|---|---|---|
| [pmndrs/postprocessing](https://pmndrs/github.io/postprocessing) (lib « postprocessing ») | Peer dep three ; effets fusionnés en un shader composite (bloom, SSAO, etc.) ; **motion blur pas encore first-class** | Bloom/DOF/étalonnage pour l'ambiance « No Man's Sky » | Skill `post-proc` + dépendance `.tooling` si retenue ; sinon rester sur addons three |
| N8AO (SSAO, cité sur [forum three](https://discourse.threejs.org/t/best-ssao-that-is-on-par-with-sketchfab-quality-performance/54284)) | Qualité ≈ Sketchfab, recommandé par l'écosystème R3F | Ombre de contact crédible sur vaisseaux/rochers | Idem post-proc |
| [examples `webgl_batch_lod_bvh`](https://threejs.org/examples/webgl_batch_lod_bvh.html) | Exemple officiel three : BatchedMesh + LOD + BVH (TLAS/BLAS) | Recette de référence LOD/batching + picking | Skill perf/perf-monde |
| WebGPURenderer + TSL | [r187](https://github.com/mrdoob/three.js/releases) : backend WebGL2 en fallback ; WebGPU **pas Baseline**, contexte sécurisé requis ; 8/10 des lignes core changées en r187 vont à WebGPU ([analyse](https://sirocco18.jp/journal/en/threejs-r187.html)) | Gains futurs ; **risque pour notre headless** (SwiftShader = WebGL) : à éviter tant que le smoke/captures headless y perdent | Rien tant qu'on reste WebGL ; revisiter à une révision LTS |
| [precomputed_atmospheric_scattering](https://github.com/jeantimex/precomputed_atmospheric_scattering) (port Bruneton), [volumetric_cloud_atmosphere_scattering](https://github.com/leoawen/volumetric_cloud_atmosphere_scattering) (raymarch), [metaverse-sky](https://github.com/richardanaya/metaverse-sky) (WebGPU/TSL, nuages 2.5D) | Portages/refs GLSL réels | Ciel/atmosphère/nuages physiquement fondés pour Terra/Kharon/Mineria (spec J3) | Skill `ciel-atmosphere` (extraits GLSL à compiler en headless) |

---

## 3. Physique

| Outil | État | Apport | Intégration |
|---|---|---|---|
| **Rapier3d** (`.tooling` : `@dimforge/rapier3d-compat` 0.21.0) | WASM ; [CCD](https://rapier.rs/docs/user_guides/javascript/rigid_body_ccd/), [soft bodies](https://rapier.rs/docs/user_guides/javascript/soft_bodies/), [vehicle controller](https://rapier.rs/docs/user_guides/javascript/vehicle_controller/), character controller, ray casts | Corps rigides si le jeu en a besoin (spec D-02 : sim maison d'abord) | Déjà dans la pile ; skill `physique-rapier` existant |
| [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | BVH three.js : raycasts « plusieurs ordres de grandeur » sur maillages complexes, requêtes spatiales, **génération asynchrone en web worker** | Raycasts sur le maillage de planète (pose, sondes, projectiles) sans toucher la sim pure | Skill + module `sim/` ou `world/` ; dépendance `.tooling` |
| Sim maison (choix D-02 du jeu) | Déjà en place : intégration position, `resolveContact`, gravité par centre | Vol newtonien assisté, gravité 3 planètes | Existant — ne pas remplacer |

---

## 4. Performance

| Technique / outil | État | Apport | Intégration |
|---|---|---|---|
| Draw calls : `InstancedMesh`, `BatchedMesh`, fusion | Outils core three ; [cours/références 2025](https://invokfung.github.io/blog/2025/08/22/threejs_07_instancing_batching/) : « réduire 9000 draw calls à 300 » | Rocheurs, étoiles, débris, panneaux de base | Skill `perf-drawcalls` + gate budget dans `smoke.sh` (déjà : draw calls mesurés) |
| Génération de mesh/chunks en **web workers** | Notre `world/worker_pool.js` (stub fusionné) ; même pattern chez [quadtree-planet](https://github.com/dkarpliuk/quadtree-planet) | Chunks de planète hors du thread rendu | Existant (J1) |
| Profilage : `renderer.info`, [spector.js](https://tympanus.net/codrops/2025/02/11/building-efficient-three-js-scenes-optimize-performance-while-maintaining-quality/) (snapshots draw calls), tracing Chrome | Existant/outils | Diagnostiquer les runs « perf » des relecteurs | Skill `profilage` ; `three_console` renvoie déjà `renderer.info` |
| Compression glb : DRACO vs meshopt ([benchmark 132 tests](https://digitalgarden.si/blog/draco-vs-meshopt-ktx2-benchmark/), [gltfpack](https://meshoptimizer.org/gltf/)) | meshopt = notre `gltfpack` déjà dans l'usine ; `gltfpack -c/-cc` ; `GLTFLoader.setMeshoptDecoder` ; Draco plus compact mais décodeur JS plus lent | Budgets assets (1024 Ko glb) tenables | Skill `assets-3d` à enrichir (gate taille + décodeur) |

---

## 5. Textures et assets

| Outil | État | Apport | Intégration |
|---|---|---|---|
| **KTX2 + Basis Universal** ([guide](https://davideprati.com/blog/2026-11-16-quickly-compress-textures-and-meshes-with-ktx2/), [benchmark](https://www.akshaypachouri.com/blog/threejs-gltf-optimization-draco-ktx2/)) | `KTX2Loader` (addons) + transcoder WASM ; GPU décode BC7/ETC2/ASTC selon appareil | Mémoire GPU et téléchargement des textures procédurales (budget 2048 px) | Skill `textures-ktx2` ; outil `asset.sh`/atelier pour transcoder |
| Textures procédurales | Material Maker déjà dans l'usine (`.bin/material_maker`) + bruit maison (`sim/noise.js`) | Roc/herbe/neige/sable sans téléchargement (licences) | Existant ; skill `material-maker` |
| Atlas / mips / colorSpace | Règles déjà dans `docs/THREEJS.md` §2 (SRGBColorSpace, dispose) | — | Existant |

---

## 6. Monde et génération procédurale

| Projet | Ce qu'il fait | Pertinence |
|---|---|---|
| [dkarpliuk/quadtree-planet](https://github.com/dkarpliuk/quadtree-planet) | Planète cube-sphère : 6 faces quadtree subdivisées par distance caméra, LOD en worker, sommets relatifs par chunk (précision au sol), TS+three+Vite | **Référence directe** de notre plan cube-sphère + quadtree (spec S1) |
| [Allakazan/threejs-planet-terrain](https://github.com/Allakazan/threejs-planet-terrain) | Quad-sphère LOD ≤ 20 niveaux, worker pool, **règles de précision floating-origin (A/B) documentées** | Règles de précision pour planètes de 1 km de rayon (notre échelle) |
| [ZyFou/ProceduralPlanets](https://github.com/ZyFou/ProceduralPlanets) | Heightfield GPU sur cube-sphère quadtree LOD, biomes climatiques, océan analytique (Beer-Lambert, foam), nuages volumétriques, scattering ; seedé/déterministe | J3 (mers, ciel, nuages) ; déterminisme = nos scénarios reproductibles |
| [threejs-biomes](https://www.npmjs.com/package/threejs-biomes) | npm : climat/continents/rivières/20 biomes seedés, streaming LOD de l'orbite au sol, monde infini ou planète | Compare avec notre `relief_raw_sim` + biomes (stats 20 000 points en spec M1) |
| Voxels : [VoxelEngineTS](https://github.com/ChiroYuPy/VoxelEngineTS), [@jolly-pixel/voxel.renderer](https://cdn.jsdelivr.net/npm/@jolly-pixel/voxel.renderer@6.0.0/README.md) (greedy meshing ≈ −3× triangles), [ts-minecraft](https://github.com/takeokunn/ts-minecraft) | Moteurs voxel chunks + culling/greedy meshing | **La spec a écarté le voxel (D-03)** au profit du cube-sphère : listegardé seulement si l'humain change d'avis |

---

## 7. Collision

| Outil | État | Apport |
|---|---|---|
| Rapier CCD + colliders + controllers | Voir §3 | Corps rigides, tunneling à grande vitesse (rentre atmosphérique) |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | Voir §3 | Raycasts/intersections sur maillages de planète (pose, mines, tir) |
| Collision par chunks voxel/sphère (notre sim) | `resolveContact` + hauteur/normale du relief pur | Contact sol/eau déjà spécifié (S2 § 7) |

---

## 8. Comment choisir et intégrer (rappel des points d'entrée de l'usine)

1. **Skill** (`factory/skills/*.md`) : guide vérifié — API contre `@types/three`, extraits exécutés (`node --test`,
   tsc checkJs, GLSL compilé en headless). C'est la porte d'entrée par défaut pour une technique.
2. **Outil d'agent** (`factory/src/tools.ts` + toolpack) : si l'agents doivent *exécuter* quelque chose (transcoder un
   KTX2, lancer un playtest agent, mesurer des draw calls).
3. **Budget/gate** (`usine.yaml` budgets + `smoke.sh`/`check.sh`) : si la technique doit être *contrôlée* à chaque
   run (ex. gate « ≤ N draw calls », « déchet GPU 0 » déjà en place).
4. **Dépendance `.tooling`** (`tools/setup.sh` + `versions.env`, entrée DECISIONS) : si une lib externe est retenue.
5. **Module du gabarit/jeu** (`template/game/src/…`) : si c'est du code de jeu (module pur testable d'abord).

Ordre suggéré de décision pour « Trois Planètes » : (a) three-mesh-bvh (raycasts planète, faible risque) ;
(b) KTX2 (budget textures) ; (c) post-proc/bloom (ambiance, coût frame à mesurer) ; (d) ciel/atmosphère physiquement
fondé (J3) ; (e) horloge seedée des scénarios (reproductibilité) ; le reste sur demande.
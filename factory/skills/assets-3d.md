---
titre: Modèles 3D (sculta → gltfpack → .glb → GLTFLoader)
description: Pour créer un modèle 3D en script sculta avec tools/asset.sh (outil three_asset), puis l'utiliser dans le jeu — chaîne de production, repère glTF, échelle, GLTFLoader, collisions depuis le maillage (Rapier), budgets du jeu.
fichiers: ["game/assets/**", "*.sculta", "*.glb", "game/src/entities/**"]
mots: [sculta, gltfpack, glb, glTF, three_asset, asset.sh, GLTFLoader, "modèle 3D", convexHull, trimesh, budget]
---
# Modèles 3D du projet — chaîne vérifiée de bout en bout

## La chaîne
`tools/asset.sh game/assets/sculta/vaisseau.sculta [nom]` (outil **three_asset** pour l'ouvrier) :
1. `sculta eval --scene --critique --out .cache/assets/<nom>.raw.glb --render .cache/assets/<nom>.png --view quad --size 768`
2. `.bin/gltfpack -i <raw> -o game/assets/models/<nom>.glb -noq` (optimisation, sans quantification)
3. Aperçu 4 vues `.cache/assets/<nom>.png` (F = face, R = droite, T = dessus, ISO) : le REGARDER.
Le `.glb` est servi par `tools/web/serve.mjs` (`/assets/models/<nom>.glb`) au prochain chargement du jeu.
Langage sculta : `"$(dirname "$(readlink -f .bin)")/factory/node_modules/.bin/sculta" spec` (+ `--topic deform|curves|uv|remesh|scene`).
Codes de sortie sculta : 0 OK, 1 erreur de script (avec `ERR: line N: …`), 3 maillage non étanche (`--strict`).

## Écrire un .sculta (exemple vérifié)
```
# Z en haut, unités en mètres. Le nez vers −Y sculta deviendra l'avant (+Z) dans le jeu.
coque = box(1.2, 4, 0.6) | bevel(all, 0.1) | mat("coque", color=(0.7,0.72,0.75), metallic=0.6, roughness=0.4)
nez = cone(0.5, 0.05, 1.2, axis=y, at=(0, 2.6, 0)) | mat("coque", color=(0.7,0.72,0.75), metallic=0.6, roughness=0.4)
cockpit = sphere(0.35, at=(0, 0.8, 0.35)) | mat("verre", color=(0.2,0.5,0.9), roughness=0.1)
moteur = cyl(0.3, 0.6, axis=y, at=(0, -2.2, 0)) | mat("moteur", color=(0.2,0.2,0.22), emissive=(1,0.4,0.1))
```
- Chaque `nom = …` est une pièce ; `_nom` = aide locale non exportée. `mat(...)` est une OPÉRATION à chaîner avec `|`
  (`mat("x")` seul en tête de ligne → `ERR: mat(): expected mesh`).
- Primitives : `box(sx,sy,sz)`, `cyl(r,h)`, `cone(r0,r1,h)`, `sphere(r)`, `torus(R,r)`, `revolve`, `extrude2d`, `loft`,
  `tube`… ; options `at=(x,y,z)`, `rot=(rx,ry,rz)`, `axis=x|y|z`. Opérations : `add`, `cut`, `mirror(x)`, `array`,
  `radial`, `bevel(edges,w)`, `smooth()`, `move`, `rot`, `scale`.
- `--critique` signale les interpénétrations (`lint[WARN|PART_INTERSECTION]`) : avertissement, pas une erreur.
- sculta, constaté (0.4.7) :
  - `b | mirror(x)` renvoie l'original ET son symétrique (2 composantes) : ne pas ajouter l'original une seconde fois ;
  - une variable dont le nom commence par `_` est un intermédiaire : elle n'est pas exportée avec `--scene` ;
  - profil de côté (points `(y, z)`) extrudé selon X : `extrude2d(pts, -l, l) | rot(90,0,90)` ; profil de face
    (points `(x, z)`) extrudé selon Y : `extrude2d(pts, -l, l) | rot(90,0,0)` ;
  - silhouette exacte : `volume | intersect(prisme)` (ex. un loft arrondi un peu trop grand, coupé par le prisme du
    profil de côté).

## Ce que le jeu reçoit (constaté sur l'exemple)
- **Repère = glTF** (contrat, docs/THREEJS.md §2) : Y haut, +Z avant (nez), −X droite. L'export glTF envoie
  (x, y, z)sculta vers (x, z, −y) : sculta Z-haut → jeu Y-haut, sculta −Y (nez) → jeu **+Z** (avant). Le nez à
  y = 3.2 sculta arrive à z = +3.2 dans le jeu. **Ne pas tourner le modèle à l'import** : il arrive déjà nez vers +Z.
- **Échelle** : 1 unité sculta = 1 m = 1 unité du jeu. Ne pas mettre d'échelle sur l'`Object3D`.
- **Une seule pièce** : `gltfpack` (sans `-kn`) FUSIONNE toutes les pièces en UN nœud avec une surface par matériau
  (ici 3). Les noms de pièces et les `pivot()` sont perdus. Pièce mobile (tourelle, roue, porte) → un `.sculta`
  (donc un `.glb`) séparé, assemblé dans le module d'intégration.
- **Origine** : le (0,0,0) sculta devient l'origine du nœud. Pour un objet posé au sol, construire la géométrie à y ≥ 0.
- **Matériaux** : chaque `mat()` → matériau glTF PBR (baseColor, metallic, roughness ; `emissive` → emissive).
  `GLTFLoader` les convertit en `MeshStandardMaterial` (gestion des couleurs faite par three : ne pas toucher
  aux `colorSpace`). Remplacer à l'exécution : `mesh.material = monMatériau` (un mesh par surface du .glb).
- **Budgets du jeu** (`usine.yaml`, `budgets.assets`) : 25 000 triangles, 1024 Ko par .glb, textures ≤ 2048 px.
  Compter les triangles du .glb via `tools/console.sh --eval` (`window.__game.renderer.info.render.triangles`)
  après chargement.

## Charger le modèle (GLTFLoader)
```js
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * Charge un .glb et l'ajoute à la scène. L'import est ASYNCHRONE : le module d'intégration attend la promesse
 * avant de créer la vue (ou publie un événement « modèle prêt » que les scénarios attendent avec wait_until).
 * @param {string} url chemin servi, ex. "/assets/models/vaisseau.glb"
 * @param {THREE.Scene} scene
 * @returns {Promise<THREE.Group>}
 */
export async function loadModel(url, scene) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.name = "Vaisseau";
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  scene.add(gltf.scene);
  return gltf.scene;
}
```
- Chemin d'import : `"three/addons/loaders/GLTFLoader.js"` JAMAIS `"three/examples/jsm/…"` (interdit par le contrat).
- Le `.glb` est un fichier STATIQUE : pas d'import à la Godot, pas de rechargement à chaud. Le jeu le charge une
  fois au démarrage ; un .glb modifié demande un rechargement de page (les scénarios la font à chaque lancer).
- Dispose : le modèle chargé se libère comme le reste (`traverse` → `geometry.dispose()`, `material.dispose()`)
  à la fin (skill `three-js` §7).
- Animations : un .glb peut porter des clips (`gltf.animations`) ; les lire avec `THREE.AnimationMixer` si le ticket
  en demande un (sinon : pas d'animation, pièce séparée ou rotation en code).

## Collisions depuis le maillage (Rapier, skill physique-rapier)
Un .glb n'emporte AUCUNE collision : le jeu en construit depuis les `BufferGeometry` chargées.
```js
import RAPIER from "rapier"; // en jeu ; l'importmap mappe « rapier » (skill physique-rapier)

/**
 * Convexe d'un mesh chargé (corps mobiles : vaisseau, props) — positions en Float32Array, en monde.
 * @param {THREE.Mesh} mesh
 * @returns {RAPIER.ColliderDesc | null} null si le maillage est dégénéré
 */
export function convexOf(mesh) {
  const position = mesh.geometry.attributes.position;
  const points = new Float32Array(position.count * 3);
  /** @type {THREE.Vector3} */
  const world = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    world.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    points[i * 3] = world.x;
    points[i * 3 + 1] = world.y;
    points[i * 3 + 2] = world.z;
  }
  return RAPIER.ColliderDesc.convexHull(points); // vérifié dans les typedefs Rapier 0.21
}
```
- Corps mobile : une convexe PAR mesh (`convexHull`) ou mieux une primitive (`ColliderDesc.cuboid`, `.ball`,
  `.capsule`) dimensionnée sur la boîte englobante (`new THREE.Box3().setFromObject(mesh)`).
- Décor statique : `RAPIER.ColliderDesc.trimesh(vertices, indices)` depuis `geometry.attributes.position.array`
  et `geometry.index.array` (Uint32Array) — statique uniquement (skill `physique-rapier`).
- Attendre `scene.updateMatrixWorld(true)` avant de lire `matrixWorld` d'un objet récemment ajouté.

## Pièges
- `GLTFLoader` échoue en asynchrone (promise rejetée) : `loadAsync` dans un `try/catch` du module d'intégration,
  avec un message d'erreur clair dans `rapport` si le fichier manque.
- Pas de LOD automatiques à la Godot : LOD manuel si besoin — `THREE.LOD` (niveaux = .glb distincts) ou culling
  par distance dans la vue ; jamais par défaut.
- Normales : un .glb sculta arrive avec ses normales ; ne pas `computeVertexNormals()` par-dessus (ça lisse les
  angles vifs voulus).
- Textures : sculta ne peint pas de texture (couleurs `mat`, couleurs de sommets `vcolor(...)`, UV `unwrap()`) ;
  une texture procédurale vient de Material Maker ou de code (skill `material-maker`) ; pour un .glb TEXTURÉ,
  les UV doivent exister (`unwrap()` sculta) sinon triplanaire (skill `terrain-procedural` §4).
- Taille de fichier : `-noq` garde des flottants (gros mais sans extension `KHR_mesh_quantization`) ; le budget
  1024 Ko du jeu s'y applique quand même.
- Un .glb fusionné (plusieurs pièces) : les surfaces par matériau sont des Mesh SÉPARÉS dans le `Group` rendu —
  `gltf.scene` contient un Mesh par surface, pas un par pièce sculta.
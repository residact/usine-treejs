---
titre: Terrain procédural Three.js — heightfield, planète sphérique, couleurs par sommet, triplanaire, LOD
description: Pour un terrain (plan découpé, planète, décor procédural) — bruit semé PUR dans src/sim/, maillage BufferGeometry, hauteur du sol partagée avec le gameplay, peintures par sommet, matériau triplanaire (GLSL compilé en headless), chunks et LOD, budget de triangles.
fichiers: ["game/src/world/**", "game/src/sim/**", "game/src/fx/**"]
mots: [terrain, heightfield, planète, bruit, noise, fbm, LOD, triplanaire, BufferGeometry, computeVertexNormals, vertexColors, chunk, "couleurs par sommet"]
---
Vérifié avec la pile de l'usine : le bruit, le maillage, la planète, les couleurs et le LOD ont tourné sous
`node --test` (logique pure) et `tsc --checkJs` strict ; le matériau triplanaire (recette 4) a été COMPILÉ ET RENDU
dans Chromium headless (SwiftShader), comme `tools/screens.sh`. Le contrat complet : `docs/THREEJS.md`.

Pas d'équivalent de Terrain3D ni de Voxel Tools ici : un terrain est un `BufferGeometry` que VOUS construisez.
`simplex-noise` existe sur npm mais n'est PAS dans la pile (pas installé, pas dans l'importmap) : on embarque le
bruit ci-dessous, semé et déterministe (testable `node --test`). Ajouter une dépendance = ticket infrastructure
validé par l'humain (comme `three.quarks`, skill `particules-three`).

## Décider
| Besoin | Réponse |
|---|---|
| Terrain plat/relief local (île, arène) | heightfield (recette 2), un maillage ou des chunks |
| Planète sphérique marchable/volable | sphère displaced (recette 3) |
| Cubes façon Minecraft | PAS dans la pile : maillage de cubes = recette 2 par chunk avec `heightAt` en escalier, ou ticket infrastructure |
| Sol simple (plan + hauteur analytique) | un `PlaneGeometry` + la fonction hauteur dans `src/sim/`, pas de maillage sur mesure |

La hauteur du sol vit dans `src/sim/` (PURE, testable) : le maillage ET le gameplay (pose d'objets, « est-ce que je
touche le sol ? ») appellent la MÊME fonction. Le maillage n'est qu'un rendu de cette fonction.

## 1. Bruit semé, PUR (vérifié node --test)
```js
/**
 * Bruit de valeur 2D déterministe (semé) : continu, dans [0,1], sans dépendance.
 * @param {number} seed
 */
export function makeNoise2D(seed = 1) {
  /** @param {number} ix @param {number} iz */
  const hash = (ix, iz) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 144665);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /** @param {number} x @param {number} z @returns {number} [0,1] */
  const noise = (x, z) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz);
    const b = hash(ix + 1, iz);
    const c = hash(ix, iz + 1);
    const d = hash(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  /** fbm : `octaves` couches, amplitudes décroissantes, normalisé dans [0,1]. */
  const fbm = (x, z, octaves = 4, gain = 0.5) => {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let total = 0;
    for (let i = 0; i < octaves; i += 1) {
      value += amplitude * noise(x * frequency, z * frequency);
      total += amplitude;
      frequency *= 2.03;
      amplitude *= gain;
    }
    return value / total;
  };
  return { noise, fbm };
}
```
Variante 3D `makeNoise3D(seed)` : même principe avec 8 coins et trilineaires — INDISPENSABLE pour une planète
(le bruit 2D échantillonné sur la sphère casse aux pôles et à la ligne de changement de date). Même structure,
mêmes tests : déterminisme (même seed = même valeur), valeurs dans [0,1], continuité (deux directions voisines
donnent des valeurs proches). Fréquences, octaves, amplitude du relief : dans `src/core/cfg.js`.

Test type (exemples chiffrés du ticket) : `fbm` deux fois avec la même graine → égal ; `fbm(x)` ∈ [0,1] ;
`|fbm(x+1e-4) − fbm(x)|` < 1e-3 (continuité) ; graines différentes → valeurs différentes.

## 2. Heightfield : mailler un relief (vérifié node --test + tsc)
```js
import * as THREE from "three";

/**
 * Maillage de hauteur : un plan `sizeMeters` × `sizeMeters` découpé en `segments` × `segments`,
 * chaque sommet à la hauteur `heightAt(x, z)` (mètres, Y haut). Normales calculées, UV [0,1].
 * @param {number} sizeMeters côté du terrain (mètres)
 * @param {number} segments divisions par côté (budget : (segments+1)² sommets)
 * @param {(x: number, z: number) => number} heightAt hauteur du sol en (x, z)
 * @returns {THREE.BufferGeometry}
 */
export function buildHeightfield(sizeMeters, segments, heightAt) {
  const geometry = new THREE.BufferGeometry();
  const side = segments + 1;
  const positions = new Float32Array(side * side * 3);
  const uvs = new Float32Array(side * side * 2);
  const cell = sizeMeters / segments;
  for (let iz = 0; iz < side; iz += 1) {
    for (let ix = 0; ix < side; ix += 1) {
      const vertex = iz * side + ix;
      const x = ix * cell - sizeMeters / 2;
      const z = iz * cell - sizeMeters / 2;
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = heightAt(x, z);
      positions[vertex * 3 + 2] = z;
      uvs[vertex * 2] = ix / segments;
      uvs[vertex * 2 + 1] = iz / segments;
    }
  }
  /** @type {number[]} */
  const indices = [];
  for (let iz = 0; iz < segments; iz += 1) {
    for (let ix = 0; ix < segments; ix += 1) {
      const a = iz * side + ix;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      indices.push(a, c, b, b, c, d); // enroulé CCW : normale vers +Y
    }
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
```
Usage : `heightAt` = la fonction de `src/sim/terrain.js` (ex. `60 * fbm(x * 0.01, z * 0.01)`).
Vue : `new THREE.Mesh(geometry, material)` dans `src/world/`, `dispose()` à la fin (skill `three-js` §7).
Budget : 64×64 segments = 8 192 triangles ; au-delà, chunks + LOD (§5). SwiftShader est lent : un terrain
SwiftShader-friendly tient sous ~20 000 triangles.

## 3. Planète sphérique (vérifié node --test)
```js
/**
 * Planète : chaque sommet d'une SphereGeometry est displaced le long de sa normale.
 * @param {number} radius rayon de base (mètres)
 * @param {number} relief amplitude DU BRUIT × 2 : hauteur ∈ [radius − relief, radius + relief]
 * @param {(x: number, y: number, z: number) => number} fbm3 bruit 3D [0,1], échantillonné sur la DIRECTION
 * @param {number} frequency fréquence du bruit (cellules par rayon)
 * @param {number} [detail] subdivisions (largeur ; hauteur = largeur/2)
 * @returns {THREE.BufferGeometry}
 */
export function buildPlanet(radius, relief, fbm3, frequency, detail = 64) {
  const geometry = new THREE.SphereGeometry(radius, detail, detail / 2);
  const position = geometry.attributes.position;
  /** @type {THREE.Vector3} */
  const direction = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    direction.fromBufferAttribute(position, i).normalize();
    const height = radius + relief * (fbm3(direction.x * frequency, direction.y * frequency, direction.z * frequency) - 0.5) * 2;
    position.setXYZ(i, direction.x * height, direction.y * height, direction.z * height);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
```
Test vérifié : chaque sommet reste dans [radius − relief, radius + relief] (hypoténuse des composantes).
La hauteur de surface d'une planète s'écrit pareillement en PUR dans `src/sim/` :
`surfaceRadius(dir) = radius + relief * (fbm3(dir × frequency) − 0.5) * 2` — le maillage et le gameplay
(altitude, gravité, « ai-je atterri ? ») partagent cette fonction. Gravité radiale : skill `physique-rapier`.
Planète de plusieurs km : précision float → garder la planète près de l'origine (origine flottante) ou rayon ≤ ~5 000 m.

## 4. Aspect du terrain
**Couleurs par sommet** (le plus simple, vérifié node --test) : `paintTerrain(geometry, rules, grass, rock, snow)`
mélange herbe → roche sur les pentes (`normal.y` : 1 = plat) et neige au-dessus d'une hauteur, dans un attribut
`color` ; matériau : `new THREE.MeshStandardMaterial({ vertexColors: true })`. Règles (hauteurs, pentes,
couleurs) dans `cfg.js`. Pas d'UV ni de texture à fournir.

**Triplanaire** (textures sans UV correctes — GLSL compilé et rendu en headless, recette 4 vérifiée) :
```js
/**
 * Matériau triplanaire : projette une texture selon les trois axes du monde, mélangés par la normale.
 * Indépendant des UV (formes sculta sans unwrap, heightfields déformés).
 * @param {THREE.Texture} albedo texture de couleur (SRGBColorSpace)
 * @param {number} scale échelle de projection (1/mètres)
 */
export function makeTriplanarMaterial(albedo, scale) {
  return new THREE.ShaderMaterial({
    uniforms: { uAlbedo: { value: albedo }, uScale: { value: scale } },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAlbedo;
      uniform float uScale;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 blend = pow(abs(vWorldNormal), vec3(4.0));
        blend /= (blend.x + blend.y + blend.z);
        vec3 fromX = texture2D(uAlbedo, vWorldPos.zy * uScale).rgb;
        vec3 fromY = texture2D(uAlbedo, vWorldPos.xz * uScale).rgb;
        vec3 fromZ = texture2D(uAlbedo, vWorldPos.xy * uScale).rgb;
        vec3 color = fromX * blend.x + fromY * blend.y + fromZ * blend.z;
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
}
```
Variante « matériau standard + triplanaire » : `onBeforeCompile` sur `MeshStandardMaterial` (lumière, ombres) en
remplaçant `#include <map_fragment>` par un échantillonnage triplanaire de `diffuseColor` — même GLSL, skill
`shaders-three` recette 6. Texture : procédurale en code (`DataTexture`, canvas) ou Material Maker (skill
`material-maker`) ; couleur → `SRGBColorSpace`.

## 5. Chunks et LOD (logique vérifiée node --test)
Un grand terrain = chunks carrés (ex. 128 m), un maillage par chunk, niveau de détail selon la distance :
```js
/**
 * Niveau de LOD d'un chunk selon sa distance à la caméra : premier seuil dépassé → niveau.
 * @param {number} distance mètres
 * @param {number[]} thresholds distances croisées par niveau (cfg.js, ex. [80, 240, 640])
 * @returns {number} 0 = plus fin
 */
export function lodLevelForDistance(distance, thresholds) {
  for (let level = 0; level < thresholds.length; level += 1) {
    if (distance < thresholds[level]) return level;
  }
  return thresholds.length;
}
```
Règles (la vue, pas la logique) :
- Grille de chunks indexée `"cx_cz"` ; à chaque image (ou toute les N images) : distance chunk → caméra → niveau
  attendu ; si le niveau change, REMAILLER ce chunk (`segments / 2^niveau`) et `geometry.dispose()` l'ancien.
- Jamais de remaillage par frame : un chunk ne se remaille qu'au changement de niveau, et au plus quelques-uns
  par image (file d'attente). Le reste : `frustumCulled` laissé à true (boundingSphere exacte après
  `computeVertexNormals`).
- Le LOD n'affecte QUE le rendu : la hauteur de gameplay (`heightAt`) reste la fonction fine de `src/sim/`.
- Coordonnées monde : positionner chaque chunk mesh (`mesh.position.x = cx * size`) plutôt que déformer le maillage.

## Pièges
- `computeVertexNormals()` APRÈS toute modification de positions (sinon normales fausse → éclairage plat) ;
  `attribute.needsUpdate = true` après écriture CPU (skill `three-js` §8).
- Une `heightAt` qui rend NaN (division par zéro, bruit hors domaine) → « computeBoundingSphere(): Computed
  radius is NaN » dans la console, le contrôle échoue : tester la plage de `heightAt` en `node --test`.
- Enroulé des indices : CCW pour des normales vers +Y (recette 2) ; un maillage « inversé » (normales vers −Y)
  s'efface avec `side: THREE.BackSide` ou en inversant `b, c` — préférer corriger l'enroulé.
- `SphereGeometry` a des pôles et une couture UV : pour une planète, displacement sur la DIRECTION (recette 3),
  jamais sur (u, v).
- Bruit : `Math.random` interdit dans `src/sim/` — le RNG est semé et injecté (skill `tests-node`).
- Triangles : le budget perf du jeu (`usine.yaml`) compte les triangles RENDUS ; chunks LOD + `frustumCulled`
  tiennent le tout sous le budget. Une capture SwiftShader d'un grand terrain est LENTE : scénarios courts.
- Dispose : chaque chunk maillé = un `BufferGeometry` à `dispose()` (skill `three-js` §7) ; le smoke test vérifie.
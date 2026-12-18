---
titre: Matériaux et textures Three.js (MeshStandardMaterial, textures procédurales, Material Maker)
description: Pour donner un aspect à un objet — matériau PBR construit en code, textures procédurales (DataTexture/canvas, bruit), import de textures Material Maker (PNG → MeshStandardMaterial), colorSpace, triplanaire, et comment demander une texture qu'on ne peut pas produire.
fichiers: ["game/assets/materials/**", "game/src/fx/**", "game/src/world/**"]
mots: [Material Maker, ptex, MeshStandardMaterial, MeshPhysicalMaterial, DataTexture, colorSpace, map, normalMap, roughnessMap, metalnessMap, matériau, texture]
---
# Matériaux et textures — ce qui marche vraiment dans l'usine

## Material Maker 1.8 (`.bin/material_maker/`) : état constaté
- Ligne de commande documentée (`doc/command_line.html`) :
  `material_maker.x86_64 --export-material --target "<cible>" -o <dossier> <fichiers.ptex>` ; les cibles
  générent des PNG (albedo, normal, rugosité…) plus un fichier spécifique au moteur (`.tres` pour Godot, …).
- **L'export en ligne de commande (`--export-material`) plante (segfault) dans Material Maker 1.8, même sur le vrai
  GPU de l'humain (vérifié dans l'usine Godot ; sous Xvfb, même l'interface plante).** Seule l'interface
  graphique, sur le bureau de l'humain, fonctionne (menu File › Export).
  → Un agent NE PEUT PAS produire de texture Material Maker : il livre un matériau procédural et la demande à
  l'humain (voir plus bas). N'essaie pas de lancer `material_maker.x86_64`.
- Exemples `.ptex` fournis (`.bin/material_maker/examples/`) : rock, marble, bricks, medieval_wall, rusted_metal,
  lava, dry_earth, grass_with_flowers, stone_wall, paper, planet… Un humain peut les ouvrir et les exporter.
- **Demander une texture** : ticket `test_humain` (ou note dans le rapport) qui précise : exemple `.ptex` de départ
  ou description, export « PNG » (albedo + normal + rugosité/métal si disponible), résolution (≤ 2048 px, budget
  `usine.yaml`), dossier `game/assets/materials/<nom>/`. En attendant, livrer le matériau procédural ci-dessous
  (même API), remplaçable sans toucher au reste.

## Recette 1 — matériaux PBR en code (le cas normal)
```js
import * as THREE from "three";

/**
 * Métal/peinture simple : couleur + métal + rugosité. Les couleurs viennent de cfg.js, jamais en dur.
 * @param {number} colorHex hex sRGB, ex. 0x4fa3ff
 * @param {number} metallic 0..1
 * @param {number} roughness 0..1
 */
export function solid(colorHex, metallic, roughness) {
  return new THREE.MeshStandardMaterial({ color: colorHex, metalness: metallic, roughness });
}

/**
 * Matériau PBR à partir de textures PNG (export Material Maker ou écrites en code).
 * @param {{albedo?: string, normal?: string, roughness?: string, metalness?: string, ao?: string}} urls
 *   chemins servis (/assets/materials/…), chacun facultatif
 * @param {number} [repeat] répétition UV (tuilage)
 */
export function fromFiles(urls, repeat = 1) {
  const loader = new THREE.TextureLoader();
  /** @type {Promise<THREE.Texture | null>[]} */
  const loads = Object.entries(urls).map(([, url]) =>
    url ? loader.loadAsync(url).catch(() => null) : Promise.resolve(null));
  return Promise.all(loads).then(([albedo, normal, roughness, metalness, ao]) => {
    const material = new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.8 });
    if (albedo) {
      albedo.colorSpace = THREE.SRGBColorSpace; // UNE texture de couleur : SRGB. Les données : NoColorSpace (défaut).
      material.map = albedo;
    }
    if (normal) material.normalMap = normal;
    if (roughness) material.roughnessMap = roughness;
    if (metalness) material.metalnessMap = metalness;
    if (ao) {
      ao.channel = 0; // aoMap lit le canal UV 1 par défaut ("requires a second set of UVs") ; 0 = l'uv standard
      material.aoMap = ao;
    }
    if (repeat !== 1) {
      for (const texture of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap]) {
        if (!texture) continue;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping; // tuilage sans raccord
        texture.repeat.set(repeat, repeat);
      }
    }
    return material;
  });
}
```
- `MeshPhysicalMaterial` = `MeshStandardMaterial` + translucidité, vernis, émission étalée : ne la prendre que si
  le ticket en demande (elle coûte plus cher au rendu).
- Émission : `material.emissive = new THREE.Color(0xff6622)` + `emissiveIntensity` (le `emissive` sculta arrive
  déjà dans le .glb, skill `assets-3d`).
- Transparence : `transparent: true` + `opacity` (tri arrière-vers-avant, pas d'ombre portée) ou `alphaTest: 0.5`
  (découpe nette, pas de tri).
- Appliquer : `mesh.material = monMatériau` ; un .glb fusionné a UN mesh par surface (skill `assets-3d`).

## Recette 2 — textures procédurales en code (sans outil externe)
Une `DataTexture` depuis un bruit (skill `terrain-procedural` §1) ou un canvas :
```js
import * as THREE from "three";
import { makeNoise2D } from "../sim/noise.js";

/**
 * Albédo procédural carré (tuilable) : bruit fbm mappé sur une rampe de couleurs.
 * @param {number} size côté en pixels (power of 2, ≤ 2048 : budget du jeu)
 * @param {[number, number, number][]} ramp couleurs [0..1] par palier
 * @param {number} seed graine du bruit
 * @param {number} scale fréquence du bruit (cellules par texture)
 */
export function makeProceduralAlbedo(size, ramp, seed, scale) {
  const { fbm } = makeNoise2D(seed);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const t = fbm((x / size) * scale, (y / size) * scale, 5);
      const index = Math.min(Math.floor(t * ramp.length), ramp.length - 1);
      const [r, g, b] = ramp[index];
      const i = (y * size + x) * 4;
      data[i] = r * 255;
      data[i + 1] = g * 255;
      data[i + 2] = b * 255;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace; // albédo = couleur
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; // tuile sans raccord
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true; // PowerOfTwoTextures : mipmaps autorisés
  texture.needsUpdate = true;
  return texture;
}
```
- Carte normale procédurale : même bruit dérivé (pentes → RGB), `colorSpace` LAISSÉ à `NoColorSpace` (défaut) —
  une donnée n'est pas une couleur.
- Figer une texture en fichier (outil ponctuel, pas en jeu) : `canvas.toBlob` / export PNG depuis un script.
- Pas d'UV correctes (formes sculta sans `unwrap()`) → triplanaire (skill `terrain-procedural` §4) ou projection
  cablée (`BoxGeometry`-style) dans un `onBeforeCompile` (skill `shaders-three` recette 6).

## Réglages et pièges
- **colorSpace** (contrat, docs/THREEJS.md §2) : `ColorManagement` actif. Texture de COULEUR (albedo, émission) →
  `SRGBColorSpace` ; texture de DONNÉES (normale, rugosité, métal, AO, hauteur) → `NoColorSpace` (le défaut).
  Une albédo oubliée en SRGB = lavée ; une normale passée en SRGB = éclairage faux.
- `metalness: 1.0` sans environnement (ciel, `scene.environment`) → objet presque noir (constaté en rendu) :
  prévoir un `RoomEnvironment`/ciel ou baisser le métal.
- `normalScale` : `(1, 1)` par défaut ; une carte normale DirectX (Y−) s'inverse avec `normalScale.y = -1`.
- Textures non power-of-2 : pas de mipmaps ni de `RepeatWrapping` fiable en WebGL — tailles power of 2 (256, 512,
  1024, 2048).
- Dispose : toute `Texture` créée est `dispose()` à la fin (skill `three-js` §7) ; le smoke test vérifie
  `renderer.info.memory.textures`.
- Budget : ≤ 2048 px par texture (`usine.yaml`) ; SwiftShader rend lentement les grandes textures : 512–1024 px
  suffisent en général.
- Un `ShaderMaterial` complet est un autre sujet : skill `shaders-three`.
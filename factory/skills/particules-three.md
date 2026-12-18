---
titre: Particules Three.js — pool pur + Points/InstancedMesh (ou three.quarks)
description: Pour tout effet de particules (explosion, fumée, étincelles, trace) — pool de particules PUR testable node --test, rendu Points (un seul draw call) ou InstancedMesh (débris 3D), attributes dynamiques, blending additif, et l'état de three.quarks dans cette usine.
fichiers: ["game/src/fx/**", "game/src/sim/**"]
mots: [particules, Points, PointsMaterial, InstancedMesh, pool, "effekseer", blending, AdditiveBlending, quarks]
---
Vérifié sous three r187 : le pool pur a tourné sous `node --test` (4 tests), les rendus `Points` et
`InstancedMesh` ont été compilés et rendus dans Chromium headless (SwiftShader), comme `tools/screens.sh`.

## Architecture imposée (contrat)
1. **`src/sim/particles.js` : le pool, PUR.** Capacité fixe, recyclage, pas d'allocation par image, testable
   `node --test` (skill `tests-node`). C'est lui qui porte la logique (vie, gravité, vent).
2. **`src/fx/<effet>.js` : la vue.** Lit le pool, recopie position/vie dans des attributs GPU, un seul objet
   scène par effet. Dispose tout (skill `three-js` §7).
Jamais l'inverse : la vue ne décide rien, le pool ne connaît ni three ni le DOM (il peut importer `Vector3`).

## Recette vérifiée — pool pur (a tourné sous node --test)
```js
/**
 * Pool de particules PUR : capacité fixe, recyclage, testable sans navigateur.
 */
export class ParticlePool {
  /** @param {number} capacity */
  constructor(capacity) {
    this.capacity = capacity;
    /** @type {{x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,maxLife:number,alive:boolean}[]} */
    this.items = Array.from({ length: capacity }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, alive: false,
    }));
    this._next = 0;
    this.activeCount = 0;
  }

  /** Émet une particule ; pool plein : recyclage de la plus ancienne. */
  spawn(x, y, z, vx, vy, vz, maxLife) {
    let p = null;
    for (let i = 0; i < this.capacity; i += 1) {
      const candidate = this.items[(this._next + i) % this.capacity];
      if (!candidate.alive) { p = candidate; this._next = (this._next + i + 1) % this.capacity; break; }
    }
    if (p === null) { p = this.items[this._next]; this._next = (this._next + 1) % this.capacity; }
    if (!p.alive) this.activeCount += 1;
    p.alive = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = maxLife; p.maxLife = maxLife;
    return p;
  }

  /** Euler semi-implicite : la vitesse d'abord, puis la position. gravity en m/s² sur vy. */
  step(dt, gravity = 0) {
    for (const p of this.items) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; this.activeCount -= 1; continue; }
      p.vy -= gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }
}
```
Le pool vit dans `src/sim/` (ou `src/fx/` si l'architecture le veut côté effet) ; les constantes (capacité,
durée de vie, gravité d'effet) viennent de `cfg.js`. Test type : gravité, mort après `maxLife`, recyclage
(jamais plus que `capacity`), détermination avec un RNG semé injecté.

## Recette vérifiée — rendu Points (une explosion = UN draw call)
```js
import * as THREE from "three";

/** Vue Points d'un pool : recopie les positions vivantes, les mortes sont mises à l'infini (hors champ). */
export class ParticleView {
  /** @param {ParticlePool} pool */
  constructor(pool) {
    this._pool = pool;
    const positions = new Float32Array(pool.capacity * 3);
    const geometry = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(positions, 3);
    attr.setUsage(THREE.DynamicDrawUsage); // réécrit chaque image
    geometry.setAttribute("position", attr);
    this._attr = attr;
    this._material = new THREE.PointsMaterial({
      size: Cfg.Fx.PARTICLE_SIZE,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,                    // sinon des carrés noir autour des points additifs
      blending: THREE.AdditiveBlending,     // étincelles, feu ; NormalBlending pour la fumée
      color: Cfg.Fx.PARTICLE_COLOR,
      map: this._makeSprite(),              // facultatif : PNG radial doux (skill material-maker)
    });
    /** @type {THREE.Points} */
    this._points = new THREE.Points(geometry, this._material);
    this._points.frustumCulled = false;     // la boundingSphere bouge trop vite : on désactive
    this.object = this._points;
  }

  /** Appelé chaque image APRÈS pool.step() : recopie dans le buffer GPU. */
  sync() {
    const a = this._attr.array;
    let w = 0;
    for (const p of this._pool.items) {
      if (p.alive) { a[w] = p.x; a[w + 1] = p.y; a[w + 2] = p.z; w += 3; }
    }
    // Les morts : position lointaine (le PointsMaterial ne sait pas tuer un sommet individuellement).
    for (; w < a.length; w += 3) { a[w] = 0; a[w + 1] = 1e6; a[w + 2] = 0; }
    this._attr.needsUpdate = true; // OUBLIÉ = le GPU garde l'image d'avant
  }

  dispose() {
    this._points.geometry.dispose();
    this._material.map?.dispose();
    this._material.dispose();
  }
}
```
Variante par-particule (couleur/taille individually) : `ShaderMaterial` avec attributes `aColor`, `aSize`
(skill `shaders-three`) — ne passer par là que si le ticket l'exige.

## Recette vérifiée — InstancedMesh (débris 3D : éclats, coque, roches)
```js
const mesh = new THREE.InstancedMesh(
  new THREE.TetrahedronGeometry(0.2),
  new THREE.MeshStandardMaterial({ color: Cfg.Fx.DEBRIS_COLOR }),
  Cfg.Fx.DEBRIS_MAX,
);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const m = new THREE.Matrix4();
// Chaque image, pour les instances vivantes :
m.compose(position, quaternion, scale); // position Quaternion Vector3
mesh.setMatrixAt(i, m);
mesh.instanceMatrix.needsUpdate = true;
// instance morte : scale à 0 (matrix nulle) plutôt que la retirer.
```
`InstancedMesh.count` peut être baissé pour ne dessiner que les vivantes si elles sont compactées en tête.
Couleur par instance : `mesh.setColorAt(i, color)` + `mesh.instanceColor.needsUpdate = true`.

## three.quarks : état dans cette usine
`three.quarks` existe sur npm (système de particules GPU complet : trajectoires, collisions, textures) MAIS il
n'est PAS dans la pile de l'usine (`.tooling` ne l'installe pas, l'importmap ne le mappe pas) et ses recettes
n'ont PAS été validées ici. Règle : **pool maison ci-dessus** (validé, testable, zéro dépendance). Ajouter
quarks demanderait un ticket infrastructure (`tools/setup.sh`, importmap) validé par l'humain — ne pas contourner.

## Pièges
- `PointsMaterial.size` : en mètres si `sizeAttenuation: true` (réduit avec la distance), en pixels écran sinon.
- Additif sur fond clair = invisible ; `depthWrite: false` + tri : les particules se superposent sans artefact.
- Un `Points` par effet (pas un par particule) : 500 explosions = 500 draw calls sinon (relecteur perf KO).
- Capacités : budget du jeu dans `usine.yaml` ; au-delà de ~50 000 sommets, InstancedMesh ou shader GPU.
- `frustumCulled` : avec des positions écrites en CPU, la boundingSphere devient fausse — soit
  `frustumCulled = false`, soit `geometry.computeBoundingSphere()` après sync (coût).
- Test node : le pool se teste SANS vue ; la vue (Points) se prouve par capture (scénario + `three_screenshot`).